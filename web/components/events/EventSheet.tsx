"use client";

import { useState } from "react";
import { CalendarDays, CalendarPlus, ExternalLink, MapPin, Navigation, Sparkles, Ticket, Zap } from "lucide-react";
import EventPoster, { CategoryIcon } from "./EventPoster";
import Sheet from "@/components/shared/Sheet";
import type { EventDto } from "@/lib/appTypes";
import { calendarFile, categoryLabel, phase, posterUrl, safeLink, whenLong } from "@/lib/eventInfo";
import { distanceM, formatDistance } from "@/lib/geo";
import { useLocation } from "@/lib/location";
import { Station, readyCount } from "@/lib/mock";
import { cn } from "@/lib/cn";

export function downloadEvent(e: EventDto) {
  const blob = new Blob([calendarFile(e)], { type: "text/calendar;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `${e.title.replace(/[^a-z0-9]+/gi, "-").toLowerCase() || "event"}.ics`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

/** The whole event: big poster, when, where, price, the stations there, and what to do next. */
export default function EventSheet({
  event,
  stations,
  now,
  onClose,
  onDirections,
  onPickStation,
  onOpenPage,
}: {
  event: EventDto;
  stations: Station[];
  now: number;
  onClose: () => void;
  onDirections: (e: EventDto) => void;
  onPickStation: (id: string) => void;
  /** open this event's own page in the Events tab */
  onOpenPage?: () => void;
}) {
  const { pos } = useLocation();
  const [zoom, setZoom] = useState(false);
  const ph = phase(event, now);
  const here = stations.filter((s) => event.stationIds.includes(s.id));
  // no stations named: point to the closest one instead
  const nearest = here.length
    ? []
    : [...stations].filter((s) => s.status === "online").sort((a, b) => distanceM(a, event) - distanceM(b, event)).slice(0, 1);
  const list = here.length ? here : nearest;
  const link = safeLink(event.link);
  const hasPoster = !!posterUrl(event);
  const away = pos ? distanceM(pos, event) : null;

  return (
    <>
      <Sheet title={event.title} onClose={onClose}>
        <div className="space-y-4">
          <button
            onClick={() => hasPoster && setZoom(true)}
            disabled={!hasPoster}
            aria-label={hasPoster ? "View the poster full size" : undefined}
            className={cn("fade-end mb-0 block h-48 w-full overflow-hidden rounded-2xl bg-raised", hasPoster && "cursor-zoom-in")}
          >
            <EventPoster event={event} fit="contain" titleOnPlaceholder={false} />
          </button>

          <div className="relative -mt-6 flex flex-wrap items-center gap-2 px-1 text-xs font-bold">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-raised px-3 py-1">
              <CategoryIcon category={event.category} size={13} /> {categoryLabel(event.category)}
            </span>
            {ph === "live" && <span className="rounded-full bg-lime px-3 py-1 text-ink">On now</span>}
            {ph === "soon" && <span className="rounded-full bg-sun/20 px-3 py-1 text-sun">Starting soon</span>}
            {event.promoted && <span className="rounded-full bg-warn/20 px-3 py-1 text-warn">Promoted</span>}
          </div>

          <ul className="space-y-2 text-sm">
            <li className="flex items-start gap-3">
              <CalendarDays size={18} className="mt-0.5 shrink-0 text-lime" />
              <span className="font-semibold">{whenLong(event)}</span>
            </li>
            <li className="flex items-start gap-3">
              <MapPin size={18} className="mt-0.5 shrink-0 text-lime" />
              <span>
                <span className="font-semibold">{event.venue}</span>
                {event.address && <span className="block text-muted">{event.address}</span>}
                {away !== null && <span className="block text-muted">{formatDistance(away)} from you</span>}
              </span>
            </li>
            {event.price && (
              <li className="flex items-start gap-3">
                <Ticket size={18} className="mt-0.5 shrink-0 text-lime" />
                <span className="font-semibold">{event.price}</span>
              </li>
            )}
          </ul>

          <div className="grid grid-cols-2 gap-2">
            {onOpenPage && (
              <button onClick={onOpenPage} className="col-span-2 flex items-center justify-center gap-2 rounded-full bg-lime py-3 text-sm font-bold text-ink hover:brightness-105">
                <Sparkles size={16} /> Open event page
              </button>
            )}
            <button
              onClick={() => onDirections(event)}
              className={onOpenPage ? "col-span-2 flex items-center justify-center gap-2 rounded-full border-2 border-line py-2.5 text-sm font-bold hover:border-lime" : "col-span-2 flex items-center justify-center gap-2 rounded-full bg-lime py-3 text-sm font-bold text-ink hover:brightness-105"}
            >
              <Navigation size={16} /> Directions
            </button>
            <button onClick={() => downloadEvent(event)} className="flex items-center justify-center gap-2 rounded-full border-2 border-line py-2.5 text-sm font-bold hover:border-lime">
              <CalendarPlus size={16} /> Add to calendar
            </button>
            {link ? (
              <a href={link} target="_blank" rel="noopener noreferrer" className="flex items-center justify-center gap-2 rounded-full border-2 border-line py-2.5 text-sm font-bold hover:border-lime">
                <ExternalLink size={16} /> More info
              </a>
            ) : (
              <span />
            )}
          </div>

          {(event.summary || event.description) && (
            <div className="space-y-2 text-sm">
              {event.summary && <p className="font-semibold">{event.summary}</p>}
              {event.description && <p className="whitespace-pre-line text-muted">{event.description}</p>}
            </div>
          )}
          {event.sponsor && <p className="text-xs text-muted">{event.promoted ? "Promoted by" : "Organised by"} <span className="font-semibold text-fg">{event.sponsor}</span></p>}

          {list.length > 0 && (
            <div>
              <p className="mb-2 flex items-center gap-2 text-sm font-bold">
                <Zap size={16} className="text-lime" fill="currentColor" /> {here.length ? "Power banks at this event" : "Closest power bank station"}
              </p>
              <ul className="space-y-2">
                {list.map((s) => (
                  <li key={s.id}>
                    <button onClick={() => onPickStation(s.id)} className="flex w-full items-center justify-between gap-3 rounded-2xl bg-raised/70 px-3 py-2.5 text-left text-sm hover:bg-raised">
                      <span className="min-w-0">
                        <span className="block truncate font-bold">{s.name}</span>
                        <span className="block text-xs text-muted">
                          {s.status === "online" ? `${readyCount(s)} of ${s.slots.length} ready` : "Out of service"}
                          {!here.length && ` · ${formatDistance(distanceM(s, event))} away`}
                        </span>
                      </span>
                      <span className="shrink-0 text-xs font-bold text-lime">View</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}

        </div>
      </Sheet>

      {zoom && hasPoster && (
        <div className="anim-fade fixed inset-0 z-[80] grid cursor-zoom-out place-items-center bg-black/85 p-4" onClick={() => setZoom(false)} role="dialog" aria-label="Poster">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={posterUrl(event)!} alt={`Poster for ${event.title}`} className="max-h-full max-w-full rounded-2xl object-contain" />
        </div>
      )}
    </>
  );
}
