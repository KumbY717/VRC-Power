import type { AdminEventDto, EventCategory, EventDto, NotificationDto, PersonLite, PersonalInfo, RemindKey } from "@/lib/appTypes";
import { CATEGORY_IDS, REMINDERS, safeLink, whenLong } from "@/lib/eventInfo";
import { positionProblem } from "@/lib/geo";
import { audit } from "./audit";
import { db } from "./db";
import { ApiError, bad, oneOf, str } from "./http";
import { areFriends, familyMemberIds, friendIds, liteUsers, sameFamily, toneOf } from "./people";
import { ratingSummaries } from "./social";

const DAY = 86_400_000;
const A = (a: { id: string }) => ({ actorId: a.id, actorRole: "admin" });

type Row = {
  id: string; title: string; category: string; venue: string; address: string; lat: number; lng: number;
  startsAt: Date; endsAt: Date; summary: string; description: string; price: string; sponsor: string;
  promoted: boolean; link: string; stationIds: string; status: string; posterVer: number; createdAt: Date;
  ownerId: string | null; visibility: string;
};

type Extra = { going: number; goingMe: boolean; remind: RemindKey | null; rating: { avg: number; count: number }; friends: PersonLite[]; personal: PersonalInfo | null };
const NONE: Extra = { going: 0, goingMe: false, remind: null, rating: { avg: 0, count: 0 }, friends: [], personal: null };

const toDto = (r: Row, x: Extra = NONE): EventDto => ({
  id: r.id,
  title: r.title,
  category: (CATEGORY_IDS as string[]).includes(r.category) ? (r.category as EventCategory) : "other",
  venue: r.venue,
  address: r.address,
  lat: r.lat,
  lng: r.lng,
  startsAt: r.startsAt.getTime(),
  endsAt: r.endsAt.getTime(),
  summary: r.summary,
  description: r.description,
  price: r.price,
  sponsor: r.sponsor,
  promoted: r.promoted,
  link: r.link,
  stationIds: r.stationIds ? r.stationIds.split(",").filter(Boolean) : [],
  posterVer: Math.max(0, r.posterVer),
  ...x,
});

/** Which of this person's friends are going to each of these events (up to 5 each). */
async function friendsGoing(userId: string, ids: string[]): Promise<Map<string, PersonLite[]>> {
  const out = new Map<string, PersonLite[]>();
  if (!ids.length) return out;
  const friends = await friendIds(userId);
  if (!friends.length) return out;
  const rows: { eventId: string; userId: string }[] = await db.eventInterest.findMany({ where: { eventId: { in: ids }, userId: { in: friends } }, select: { eventId: true, userId: true }, take: 800 });
  const people = await liteUsers(rows.map((r) => r.userId));
  for (const r of rows) {
    const p = people.get(r.userId);
    if (!p) continue;
    const list = out.get(r.eventId) ?? [];
    if (list.length < 5) list.push(p);
    out.set(r.eventId, list);
  }
  return out;
}

/** Adds how many are going, what this person said, ratings and which friends are going. */
async function decorate(userId: string, rows: Row[], owners?: Map<string, PersonLite>): Promise<EventDto[]> {
  const ids = rows.map((r) => r.id);
  const [going, mine, ratings, friends] = await Promise.all([
    ids.length ? db.eventInterest.groupBy({ by: ["eventId"], where: { eventId: { in: ids } }, _count: { _all: true } }) : [],
    ids.length ? db.eventInterest.findMany({ where: { userId, eventId: { in: ids } } }) : [],
    ratingSummaries("event", ids),
    friendsGoing(userId, ids),
  ]);
  const goingBy = new Map((going as { eventId: string; _count: { _all: number } }[]).map((g) => [g.eventId, g._count._all]));
  const mineBy = new Map((mine as { eventId: string; remindKey: string }[]).map((m) => [m.eventId, m]));
  return rows.map((r) => {
    const m = mineBy.get(r.id);
    const owner = r.ownerId ? owners?.get(r.ownerId) : undefined;
    return toDto(r, {
      going: goingBy.get(r.id) ?? 0,
      goingMe: !!m,
      remind: m && REMINDERS.some((x) => x.key === m.remindKey) ? (m.remindKey as RemindKey) : null,
      rating: ratings.get(r.id) ?? { avg: 0, count: 0 },
      friends: friends.get(r.id) ?? [],
      personal: r.ownerId
        ? { ownerId: r.ownerId, owner: owner?.name ?? "A friend", tone: owner?.tone ?? toneOf(r.ownerId), mine: r.ownerId === userId, visibility: r.visibility === "friends" ? "friends" : r.visibility === "family" ? "family" : "private" }
        : null,
    });
  });
}

