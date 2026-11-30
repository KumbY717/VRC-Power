// In-app directions: asking our server for a route, following the person along it, and putting turns into words.
// The maths is plain geometry on the phone; the route itself comes from /api/route.

import type { LatLng } from "./geo";

export type Mode = "foot" | "car";
export type RouteStep = { type: string; modifier: string; name: string; distance: number; exit: number | null; at: number };
export type RouteData = { distance: number; duration: number; coords: [number, number][]; steps: RouteStep[] };

export type RouteResult = { ok: true; route: RouteData } | { ok: false; message: string; code: string };

export async function fetchRoute(from: LatLng, to: LatLng, mode: Mode, signal?: AbortSignal): Promise<RouteResult> {
  const f = `${from.lat.toFixed(6)},${from.lng.toFixed(6)}`;
  const t = `${to.lat.toFixed(6)},${to.lng.toFixed(6)}`;
  try {
    const res = await fetch(`/api/route?from=${f}&to=${t}&mode=${mode}`, { signal, cache: "no-store" });
    const body = (await res.json().catch(() => null)) as { route?: RouteData; error?: { code?: string; message?: string } } | null;
    if (!res.ok || !body?.route) return { ok: false, code: body?.error?.code ?? "server", message: body?.error?.message ?? "Directions aren't available right now." };
    return { ok: true, route: body.route };
  } catch (e) {
    if (e instanceof DOMException && e.name === "AbortError") return { ok: false, code: "aborted", message: "" };
    return { ok: false, code: "network", message: "No connection. Check your internet and try again." };
  }
}

// ---- following the person along the route ----

export type Progress = {
  /** metres along the route the person has got to */
  along: number;
  /** how far to the side of the route they are, in metres */
  off: number;
  /** metres still to go */
  remaining: number;
  /** the next turn, or null once they have arrived */
  next: { step: RouteStep; index: number; inM: number } | null;
  /** the turn after that, for a "then…" line */
  after: RouteStep | null;
  arrived: boolean;
};

const M_PER_DEG = 111_320;

/** Distance from point p to segment a-b on a flat local map (fine for the few hundred metres around the person). */
function toSegment(p: LatLng, a: [number, number], b: [number, number]): { dist: number; t: number } {
  const k = Math.cos((p.lat * Math.PI) / 180);
  const ax = (a[0] - p.lng) * k * M_PER_DEG;
  const ay = (a[1] - p.lat) * M_PER_DEG;
  const bx = (b[0] - p.lng) * k * M_PER_DEG;
  const by = (b[1] - p.lat) * M_PER_DEG;
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len2));
  return { dist: Math.hypot(ax + t * dx, ay + t * dy), t };
}

const segLen = (a: [number, number], b: [number, number]) => {
  const k = Math.cos((((a[1] + b[1]) / 2) * Math.PI) / 180);
  return Math.hypot((b[0] - a[0]) * k * M_PER_DEG, (b[1] - a[1]) * M_PER_DEG);
};

/** Running distance at each point of the line. Compute once per route. */
export function cumulative(coords: [number, number][]): number[] {
  const out = [0];
  for (let i = 1; i < coords.length; i++) out.push(out[i - 1] + segLen(coords[i - 1], coords[i]));
  return out;
}

export function progress(route: RouteData, cum: number[], me: LatLng): Progress {
  const { coords, steps } = route;
  let best = { dist: Infinity, i: 0, t: 0 };
  for (let i = 0; i < coords.length - 1; i++) {
    const r = toSegment(me, coords[i], coords[i + 1]);
    if (r.dist < best.dist) best = { dist: r.dist, i, t: r.t };
  }
  const total = cum[cum.length - 1] || 1;
  const along = cum[best.i] + best.t * (cum[best.i + 1] - cum[best.i]);
  const remaining = Math.max(0, total - along);
  // the next turn is the first one (after the start) that is still ahead of the person
  let index = -1;
  for (let j = 1; j < steps.length; j++) {
    if (cum[steps[j].at] > along + 8) {
      index = j;
      break;
    }
  }
  const arrived = index === -1 || (remaining < 25 && best.dist < 60);
  return {
    along,
    off: best.dist,
    remaining,
    next: arrived || index < 0 ? null : { step: steps[index], index, inM: Math.max(0, cum[steps[index].at] - along) },
    after: arrived || index < 0 ? null : (steps[index + 1] ?? null),
    arrived,
  };
}

