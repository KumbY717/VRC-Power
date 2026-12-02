"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { CalendarDays, List } from "lucide-react";
import CalendarView, { CalState, calendarToday } from "./CalendarView";
import EventCard from "./EventCard";
import EventPage from "./EventPage";
import { useExploreDetail } from "./ExploreScreen";
import { SlideSwap, SlidingTabs } from "@/components/shared/Motion";
import StoryRail from "@/components/social/StoryRail";
import { phase } from "@/lib/eventInfo";
import { useEvents } from "@/lib/events";
import { distanceM } from "@/lib/geo";
import { useLocation } from "@/lib/location";
import { useApp } from "@/lib/store";
import { cn } from "@/lib/cn";

type Filter = "all" | "now" | "week" | "going";
const FILTERS: { id: Filter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "now", label: "On now" },
  { id: "week", label: "This week" },
  { id: "going", label: "I'm going" },
];

/** The Events tab: what's on, with filters, fresh memories on top, and a page for each event. */
export default function EventsScreen({
  request,
  onDirections,
  onShowMap,
  onPickStation,
  onToast,
}: {
  /** another part of the app asking to open an event (n changes on every ask) */
  request: { id: string | null; n: number } | null;
  onDirections: (id: string) => void;
  onShowMap: (id: string) => void;
  onPickStation: (id: string) => void;
  onToast: (m: string) => void;
}) {
  const { events, past, byId, now } = useEvents();
  const { stations } = useApp();
  const { pos } = useLocation();
  const [filter, setFilter] = useState<Filter>("all");
  const [selected, setSelected] = useState<string | null>(null);
  const [view, setView] = useState<"list" | "calendar">("list");
  const [cal, setCal] = useState<CalState | null>(null);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (request) setSelected(request.id);
  }, [request?.n]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    box.current?.scrollTo({ top: 0 });
  }, [selected]);
  useEffect(() => {
    box.current?.scrollTo({ top: 0, behavior: "smooth" });
  }, [view]);
  useExploreDetail("events", selected !== null);

  const shown = useMemo(() => {
    const week = now + 7 * 86_400_000;
    return events.filter((e) => (filter === "now" ? phase(e, now) === "live" : filter === "week" ? e.startsAt < week : filter === "going" ? e.goingMe : true));
  }, [events, filter, now]);

  const event = selected ? byId(selected) : undefined;
  const calState = cal ?? calendarToday(now);
  const dist = (e: { lat: number; lng: number }) => (pos ? distanceM(pos, e) : null);

  const listView = (
    <div className="space-y-5">
      <StoryRail kind="event" now={now} onOpen={(g) => setSelected(g.id)} />

      <div className="-mx-4 overflow-x-auto px-4">
        <SlidingTabs label="Filter events" items={FILTERS} value={filter} onChange={setFilter} />
      </div>

      {shown.length === 0 ? (
        <div className="rise rounded-3xl border-2 border-dashed border-line p-10 text-center text-sm text-muted">
          <CalendarDays size={32} className="mx-auto mb-3 text-lime" />
          {filter === "all" ? "No events coming up right now. Check back soon." : filter === "going" ? "You haven't joined any events yet. Tap \"I'm going\" on one you like." : "Nothing here. Try another filter."}
        </div>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((e, i) => (
            <li key={e.id} className="rise" style={{ ["--i" as string]: Math.min(i, 8) }}><EventCard event={e} now={now} distanceM={dist(e)} onClick={() => setSelected(e.id)} /></li>
          ))}
        </ul>
      )}

      {filter === "all" && past.length > 0 && (
        <section aria-labelledby="past-h" className="space-y-3 pt-2">
          <div>
            <h2 id="past-h" className="font-heading text-xl font-bold">Happened recently</h2>
            <p className="text-sm text-muted">Were you there? Rate it and share your memories.</p>
          </div>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {past.map((e, i) => (
              <li key={e.id} className="rise" style={{ ["--i" as string]: Math.min(i, 8) }}><EventCard event={e} now={now} distanceM={dist(e)} onClick={() => setSelected(e.id)} /></li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );

  return (
    <div ref={box} data-explore-scroll="events" className="absolute inset-0 overflow-y-auto px-4 pb-36 pt-[var(--explore-top,0.75rem)]">
      {event ? (
        <div key="page" className="page-in">
          <EventPage
            key={event.id}
            event={event}
            stations={stations}
            onBack={() => setSelected(null)}
            onDirections={() => onDirections(event.id)}
            onShowMap={() => onShowMap(event.id)}
            onPickStation={onPickStation}
            onToast={onToast}
          />
        </div>
      ) : (
        <div key="list" className="list-in mx-auto max-w-6xl space-y-5">
          <h1 className="sr-only">Events</h1>
          <p key={view} className="rise text-sm text-muted">{view === "list" ? "Tap an event to join, set a reminder, rate it and share memories." : "Everything on one calendar, with your own plans and your friends'."}</p>

          <SlidingTabs
            variant="pill"
            label="How to show events"
            value={view}
            onChange={setView}
            items={[
              { id: "list", label: "List", icon: <List size={15} /> },
              { id: "calendar", label: "Calendar", icon: <CalendarDays size={15} /> },
            ]}
          />

          <SlideSwap index={view === "list" ? 0 : 1}>
            {[listView, <CalendarView key="cal" state={calState} onState={setCal} onOpen={(id) => setSelected(id)} onToast={onToast} />]}
          </SlideSwap>
        </div>
      )}
    </div>
  );
}
