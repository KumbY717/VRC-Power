"use client";

// Turn-by-turn directions inside the app. The route line is drawn on the map (MapView); this card gives the
// next turn, the time left and the full list of steps. If the routing service can't be reached it offers the
// old way out: open the maps app.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft, ArrowRight, ArrowUp, ArrowUpLeft, ArrowUpRight, Car, ChevronDown, ChevronUp, CornerUpLeft, CornerUpRight, Flag,
  Footprints, Navigation, TriangleAlert, Undo2,
} from "lucide-react";
import Sheet from "@/components/shared/Sheet";
import { cn } from "@/lib/cn";
import { LatLng, directionsUrl, distanceM, formatDistance } from "@/lib/geo";
import { useLocation } from "@/lib/location";
import { Station } from "@/lib/mock";
import { Arrow, Mode, RouteData, arrowFor, cumulative, fetchRoute, formatDuration, instruction, progress, turnDistance } from "@/lib/route";

const ICON: Record<Arrow, React.ComponentType<{ size?: number; strokeWidth?: number }>> = {
  straight: ArrowUp,
  left: ArrowLeft,
  right: ArrowRight,
  "slight-left": ArrowUpLeft,
  "slight-right": ArrowUpRight,
  "sharp-left": CornerUpLeft,
  "sharp-right": CornerUpRight,
  uturn: Undo2,
  arrive: Flag,
  start: Navigation,
};

const REROUTE_GAP_MS = 20_000;