/**
 * What customers see: published events that start within the next four months, plus the ones that finished in the
 * last two weeks (people post memories after an event). Also how many are going and what this person has said.
 * Personal events (made by customers) are never in here: they only show in the calendar.
 */
export async function publicEvents(userId: string): Promise<EventDto[]> {
  const now = Date.now();
  const rows: Row[] = await db.event.findMany({
    where: { ownerId: null, status: "published", endsAt: { gte: new Date(now - 14 * DAY) }, startsAt: { lte: new Date(now + 120 * DAY) } },
    orderBy: { startsAt: "asc" },
    take: 80,
  });
  return decorate(userId, rows);
}

/* ------------------------------------------------------------------ personal events (calendar only) */

/** The person's own events, plus the "friends" events their friends made. Three months back to a year ahead. */
export async function personalEventsFor(userId: string): Promise<EventDto[]> {
  const now = Date.now();
  const [friends, kin] = await Promise.all([friendIds(userId), familyMemberIds(userId)]); // friends already includes family
  const rows: Row[] = await db.event.findMany({
    where: {
      status: "published",
      endsAt: { gte: new Date(now - 90 * DAY) },
      startsAt: { lte: new Date(now + 365 * DAY) },
      OR: [
        { ownerId: userId },
        ...(friends.length ? [{ ownerId: { in: friends }, visibility: "friends" }] : []),
        ...(kin.length ? [{ ownerId: { in: kin }, visibility: "family" }] : []),
      ],
    },
    orderBy: { startsAt: "asc" },
    take: 250,
  });
  const owners = await liteUsers(rows.map((r) => r.ownerId).filter((x): x is string => !!x));
  return decorate(userId, rows, owners);
}

export type PersonalInput = {
  id?: string;
  title: string;
  category: EventCategory;
  venue: string;
  lat: number;
  lng: number;
  startsAt: number;
  endsAt: number;
  note: string;
  visibility: "private" | "friends" | "family";
  notifyFriends: boolean;
};

export function parsePersonalEvent(b: Record<string, unknown>): PersonalInput {
  const title = str(b.title, 2, 80);
  if (!title) throw bad("Give your event a name (2 to 80 characters).");
  const category = oneOf(b.category, CATEGORY_IDS) ?? "other";
  const venue = str(b.venue ?? "", 0, 80);
  if (venue === null) throw bad("The place is too long (80 characters at most).");
  const startsAt = typeof b.startsAt === "number" ? b.startsAt : NaN;
  const endsAt = typeof b.endsAt === "number" ? b.endsAt : NaN;
  if (!Number.isFinite(startsAt) || !Number.isFinite(endsAt)) throw bad("Choose when it starts and when it ends.");
  if (endsAt <= startsAt) throw bad("It has to end after it starts.");
  if (endsAt - startsAt > 30 * DAY) throw bad("An event can run for 30 days at most.");
  if (startsAt > Date.now() + 366 * DAY) throw bad("That's more than a year away.");
  const note = str(b.note ?? "", 0, 600);
  if (note === null) throw bad("The note is too long (600 characters at most).");
  const hasPin = typeof b.lat === "number" && typeof b.lng === "number" && !positionProblem(b.lat, b.lng);
  const id = b.id === undefined || b.id === null ? undefined : str(b.id, 1, 60) ?? undefined;
  if (b.id !== undefined && b.id !== null && !id) throw bad();
  return {
    id,
    title,
    category,
    venue,
    lat: hasPin ? Math.round((b.lat as number) * 1e6) / 1e6 : 0,
    lng: hasPin ? Math.round((b.lng as number) * 1e6) / 1e6 : 0,
    startsAt,
    endsAt,
    note,
    visibility: b.visibility === "friends" ? "friends" : b.visibility === "family" ? "family" : "private",
    notifyFriends: b.notifyFriends === true,
  };
}

