"use client";

import EventRow from "./EventRow";
import type { EventDto } from "@/lib/appTypes";
import { distanceM } from "@/lib/geo";
import { useLocation } from "@/lib/location";

/** The events as a column of rows. Used by the side panel and, on phones, the events sheet. */
export default function EventsList({ events, now, selectedId, onOpen }: { events: EventDto[]; now: number; selectedId: string | null; onOpen: (id: string) => void }) {
  const { pos } = useLocation();
  if (events.length === 0)
    return <p className="rounded-2xl bg-raised/60 p-4 text-center text-sm text-muted">No events coming up yet. New ones will show here.</p>;
  return (
    <ul className="space-y-2">
      {events.map((e) => (
        <li key={e.id}>
          <EventRow event={e} now={now} distanceM={pos ? distanceM(pos, e) : null} selected={e.id === selectedId} onClick={() => onOpen(e.id)} />
        </li>
      ))}
    </ul>
  );
}
