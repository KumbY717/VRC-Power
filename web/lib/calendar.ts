// Plain date maths for the events calendar. Everything is in Harare time (UTC+2, no daylight saving) and counted in
// whole days since 1 Jan 1970 ("epoch days"), so a day is just a number and a month is a run of numbers.
// No browser or database needed.

import type { EventDto } from "./appTypes";
import { REMINDERS } from "./eventInfo";

export const DAY = 86_400_000;
const OFF = 2 * 3_600_000;

export const dayOf = (ms: number) => Math.floor((ms + OFF) / DAY);
/** the moment a day starts, in ms */
export const dayStart = (d: number) => d * DAY - OFF;
/** Monday is 0 */
export const weekdayOf = (d: number) => (((d + 3) % 7) + 7) % 7;
export const monthFirstDay = (y: number, m: number) => Math.floor(Date.UTC(y, m, 1) / DAY);
export const ymOf = (d: number) => {
  const x = new Date(d * DAY);
  return { y: x.getUTCFullYear(), m: x.getUTCMonth() };
};
export const dateNum = (d: number) => new Date(d * DAY).getUTCDate();

const monthFmt = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
const dayFmt = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
const shortFmt = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
export const monthLabel = (y: number, m: number) => monthFmt.format(Date.UTC(y, m, 1));
export const dayLabel = (d: number) => dayFmt.format(d * DAY);
export const dayShort = (d: number) => shortFmt.format(d * DAY).replace(",", "");
export const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** The month as weeks of 7 days, Monday first, with the days of the neighbouring months filling the gaps. */
export function monthWeeks(y: number, m: number): number[][] {
  const first = monthFirstDay(y, m);
  const count = monthFirstDay(m === 11 ? y + 1 : y, (m + 1) % 12) - first;
  const lead = weekdayOf(first);
  const start = first - lead;
  const weeks = Math.ceil((lead + count) / 7);
  return Array.from({ length: weeks }, (_, w) => Array.from({ length: 7 }, (_, i) => start + w * 7 + i));
}

/** First and last day an event covers (an event that ends at midnight does not touch the next day). */
export function spanOf(e: Pick<EventDto, "startsAt" | "endsAt">): { from: number; to: number } {
  const from = dayOf(e.startsAt);
  return { from, to: Math.max(from, dayOf(e.endsAt - 1)) };
}

/** The day a reminder goes off (it can be the day before). Null when none was asked for. */
export function reminderDay(e: Pick<EventDto, "startsAt" | "remind">): number | null {
  const r = REMINDERS.find((x) => x.key === e.remind);
  return r ? dayOf(e.startsAt - r.ms) : null;
}

export type Segment = {
  event: EventDto;
  /** columns 0 to 6 inside the week */
  from: number;
  to: number;
  lane: number;
  /** it began in an earlier week / goes on into the next one */
  fromBefore: boolean;
  toAfter: boolean;
};

/**
 * The bars for one week: every event that touches it as a stretch of columns, stacked into lanes so they never
 * overlap. Longer and earlier ones get the top lanes.
 */
export function weekSegments(week: number[], events: EventDto[]): { segments: Segment[]; lanes: number } {
  const w0 = week[0];
  const w6 = week[6];
  const raw: Omit<Segment, "lane">[] = [];
  for (const event of events) {
    const { from, to } = spanOf(event);
    if (to < w0 || from > w6) continue;
    raw.push({ event, from: Math.max(from, w0) - w0, to: Math.min(to, w6) - w0, fromBefore: from < w0, toAfter: to > w6 });
  }
  raw.sort((a, b) => a.from - b.from || b.to - b.from - (a.to - a.from) || a.event.startsAt - b.event.startsAt);
  const ends: number[] = []; // last column used in each lane
  const segments = raw.map((s) => {
    let lane = ends.findIndex((end) => end < s.from);
    if (lane < 0) lane = ends.length;
    ends[lane] = s.to;
    return { ...s, lane };
  });
  return { segments, lanes: ends.length };
}

/** Events that touch one day, earliest first. */
export function eventsOnDay(events: EventDto[], day: number): EventDto[] {
  return events.filter((e) => {
    const { from, to } = spanOf(e);
    return from <= day && day <= to;
  }).sort((a, b) => a.startsAt - b.startsAt || a.endsAt - b.endsAt);
}

/** Colour of an event's bar: by type for public events, violet for your own plans, pink for a friend's. */
export const MINE_COLOR = "#7c3aed";
export const FRIEND_COLOR = "#db2777";
export function barColor(e: EventDto, base: string): string {
  if (!e.personal) return base;
  return e.personal.mine ? MINE_COLOR : FRIEND_COLOR;
}
