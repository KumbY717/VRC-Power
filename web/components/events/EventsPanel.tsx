"use client";

import { useEffect, useState } from "react";
import { CalendarDays, ChevronDown } from "lucide-react";
import EventsList from "./EventsList";
import { cn } from "@/lib/cn";
import { useEvents } from "@/lib/events";
import { useMedia } from "@/lib/useMedia";

const KEY = "vrc-events-panel-v1";

/**
 * The "Upcoming events" card above the station list. Shows the next two events; "Show all" opens the rest, and the
 * header folds the whole card away (the choice is remembered).
 */
export default function EventsPanel({ selectedId, onOpen, onSeeAll }: { selectedId: string | null; onOpen: (id: string) => void; onSeeAll?: () => void }) {
  const { events, now } = useEvents();
  const preview = useMedia("(min-height: 860px)") ? 2 : 1; // short screens: one event, the rest behind "Show all"
  const [open, setOpen] = useState(true);
  const [all, setAll] = useState(false);

  useEffect(() => {
    try {
      if (localStorage.getItem(KEY) === "closed") setOpen(false);
    } catch {
      /* ignore */
    }
  }, []);

  function toggle() {
    setOpen((v) => {
      try {
        localStorage.setItem(KEY, v ? "closed" : "open");
      } catch {
        /* ignore */
      }
      return !v;
    });
  }

  const shown = all ? events : events.slice(0, preview);
  const live = events.filter((e) => now >= e.startsAt).length;
  return (
    <section className="max-h-[calc((100dvh-26rem)*0.8)] min-h-[8rem] shrink-0 overflow-y-auto rounded-3xl border border-line bg-surface map-glass p-4 shadow-card" aria-label="Upcoming events">
      <button onClick={toggle} aria-expanded={open} className="flex w-full items-center justify-between gap-2 text-left">
        <span className="font-heading text-lg font-bold leading-tight">
          Upcoming events
          <span className="block text-xs font-medium text-muted">
            {events.length === 0 ? "Nothing planned yet" : live > 0 ? `${events.length} · ${live} on now` : `${events.length} coming up`}
          </span>
        </span>
        <span className="flex items-center gap-2">
          <CalendarDays size={18} className="text-lime" />
          <ChevronDown size={18} className={cn("text-muted transition-transform", open && "rotate-180")} />
        </span>
      </button>
      {open && (
        <div className="mt-3">
          <div>
            <EventsList events={shown} now={now} selectedId={selectedId} onOpen={onOpen} />
          </div>
          <div className="mt-2 flex gap-2">
            {events.length > preview && (
              <button onClick={() => setAll((v) => !v)} className="flex-1 rounded-full border border-line py-2 text-xs font-bold text-muted hover:border-lime hover:text-fg">
                {all ? "Show fewer" : `Show all ${events.length}`}
              </button>
            )}
            {onSeeAll && (
              <button onClick={onSeeAll} className="flex-1 rounded-full bg-lime/15 py-2 text-xs font-bold text-lime hover:bg-lime/25">
                Open Events tab
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
