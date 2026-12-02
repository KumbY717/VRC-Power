// Plain helpers for events, shared by the app and the server: categories, dates in Harare time, ordering, the
// coloured stand-in poster and the "add to calendar" file. No browser or database needed.

import type { EventCategory, EventDto } from "./appTypes";

export const CATEGORIES: { id: EventCategory; label: string; colors: [string, string] }[] = [
  { id: "music", label: "Music", colors: ["#6d28d9", "#db2777"] },
  { id: "expo", label: "Expo", colors: ["#1d4ed8", "#0891b2"] },
  { id: "sport", label: "Sport", colors: ["#047857", "#65a30d"] },
  { id: "festival", label: "Festival", colors: ["#c2410c", "#be185d"] },
  { id: "food", label: "Food and drink", colors: ["#b45309", "#b91c1c"] },
  { id: "community", label: "Community", colors: ["#0f766e", "#1d4ed8"] },
  { id: "other", label: "Event", colors: ["#334155", "#6d28d9"] },
];
export const CATEGORY_IDS = CATEGORIES.map((c) => c.id) as EventCategory[];
const byId = (c: EventCategory) => CATEGORIES.find((x) => x.id === c) ?? CATEGORIES[CATEGORIES.length - 1];
export const categoryLabel = (c: EventCategory) => byId(c).label;
/** The stand-in poster colours, used when no poster has been uploaded. */
export const posterGradient = (c: EventCategory) => `linear-gradient(135deg, ${byId(c).colors[0]}, ${byId(c).colors[1]})`;

export const posterUrl = (e: Pick<EventDto, "id" | "posterVer">): string | null =>
  e.posterVer > 0 ? `/api/events/poster?id=${encodeURIComponent(e.id)}&v=${e.posterVer}` : null;

const TZ = "Africa/Harare";
const fmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-GB", { timeZone: TZ, ...o });
const F = {
  key: new Intl.DateTimeFormat("en-CA", { timeZone: TZ }),
  time: fmt({ hour: "2-digit", minute: "2-digit", hour12: false }),
  day: fmt({ weekday: "short", day: "numeric", month: "short" }),
  dayNum: fmt({ day: "numeric" }),
  month: fmt({ month: "short" }),
  weekday: fmt({ weekday: "short" }),
};
const DAY = 86_400_000;
const dayKey = (ms: number) => F.key.format(ms);

export const eventTime = (ms: number) => F.time.format(ms);
export const eventDay = (ms: number) => F.day.format(ms).replace(",", "");

export type Phase = "live" | "soon" | "upcoming" | "ended";
/** live = on right now, soon = starts within 3 hours */
export function phase(e: Pick<EventDto, "startsAt" | "endsAt">, now: number): Phase {
  if (now >= e.endsAt) return "ended";
  if (now >= e.startsAt) return "live";
  return e.startsAt - now <= 3 * 3_600_000 ? "soon" : "upcoming";
}

/** "On now", "Today 18:00", "Tomorrow 10:00", "Sat 5 Dec". Short enough for a map card. */
export function whenShort(e: Pick<EventDto, "startsAt" | "endsAt">, now: number): string {
  if (phase(e, now) === "live") return "On now";
  const k = dayKey(e.startsAt);
  if (k === dayKey(now)) return `Today ${eventTime(e.startsAt)}`;
  if (k === dayKey(now + DAY)) return `Tomorrow ${eventTime(e.startsAt)}`;
  return eventDay(e.startsAt);
}

/** "Sat 5 Dec, 14:00 to 22:00" or, for several days, "Sat 5 Dec 14:00 to Mon 7 Dec 22:00". */
export function whenLong(e: Pick<EventDto, "startsAt" | "endsAt">): string {
  if (dayKey(e.startsAt) === dayKey(e.endsAt)) return `${eventDay(e.startsAt)}, ${eventTime(e.startsAt)} to ${eventTime(e.endsAt)}`;
  return `${eventDay(e.startsAt)} ${eventTime(e.startsAt)} to ${eventDay(e.endsAt)} ${eventTime(e.endsAt)}`;
}

/** The little calendar badge: "5" over "DEC" (or "NOW" while it is on). */
export function badge(e: Pick<EventDto, "startsAt" | "endsAt">, now: number): { top: string; bottom: string } {
  if (phase(e, now) === "live") return { top: "NOW", bottom: "" };
  return { top: F.dayNum.format(e.startsAt), bottom: F.month.format(e.startsAt).toUpperCase() };
}

/** Events that are on now first, then promoted ones, then by start time. */
export function sortEvents<T extends Pick<EventDto, "startsAt" | "endsAt" | "promoted">>(list: T[], now: number): T[] {
  const rank = (e: T) => (phase(e, now) === "live" ? 0 : e.promoted ? 1 : 2);
  return [...list].sort((a, b) => rank(a) - rank(b) || a.startsAt - b.startsAt);
}

/** Only web addresses that start with https:// are ever made into links. */
export const safeLink = (s: string): string | null => (/^https:\/\/[^\s]+$/i.test(s) ? s : null);

/** A calendar file (.ics) for the event, so it can go in the phone's calendar. */
export function calendarFile(e: EventDto): string {
  const stamp = (ms: number) => new Date(ms).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const esc = (t: string) => t.replace(/\\/g, "\\\\").replace(/\r?\n/g, "\\n").replace(/[,;]/g, (m) => `\\${m}`);
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//VRC Power//Events//EN",
    "BEGIN:VEVENT",
    `UID:${e.id}@vrcpower`,
    `DTSTAMP:${stamp(Date.now())}`,
    `DTSTART:${stamp(e.startsAt)}`,
    `DTEND:${stamp(e.endsAt)}`,
    `SUMMARY:${esc(e.title)}`,
    `LOCATION:${esc([e.venue, e.address].filter(Boolean).join(", "))}`,
    `DESCRIPTION:${esc(e.summary || e.description.slice(0, 300))}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
}

export const REMINDERS: { key: "1h" | "3h" | "1d"; label: string; ms: number }[] = [
  { key: "1h", label: "1 hour before", ms: 3_600_000 },
  { key: "3h", label: "3 hours before", ms: 3 * 3_600_000 },
  { key: "1d", label: "1 day before", ms: 86_400_000 },
];
