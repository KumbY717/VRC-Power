"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";

export type TabItem<T extends string> = { id: T; label: React.ReactNode; icon?: React.ReactNode; disabled?: boolean; title?: string };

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
  const wrap = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const [armed, setArmed] = useState(false);

  const measure = useCallback(() => {
    const el = wrap.current?.querySelector<HTMLElement>('[data-on="true"]');
    if (!el) return setBox(null);
    const next = { x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight };
    setBox((b) => (b && b.x === next.x && b.y === next.y && b.w === next.w && b.h === next.h ? b : next));
  }, []);

  useLayoutEffect(measure);
  useEffect(() => {
    const root = wrap.current;
    if (!root) return;
    const ro = new ResizeObserver(measure);
    ro.observe(root);
    root.querySelectorAll("button").forEach((b) => ro.observe(b));
    void document.fonts?.ready.then(measure);
    // switch the glide on only after the first position is in place, so it doesn't fly in on load
    const raf = requestAnimationFrame(() => setArmed(true));
    return () => {
      ro.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [measure, items.length]);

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
        style={box ? { transform: `translate(${box.x}px, ${box.y}px)`, width: box.w, height: box.h, opacity: 1 } : { opacity: 0 }}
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
export function SlideSwap({ index, children, className }: { index: number; children: React.ReactNode[]; className?: string }) {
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
    <div className={cn("relative", moving && "overflow-x-clip", className)}>
      {order.map((i) => {
        const leaving = moving && i === st.prev;
        const entering = moving && i === st.cur;
        return (
          <div
            key={i}
            aria-hidden={leaving || undefined}
            inert={leaving || undefined}
            className={cn(leaving && "pointer-events-none absolute inset-x-0 top-0", leaving && (st.dir > 0 ? "pane-out-l" : "pane-out-r"), entering && (st.dir > 0 ? "pane-in-r" : "pane-in-l"))}
          >
            {children[i]}
          </div>
        );
      })}
    </div>
  );
}
