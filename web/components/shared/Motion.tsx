"use client";

import { memo, startTransition, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";

export type TabItem<T extends string> = { id: T; label: React.ReactNode; icon?: React.ReactNode; disabled?: boolean; title?: string };

export type GlideBox = { x: number; y: number; w: number; h: number };

/**
 * Finds the element inside `wrap` that matches `selector` (the picked one) and says where it is, so ONE highlight can
 * glide to it. Re-measures after every render, when anything resizes and when fonts arrive. `armed` turns on once the
 * first position is in place, so the highlight doesn't fly in from the corner on load.
 */
export function useGlide<T extends HTMLElement>(selector: string, watch: unknown = null) {
  const wrap = useRef<T>(null);
  const [box, setBox] = useState<GlideBox | null>(null);
  const [armed, setArmed] = useState(false);

  const measure = useCallback(() => {
    const el = wrap.current?.querySelector<HTMLElement>(selector);
    if (!el) return setBox(null);
    // a screen that is not showing has no size: wait until it does, so the highlight never flies in from nothing
    if (el.offsetWidth === 0 && el.offsetHeight === 0) return;
    const next = { x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight };
    setBox((b) => (b && b.x === next.x && b.y === next.y && b.w === next.w && b.h === next.h ? b : next));
  }, [selector]);

  useLayoutEffect(measure, [measure, watch]);
  useEffect(() => {
    const root = wrap.current;
    if (!root) return;
    const ro = new ResizeObserver(measure);
    ro.observe(root);
    root.querySelectorAll("button, a").forEach((b) => ro.observe(b));
    void document.fonts?.ready.then(measure);
    return () => ro.disconnect();
  }, [measure, watch]);
  // turn the glide on only once the first real position is in place
  const placed = box !== null;
  useEffect(() => {
    if (!placed || armed) return;
    const raf = requestAnimationFrame(() => setArmed(true));
    return () => cancelAnimationFrame(raf);
  }, [placed, armed]);

  const style: React.CSSProperties = box ? { transform: `translate(${box.x}px, ${box.y}px)`, width: box.w, height: box.h, opacity: 1 } : { opacity: 0 };
  return { wrap, box, style, armed };
}

/** Plays an exit animation before really closing: `close()` starts it, `onDone` runs when it has played. */
export function useClosing(onDone: () => void, ms = 240) {
  const [closing, setClosing] = useState(false);
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  });
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);
  const close = useCallback(() => {
    if (timer.current) return;
    setClosing(true);
    const reduce = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    timer.current = setTimeout(() => done.current(), reduce ? 0 : ms);
  }, [ms]);
  return { closing, close };
}

/**
 * A row of choices with ONE highlight that glides to whichever is picked (it follows wrapping rows and scrolling too).
 * - "pill": a rounded track with the highlight inside (List | Calendar)
 * - "chips": separate outlined chips; the highlight is the filled one that slides along (filters)
 * - "ghost": plain text with a soft highlight (small sort switches)
 */
export function SlidingTabs<T extends string>({
  items,
  value,
  onChange,
  variant = "chips",
  size = "md",
  label,
  className,
}: {
  items: TabItem<T>[];
  value: T;
  onChange: (id: T) => void;
  variant?: "pill" | "chips" | "ghost";
  size?: "sm" | "md";
  label: string;
  className?: string;
}) {
  const { wrap, style, armed } = useGlide<HTMLDivElement>('[data-on="true"]', `${value}|${items.length}`);

  const pad = size === "sm" ? "px-3.5 py-1.5 text-xs" : variant === "ghost" ? "px-3 py-1 text-sm" : "px-4 text-sm " + (variant === "pill" ? "py-1.5" : "py-2");
  return (
    <div
      ref={wrap}
      role="group"
      aria-label={label}
      className={cn("relative", variant === "pill" ? "inline-flex rounded-full border-2 border-line p-0.5" : "flex gap-2", variant === "chips" && "w-max min-w-full", className)}
    >
      <span
        aria-hidden="true"
        className={cn("pointer-events-none absolute left-0 top-0 rounded-full", variant === "ghost" ? "bg-raised" : "bg-lime", armed && "slide-glide")}
        style={style}
      />
      {items.map((it) => {
        const on = it.id === value;
        return (
          <button
            key={it.id}
            type="button"
            data-on={on}
            disabled={it.disabled}
            title={it.title}
            onClick={() => onChange(it.id)}
            aria-pressed={on}
            className={cn(
              "relative z-10 inline-flex shrink-0 items-center gap-1.5 rounded-full font-bold transition-colors duration-300 disabled:opacity-40",
              pad,
              variant === "chips" && cn("border-2", on ? "border-lime text-ink" : "border-line hover:border-lime"),
              variant === "pill" && (on ? "text-ink" : "text-muted hover:text-fg"),
              variant === "ghost" && (on ? "text-fg" : "text-muted")
            )}
          >
            {it.icon}
            {it.label}
          </button>
        );
      })}
    </div>
  );
}

/**
 * Two views that glide past each other instead of blinking: the new one slides in from the side it belongs to while
 * the old one drifts off and fades. Only the visible one (and, for half a second, the leaving one) is on the page.
 */