export default function NavPanel({
  station,
  isEvent = false,
  isPlace = false,
  onClose,
  onRoute,
}: {
  station: Station;
  /** the place is an event, not a station (changes only the words on arrival) */
  isEvent?: boolean;
  /** the destination is a place to visit, not a station */
  isPlace?: boolean;
  onClose: () => void;
  /** Hands the line to the map. `refit` = zoom the map to show all of it. */
  onRoute: (coords: [number, number][] | null, refit: boolean) => void;
}) {
  const { pos, state, message, locate } = useLocation();
  const [mode, setMode] = useState<Mode>(() => ((station.distanceM ?? 0) > 3500 ? "car" : "foot"));
  const [route, setRoute] = useState<RouteData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [rerouting, setRerouting] = useState(false);
  const [stepsOpen, setStepsOpen] = useState(false);
  const [retry, setRetry] = useState(0);

  const started = useRef(false);
  const lastFetch = useRef(0);
  const lastFrom = useRef<LatLng | null>(null);
  const abort = useRef<AbortController | null>(null);
  const posRef = useRef(pos);
  const onRouteRef = useRef(onRoute);
  useEffect(() => {
    posRef.current = pos;
    onRouteRef.current = onRoute;
  });

  // asking for directions is a tap, so this is a fine moment for the browser to ask for the location
  useEffect(() => {
    if (state === "off") locate();
  }, [state, locate]);

  const load = useCallback(
    async (kind: "first" | "mode" | "reroute" | "retry") => {
      const from = posRef.current;
      if (!from) return;
      abort.current?.abort();
      const ctl = new AbortController();
      abort.current = ctl;
      lastFetch.current = Date.now();
      lastFrom.current = from;
      setError(null);
      if (kind === "reroute") setRerouting(true);
      else setLoading(true);
      const r = await fetchRoute(from, station, mode, ctl.signal);
      if (ctl.signal.aborted) return;
      setLoading(false);
      setRerouting(false);
      if (!r.ok) {
        setError(r.message);
        if (kind !== "reroute") {
          setRoute(null);
          onRouteRef.current(null, false);
        }
        return;
      }
      setRoute(r.route);
      onRouteRef.current(r.route.coords, kind !== "reroute");
    },
    [station, mode]
  );

  // first position fix: plan the route
  useEffect(() => {
    if (pos && !started.current) {
      started.current = true;
      void load("first");
    }
  }, [pos, load]);

  // walking <-> driving, and "try again"
  const firstMode = useRef(true);
  useEffect(() => {
    if (firstMode.current) {
      firstMode.current = false;
      return;
    }
    if (started.current) void load(retry ? "retry" : "mode");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, retry]);

  // leaving: stop any request and take the line off the map
  useEffect(
    () => () => {
      abort.current?.abort();
      onRouteRef.current(null, false);
    },
    []
  );

  const cum = useMemo(() => (route ? cumulative(route.coords) : []), [route]);
  const prog = useMemo(() => (route && pos ? progress(route, cum, pos) : null), [route, cum, pos]);

  // wandered off the line: plan a new one from where they are (not more than once every 20 seconds)
  useEffect(() => {
    if (!prog || !pos || loading || rerouting || prog.arrived) return;
    // only when they have really moved since the last plan, so a start point a little off the road can't cause endless re-planning
    const moved = lastFrom.current ? distanceM(lastFrom.current, pos) > 40 : true;
    if (prog.off > Math.max(60, pos.accuracy * 1.5) && moved && Date.now() - lastFetch.current > REROUTE_GAP_MS) void load("reroute");
  }, [prog, pos, loading, rerouting, load]);

  const fallback = (
    <a
      href={directionsUrl(station)}
      target="_blank"
      rel="noopener noreferrer"
      className="mt-2 block text-center text-xs font-semibold text-muted underline hover:text-fg"
    >
      Open in your maps app instead
    </a>
  );

  const noLocation = !pos && (state === "denied" || state === "unavailable");
  const Next = prog?.next ? ICON[arrowFor(prog.next.step)] : Flag;
  const left = route && prog ? route.duration * (prog.remaining / Math.max(1, route.distance)) : 0;

  return (
    <Sheet title={`To ${station.name}`} onClose={onClose}>
      <div className="mb-3 grid grid-cols-2 gap-1.5 rounded-full bg-raised p-1" role="radiogroup" aria-label="How are you travelling?">
        {(["foot", "car"] as const).map((m) => {
          const on = mode === m;
          const Icon = m === "foot" ? Footprints : Car;
          return (
            <button
              key={m}
              role="radio"
              aria-checked={on}
              onClick={() => setMode(m)}
              className={cn(
                "flex items-center justify-center gap-2 rounded-full py-2 text-sm font-bold transition-colors",
                on ? "bg-lime text-ink" : "text-muted hover:text-fg"
              )}
            >
              <Icon size={16} /> {m === "foot" ? "Walk" : "Drive"}
            </button>
          );
        })}
      </div>

      {noLocation && (
        <div className="rounded-2xl bg-raised p-4 text-sm" role="status">
          <p className="flex items-center gap-2 font-bold">
            <TriangleAlert size={16} className="text-warn" /> We need your location for directions
          </p>
          <p className="mt-1 text-muted">{message || "Allow location for this site in your browser settings, then try again."}</p>
          <button onClick={locate} className="mt-3 rounded-full border border-line px-4 py-2 text-sm font-bold hover:border-lime">
            Try again
          </button>
        </div>
      )}

      {!pos && !noLocation && (
        <p className="rounded-2xl bg-raised p-4 text-sm font-semibold text-muted" role="status">
          Finding your location…
        </p>
      )}

      {pos && !route && loading && (
        <p className="rounded-2xl bg-raised p-4 text-sm font-semibold text-muted" role="status">
          Finding the best route…
        </p>
      )}

      {error && !route && (
        <div className="rounded-2xl bg-raised p-4 text-sm" role="alert">
          <p className="flex items-center gap-2 font-bold">
            <TriangleAlert size={16} className="text-warn" /> {error}
          </p>
          <button onClick={() => setRetry((n) => n + 1)} className="mt-3 rounded-full border border-line px-4 py-2 text-sm font-bold hover:border-lime">
            Try again
          </button>
        </div>
      )}

      {route && prog && (
        <>
          {prog.arrived ? (
            <div className="flex items-center gap-3 rounded-2xl bg-lime/15 p-4" role="status">
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-lime text-ink">
                <Flag size={24} strokeWidth={2.4} />
              </span>
              <div className="leading-tight">
                <p className="font-heading text-lg font-bold">You&apos;ve arrived</p>
                <p className="text-sm text-muted">{isPlace ? "Enjoy your visit. Look for a VRC station if you need a power bank." : isEvent ? "Enjoy the event. Look for a VRC station to rent a power bank." : "Scan the QR code on the station to rent a power bank."}</p>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl bg-raised p-3" aria-live="polite">
              <div className="flex items-center gap-3">
                <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-lime text-ink">
                  <Next size={30} strokeWidth={2.6} />
                </span>
                <div className="min-w-0 leading-tight">
                  <p className="font-heading text-2xl font-bold">{turnDistance(prog.next!.inM)}</p>
                  <p className="text-sm font-semibold">{instruction(prog.next!.step)}</p>
                </div>
              </div>
              {prog.after && <p className="mt-2 text-xs text-muted">Then: {instruction(prog.after)}</p>}
            </div>
          )}

          {!prog.arrived && (
          <p className="mt-3 flex flex-wrap items-center gap-x-2 text-sm text-muted">
            <span className="font-bold text-fg">{formatDuration(left)}</span>
            <span aria-hidden="true">·</span>
            <span>{formatDistance(prog.remaining)} to go</span>
            {rerouting && <span className="font-semibold text-warn">· finding a new route…</span>}
            {!rerouting && prog.off > Math.max(60, (pos?.accuracy ?? 0) * 1.5) && <span className="font-semibold text-warn">· off the route</span>}
          </p>
          )}

          <button
            onClick={() => setStepsOpen((v) => !v)}
            aria-expanded={stepsOpen}
            className="mt-2 flex w-full items-center justify-between rounded-2xl border border-line px-4 py-2.5 text-sm font-bold hover:border-lime"
          >
            All steps ({route.steps.length})
            {stepsOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
          </button>
          {stepsOpen && (
            <ol className="mt-2 max-h-44 space-y-1 overflow-y-auto pr-1">
              {route.steps.map((st, i) => {
                const Icon = ICON[arrowFor(st)];
                const done = prog.next ? i < prog.next.index : false;
                return (
                  <li key={i} className={cn("flex items-center gap-3 rounded-xl px-2 py-1.5 text-sm", prog.next?.index === i && "bg-raised", done && "opacity-50")}>
                    <Icon size={16} />
                    <span className="min-w-0 flex-1">{instruction(st)}</span>
                    {st.type !== "arrive" && <span className="shrink-0 text-xs text-muted">{turnDistance(st.distance)}</span>}
                  </li>
                );
              })}
            </ol>
          )}
        </>
      )}

      <button
        onClick={onClose}
        className="mt-3 w-full rounded-full border border-line py-3 text-sm font-bold hover:border-lime"
      >
        {prog?.arrived ? "Done" : "End directions"}
      </button>
      {(noLocation || error) && fallback}
      <p className="mt-2 text-center text-[10px] text-muted">Routes by OpenStreetMap contributors. Check the road before you cross.</p>
    </Sheet>
  );
}
