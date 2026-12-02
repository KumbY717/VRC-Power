"use client";

// Upcoming events and notifications for the customer app. Both are read from the server now and then (every minute,
// and whenever the app comes back to the front). Also remembers whether the poster cards are switched on for the map.

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { callApi } from "./api";
import type { EventCategory, EventDto, NotificationDto, RemindKey } from "./appTypes";
import { sortEvents } from "./eventInfo";
import { distanceM } from "./geo";
import type { LatLng } from "./geo";
import type { Station } from "./mock";
import { useNow } from "./store";
import { useMedia } from "./useMedia";

export type PersonalInput = {
  id?: string;
  title: string;
  category: EventCategory;
  venue: string;
  /** both 0 (or left out) when no pin was chosen */
  lat?: number;
  lng?: number;
  startsAt: number;
  endsAt: number;
  note: string;
  visibility: "private" | "friends" | "family";
  notifyFriends: boolean;
};

type Ctx = {
  /** upcoming and current events, in the order they should be shown */
  events: EventDto[];
  /** events that finished in the last two weeks, newest first (still open for ratings and memories) */
  past: EventDto[];
  /** personal events: this person's own and the ones friends shared with them, oldest first (never on the map) */
  personal: EventDto[];
  /** everything the calendar shows: public events of the last two weeks and ahead, plus the personal ones */
  calendar: EventDto[];
  /** add or change one of this person's own events (send id to change); resolves with the id */
  savePersonal: (input: PersonalInput) => Promise<{ ok: true; id: string } | { ok: false; reason: string }>;
  deletePersonal: (id: string) => Promise<{ ok: true } | { ok: false; reason: string }>;
  /** any event, current or recent, by id */
  byId: (id: string) => EventDto | undefined;
  /** "I'm going", with an optional reminder; remind null means going without one */
  setGoing: (id: string, on: boolean, remind?: RemindKey | null) => Promise<{ ok: true } | { ok: false; reason: string }>;
  /** read everything again now (after a rating, say) */
  reload: () => Promise<void>;
  now: number;
  notes: NotificationDto[];
  unread: number;
  /** the person opened the notifications: everything counts as read from now on */
  markSeen: () => void;
  /** whether the poster cards are drawn on the map (separate choice for big and small screens) */
  posters: boolean;
  setPosters: (on: boolean) => void;
  wide: boolean;
};

const EventsContext = createContext<Ctx | null>(null);
const KEY = "vrc-map-events-v1";
type Pref = { wide?: boolean; small?: boolean };

function readPref(): Pref {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Pref;
    return { wide: typeof v.wide === "boolean" ? v.wide : undefined, small: typeof v.small === "boolean" ? v.small : undefined };
  } catch {
    return {};
  }
}