/** Adds or changes one of the person's own events. Returns its id. */
export async function savePersonalEvent(userId: string, i: PersonalInput): Promise<string> {
  const data = {
    title: i.title, category: i.category, venue: i.venue || "Anywhere", address: "", lat: i.lat, lng: i.lng,
    startsAt: new Date(i.startsAt), endsAt: new Date(i.endsAt), summary: i.note.split("\n")[0].slice(0, 140), description: i.note,
    visibility: i.visibility, status: "published", ownerId: userId,
  };
  if (i.id) {
    const ev = await db.event.findUnique({ where: { id: i.id }, select: { ownerId: true } });
    if (!ev || ev.ownerId !== userId) throw new ApiError(404, "not_found", "That event isn't yours or no longer exists.");
    await db.event.update({ where: { id: i.id }, data });
    return i.id;
  }
  if (i.endsAt <= Date.now()) throw bad("That has already finished. Choose a later time.");
  if ((await db.event.count({ where: { ownerId: userId, endsAt: { gte: new Date() } } })) >= 100) throw bad("You have a lot of events coming up. Delete some old ones first.");
  const created = await db.event.create({ data });
  if (i.notifyFriends && (i.visibility === "friends" || i.visibility === "family")) {
    const [friends, me] = await Promise.all([i.visibility === "family" ? familyMemberIds(userId) : friendIds(userId), db.user.findUnique({ where: { id: userId }, select: { name: true } })]);
    const who = liteName(me?.name ?? "A friend");
    for (const f of friends.slice(0, 100)) {
      await db.notification.create({
        data: { userId: f, kind: "event", eventId: created.id, personId: userId, title: `${who} added a plan: ${i.title}`, body: `${whenLong(i)}${i.venue ? ` · ${i.venue}` : ""}` },
      });
    }
  }
  return created.id;
}

const liteName = (n: string) => {
  const p = n.trim().split(/\s+/).filter(Boolean);
  return p.length === 0 ? "A friend" : p.length === 1 ? p[0].slice(0, 20) : `${p[0].slice(0, 16)} ${p[p.length - 1][0].toUpperCase()}.`;
};

export async function deletePersonalEvent(userId: string, id: string): Promise<void> {
  const ev = await db.event.findUnique({ where: { id }, select: { ownerId: true } });
  if (!ev || ev.ownerId !== userId) throw new ApiError(404, "not_found", "That event isn't yours or no longer exists.");
  await db.$transaction(async (tx) => {
    await tx.notification.deleteMany({ where: { eventId: id } });
    await tx.eventInterest.deleteMany({ where: { eventId: id } });
    await tx.event.delete({ where: { id } });
  });
}

