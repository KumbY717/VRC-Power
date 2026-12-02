"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { cn } from "@/lib/cn";

export type ExploreView = "events" | "places";

const EASE = "cubic-bezier(0.22, 1, 0.36, 1)";
const GAP = "0.75rem";

const DetailCtx = createContext<(v: ExploreView, open: boolean) => void>(() => {});
/** A screen inside Explore says whether one of its detail pages is open, so the tiles can step out of the way. */
export function useExploreDetail(view: ExploreView, open: boolean) {
  const set = useContext(DetailCtx);
  useEffect(() => {
    set(view, open);
  }, [set, view, open]);
}

/** Faint drawing for the Events tile: a calendar page with a few sparkles. */
function EventsArt() {
  return (
    <svg viewBox="0 0 160 160" fill="none" stroke="currentColor" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="h-full w-full">
      <rect x="20" y="36" width="104" height="94" rx="16" />
      <path d="M20 66h104M48 22v24M96 22v24" />
      <circle cx="48" cy="90" r="4" fill="currentColor" />
      <circle cx="72" cy="90" r="4" fill="currentColor" />
      <circle cx="96" cy="90" r="4" fill="currentColor" />
      <circle cx="48" cy="110" r="4" fill="currentColor" />
      <circle cx="72" cy="110" r="9" fill="currentColor" fillOpacity="0.45" />
      <path d="M136 28l4 11 11 4-11 4-4 11-4-11-11-4 11-4zM146 84l2.5 6.5 6.5 2.5-6.5 2.5-2.5 6.5-2.5-6.5-6.5-2.5 6.5-2.5z" fill="currentColor" fillOpacity="0.5" strokeWidth="3" />
    </svg>
  );
}

/** Faint drawing for the Places tile: a map pin over contour rings, with a dotted route. */
function PlacesArt() {
  return (
    <svg viewBox="0 0 160 160" fill="none" stroke="currentColor" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="h-full w-full">
      <ellipse cx="82" cy="132" rx="58" ry="15" />
      <ellipse cx="82" cy="132" rx="34" ry="8" />
      <path d="M82 26c-23 0-39 16-39 38 0 28 39 64 39 64s39-36 39-64c0-22-16-38-39-38z" />
      <circle cx="82" cy="64" r="15" fill="currentColor" fillOpacity="0.45" />
      <path d="M8 120c18-16 30 6 46-8" strokeDasharray="2 12" />
      <path d="M128 40c10-10 22-6 28 4" strokeDasharray="2 12" />
    </svg>
  );
}

const TILES: { id: ExploreView; title: string; sub: string; Art: () => React.ReactElement; rot: string }[] = [
  { id: "events", title: "Events", sub: "What's on around you", Art: EventsArt, rot: "-8deg" },
  { id: "places", title: "Places", sub: "Spots worth the trip", Art: PlacesArt, rot: "7deg" },
];

/**
 * The Explore tab: two big tiles on top (Events, Places), and the two screens underneath that slide past each other
 * when you switch. The tiles shrink to a slim bar once you scroll, and step away while a page is open. Both screens
 * stay mounted, so each keeps its scroll position.
 */
