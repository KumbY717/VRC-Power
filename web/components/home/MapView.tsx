"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import { useCallback, useEffect, useRef, useState } from "react";
import { Image as ImageIcon, LocateFixed, MapPinned, Minus, Plus, RefreshCw } from "lucide-react";
import type { Map as MlMap } from "maplibre-gl";
import NearbyList from "./NearbyList";
import EventPoster, { CategoryIcon } from "@/components/events/EventPoster";
import PlaceCover, { PlaceCategoryIcon } from "@/components/places/PlaceCover";
import Avatar from "@/components/shared/Avatar";
import { profilePhoto, useAccount } from "@/lib/account";
import type { EventDto, PlaceDto } from "@/lib/appTypes";
import { placeColor } from "@/lib/placeInfo";
import { badge, whenShort } from "@/lib/eventInfo";
import { cn } from "@/lib/cn";
import { distanceM, metersPerPixel } from "@/lib/geo";
import { useLocation } from "@/lib/location";
import { MAX_BOUNDS, loadMapLibrary, themedStyle, watchTheme } from "@/lib/mapLoader";
import { Station, avgCharge, readyCount } from "@/lib/mock";
import { useMedia } from "@/lib/useMedia";

type Props = {
  stations: Station[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  insetTop: number;
  insetBottom: number;
  /** width of the side panel on wide screens (0 on phones), so poster cards stay clear of it */
  insetRight?: number;
  /** The directions line to draw (longitude, latitude pairs). `fit` changes when the map should zoom to show all of it. */
  route?: { coords: [number, number][]; fit: number } | null;
  /** events to show, most important first (the ones that come first keep their place when posters would overlap) */
  events?: EventDto[];
  eventsNow?: number;
  /** draw each event as a poster card (otherwise just a small pin) */
  showCards?: boolean;
  onToggleCards?: (on: boolean) => void;
  selectedEventId?: string | null;
  onSelectEvent?: (id: string | null) => void;
  /** places to visit, drawn as small round pins (names appear when zoomed in or selected) */
  places?: PlaceDto[];
  showPlaces?: boolean;
  onTogglePlaces?: (on: boolean) => void;
  selectedPlaceId?: string | null;
  onSelectPlace?: (id: string | null) => void;
  /** a card floating at the top-left (the Places card on wide screens): previews keep clear of it */
};

const HIDDEN = "translate3d(-9999px, -9999px, 0)";
const HARARE: [number, number] = [31.0522, -17.8292];
const CARD_MIN_ZOOM = 11; // zoomed further out than this the posters would only pile up, so pins are shown instead
const NEAR_STATION_M = 80;
const LIFT_NEAR_STATION = 64; // an event at a station's spot is lifted clear above the station's pill
const LIFT = 8;
const overlaps = (a: Rect, b: Rect) => a.x1 < b.x2 && a.x2 > b.x1 && a.y1 < b.y2 && a.y2 > b.y1;
type Rect = { x1: number; y1: number; x2: number; y2: number };
type PlaceEls = { wrap: HTMLDivElement; pin: HTMLButtonElement | null; dot: HTMLButtonElement | null };
type EventEls = { wrap: HTMLDivElement; card: HTMLButtonElement | null; dot: HTMLButtonElement | null; showCard?: boolean };

function chipClass(s: Station) {
  if (s.status === "offline") return "bg-raised text-muted";
  return readyCount(s) > 0 ? "bg-lime text-ink" : "bg-warn text-ink";
}

export default function MapView({
  stations, selectedId, onSelect, insetTop, insetBottom, insetRight = 0, route = null,
  events = [], eventsNow = 0, showCards = false, onToggleCards, selectedEventId = null, onSelectEvent,
  places = [], showPlaces = true, onTogglePlaces, selectedPlaceId = null, onSelectPlace,
}: Props) {
  const box = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MlMap | null>(null);
  const pins = useRef(new Map<string, HTMLDivElement>());
  const evEls = useRef(new Map<string, EventEls>());
  const plEls = useRef(new Map<string, PlaceEls>());
  const wide = useMedia("(min-width: 768px)");
  const userEl = useRef<HTMLDivElement | null>(null);
  const ringEl = useRef<HTMLSpanElement | null>(null);
  const routeCase = useRef<SVGPathElement | null>(null);
  const routeLine = useRef<SVGPathElement | null>(null);
  const didAutoCenter = useRef(false);
  const wantCenter = useRef(false);
  const [status, setStatus] = useState<"loading" | "ready" | "failed">("loading");
  const [attempt, setAttempt] = useState(0);
  const [zoom, setZoom] = useState(12);
  const [tileProblem, setTileProblem] = useState(false);
  const { pos, state: locState, message: locMessage, locate } = useLocation();
  const { profile } = useAccount();

  // the latest values, readable from map event handlers without re-creating the map
  const cardW = wide ? 136 : 112;
  const cardH = wide ? 160 : 108;
  const latest = useRef({ stations, pos, insetTop, insetBottom, insetRight, route: route?.coords ?? null, events, showCards, selectedEventId, cardW, cardH, places, showPlaces, selectedPlaceId });
  const onSelectRef = useRef(onSelect);
  const onSelectEventRef = useRef(onSelectEvent);
  const onSelectPlaceRef = useRef(onSelectPlace);
  useEffect(() => {
    latest.current = { stations, pos, insetTop, insetBottom, insetRight, route: route?.coords ?? null, events, showCards, selectedEventId, cardW, cardH, places, showPlaces, selectedPlaceId };
    onSelectRef.current = onSelect;
    onSelectEventRef.current = onSelectEvent;
    onSelectPlaceRef.current = onSelectPlace;
  });

  /** Moves every pin (and the "you are here" dot) to where the map currently shows it. */
  const place = useCallback(() => {
    const map = mapRef.current;
    if (!map) return;
    const { stations: list, pos: me } = latest.current;
    for (const s of list) {
      const el = pins.current.get(s.id);
      if (!el) continue;
      const p = map.project([s.lng, s.lat]);
      el.style.transform = `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0)`;
    }
    // Events and places are previews that SHRINK as they near the SCREEN EDGE (down to a floor, then they slide off
    // the edge). Containers (panels, bars, buttons) do not push them around: previews keep their size and simply
    // pass underneath, where the containers' frosted glass blurs them. Preview vs preview and station pills still
    // keep the right of way (the later one drops to a small pin).
    {
      const { events: evs, showCards: cardsOn, selectedEventId: selEv, cardW: cw, cardH: ch } = latest.current;
      const box = map.getContainer();
      const W = box.clientWidth;
      const H = box.clientHeight;
      const EDGE = 6;
      const MIN_CARD = 0.45;
      const roomForCards = cardsOn && map.getZoom() >= CARD_MIN_ZOOM;
      const taken: Rect[] = [];
      /** The scale (down to `min`) at which a preview of size w x h standing on (cx, y) fits inside the screen; null if it is off-screen or lands on another preview. */
      const fit = (cx: number, y: number, w: number, h: number, min: number, tail: number): number | null => {
        const at = (k: number): Rect => ({ x1: cx - (w * k) / 2 - 4, x2: cx + (w * k) / 2 + 4, y1: y - h * k - tail * k, y2: y });
        const inside = (k: number) => {
          const r = at(k);
          return r.x1 >= EDGE && r.x2 <= W - EDGE && r.y1 >= EDGE && r.y2 <= H - EDGE;
        };
        if (cx < -(w * min) / 2 || cx > W + (w * min) / 2 || y < 0 || y > H + tail) return null;
        let k = 1;
        if (!inside(1)) {
          if (!inside(min)) k = min;
          else {
            let lo = min;
            let hi = 1;
            for (let n = 0; n < 7; n++) {
              const mid = (lo + hi) / 2;
              if (inside(mid)) lo = mid;
              else hi = mid;
            }
            k = lo;
          }
        }
        const r = at(k);
        return taken.some((o) => overlaps(o, r)) ? null : k;
      };
      const ordered = selEv ? [...evs.filter((e) => e.id === selEv), ...evs.filter((e) => e.id !== selEv)] : evs;
      const spots = new Map<string, { x: number; y: number }>();
      for (const e of ordered) {
        const rec = evEls.current.get(e.id);
        if (!rec) continue;
        const p = map.project([e.lng, e.lat]);
        const lift = list.some((s) => distanceM(s, e) < NEAR_STATION_M) ? LIFT_NEAR_STATION : LIFT;
        const y = p.y - lift;
        spots.set(e.id, { x: p.x, y });
        rec.wrap.style.transform = `translate3d(${p.x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
        let k: number | null = null;
        if (roomForCards) {
          const onScreen = p.x > -cw && p.x < W + cw && y > 0 && y - ch < H;
          if (e.id === selEv) {
            k = onScreen ? 1 : null; // the open one keeps its full size
            if (k) taken.push({ x1: p.x - cw / 2 - 4, x2: p.x + cw / 2 + 4, y1: y - ch - 12, y2: y });
          } else if (onScreen) {
            k = fit(p.x, y, cw, ch, MIN_CARD, 12);
            if (k) taken.push({ x1: p.x - (cw * k) / 2 - 4, x2: p.x + (cw * k) / 2 + 4, y1: y - ch * k - 12 * k, y2: y });
          }
        }
        if (rec.card) {
          rec.card.style.scale = k ? k.toFixed(3) : "0.6";
          rec.card.style.opacity = k ? "1" : "0";
          rec.card.style.visibility = k ? "visible" : "hidden";
        }
        rec.showCard = k !== null;
      }
      // the pins for the events that have no card: first come, first served, and never on top of a preview
      for (const e of ordered) {
        const rec = evEls.current.get(e.id);
        const at = spots.get(e.id);
        if (!rec || !at) continue;
        let dot = !rec.showCard;
        if (dot) {
          const r: Rect = { x1: at.x - 15, x2: at.x + 15, y1: at.y - 30, y2: at.y };
          if (r.x2 < 0 || r.x1 > W || r.y2 < 0 || r.y1 > H || taken.some((o) => overlaps(o, r))) dot = e.id === selEv;
          else taken.push(r);
        }
        if (rec.dot) rec.dot.style.display = dot ? "" : "none";
      }
      // places: round picture previews, smaller than the event cards, shrinking at the edges the same way
      {
        const { places: pls, showPlaces: plOn, selectedPlaceId: selPl } = latest.current;
        const ordered2 = selPl ? [...pls.filter((p) => p.id === selPl), ...pls.filter((p) => p.id !== selPl)] : pls;
        const compactNow = map.getZoom() < 12.5;
        const labelsNow = map.getZoom() >= 13.5;
        const circle = W >= 768 ? 44 : 36;
        const stationRects: Rect[] = list.map((s) => {
          const sp = map.project([s.lng, s.lat]);
          const half = compactNow ? 28 : 100;
          return { x1: sp.x - half, x2: sp.x + half, y1: sp.y - 50, y2: sp.y + 8 };
        });
        for (const pl of ordered2) {
          const rec = plEls.current.get(pl.id);
          if (!rec) continue;
          const p = map.project([pl.lng, pl.lat]);
          const lift = list.some((s) => distanceM(s, pl) < NEAR_STATION_M) ? LIFT_NEAR_STATION : LIFT;
          const y = p.y - lift;
          rec.wrap.style.transform = `translate3d(${p.x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
          const sel = pl.id === selPl;
          const w = circle + 8 + (labelsNow || sel ? Math.min(120, 7 * pl.name.length) + 14 : 0);
          const h = circle + 8;
          let k: number | null = null;
          if (plOn || sel) {
            if (sel) {
              k = 1;
              taken.push({ x1: p.x - w / 2 - 4, x2: p.x + w / 2 + 4, y1: y - h - 8, y2: y });
            } else {
              const onScreen = p.x > -w && p.x < W + w && y > 0 && y - h < H;
              if (onScreen) {
                // station pills are in the way too: treat them as taken, only for this check
                const mark = taken.length;
                taken.push(...stationRects);
                k = fit(p.x, y, w, h, 0.5, 8);
                taken.length = mark;
                if (k) taken.push({ x1: p.x - (w * k) / 2 - 4, x2: p.x + (w * k) / 2 + 4, y1: y - h * k - 8 * k, y2: y });
              }
            }
          }
          if (rec.pin) {
            rec.pin.style.scale = k ? k.toFixed(3) : "0.6";
            rec.pin.style.opacity = k ? "1" : "0";
            rec.pin.style.visibility = k ? "visible" : "hidden";
          }
          // too tight even at the smallest size: a small coloured dot, if there is room for one
          let dot = (plOn || sel) && k === null;
          if (dot) {
            const r: Rect = { x1: p.x - 9, x2: p.x + 9, y1: y - 18, y2: y };
            if (r.x2 < 0 || r.x1 > W || r.y2 < 0 || r.y1 > H || stationRects.some((o) => overlaps(o, r)) || taken.some((o) => overlaps(o, r))) dot = false;
            else taken.push(r);
          }
          if (rec.dot) rec.dot.style.display = dot ? "" : "none";
        }
      }
    }
    const u = userEl.current;
    if (u) {
      if (me) {
        const p = map.project([me.lng, me.lat]);
        u.style.transform = `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0)`;
        const ring = ringEl.current;
        if (ring) {
          const d = Math.max(22, Math.min(600, (2 * me.accuracy) / metersPerPixel(me.lat, map.getZoom())));
          ring.style.width = ring.style.height = `${d}px`;
          ring.style.left = ring.style.top = `${-d / 2}px`;
        }
      } else u.style.transform = HIDDEN;
    }
    // the directions line: projected point by point, thinned out when it is very long
    const line = latest.current.route;
    let d = "";
    if (line && line.length > 1) {
      const stride = Math.max(1, Math.ceil(line.length / 1200));
      for (let i = 0; i < line.length; i += stride) {
        const p = map.project(line[i]);
        d += `${i === 0 ? "M" : "L"}${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
      }
      if ((line.length - 1) % stride !== 0) {
        const p = map.project(line[line.length - 1]);
        d += `L${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
      }
    }
    routeCase.current?.setAttribute("d", d);
    routeLine.current?.setAttribute("d", d);
  }, []);

  // create the map
  useEffect(() => {
    let alive = true;
    let map: MlMap | null = null;
    let loaded = false;
    let stopTheme = () => {};
    const giveUp = setTimeout(() => {
      if (alive && !loaded) setStatus("failed"); // very slow or blocked network: show the list instead
    }, 25_000);
    setStatus("loading");

    (async () => {
      try {
        const [lib, style] = await Promise.all([loadMapLibrary(), themedStyle()]);
        if (!alive || !box.current) return;
        map = new lib.Map({
          container: box.current,
          style,
          center: HARARE,
          zoom: 11,
          maxBounds: MAX_BOUNDS,
          minZoom: 5,
          maxZoom: 18,
          attributionControl: false,
          dragRotate: false,
          pitchWithRotate: false,
          touchPitch: false,
          maxPitch: 0,
          renderWorldCopies: false,
          fadeDuration: 0, // no fading labels: calm
        });
        map.touchZoomRotate.disableRotation();
        mapRef.current = map;
        map.on("move", place);
        map.on("resize", place);
        map.on("zoomend", () => setZoom(map ? map.getZoom() : 12));
        map.on("click", () => {
          onSelectRef.current(null);
          onSelectEventRef.current?.(null);
          onSelectPlaceRef.current?.(null);
        });
        map.on("error", (e) => {
          console.warn("[map]", e?.error?.message ?? e);
          if (alive) setTileProblem(true);
        });
        map.on("data", (e) => {
          if (alive && e?.dataType === "source" && e?.isSourceLoaded) setTileProblem(false);
        });
        map.once("load", () => {
          if (!alive || !map) return;
          loaded = true;
          map.resize();
          fitInitial(map, latest.current);
          if (latest.current.pos) didAutoCenter.current = true; // already framed with them in it
          setStatus("ready");
          place();
        });
        stopTheme = watchTheme(() => {
          themedStyle()
            .then((s) => alive && map && map.setStyle(s))
            .catch(() => {});
        });
      } catch (e) {
        console.warn("[map] could not start", e);
        if (alive) setStatus("failed");
      }
    })();

    return () => {
      alive = false;
      clearTimeout(giveUp);
      stopTheme();
      mapRef.current = null;
      map?.remove();
    };
  }, [attempt, place]);

  // keep pins and the position dot in step with the data
  useEffect(() => {
    place();
  }, [stations, pos, status, zoom, route, events, showCards, selectedEventId, places, showPlaces, selectedPlaceId, cardW, insetTop, insetBottom, insetRight, place]);

  // new directions: zoom out so the whole route (you to the station) is in view
  const fitId = route?.fit;
  useEffect(() => {
    const map = mapRef.current;
    const line = latest.current.route;
    if (!map || status !== "ready" || !line || line.length < 2) return;
    const lngs = line.map((p) => p[0]);
    const lats = line.map((p) => p[1]);
    const h = map.getContainer().clientHeight;
    map.fitBounds(
      [
        [Math.min(...lngs), Math.min(...lats)],
        [Math.max(...lngs), Math.max(...lats)],
      ],
      { padding: { top: Math.min(insetTop + 30, h * 0.35), bottom: Math.min(insetBottom + 30, h * 0.45), left: 50, right: 50 }, maxZoom: 17, duration: 400 }
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitId, status]);

  // the first time a position arrives after the map is up (they just said yes), show them where they are
  useEffect(() => {
    const map = mapRef.current;
    if (!pos || !map || status !== "ready" || didAutoCenter.current) return;
    didAutoCenter.current = true;
    if (wantCenter.current) return; // the locate button is already doing it
    if (!latest.current.stations.some((s) => distanceM(s, pos) < 40_000)) return; // far from every station: leave the view alone
    map.easeTo({ center: [pos.lng, pos.lat], zoom: Math.max(map.getZoom(), 14), padding: { top: insetTop, bottom: insetBottom, left: 0, right: 0 }, duration: 450 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pos, status]);

  // selecting a station brings it into the visible part of the map
  useEffect(() => {
    const map = mapRef.current;
    const sel = stations.find((s) => s.id === selectedId);
    if (!map || status !== "ready" || !sel) return;
    map.easeTo({
      center: [sel.lng, sel.lat],
      zoom: Math.max(map.getZoom(), 14),
      padding: { top: insetTop, bottom: insetBottom, left: 0, right: 0 },
      duration: 350,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId, status]);

  // choosing an event brings it into the visible part of the map too
  useEffect(() => {
    const map = mapRef.current;
    const ev = latest.current.events.find((e) => e.id === selectedEventId);
    if (!map || status !== "ready" || !ev) return;
    map.easeTo({
      center: [ev.lng, ev.lat],
      zoom: Math.max(map.getZoom(), 14.5),
      padding: { top: insetTop + (wide ? 0 : 60), bottom: insetBottom, left: 0, right: 0 },
      duration: 350,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedEventId, status]);

  // choosing a place brings it into view as well
  useEffect(() => {
    const map = mapRef.current;
    const pl = latest.current.places.find((p) => p.id === selectedPlaceId);
    if (!map || status !== "ready" || !pl) return;
    map.easeTo({
      center: [pl.lng, pl.lat],
      zoom: Math.max(map.getZoom(), 14.5),
      padding: { top: insetTop + (wide ? 0 : 60), bottom: insetBottom, left: 0, right: 0 },
      duration: 350,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedPlaceId, status]);

  // after a tap on "locate me", centre on the first position that arrives
  useEffect(() => {
    const map = mapRef.current;
    if (!pos || !wantCenter.current || !map || status !== "ready") return;
    wantCenter.current = false;
    map.easeTo({
      center: [pos.lng, pos.lat],
      zoom: Math.max(map.getZoom(), 15),
      padding: { top: insetTop, bottom: insetBottom, left: 0, right: 0 },
      duration: 350,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pos, status]);

  function onLocate() {
    wantCenter.current = true;
    locate();
    const map = mapRef.current;
    if (pos && map) {
      wantCenter.current = false;
      map.easeTo({ center: [pos.lng, pos.lat], zoom: Math.max(map.getZoom(), 15), padding: { top: insetTop, bottom: insetBottom, left: 0, right: 0 }, duration: 350 });
    }
  }

  const compact = zoom < 12.5;

  if (status === "failed") {
    return (
      <div className="absolute inset-0 overflow-y-auto bg-[var(--map-bg)] px-4" style={{ paddingTop: insetTop + 8, paddingBottom: 120 }}>
        <div className="mx-auto max-w-md space-y-3">
          <div className="rounded-3xl border border-line bg-surface p-4 text-sm">
            <p className="font-bold">The map couldn&apos;t load</p>
            <p className="mt-1 text-muted">Check your connection. You can still pick a station from the list below.</p>
            <button onClick={() => setAttempt((n) => n + 1)} className="mt-3 inline-flex items-center gap-2 rounded-full bg-lime px-4 py-2.5 text-sm font-bold text-ink">
              <RefreshCw size={16} /> Try again
            </button>
          </div>
          <NearbyList stations={stations} selectedId={selectedId} onSelect={(id) => onSelect(id)} />
        </div>
      </div>
    );
  }

  return (
    <div className="absolute inset-0 overflow-hidden bg-[var(--map-bg)]">
      {/* inline style on purpose: MapLibre's stylesheet would otherwise override Tailwind's "absolute" and collapse the map to nothing */}
      <div ref={box} style={{ position: "absolute", inset: 0 }} />

      {status === "loading" && <p className="absolute inset-x-0 top-1/2 text-center text-sm font-semibold text-muted">Loading map…</p>}

      {/* station pins and the "you are here" dot sit on top of the map and follow it */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden" style={{ opacity: status === "ready" ? 1 : 0 }}>
        {/* the directions line: a white edge under a blue line so it shows on any map colour */}
        <svg className="absolute inset-0 h-full w-full" style={{ zIndex: 1 }} aria-hidden="true">
          <path ref={routeCase} fill="none" stroke="#ffffff" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" opacity="0.95" />
          <path ref={routeLine} fill="none" style={{ stroke: "var(--sky)" }} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>

        {pos && (
          <div ref={userEl} className="absolute left-0 top-0" style={{ transform: HIDDEN, zIndex: 4 }}>
            <span ref={ringEl} className="absolute rounded-full border border-sky/50 bg-sky/15" />
            <span className="absolute -left-[7px] -top-[7px] h-3.5 w-3.5 rounded-full border-2 border-white bg-sky" />
            {/* the person's own picture in a bubble just above the dot */}
            <div className="absolute bottom-[10px] left-0 -translate-x-1/2" style={{ width: 42, height: 42 }} aria-hidden="true">
              <div className="relative rounded-full border-[3px] border-white bg-white shadow-card">
                <Avatar id={profile.avatar} size={36} src={profilePhoto(profile)} />
              </div>
              <span className="absolute left-1/2 top-full -mt-[5px] h-2.5 w-2.5 -translate-x-1/2 rotate-45 border-b-[3px] border-r-[3px] border-white bg-white" />
            </div>
          </div>
        )}

        {places.map((p) => {
          const sel = p.id === selectedPlaceId;
          const circle = wide ? 44 : 36;
          const labelOn = zoom >= 13.5;
          return (
            <div
              key={p.id}
              ref={(el) => {
                if (!el) {
                  plEls.current.delete(p.id);
                  return;
                }
                plEls.current.set(p.id, { wrap: el, pin: el.querySelector<HTMLButtonElement>("[data-pl-pin]"), dot: el.querySelector<HTMLButtonElement>("[data-pl-dot]") });
              }}
              className="absolute left-0 top-0"
              style={{ transform: HIDDEN, zIndex: sel ? 6 : 2 }}
            >
              <button
                data-pl-pin
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectPlace?.(p.id);
                }}
                aria-label={`${p.name}. Open place`}
                style={{ visibility: "hidden", opacity: 0, transformOrigin: "50% 100%" }}
                className="pointer-events-auto absolute bottom-0 left-0 flex -translate-x-1/2 flex-col items-center transition-[opacity,visibility] duration-150"
              >
                <span className={cn("flex items-center gap-1.5 rounded-full border-2 bg-surface p-0.5 shadow-card", labelOn || sel ? "pr-2.5" : "", sel ? "border-lime ring-2 ring-lime/40" : "border-white")}>
                  <span className="relative block shrink-0" style={{ width: circle, height: circle }}>
                    <span className="block h-full w-full overflow-hidden rounded-full bg-raised">
                      <PlaceCover place={p} titleOnPlaceholder={false} compact />
                    </span>
                    <span className="absolute -bottom-0.5 -right-0.5 grid h-[18px] w-[18px] place-items-center rounded-full border-2 border-white text-white" style={{ backgroundColor: placeColor(p.category) }}>
                      <PlaceCategoryIcon category={p.category} size={9} />
                    </span>
                  </span>
                  {(labelOn || sel) && <span className="max-w-[7.5rem] truncate text-[11px] font-bold">{p.name}</span>}
                </span>
                <span className={cn("-mt-[3px] h-2 w-2 rotate-45 border-b-2 border-r-2 bg-surface", sel ? "border-lime" : "border-white")} />
              </button>
              <button
                data-pl-dot
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectPlace?.(p.id);
                }}
                aria-label={`${p.name}. Open place`}
                style={{ display: "none" }}
                className="pointer-events-auto absolute bottom-0 left-0 grid h-[18px] w-[18px] -translate-x-1/2 place-items-center rounded-full border-2 border-white text-white shadow-card"
              >
                <span className="block h-full w-full rounded-full" style={{ backgroundColor: placeColor(p.category) }} />
              </button>
            </div>
          );
        })}

        {events.map((e) => {
          const sel = e.id === selectedEventId;
          const b = badge(e, eventsNow);
          return (
            <div
              key={e.id}
              ref={(el) => {
                if (!el) {
                  evEls.current.delete(e.id);
                  return;
                }
                const card = el.querySelector<HTMLButtonElement>("[data-ev-card]");
                const dot = el.querySelector<HTMLButtonElement>("[data-ev-dot]");
                evEls.current.set(e.id, { wrap: el, card, dot });
              }}
              className="absolute left-0 top-0"
              style={{ transform: HIDDEN, zIndex: sel ? 6 : 2 }}
            >
              <button
                data-ev-card
                onClick={() => onSelectEvent?.(e.id)}
                aria-label={`${e.title}, ${whenShort(e, eventsNow)}, ${e.venue}. Open event`}
                style={{ width: cardW, visibility: "hidden", opacity: 0, transformOrigin: "50% 100%" }}
                className="pointer-events-auto absolute bottom-0 left-0 flex -translate-x-1/2 flex-col items-center text-left transition-[opacity,visibility] duration-150"
              >
                <span className={cn("relative block w-full overflow-hidden rounded-2xl border-2 bg-surface shadow-card", sel ? "border-lime ring-2 ring-lime/40" : "border-line")}>
                  <span className="fade-card absolute inset-0 block [--fade-from:30%]"><EventPoster event={e} titleOnPlaceholder={false} /></span>
                  <span className="relative block w-full" style={{ height: wide ? 90 : 64 }}>
                    <span className="absolute left-1.5 top-1.5 rounded-lg bg-bg/90 px-1.5 py-0.5 text-center text-[10px] font-bold leading-tight text-fg">
                      {b.top}
                      {b.bottom && <span className="block text-[9px] text-muted">{b.bottom}</span>}
                    </span>
                    {e.promoted && <span className="absolute right-1.5 top-1.5 rounded bg-black/65 px-1 py-px text-[8px] font-bold uppercase tracking-wide text-white">Promoted</span>}
                  </span>
                  <span className="relative block px-2 pb-1.5">
                    <span className={cn("block font-bold leading-tight", wide ? "line-clamp-2 text-xs" : "truncate text-[11px]")}>{e.title}</span>
                    <span className="mt-0.5 block truncate text-[11px] text-muted">{whenShort(e, eventsNow)}{wide && e.price ? ` · ${e.price}` : ""}</span>
                  </span>
                </span>
                <span className={cn("-mt-[6px] h-3 w-3 rotate-45 border-b-2 border-r-2 bg-surface", sel ? "border-lime" : "border-line")} />
              </button>
              <button
                data-ev-dot
                onClick={() => onSelectEvent?.(e.id)}
                aria-label={`${e.title}, ${whenShort(e, eventsNow)}, ${e.venue}. Open event`}
                className={cn(
                  "pointer-events-auto absolute bottom-0 left-0 grid h-7 w-7 -translate-x-1/2 place-items-center rounded-full border-2 bg-sky text-ink shadow-card",
                  sel ? "scale-125 border-lime ring-2 ring-lime/40" : "border-white"
                )}
              >
                <CategoryIcon category={e.category} size={14} />
              </button>
            </div>
          );
        })}

        {stations.map((s) => {
          const selected = s.id === selectedId;
          const live = s.status === "online";
          return (
            <div
              key={s.id}
              ref={(el) => {
                if (el) pins.current.set(s.id, el);
                else pins.current.delete(s.id);
              }}
              className="absolute left-0 top-0"
              style={{ transform: HIDDEN, zIndex: selected ? 5 : 3 }}
            >
              <button
                data-pin
                onClick={(e) => {
                  e.stopPropagation();
                  onSelect(s.id);
                }}
                className={cn(
                  "pointer-events-auto absolute bottom-0 left-0 flex -translate-x-1/2 flex-col items-center",
                  selected && "scale-110"
                )}
                aria-label={`${s.name}, ${readyCount(s)} of ${s.slots.length} power banks ready`}
              >
                <span
                  className={cn(
                    "flex items-center gap-2 whitespace-nowrap rounded-full border bg-surface py-1 pl-1 text-[13px] font-semibold shadow-card",
                    compact && !selected ? "pr-1" : "pr-3",
                    selected ? "border-lime ring-2 ring-lime/40" : "border-line"
                  )}
                >
                  <span className={cn("rounded-full px-2.5 py-1 text-xs font-bold", chipClass(s))}>
                    {live ? `${readyCount(s)}/${s.slots.length}` : "Off"}
                  </span>
                  {(!compact || selected) && <span className="max-w-[9.5rem] truncate">{s.name}</span>}
                </span>
                <span className="relative mt-1.5 h-3 w-3">
                  <span className={cn("absolute inset-0 rounded-full border-2 border-bg", live ? "bg-lime" : "bg-muted")} />
                </span>
                {live && !compact && (
                  <span className="absolute top-full mt-1 rounded-full bg-bg/80 px-1.5 py-0.5 text-[10px] font-semibold text-muted">
                    {avgCharge(s)}%
                  </span>
                )}
              </button>
            </div>
          );
        })}
      </div>

      {/* map credits (required by the data licence) */}
      <p className="absolute left-4 top-[var(--credit-top)] z-10 rounded-full bg-bg/80 px-2.5 py-1 text-[10px] text-muted md:bottom-[5.25rem] md:left-auto md:right-[var(--edge)] md:top-auto" style={{ ["--credit-top" as string]: `${insetTop}px` }}>
        <span className="hidden sm:inline">
          <a href="https://openfreemap.org" target="_blank" rel="noopener noreferrer" className="underline">OpenFreeMap</a>{" "}
          © <a href="https://openmaptiles.org" target="_blank" rel="noopener noreferrer" className="underline">OpenMapTiles</a> · Data{" "}
        </span>
        ©{" "}
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer" className="underline">OpenStreetMap</a>
      </p>

      {/* zoom and locate */}
      {tileProblem && (
        <p className="absolute left-1/2 z-10 -translate-x-1/2 rounded-full border border-line bg-surface map-glass px-3 py-1.5 text-xs font-semibold text-muted shadow-card" style={{ top: insetTop + 36 }} role="status">
          Some of the map is slow to load. Check your connection.
        </p>
      )}

      <div className="map-controls absolute right-4 z-10 flex flex-col items-end gap-2 md:right-[var(--edge)]" style={{ bottom: insetBottom }}>
        {locMessage && (locState === "denied" || locState === "unavailable") && (
          <p className="max-w-[16rem] rounded-2xl border border-line bg-surface map-glass p-3 text-xs text-muted shadow-card" role="status">{locMessage}</p>
        )}
        <div className="flex flex-wrap justify-end gap-2">
        {events.length > 0 && onToggleCards && (
          <button
            role="switch"
            aria-checked={showCards}
            onClick={() => onToggleCards(!showCards)}
            title={showCards ? "Hide event posters for a clean map" : "Show event posters on the map"}
            className={cn("flex items-center gap-2 rounded-full border bg-surface map-glass py-2 pl-3 pr-2 text-xs font-bold shadow-card hover:border-lime", showCards ? "border-lime" : "border-line")}
          >
            <ImageIcon size={16} className={showCards ? "text-lime" : "text-muted"} />
            <span>{wide ? "Event posters" : "Posters"}</span>
            <span className={cn("relative h-5 w-9 shrink-0 rounded-full border-2 transition-colors", showCards ? "border-lime bg-lime" : "border-line bg-raised")} aria-hidden="true">
              <span className={cn("absolute left-0 top-px h-3 w-3 rounded-full transition-transform", showCards ? "translate-x-[1.125rem] bg-ink" : "translate-x-px bg-muted")} />
            </span>
          </button>
        )}
        {places.length > 0 && onTogglePlaces && (
          <button
            role="switch"
            aria-checked={showPlaces}
            onClick={() => onTogglePlaces(!showPlaces)}
            title={showPlaces ? "Hide places for a clean map" : "Show places on the map"}
            className={cn("flex items-center gap-2 rounded-full border bg-surface map-glass py-2 pl-3 pr-2 text-xs font-bold shadow-card hover:border-lime", showPlaces ? "border-lime" : "border-line")}
          >
            <MapPinned size={16} className={showPlaces ? "text-lime" : "text-muted"} />
            <span>Places</span>
            <span className={cn("relative h-5 w-9 shrink-0 rounded-full border-2 transition-colors", showPlaces ? "border-lime bg-lime" : "border-line bg-raised")} aria-hidden="true">
              <span className={cn("absolute left-0 top-px h-3 w-3 rounded-full transition-transform", showPlaces ? "translate-x-[1.125rem] bg-ink" : "translate-x-px bg-muted")} />
            </span>
          </button>
        )}
        </div>
        <div className="hidden flex-col overflow-hidden rounded-2xl border border-line bg-surface map-glass shadow-card md:flex">
          <button aria-label="Zoom in" onClick={() => mapRef.current?.zoomIn({ duration: 200 })} className="grid h-11 w-11 place-items-center border-b border-line hover:bg-raised">
            <Plus size={20} />
          </button>
          <button aria-label="Zoom out" onClick={() => mapRef.current?.zoomOut({ duration: 200 })} className="grid h-11 w-11 place-items-center hover:bg-raised">
            <Minus size={20} />
          </button>
        </div>
        <button
          aria-label="Show my location"
          onClick={onLocate}
          className={cn("grid h-12 w-12 place-items-center rounded-full border shadow-card", locState === "on" ? "border-lime bg-lime text-ink" : "border-line bg-surface map-glass")}
        >
          <LocateFixed size={22} />
        </button>
      </div>
    </div>
  );
}

/** First view: all stations in frame (and the customer too, if they are within about 40 km of one). */
function fitInitial(map: MlMap, v: { stations: Station[]; pos: { lat: number; lng: number } | null; insetTop: number; insetBottom: number }) {
  const h = map.getContainer().clientHeight;
  const padTop = Math.min(v.insetTop + 30, h * 0.4);
  const padBottom = Math.min(v.insetBottom + 30, h * 0.4);
  const pts: { lat: number; lng: number }[] = v.stations.map((s) => ({ lat: s.lat, lng: s.lng }));
  if (v.pos && pts.some((p) => distanceM(p, v.pos!) < 40_000)) pts.push(v.pos);
  if (!pts.length) {
    map.jumpTo({ center: HARARE, zoom: 11 });
    return;
  }
  const lats = pts.map((p) => p.lat);
  const lngs = pts.map((p) => p.lng);
  const bounds: [[number, number], [number, number]] = [
    [Math.min(...lngs), Math.min(...lats)],
    [Math.max(...lngs), Math.max(...lats)],
  ];
  map.fitBounds(bounds, { padding: { top: padTop, bottom: padBottom, left: 40, right: 40 }, maxZoom: 15, duration: 0 });
}