/** "I'm going", optionally with a reminder. Turning it off removes the reminder too. */
export async function setGoing(userId: string, eventId: string, on: boolean, remind: unknown): Promise<void> {
  if (!on) {
    await db.eventInterest.deleteMany({ where: { userId, eventId } });
    return;
  }
  const ev = await db.event.findUnique({ where: { id: eventId } });
  if (!ev || ev.status !== "published") throw new ApiError(404, "not_found", "That event isn't available.");
  // a personal event can only be joined by its owner and, if it is shared, by the owner's friends
  if (ev.ownerId && ev.ownerId !== userId && !((ev.visibility === "friends" && (await areFriends(userId, ev.ownerId))) || (ev.visibility === "family" && (await sameFamily(userId, ev.ownerId))))) throw new ApiError(404, "not_found", "That event isn't available.");
  if (ev.endsAt.getTime() <= Date.now()) throw bad("That event has finished.");
  const opt = remind === null || remind === undefined || remind === "" ? null : REMINDERS.find((r) => r.key === remind);
  if (remind !== null && remind !== undefined && remind !== "" && !opt) throw bad();
  let remindAt: Date | null = null;
  if (opt) {
    if (ev.startsAt.getTime() <= Date.now()) throw bad("That event has already started.");
    // a reminder that would already be due (the event is sooner than asked) goes out straight away
    remindAt = new Date(Math.max(Date.now(), ev.startsAt.getTime() - opt.ms));
  }
  const data = { remindKey: opt?.key ?? "", remindAt, firedAt: null };
  await db.eventInterest.upsert({ where: { userId_eventId: { userId, eventId } }, create: { userId, eventId, ...data }, update: data });
}

/** Everything, for the admin dashboard (hidden and finished ones too). */
export async function adminEvents(): Promise<AdminEventDto[]> {
  const rows = await db.event.findMany({ where: { ownerId: null }, orderBy: { startsAt: "desc" }, take: 150 });
  const ids = rows.map((r: Row) => r.id);
  const [going, ratings] = await Promise.all([
    ids.length ? db.eventInterest.groupBy({ by: ["eventId"], where: { eventId: { in: ids } }, _count: { _all: true } }) : [],
    ratingSummaries("event", ids),
  ]);
  const goingBy = new Map((going as { eventId: string; _count: { _all: number } }[]).map((g) => [g.eventId, g._count._all]));
  return rows.map((r: Row) => ({ ...omitUserBits(toDto(r, { ...NONE, going: goingBy.get(r.id) ?? 0, rating: ratings.get(r.id) ?? NONE.rating })), status: r.status === "hidden" ? "hidden" : "published", createdAt: r.createdAt.getTime() }));
}

const omitUserBits = ({ friends: _f, personal: _p, goingMe: _g, remind: _r, ...rest }: EventDto) => rest;

export type EventInput = {
  id?: string;
  title: string;
  category: EventCategory;
  venue: string;
  address: string;
  lat: number;
  lng: number;
  startsAt: number;
  endsAt: number;
  summary: string;
  description: string;
  price: string;
  sponsor: string;
  promoted: boolean;
  link: string;
  stationIds: string[];
  status: "published" | "hidden";
  notify: boolean;
};

/** Checks what the admin typed and turns it into a clean EventInput. Says what is wrong in plain words. */
export function parseEvent(b: Record<string, unknown>): EventInput {
  const title = str(b.title, 3, 80);
  if (!title) throw bad("Give the event a name (3 to 80 characters).");
  const category = oneOf(b.category, CATEGORY_IDS) ?? "other";
  const venue = str(b.venue, 2, 80);
  if (!venue) throw bad("Say where it is, like the venue or hall (2 to 80 characters).");
  const address = str(b.address ?? "", 0, 120);
  if (address === null) throw bad("The address is too long (120 characters at most).");
  const problem = positionProblem(b.lat, b.lng);
  if (problem) throw bad(problem.replace("station's", "event's"));
  const startsAt = typeof b.startsAt === "number" ? b.startsAt : NaN;
  const endsAt = typeof b.endsAt === "number" ? b.endsAt : NaN;
  if (!Number.isFinite(startsAt) || !Number.isFinite(endsAt)) throw bad("Choose when it starts and when it ends.");
  if (endsAt <= startsAt) throw bad("It has to end after it starts.");
  if (endsAt - startsAt > 30 * DAY) throw bad("An event can run for 30 days at most.");
  const summary = str(b.summary ?? "", 0, 140);
  if (summary === null) throw bad("The short line is too long (140 characters at most).");
  const description = str(b.description ?? "", 0, 1500);
  if (description === null) throw bad("The description is too long (1500 characters at most).");
  const price = str(b.price ?? "", 0, 40);
  if (price === null) throw bad("The price note is too long (40 characters at most).");
  const sponsor = str(b.sponsor ?? "", 0, 60);
  if (sponsor === null) throw bad("The organiser name is too long (60 characters at most).");
  const link = str(b.link ?? "", 0, 200);
  if (link === null || (link !== "" && !safeLink(link))) throw bad("The web address must start with https://");
  const ids = Array.isArray(b.stationIds) ? b.stationIds.filter((x): x is string => typeof x === "string").slice(0, 12) : [];
  const id = b.id === undefined || b.id === null ? undefined : str(b.id, 1, 60) ?? undefined;
  if (b.id !== undefined && b.id !== null && !id) throw bad();
  return {
    id,
    title,
    category,
    venue,
    address,
    lat: Math.round((b.lat as number) * 1e6) / 1e6,
    lng: Math.round((b.lng as number) * 1e6) / 1e6,
    startsAt,
    endsAt,
    summary,
    description,
    price,
    sponsor,
    promoted: b.promoted === true,
    link,
    stationIds: Array.from(new Set(ids.map((x) => x.trim()).filter(Boolean))),
    status: b.status === "hidden" ? "hidden" : "published",
    notify: b.notify === true,
  };
}