export default function ExploreScreen({ view, onView, events, places }: { view: ExploreView; onView: (v: ExploreView) => void; events: React.ReactNode; places: React.ReactNode }) {
  const [detail, setDetail] = useState<Record<ExploreView, boolean>>({ events: false, places: false });
  const [scrolled, setScrolled] = useState<Record<ExploreView, boolean>>({ events: false, places: false });
  const setOpen = useCallback((v: ExploreView, open: boolean) => setDetail((d) => (d[v] === open ? d : { ...d, [v]: open })), []);

  const hidden = detail[view];
  const compact = scrolled[view];
  const safe = "max(0.75rem, env(safe-area-inset-top))";

  function onScroll(e: React.UIEvent<HTMLDivElement>) {
    const t = e.target as HTMLElement;
    const v = t.dataset?.exploreScroll as ExploreView | undefined;
    if (!v) return;
    const s = t.scrollTop > 28;
    setScrolled((p) => (p[v] === s ? p : { ...p, [v]: s }));
  }

  function pick(v: ExploreView) {
    if (v === view) document.querySelector<HTMLElement>(`[data-explore-scroll="${v}"]`)?.scrollTo({ top: 0, behavior: "smooth" });
    else onView(v);
  }

  const panel = (v: ExploreView, node: React.ReactNode) => {
    const on = view === v;
    return (
      <div
        key={v}
        role="tabpanel"
        aria-label={v === "events" ? "Events" : "Places"}
        aria-hidden={!on}
        inert={!on}
        className="absolute inset-0"
        style={
          {
            "--explore-top": detail[v] ? safe : `calc(${safe} + var(--tile-h) + 1rem)`,
            // the one on show has NO transform (a transform would trap its pop-ups inside it)
            transform: on ? "none" : `translateX(${v === "events" ? "-22%" : "22%"})`,
            opacity: on ? 1 : 0,
            visibility: on ? "visible" : "hidden",
            pointerEvents: on ? undefined : "none",
            transition: on
              ? `transform 520ms ${EASE}, opacity 380ms ease 60ms, visibility 0s`
              : `transform 520ms ${EASE}, opacity 260ms ease, visibility 0s linear 520ms`,
          } as React.CSSProperties
        }
      >
        {node}
      </div>
    );
  };

  return (
    <DetailCtx.Provider value={setOpen}>
      <div className="absolute inset-0 overflow-hidden [--tile-h:5.25rem] sm:[--tile-h:6.5rem]" onScrollCapture={onScroll}>
        {panel("events", events)}
        {panel("places", places)}

        <div
          className="pointer-events-none absolute inset-x-0 top-0 z-20 px-4"
          style={{
            paddingTop: safe,
            transform: hidden ? "translateY(-130%)" : "none",
            opacity: hidden ? 0 : 1,
            visibility: hidden ? "hidden" : "visible",
            transition: hidden ? `transform 420ms ${EASE}, opacity 240ms ease, visibility 0s linear 420ms` : `transform 520ms ${EASE}, opacity 320ms ease 80ms, visibility 0s`,
          }}
        >
          {/* a soft veil so scrolling content slides under the slim bar instead of crashing into it */}
          <div className="absolute inset-x-0 top-0 -z-10 bg-gradient-to-b from-bg from-50% via-bg/85 to-transparent" style={{ height: `calc(${safe} + 4.25rem)`, opacity: compact ? 1 : 0, transition: "opacity 300ms ease" }} aria-hidden="true" />
          <div className="mx-auto max-w-6xl">
            <div role="tablist" aria-label="Explore" className="pointer-events-auto relative" style={{ height: compact ? "2.9rem" : "var(--tile-h)", transition: `height 460ms ${EASE}` }}>
              {/* 1. the tiles' own cards */}
              <div className="absolute inset-0 grid grid-cols-2" style={{ gap: GAP }} aria-hidden="true">
                {TILES.map((t) => <div key={t.id} className="rounded-3xl border-2 border-line bg-surface shadow-card" />)}
              </div>
              {/* 2. the one highlight that slides from tile to tile */}
              <span
                aria-hidden="true"
                className="absolute inset-y-0 left-0 rounded-3xl bg-lime shadow-card"
                style={{ width: `calc((100% - ${GAP}) / 2)`, transform: view === "places" ? `translateX(calc(100% + ${GAP}))` : "none", transition: `transform 560ms ${EASE}` }}
              />
              {/* 3. the words and pictures */}
              <div className="relative grid h-full grid-cols-2" style={{ gap: GAP }}>
                {TILES.map((t) => {
                  const on = view === t.id;
                  return (
                    <button
                      key={t.id}
                      role="tab"
                      aria-selected={on}
                      onClick={() => pick(t.id)}
                      style={{ transform: "none" }}
                      className={cn("relative flex h-full items-center overflow-hidden rounded-3xl px-4 text-left transition-colors duration-500 sm:px-6", on ? "text-ink" : "text-fg")}
                    >
                      <span className="pointer-events-none absolute inset-y-0 -right-3 flex items-center" aria-hidden="true">
                        <span
                          className="block aspect-square h-[165%] shrink-0"
                          style={{
                            opacity: compact ? 0 : on ? 0.26 : 0.13,
                            transform: `translateX(${on ? "0" : "12%"}) scale(${on ? 1 : 0.86})`,
                            transition: `transform 700ms ${EASE}, opacity 500ms ease`,
                          }}
                        >
                          <span className={cn("block h-full w-full", on && "tile-float")} style={{ ["--r" as string]: t.rot, transform: `rotate(${t.rot})` }}><t.Art /></span>
                        </span>
                      </span>
                      <span className="relative min-w-0">
                        <span className="block font-heading font-bold leading-none" style={{ fontSize: compact ? "1.2rem" : "clamp(1.8rem, 6.4vw, 2.75rem)", transition: `font-size 460ms ${EASE}` }}>{t.title}</span>
                        <span
                          className="block truncate text-xs font-semibold sm:text-sm"
                          style={{ maxHeight: compact ? 0 : "1.6rem", marginTop: compact ? 0 : "0.4rem", opacity: compact ? 0 : on ? 0.8 : 0.6, transition: `max-height 460ms ${EASE}, margin 460ms ${EASE}, opacity 300ms ease` }}
                        >
                          {t.sub}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </DetailCtx.Provider>
  );
}