export function SlideSwap({ index, children, className, fill = false }: { index: number; children: React.ReactNode[]; className?: string; /** fill a parent of fixed height (each view scrolls on its own) */ fill?: boolean }) {
  const [st, setSt] = useState<{ cur: number; prev: number | null; dir: 1 | -1 }>({ cur: index, prev: null, dir: 1 });
  if (index !== st.cur) setSt({ cur: index, prev: st.cur, dir: index > st.cur ? 1 : -1 });
  useEffect(() => {
    if (st.prev === null) return;
    const t = setTimeout(() => setSt((s) => (s.prev === null ? s : { ...s, prev: null })), 500);
    return () => clearTimeout(t);
  }, [st.cur, st.prev]);

  const moving = st.prev !== null;
  const order = moving ? [st.prev as number, st.cur] : [st.cur];
  return (
    <div className={cn("relative", fill && "h-full", moving && (fill ? "overflow-hidden" : "overflow-x-clip"), className)}>
      {order.map((i) => {
        const leaving = moving && i === st.prev;
        const entering = moving && i === st.cur;
        return (
          <div
            key={i}
            aria-hidden={leaving || undefined}
            inert={leaving || undefined}
            className={cn(fill && "h-full", leaving && (fill ? "pointer-events-none absolute inset-0" : "pointer-events-none absolute inset-x-0 top-0"), leaving && (st.dir > 0 ? "pane-out-l" : "pane-out-r"), entering && (st.dir > 0 ? "pane-in-r" : "pane-in-l"))}
          >
            {children[i]}
          </div>
        );
      })}
    </div>
  );
}

/** Keeps a screen exactly as it was while it is out of sight: the parent re-rendering does not re-render it. */
const Hold = memo(function Hold({ children }: { children: React.ReactNode; frozen: boolean }) {
  return <>{children}</>;
}, (_prev, next) => next.frozen);

/**
 * The app's main tabs as screens that slide past each other: the one you leave drifts off to its side and fades while the
 * new one arrives from its own side. Every screen stays mounted once visited (so each keeps its scroll and open page), but
 * a screen that is out of sight is taken out of layout and paint altogether (display: none) and is not re-rendered when its
 * parent is. The one on show has no transform at all, so pop-ups inside it still stick to the real screen.
 */
export function TabPanels<T extends string>({
  order,
  tab,
  panels,
  warm,
  keepSize,
}: {
  order: readonly T[];
  tab: T;
  panels: Partial<Record<T, React.ReactNode>>;
  /** screens to build quietly in the background a moment after start (while the phone is idle), so their first visit is instant */
  warm?: readonly T[];
  /** screens that must keep their size while out of sight (the map): they are parked off-screen, not taken out of layout */
  keepSize?: readonly T[];
}) {
  const [st, setSt] = useState<{ cur: T; prev: T | null; dir: 1 | -1; seen: Set<T> }>({ cur: tab, prev: null, dir: 1, seen: new Set([tab]) });
  if (tab !== st.cur) setSt({ cur: tab, prev: st.cur, dir: order.indexOf(tab) > order.indexOf(st.cur) ? 1 : -1, seen: new Set(st.seen).add(tab) });
  useEffect(() => {
    if (st.prev === null) return;
    const t = setTimeout(() => setSt((x) => (x.prev === null ? x : { ...x, prev: null })), 480);
    return () => clearTimeout(t);
  }, [st.cur, st.prev]);

  // build the warm screens one at a time, each in its own idle moment, as an interruptible (low priority) render
  const [warmed, setWarmed] = useState<ReadonlySet<T>>(() => new Set());
  useEffect(() => {
    if (!warm || warm.length === 0) return;
    let cancelled = false;
    let handle = 0;
    let i = 0;
    const idle = (fn: () => void) => (typeof window.requestIdleCallback === "function" ? window.requestIdleCallback(fn, { timeout: 4000 }) : window.setTimeout(fn, 400));
    const next = () => {
      if (cancelled || i >= warm.length) return;
      const id = warm[i++];
      startTransition(() => setWarmed((w) => new Set(w).add(id)));
      handle = idle(next);
    };
    const start = window.setTimeout(() => (handle = idle(next)), 1800); // after the first screen has settled
    return () => {
      cancelled = true;
      window.clearTimeout(start);
      if (typeof window.cancelIdleCallback === "function") window.cancelIdleCallback(handle);
      else window.clearTimeout(handle);
    };
  }, [warm]);

  const moving = st.prev !== null;
  return (
    <>
      {order.map((id) => {
        const node = panels[id];
        if (node === undefined || !(st.seen.has(id) || warmed.has(id))) return null;
        const on = id === st.cur;
        const leaving = moving && id === st.prev;
        const visible = on || leaving;
        return (
          <div
            key={id}
            aria-hidden={!on}
            inert={!on}
            data-parked={visible ? undefined : ""}
            className={cn("absolute inset-0", !visible && (keepSize?.includes(id) ? "park-away" : "hidden"), leaving && "pointer-events-none", leaving && (st.dir > 0 ? "pane-out-l" : "pane-out-r"), on && moving && (st.dir > 0 ? "pane-in-r" : "pane-in-l"))}
          >
            <Hold frozen={!visible}>{node}</Hold>
          </div>
        );
      })}
    </>
  );
}