async function checkStations(ids: string[]) {
  if (!ids.length) return;
  const found = await db.station.count({ where: { id: { in: ids } } });
  if (found !== ids.length) throw bad("One of those stations doesn't exist.");
}

/** Adds or changes an event. Returns its id. */
export async function saveEvent(admin: { id: string }, i: EventInput): Promise<string> {
  await checkStations(i.stationIds);
  const data = {
    title: i.title, category: i.category, venue: i.venue, address: i.address, lat: i.lat, lng: i.lng,
    startsAt: new Date(i.startsAt), endsAt: new Date(i.endsAt), summary: i.summary, description: i.description,
    price: i.price, sponsor: i.sponsor, promoted: i.promoted, link: i.link, stationIds: i.stationIds.join(","), status: i.status,
  };
  return db.$transaction(async (tx) => {
    let id = i.id;
    if (id) {
      const existing = await tx.event.findUnique({ where: { id } });
      if (!existing || existing.ownerId) throw new ApiError(404, "not_found", "That event no longer exists.");
      await tx.event.update({ where: { id }, data });
    } else {
      if (i.endsAt <= Date.now()) throw bad("That event has already finished. Choose a later time.");
      id = (await tx.event.create({ data })).id;
    }
    // a notification goes to every customer, but only if the admin asked for it and the event is visible
    if (i.notify && i.status === "published") {
      await tx.notification.create({
        data: {
          kind: "event",
          eventId: id,
          title: `${i.id ? "Updated" : "New"}: ${i.title}`,
          body: `${whenLong(i)} · ${i.venue}`,
        },
      });
    }
    await audit({ ...A(admin), action: i.id ? "event_updated" : "event_created", target: i.title, detail: `${i.venue}${i.promoted ? ", promoted" : ""}${i.status === "hidden" ? ", hidden" : ""}` }, tx);
    return id as string;
  });
}

export async function deleteEvent(admin: { id: string }, id: string): Promise<void> {
  await db.$transaction(async (tx) => {
    const ev = await tx.event.findUnique({ where: { id } });
    if (!ev) throw new ApiError(404, "not_found", "That event no longer exists.");
    await tx.notification.deleteMany({ where: { eventId: id } });
    await tx.eventInterest.deleteMany({ where: { eventId: id } });
    await tx.review.deleteMany({ where: { targetKind: "event", targetId: id } });
    await tx.post.deleteMany({ where: { targetKind: "event", targetId: id } });
    await tx.event.delete({ where: { id } });
    await audit({ ...A(admin), action: "event_deleted", target: ev.title }, tx);
  });
}