// ---- words ----

const SIDE: Record<string, string> = {
  left: "left",
  right: "right",
  "slight left": "slightly left",
  "slight right": "slightly right",
  "sharp left": "sharp left",
  "sharp right": "sharp right",
  straight: "straight on",
};

/** "Turn left onto Samora Machel Avenue". Plain English from the routing service's turn codes. */
export function instruction(s: RouteStep): string {
  const onto = s.name ? ` onto ${s.name}` : "";
  const on = s.name ? ` on ${s.name}` : "";
  const side = SIDE[s.modifier] ?? "";
  switch (s.type) {
    case "depart":
      return s.name ? `Start on ${s.name}` : "Start here";
    case "arrive":
      return side && s.modifier !== "straight" ? `You have arrived. The station is on your ${s.modifier.replace(/^(slight|sharp) /, "")}` : "You have arrived";
    case "turn":
    case "end of road":
      if (s.modifier === "uturn") return "Make a U-turn";
      if (s.modifier === "straight") return `Go straight${on}`;
      return `Turn ${side}${onto}`;
    case "continue":
    case "new name":
      return s.modifier === "uturn" ? "Make a U-turn" : side && s.modifier !== "straight" ? `Bear ${side}${onto}` : `Continue${onto}`;
    case "merge":
      return `Merge${side && s.modifier !== "straight" ? ` ${side}` : ""}${onto}`;
    case "on ramp":
    case "off ramp":
      return `Take the ramp${side && s.modifier !== "straight" ? ` on the ${s.modifier.replace(/^(slight|sharp) /, "")}` : ""}${onto}`;
    case "fork":
      return `Keep ${s.modifier.includes("left") ? "left" : s.modifier.includes("right") ? "right" : "straight"} at the fork${onto}`;
    case "roundabout":
    case "rotary":
    case "roundabout turn":
      return s.exit ? `At the roundabout, take exit ${s.exit}${onto}` : `Go around the roundabout${onto}`;
    case "exit roundabout":
    case "exit rotary":
      return `Leave the roundabout${onto}`;
    default:
      return side ? `Go ${side}${onto}` : `Continue${onto}`;
  }
}

export type Arrow = "straight" | "left" | "right" | "slight-left" | "slight-right" | "sharp-left" | "sharp-right" | "uturn" | "arrive" | "start";

/** Which arrow to draw for a turn. */
export function arrowFor(s: RouteStep): Arrow {
  if (s.type === "arrive") return "arrive";
  if (s.type === "depart") return "start";
  if (s.modifier === "uturn") return "uturn";
  if (s.modifier === "left") return "left";
  if (s.modifier === "right") return "right";
  if (s.modifier === "slight left") return "slight-left";
  if (s.modifier === "slight right") return "slight-right";
  if (s.modifier === "sharp left") return "sharp-left";
  if (s.modifier === "sharp right") return "sharp-right";
  return "straight";
}

/** "40 m", "1.2 km" for the distance to the next turn. Rounds to 10 m so it doesn't flicker. */
export function turnDistance(m: number): string {
  if (m < 1000) return `${Math.max(10, Math.round(m / 10) * 10)} m`;
  return `${(m / 1000).toFixed(1)} km`;
}

/** "5 min", "1 h 10 min". */
export function formatDuration(sec: number): string {
  const min = Math.max(1, Math.round(sec / 60));
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}
