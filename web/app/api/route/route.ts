import { ApiError, json, route } from "@/lib/server/http";
import { enforce } from "@/lib/server/rateLimit";
import { requireSession } from "@/lib/server/session";
import { distanceM } from "@/lib/geo";

// Walking or driving directions for the in-app map. We ask a routing service on the customer's behalf (so the
// browser never talks to it, and a different service can be swapped in without touching the app).
//
// Default: the free public OpenStreetMap routing service run by FOSSGIS (routing.openstreetmap.de). Its rules:
// about one request per second at most, no heavy or commercial-scale use, a real User-Agent, and credit to
// OpenStreetMap on the map. That is fine for a pilot. For a busy launch, run your own OSRM / Valhalla or use a paid
// provider and point ROUTING_BASE at it (it must answer like routing.openstreetmap.de: /routed-foot|car/route/v1/driving/…).

const BASE = (process.env.ROUTING_BASE || "https://routing.openstreetmap.de").replace(/\/+$/, "");
const PROFILES = { foot: "routed-foot", car: "routed-car" } as const;
const MAX_KM = { foot: 40, car: 250 } as const;
const USER_AGENT = "VRC-Power/1.0 (power bank rental app, Zimbabwe)";

// at most one call a second leaves this server, whoever asked (the public service's rule)
let nextSlot = 0;
async function throttle() {
  const now = Date.now();
  const at = Math.max(now, nextSlot);
  if (at - now > 5_000) throw new ApiError(503, "busy", "Directions are busy right now. Try again in a moment.");
  nextSlot = at + 1_100;
  if (at > now) await new Promise((r) => setTimeout(r, at - now));
}

function coord(v: string | null): { lat: number; lng: number } | null {
  const m = /^(-?\d{1,3}(?:\.\d{1,8})?),(-?\d{1,3}(?:\.\d{1,8})?)$/.exec(v ?? "");
  if (!m) return null;
  const lat = Number(m[1]);
  const lng = Number(m[2]);
  return lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180 ? { lat, lng } : null;
}

type OsrmStep = {
  distance: number;
  name?: string;
  geometry?: { coordinates?: [number, number][] };
  maneuver?: { type?: string; modifier?: string; exit?: number };
};

const r5 = (n: number) => Math.round(n * 1e5) / 1e5;

export const GET = route(async (req) => {
  const s = await requireSession(req);
  await enforce(`route:${s.user.id}`, 60, 3_600_000);
  const q = new URL(req.url).searchParams;
  const from = coord(q.get("from")); // "lat,lng"
  const to = coord(q.get("to"));
  const mode = q.get("mode") === "car" ? "car" : "foot";
  if (!from || !to) throw new ApiError(400, "bad_request", "Directions need a start and an end.");
  if (distanceM(from, to) > MAX_KM[mode] * 1000) {
    throw new ApiError(422, "too_far", mode === "foot" ? "That's too far to walk. Try driving directions." : "That's too far for in-app directions.");
  }

  await throttle();
  const url = `${BASE}/${PROFILES[mode]}/route/v1/driving/${from.lng},${from.lat};${to.lng},${to.lat}?overview=false&steps=true&geometries=geojson&alternatives=false`;
  let data: { code?: string; routes?: { distance: number; duration: number; legs?: { steps?: OsrmStep[] }[] }[] };
  try {
    const res = await fetch(url, { headers: { "User-Agent": USER_AGENT, Accept: "application/json" }, signal: AbortSignal.timeout(9_000), cache: "no-store" });
    if (res.status === 429) throw new ApiError(503, "busy", "Directions are busy right now. Try again in a moment.");
    if (!res.ok && res.status !== 400) throw new Error(`routing service ${res.status}`);
    data = await res.json();
  } catch (e) {
    if (e instanceof ApiError) throw e;
    console.error("[route]", e);
    throw new ApiError(502, "routing_down", "Directions aren't available right now.");
  }
  const r = data.routes?.[0];
  if (data.code !== "Ok" || !r) throw new ApiError(404, "no_route", "No route found between those two places.");

  // join the step lines into one line, remembering where each turn happens on it
  const coords: [number, number][] = [];
  const steps: { type: string; modifier: string; name: string; distance: number; exit: number | null; at: number }[] = [];
  for (const st of r.legs?.flatMap((l) => l.steps ?? []) ?? []) {
    const pts = st.geometry?.coordinates ?? [];
    if (!pts.length && st.maneuver?.type !== "arrive") continue;
    const at = coords.length ? coords.length - 1 : 0;
    for (let i = coords.length ? 1 : 0; i < pts.length; i++) coords.push([r5(pts[i][0]), r5(pts[i][1])]);
    steps.push({
      type: String(st.maneuver?.type ?? "turn").slice(0, 24),
      modifier: String(st.maneuver?.modifier ?? "").slice(0, 24),
      name: String(st.name ?? "").slice(0, 80),
      distance: Math.round(st.distance),
      exit: typeof st.maneuver?.exit === "number" ? st.maneuver.exit : null,
      at,
    });
  }
  if (coords.length < 2 || steps.length < 1) throw new ApiError(404, "no_route", "No route found between those two places.");
  return json({ route: { distance: Math.round(r.distance), duration: Math.round(r.duration), coords, steps } });
});