export async function setPoster(admin: { id: string }, id: string, bytes: Uint8Array | null): Promise<void> {
  await db.$transaction(async (tx) => {
    const ev = await tx.event.findUnique({ where: { id } });
    if (!ev) throw new ApiError(404, "not_found", "That event no longer exists.");
    if (bytes) {
      await tx.eventPoster.upsert({ where: { eventId: id }, create: { eventId: id, data: Buffer.from(bytes) }, update: { data: Buffer.from(bytes) } });
      // the number only grows (removed = 0 or less), so a new poster never reuses an address the browser has cached
      await tx.event.update({ where: { id }, data: { posterVer: Math.abs(ev.posterVer) + 1 } });
    } else {
      await tx.eventPoster.deleteMany({ where: { eventId: id } });
      await tx.event.update({ where: { id }, data: { posterVer: -Math.abs(ev.posterVer) } });
    }
    await audit({ ...A(admin), action: bytes ? "event_poster_set" : "event_poster_removed", target: ev.title }, tx);
  });
}

/* ------------------------------------------------------------------ notifications */

/** The customer's notifications (their own and the ones for everyone, last 30 days) and how many are unread. */
export async function notificationsFor(userId: string): Promise<{ items: NotificationDto[]; unread: number }> {
  await fireReminders(userId);
  const user = await db.user.findUnique({ where: { id: userId }, select: { createdAt: true, notifSeenAt: true } });
  if (!user) return { items: [], unread: 0 };
  const seen = (user.notifSeenAt ?? user.createdAt).getTime();
  const rows = await db.notification.findMany({
    where: { OR: [{ userId: null }, { userId }], createdAt: { gte: new Date(Date.now() - 30 * DAY) } },
    orderBy: { createdAt: "desc" },
    take: 40,
  });
  const items: NotificationDto[] = rows.map((n: { id: string; kind: string; title: string; body: string; eventId: string | null; placeId: string | null; personId: string | null; createdAt: Date }) => ({
    id: n.id,
    kind: n.kind === "event" || n.kind === "place" || n.kind === "reminder" || n.kind === "friend" || n.kind === "follow" || n.kind === "family" ? n.kind : "info",
    title: n.title,
    body: n.body,
    eventId: n.eventId,
    placeId: n.placeId,
    personId: n.personId,
    at: n.createdAt.getTime(),
    unread: n.createdAt.getTime() > seen,
  }));
  return { items, unread: items.filter((n) => n.unread).length };
}

export async function markNotificationsSeen(userId: string): Promise<void> {
  await db.user.update({ where: { id: userId }, data: { notifSeenAt: new Date() } });
}

/**
 * Reminders the person asked for whose time has come become notifications (their own, not sent to everyone).
 * There is no background job: this runs whenever the app asks for the notifications, which it does every minute while open.
 */
async function fireReminders(userId: string): Promise<void> {
  const now = new Date();
  const due = await db.eventInterest.findMany({ where: { userId, remindAt: { lte: now }, firedAt: null }, take: 20 });
  for (const d of due as { id: string; eventId: string }[]) {
    const ev = await db.event.findUnique({ where: { id: d.eventId } });
    await db.$transaction(async (tx) => {
      // the claim comes first, so two requests at once can't send the reminder twice
      const claimed = await tx.eventInterest.updateMany({ where: { id: d.id, firedAt: null }, data: { firedAt: now } });
      if (claimed.count === 1 && ev && ev.status === "published" && ev.endsAt.getTime() > now.getTime()) {
        const started = ev.startsAt.getTime() <= now.getTime();
        await tx.notification.create({
          data: {
            userId,
            kind: "reminder",
            eventId: ev.id,
            title: started ? `On now: ${ev.title}` : `Coming up: ${ev.title}`,
            body: `${whenLong({ startsAt: ev.startsAt.getTime(), endsAt: ev.endsAt.getTime() })} · ${ev.venue}`,
          },
        });
      }
    });
  }
}