export function EventsProvider({ children }: { children: React.ReactNode }) {
  const now = useNow(30_000);
  const wide = useMedia("(min-width: 768px)");
  const [raw, setRaw] = useState<EventDto[]>([]);
  const [mine, setMine] = useState<EventDto[]>([]);
  const [notes, setNotes] = useState<NotificationDto[]>([]);
  const [unread, setUnread] = useState(0);
  const [pref, setPref] = useState<Pref>({});
  const alive = useRef(true);

  useEffect(() => setPref(readPref()), []);

  const load = useCallback(async () => {
    const [e, n] = await Promise.all([callApi<{ events: EventDto[]; mine?: EventDto[] }>("/api/events"), callApi<{ items: NotificationDto[]; unread: number }>("/api/me/notifications")]);
    if (!alive.current) return;
    if (e.ok) {
      setRaw(e.data.events);
      setMine(e.data.mine ?? []);
    }
    if (n.ok) {
      setNotes(n.data.items);
      setUnread(n.data.unread);
    }
  }, []);

  useEffect(() => {
    alive.current = true;
    void load();
    const onVisible = () => {
      if (document.visibilityState === "visible") void load();
    };
    const poll = setInterval(onVisible, 60_000);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      alive.current = false;
      clearInterval(poll);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [load]);

  const setGoing = useCallback<Ctx["setGoing"]>(
    async (id, on, remind = null) => {
      const before = { raw, mine };
      const change = (list: EventDto[]) =>
        list.map((e) => {
          if (e.id !== id) return e;
          const was = e.goingMe;
          return { ...e, goingMe: on, remind: on ? remind : null, going: Math.max(0, e.going + (on && !was ? 1 : !on && was ? -1 : 0)) };
        });
      setRaw(change);
      setMine(change);
      const r = await callApi("/api/events/going", { id, on, remind: on ? remind : null });
      if (!r.ok) {
        if (alive.current) {
          setRaw(before.raw);
          setMine(before.mine);
        }
        return { ok: false, reason: r.message };
      }
      return { ok: true };
    },
    [raw, mine]
  );

  const savePersonal = useCallback<Ctx["savePersonal"]>(
    async (input) => {
      const r = await callApi<{ id: string }>("/api/events/personal", input);
      if (!r.ok) return { ok: false, reason: r.message };
      await load();
      return { ok: true, id: r.data.id };
    },
    [load]
  );
  const deletePersonal = useCallback<Ctx["deletePersonal"]>(
    async (id) => {
      const r = await callApi("/api/events/personal", { id, delete: true });
      if (!r.ok) return { ok: false, reason: r.message };
      setMine((l) => l.filter((e) => e.id !== id));
      return { ok: true };
    },
    []
  );

  const markSeen = useCallback(() => {
    setUnread(0);
    void callApi("/api/me/notifications", {});
  }, []);

  const posters = pref[wide ? "wide" : "small"] ?? wide; // on by default on big screens, off on phones
  const setPosters = useCallback(
    (on: boolean) => {
      setPref((p) => {
        const next = { ...p, [wide ? "wide" : "small"]: on };
        try {
          localStorage.setItem(KEY, JSON.stringify(next));
        } catch {
          /* private mode: the choice just lasts until they leave */
        }
        return next;
      });
    },
    [wide]
  );

  // events that have finished since the last read drop out, and the order follows the clock
  const events = useMemo(() => sortEvents(raw.filter((e) => e.endsAt > now), now), [raw, now]);
  const past = useMemo(() => raw.filter((e) => e.endsAt <= now).sort((a, b) => b.endsAt - a.endsAt), [raw, now]);
  const personal = useMemo(() => [...mine].sort((a, b) => a.startsAt - b.startsAt), [mine]);
  const calendar = useMemo(() => [...raw, ...personal], [raw, personal]);
  const byId = useCallback((id: string) => raw.find((e) => e.id === id) ?? mine.find((e) => e.id === id), [raw, mine]);
  const value = useMemo<Ctx>(
    () => ({ events, past, personal, calendar, savePersonal, deletePersonal, byId, setGoing, reload: load, now, notes, unread, markSeen, posters, setPosters, wide }),
    [events, past, personal, calendar, savePersonal, deletePersonal, byId, setGoing, load, now, notes, unread, markSeen, posters, setPosters, wide]
  );
  return <EventsContext.Provider value={value}>{children}</EventsContext.Provider>;
}

export function useEvents() {
  const ctx = useContext(EventsContext);
  if (!ctx) throw new Error("useEvents must be used inside <EventsProvider>");
  return ctx;
}

/** An event dressed as a station, so the in-app directions card can take people there. */
export function eventAsStation(e: EventDto, pos: LatLng | null): Station {
  return {
    id: `event:${e.id}`,
    code: "",
    name: e.title,
    venue: e.venue,
    address: e.address,
    lat: e.lat,
    lng: e.lng,
    status: "online",
    slots: [],
    distanceM: pos ? distanceM(pos, e) : null,
  };
}

/** "just now", "5 min ago", "3 h ago", "2 days ago" */
export function ago(ms: number, now: number): string {
  const m = Math.max(0, Math.round((now - ms) / 60_000));
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  return `${d} day${d === 1 ? "" : "s"} ago`;
}
