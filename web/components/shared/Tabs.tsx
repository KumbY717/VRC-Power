"use client";

import { useGlide } from "./Motion";
import { cn } from "@/lib/cn";

/** Underlined tab strip (scrolls sideways on a small screen). Pair each tab with a panel that has role="tabpanel". */
export default function Tabs<T extends string>({
  tabs,
  value,
  onChange,
  label,
  idPrefix = "tab",
}: {
  tabs: { id: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
  idPrefix?: string;
}) {
  const { wrap, box, armed } = useGlide<HTMLDivElement>('[aria-selected="true"]', `${value}|${tabs.length}`);
  function onKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    const dir = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!dir && e.key !== "Home" && e.key !== "End") return;
    e.preventDefault();
    const i = tabs.findIndex((t) => t.id === value);
    const next = e.key === "Home" ? 0 : e.key === "End" ? tabs.length - 1 : (i + dir + tabs.length) % tabs.length;
    onChange(tabs[next].id);
    e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus();
  }

  return (
    <div role="tablist" aria-label={label} onKeyDown={onKeyDown} ref={wrap} className="relative -mx-1 flex gap-1 overflow-x-auto border-b border-line px-1">
      <span aria-hidden="true" className={cn("pointer-events-none absolute bottom-0 left-0 h-0.5 rounded-full bg-lime", armed && "slide-glide")} style={box ? { transform: `translateX(${box.x + 12}px)`, width: Math.max(0, box.w - 24), opacity: 1 } : { opacity: 0 }} />
      {tabs.map((t) => {
        const active = t.id === value;
        return (
          <button
            key={t.id}
            role="tab"
            id={`${idPrefix}-${t.id}`}
            aria-selected={active}
            aria-controls={`${idPrefix}-panel`}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(t.id)}
            className={cn(
              "relative shrink-0 whitespace-nowrap px-4 py-3 text-sm font-bold transition-colors",
              active ? "text-lime" : "text-muted hover:text-fg"
            )}
          >
            {t.label}
          </button>
        );
      })}
    </div>
  );
}
