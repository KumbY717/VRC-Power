"use client";

import { MapPin } from "lucide-react";
import EventPoster from "./EventPoster";
import type { EventDto } from "@/lib/appTypes";
import { cn } from "@/lib/cn";
import { categoryLabel, phase, whenShort } from "@/lib/eventInfo";
import { formatDistance } from "@/lib/geo";

/** One event in a list: a small poster, the name, when it is, where, and how far. Tap to open the details. */
export default function EventRow({
  event,
  now,
  distanceM,
  selected,
  onClick,
}: {
  event: EventDto;
  now: number;
  distanceM: number | null;
  selected?: boolean;
  onClick: () => void;
}) {
  const live = phase(event, now) === "live";
  return (
    <button
      onClick={onClick}
      aria-label={`${event.title}, ${whenShort(event, now)}, ${event.venue}. Open details`}
      className={cn(
        "flex w-full items-center gap-3 rounded-2xl border-2 p-2 text-left transition-colors hover:border-lime",
        selected ? "border-lime bg-lime/10" : "border-transparent bg-raised/60"
      )}
    >
      <span className="block h-[3.75rem] w-12 shrink-0 overflow-hidden rounded-xl border border-line">
        <EventPoster event={event} titleOnPlaceholder={false} />
      </span>
      <span className="min-w-0 flex-1 leading-tight">
        <span className="flex items-center gap-1.5">
          <span className="truncate text-sm font-bold">{event.title}</span>
          {event.promoted && <span className="shrink-0 rounded bg-warn/20 px-1 text-[9px] font-bold uppercase tracking-wide text-warn">Promoted</span>}
        </span>
        <span className="mt-0.5 flex items-center gap-1.5 text-xs">
          {live ? (
            <span className="inline-flex items-center gap-1 font-bold text-lime">
              <span className="h-1.5 w-1.5 rounded-full bg-lime" /> On now
            </span>
          ) : (
            <span className="font-bold text-fg">{whenShort(event, now)}</span>
          )}
          <span className="text-muted">· {event.price || categoryLabel(event.category)}</span>
        </span>
        <span className="mt-0.5 flex items-center gap-1 text-xs text-muted">
          <MapPin size={11} className="shrink-0" />
          <span className="truncate">{event.venue}</span>
          {distanceM !== null && <span className="shrink-0">· {formatDistance(distanceM)}</span>}
        </span>
      </span>
    </button>
  );
}
