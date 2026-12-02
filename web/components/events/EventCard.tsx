"use client";

import { Check, MapPin, Star, Users } from "lucide-react";
import EventPoster, { CategoryIcon } from "./EventPoster";
import { FriendsLine } from "@/components/people/Person";
import type { EventDto } from "@/lib/appTypes";
import { categoryLabel, phase, whenShort } from "@/lib/eventInfo";
import { formatDistance } from "@/lib/geo";
import { cn } from "@/lib/cn";

/** One event as a big card in the Events tab. */
export default function EventCard({ event, now, distanceM, onClick }: { event: EventDto; now: number; distanceM: number | null; onClick: () => void }) {
  const ph = phase(event, now);
  return (
    <button
      onClick={onClick}
      aria-label={`${event.title}, ${whenShort(event, now)}, ${event.venue}. Open`}
      className="group relative flex w-full flex-col overflow-hidden rounded-3xl border border-line bg-surface text-left shadow-card transition-colors hover:border-lime"
    >
      <span className={cn("fade-card absolute inset-0 block bg-raised [--fade-from:42%]", ph === "ended" && "opacity-80")}><EventPoster event={event} /></span>
      <span className="relative block aspect-[16/10] w-full">
        <span className="absolute left-3 top-3 flex flex-wrap gap-1.5 text-[11px] font-bold">
          <span className="inline-flex items-center gap-1 rounded-full bg-black/65 px-2.5 py-1 text-white"><CategoryIcon category={event.category} size={12} /> {categoryLabel(event.category)}</span>
          {ph === "live" && <span className="rounded-full bg-lime px-2.5 py-1 text-ink">On now</span>}
          {ph === "ended" && <span className="rounded-full bg-black/65 px-2.5 py-1 text-white">Finished</span>}
          {event.promoted && <span className="rounded-full bg-warn px-2.5 py-1 text-ink">Promoted</span>}
        </span>
        {event.goingMe && (
          <span className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-full bg-lime px-2.5 py-1 text-[11px] font-bold text-ink"><Check size={12} strokeWidth={3} /> Going</span>
        )}
      </span>
      <span className="relative -mt-6 block space-y-1 px-4 pb-4">
        <span className="block font-heading text-lg font-bold leading-tight">{event.title}</span>
        <span className="block text-sm font-bold text-lime">{ph === "ended" ? "Finished" : whenShort(event, now)}{event.price && <span className="font-semibold text-muted"> · {event.price}</span>}</span>
        <span className="flex items-center gap-1 text-sm text-muted"><MapPin size={13} className="shrink-0" /><span className="truncate">{event.venue}</span>{distanceM !== null && <span className="shrink-0">· {formatDistance(distanceM)}</span>}</span>
        <span className="flex items-center gap-3 pt-1 text-xs font-semibold text-muted">
          <span className="inline-flex items-center gap-1"><Users size={13} /> {event.going} going</span>
          {event.rating.count > 0 && <span className="inline-flex items-center gap-1"><Star size={13} className="text-sun" fill="currentColor" /> {event.rating.avg.toFixed(1)} ({event.rating.count})</span>}
        </span>
        <FriendsLine friends={event.friends} going={event.going} compact />
      </span>
    </button>
  );
}
