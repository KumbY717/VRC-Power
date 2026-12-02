import { createHash, randomInt } from "node:crypto";
import type { EventCategory, PeopleState, PersonDto, PersonLite, PersonProfileDto, ProfileMemoryDto, TargetKind } from "@/lib/appTypes";
import { CATEGORY_IDS } from "@/lib/eventInfo";
import { shortName } from "@/lib/placeInfo";
import { db } from "./db";
import { ApiError, bad } from "./http";

const DAY = 86_400_000;
const MAX_PENDING_OUT = 50;
const MAX_FOLLOWING = 500;

/** Same person, same colour and cartoon face every time, without giving anything away about them. */
export const toneOf = (userId: string): number => parseInt(createHash("sha256").update(userId).digest("hex").slice(0, 4), 16) % 6;

type U = { id: string; name: string; tag?: string | null };
export const lite = (u: U): PersonLite => ({ id: u.id, name: shortName(u.name), tone: toneOf(u.id) });
const withTag = (u: U): PersonDto => ({ ...lite(u), ...(u.tag ? { tag: u.tag } : {}) });
const isUnique = (e: unknown) => typeof e === "object" && e !== null && (e as { code?: string }).code === "P2002";

/** People lookup by id (active customers only), keyed by id. */
export async function liteUsers(ids: string[]): Promise<Map<string, PersonLite>> {
  const out = new Map<string, PersonLite>();
  const list = Array.from(new Set(ids));
  if (!list.length) return out;
  const rows: U[] = await db.user.findMany({ where: { id: { in: list }, status: "active" }, select: { id: true, name: true } });
  for (const r of rows) out.set(r.id, lite(r));
  return out;
}

/* ------------------------------------------------------------------ the friend tag */

export const TAG_RE = /^[a-z0-9]{1,12}\.\d{4}$/;
export function normalizeTag(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const t = v.trim().replace(/^@/, "").toLowerCase();
  return TAG_RE.test(t) ? t : null;
}

/** Everyone gets a friend tag like "tendai.4821", made the first time it is needed. */
export async function ensureTag(userId: string): Promise<string> {
  const u = await db.user.findUnique({ where: { id: userId }, select: { tag: true, name: true } });
  if (!u) throw new ApiError(404, "not_found", "Account not found.");
  if (u.tag) return u.tag;
  const base = (u.name.trim().split(/\s+/)[0] ?? "").normalize("NFD").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 12) || "vrc";
  for (let i = 0; i < 12; i++) {
    const tag = `${base}.${randomInt(1000, 10000)}`;
    try {
      await db.user.update({ where: { id: userId }, data: { tag } });
      return tag;
    } catch (e) {
      if (!isUnique(e)) throw e;
    }
  }
  throw new ApiError(500, "server", "Couldn't make your friend tag just now. Please try again.");
}

/* ------------------------------------------------------------------ who is connected to whom */

/** The family this person belongs to (active members only), or null. */
export async function familyIdOf(userId: string): Promise<string | null> {
  const m: { familyId: string } | null = await db.familyMember.findFirst({ where: { userId, status: "active" }, select: { familyId: true } });
  return m?.familyId ?? null;
}

/** The other active members of the person's family. They count as friends of each other without asking. */
export async function familyMemberIds(userId: string): Promise<string[]> {
  const fid = await familyIdOf(userId);
  if (!fid) return [];
  const rows: { userId: string }[] = await db.familyMember.findMany({ where: { familyId: fid, status: "active", NOT: { userId } }, select: { userId: true }, take: 20 });
  return rows.map((r) => r.userId);
}

export async function friendIds(userId: string): Promise<string[]> {
  const [rows, kin]: [{ requesterId: string; addresseeId: string }[], string[]] = await Promise.all([
    db.friend.findMany({
      where: { status: "accepted", OR: [{ requesterId: userId }, { addresseeId: userId }] },
      select: { requesterId: true, addresseeId: true },
      take: 1000,
    }),
    familyMemberIds(userId),
  ]);
  return Array.from(new Set([...rows.map((r) => (r.requesterId === userId ? r.addresseeId : r.requesterId)), ...kin]));
}

export async function followingIds(userId: string): Promise<string[]> {
  const rows: { followeeId: string }[] = await db.follow.findMany({ where: { followerId: userId }, select: { followeeId: true }, take: 1000 });
  return rows.map((r) => r.followeeId);
}

export async function areFriends(a: string, b: string): Promise<boolean> {
  if ((await db.friend.count({ where: { status: "accepted", OR: [{ requesterId: a, addresseeId: b }, { requesterId: b, addresseeId: a }] } })) > 0) return true;
  return sameFamily(a, b);
}

export async function sameFamily(a: string, b: string): Promise<boolean> {
  const fa = await familyIdOf(a);
  if (!fa) return false;
  return (await db.familyMember.count({ where: { familyId: fa, userId: b, status: "active" } })) > 0;
}

/** The whole picture for the friends screen and for the follow / friend buttons everywhere else. */
export async function peopleState(userId: string): Promise<PeopleState> {
  const kinIds = await familyMemberIds(userId);
  const [tag, rows, following, followers] = await Promise.all([
    ensureTag(userId),
    db.friend.findMany({ where: { OR: [{ requesterId: userId }, { addresseeId: userId }] }, take: 1000, orderBy: { createdAt: "desc" } }) as Promise<{ requesterId: string; addresseeId: string; status: string }[]>,
    db.follow.findMany({ where: { followerId: userId }, select: { followeeId: true }, take: 300, orderBy: { createdAt: "desc" } }) as Promise<{ followeeId: string }[]>,
    db.follow.findMany({ where: { followeeId: userId }, select: { followerId: true }, take: 300, orderBy: { createdAt: "desc" } }) as Promise<{ followerId: string }[]>,
  ]);
  const other = (r: { requesterId: string; addresseeId: string }) => (r.requesterId === userId ? r.addresseeId : r.requesterId);
  const ids = [...rows.map(other), ...following.map((f) => f.followeeId), ...followers.map((f) => f.followerId), ...kinIds, userId];
  const users: U[] = await db.user.findMany({ where: { id: { in: Array.from(new Set(ids)) }, status: "active" }, select: { id: true, name: true, tag: true } });
  const by = new Map(users.map((u) => [u.id, u]));
  const pick = (id: string, showTag: boolean): PersonDto | null => {
    const u = by.get(id);
    return u ? (showTag ? withTag(u) : lite(u)) : null;
  };
  const keep = (l: (PersonDto | null)[]) => l.filter((x): x is PersonDto => !!x);
  const me = by.get(userId);
  return {
    me: { ...lite(me ?? { id: userId, name: "You" }), tag },
    friends: keep(
      Array.from(new Set([...rows.filter((r) => r.status === "accepted").map(other), ...kinIds])).map((id) => {
        const p = pick(id, true);
        return p && kinIds.includes(id) ? { ...p, kin: true } : p;
      })
    ),
    incoming: keep(rows.filter((r) => r.status === "pending" && r.addresseeId === userId).map((r) => pick(r.requesterId, false))),
    outgoing: keep(rows.filter((r) => r.status === "pending" && r.requesterId === userId).map((r) => pick(r.addresseeId, false))),
    following: keep(following.map((f) => pick(f.followeeId, false))),
    followers: keep(followers.map((f) => pick(f.followerId, false))),
  };
}

/* ------------------------------------------------------------------ actions */

async function person(id: string): Promise<{ id: string; name: string; role: string; status: string }> {
  const u = await db.user.findUnique({ where: { id }, select: { id: true, name: true, role: true, status: true } });
  if (!u || u.role !== "customer" || u.status !== "active") throw new ApiError(404, "not_found", "That person isn't on VRC Power.");
  return u;
}

/** One note per person and kind per day, so tapping a button again and again can't pile up notifications. */
async function notifyOnce(toUserId: string, kind: "friend" | "follow", about: { id: string; name: string }, title: string) {
  const dup = await db.notification.count({ where: { userId: toUserId, kind, personId: about.id, createdAt: { gte: new Date(Date.now() - DAY) } } });
  if (dup) return;
  await db.notification.create({ data: { userId: toUserId, kind, title, body: "", personId: about.id } });
}

export async function setFollow(userId: string, id: string, on: boolean): Promise<void> {
  if (id === userId) throw bad("You can't follow yourself.");
  const target = await person(id);
  if (!on) {
    await db.follow.deleteMany({ where: { followerId: userId, followeeId: id } });
    return;
  }
  if ((await db.follow.count({ where: { followerId: userId } })) >= MAX_FOLLOWING) throw bad("You're following a lot of people. Unfollow someone first.");
  const had = await db.follow.findUnique({ where: { followerId_followeeId: { followerId: userId, followeeId: id } } });
  if (had) return;
  await db.follow.create({ data: { followerId: userId, followeeId: id } });
  const me = await db.user.findUnique({ where: { id: userId }, select: { name: true } });
  await notifyOnce(target.id, "follow", { id: userId, name: me?.name ?? "" }, `${shortName(me?.name ?? "Someone")} started following you`);
}

async function befriend(a: string, b: string) {
  // friends follow each other
  for (const [x, y] of [[a, b], [b, a]]) {
    await db.follow.upsert({ where: { followerId_followeeId: { followerId: x, followeeId: y } }, create: { followerId: x, followeeId: y }, update: {} });
  }
}

/** Sends a friend request by id (from a profile) or by friend tag. If they already asked you, you become friends. */
export async function requestFriend(userId: string, by: { id?: string; tag?: string }): Promise<{ status: "sent" | "friends" }> {
  let id = by.id;
  if (!id) {
    const tag = normalizeTag(by.tag);
    if (!tag) throw bad("That doesn't look like a friend tag. They look like tendai.4821");
    const u = await db.user.findUnique({ where: { tag }, select: { id: true } });
    if (!u) throw new ApiError(404, "not_found", "No one has that friend tag.");
    id = u.id;
  }
  if (id === userId) throw bad("That's your own tag.");
  const target = await person(id);
  const rows: { requesterId: string; addresseeId: string; status: string }[] = await db.friend.findMany({
    where: { OR: [{ requesterId: userId, addresseeId: id }, { requesterId: id, addresseeId: userId }] },
  });
  const mine = rows.find((r) => r.requesterId === userId);
  const theirs = rows.find((r) => r.requesterId === id);
  if (rows.some((r) => r.status === "accepted")) throw bad("You're already friends.");
  if (theirs) {
    await respondFriend(userId, id, true);
    return { status: "friends" };
  }
  if (mine) throw bad("You already sent them a request.");
  if ((await db.friend.count({ where: { requesterId: userId, status: "pending" } })) >= MAX_PENDING_OUT) throw bad("You have a lot of requests waiting. Wait for some answers first.");
  await db.friend.create({ data: { requesterId: userId, addresseeId: id } });
  const me = await db.user.findUnique({ where: { id: userId }, select: { name: true } });
  await notifyOnce(target.id, "friend", { id: userId, name: me?.name ?? "" }, `${shortName(me?.name ?? "Someone")} sent you a friend request`);
  return { status: "sent" };
}

export async function respondFriend(userId: string, fromId: string, accept: boolean): Promise<void> {
  const row = await db.friend.findUnique({ where: { requesterId_addresseeId: { requesterId: fromId, addresseeId: userId } } });
  if (!row || row.status !== "pending") throw new ApiError(404, "not_found", "That request isn't there any more.");
  if (!accept) {
    await db.friend.delete({ where: { requesterId_addresseeId: { requesterId: fromId, addresseeId: userId } } });
    return;
  }
  await db.friend.update({ where: { requesterId_addresseeId: { requesterId: fromId, addresseeId: userId } }, data: { status: "accepted", respondedAt: new Date() } });
  await befriend(userId, fromId);
  const me = await db.user.findUnique({ where: { id: userId }, select: { name: true } });
  await notifyOnce(fromId, "friend", { id: userId, name: me?.name ?? "" }, `${shortName(me?.name ?? "Someone")} accepted your friend request`);
}

/** Unfriend, or take back a request you sent. Follows stay as they are. */
export async function removeFriend(userId: string, id: string): Promise<void> {
  await db.friend.deleteMany({ where: { OR: [{ requesterId: userId, addresseeId: id }, { requesterId: id, addresseeId: userId, status: "accepted" }] } });
}

/* ------------------------------------------------------------------ profiles */

export async function profileOf(viewerId: string, id: string): Promise<PersonProfileDto> {
  const u = await db.user.findUnique({ where: { id }, select: { id: true, name: true, role: true, status: true, tag: true } });
  if (!u || u.role !== "customer" || u.status !== "active") throw new ApiError(404, "not_found", "That person isn't on VRC Power.");
  const self = id === viewerId;
  const [rows, following, followsYou, followers, followingN, friendsN] = await Promise.all([
    self ? [] : (db.friend.findMany({ where: { OR: [{ requesterId: viewerId, addresseeId: id }, { requesterId: id, addresseeId: viewerId }] } }) as Promise<{ requesterId: string; status: string }[]>),
    self ? 0 : db.follow.count({ where: { followerId: viewerId, followeeId: id } }),
    self ? 0 : db.follow.count({ where: { followerId: id, followeeId: viewerId } }),
    db.follow.count({ where: { followeeId: id } }),
    db.follow.count({ where: { followerId: id } }),
    db.friend.count({ where: { status: "accepted", OR: [{ requesterId: id }, { addresseeId: id }] } }),
  ]);
  const friend = rows.some((r: { status: string }) => r.status === "accepted") || (!self && (await sameFamily(viewerId, id)));
  const requestSent = rows.some((r: { status: string; requesterId: string }) => r.status === "pending" && r.requesterId === viewerId);
  const requestReceived = rows.some((r: { status: string; requesterId: string }) => r.status === "pending" && r.requesterId === id);

  const posts: { id: string; targetKind: string; targetId: string; text: string; photoCount: number; createdAt: Date }[] = await db.post.findMany({
    where: { userId: id, status: "visible" },
    orderBy: { createdAt: "desc" },
    take: 12,
    select: { id: true, targetKind: true, targetId: true, text: true, photoCount: true, createdAt: true },
  });
  const placeIds = posts.filter((p) => p.targetKind === "place").map((p) => p.targetId);
  const eventIds = posts.filter((p) => p.targetKind === "event").map((p) => p.targetId);
  const [places, events] = await Promise.all([
    placeIds.length ? db.place.findMany({ where: { id: { in: placeIds }, status: "published" }, select: { id: true, name: true } }) : [],
    eventIds.length ? db.event.findMany({ where: { id: { in: eventIds }, status: "published", ownerId: null }, select: { id: true, title: true } }) : [],
  ]);
  const names = new Map<string, string>();
  for (const p of places as { id: string; name: string }[]) names.set(`place:${p.id}`, p.name);
  for (const e of events as { id: string; title: string }[]) names.set(`event:${e.id}`, e.title);
  const memories: ProfileMemoryDto[] = posts
    .filter((p) => names.has(`${p.targetKind}:${p.targetId}`))
    .map((p) => ({ id: p.id, kind: p.targetKind as TargetKind, targetId: p.targetId, title: names.get(`${p.targetKind}:${p.targetId}`)!, text: p.text, photos: p.photoCount, at: p.createdAt.getTime() }));

  let plans: PersonProfileDto["plans"] = [];
  if (self || friend) {
    const going: { eventId: string }[] = await db.eventInterest.findMany({ where: { userId: id }, select: { eventId: true }, take: 100 });
    if (going.length) {
      const evs: { id: string; title: string; venue: string; startsAt: Date; endsAt: Date; category: string }[] = await db.event.findMany({
        where: { id: { in: going.map((g) => g.eventId) }, status: "published", ownerId: null, endsAt: { gte: new Date() } },
        orderBy: { startsAt: "asc" },
        take: 6,
        select: { id: true, title: true, venue: true, startsAt: true, endsAt: true, category: true },
      });
      plans = evs.map((e) => ({ id: e.id, title: e.title, venue: e.venue, startsAt: e.startsAt.getTime(), endsAt: e.endsAt.getTime(), category: ((CATEGORY_IDS as string[]).includes(e.category) ? e.category : "other") as EventCategory }));
    }
  }
  return {
    person: self || friend ? withTag({ ...u, tag: self ? await ensureTag(id) : u.tag }) : lite(u),
    self,
    friend,
    requestSent,
    requestReceived,
    following: following > 0,
    followsYou: followsYou > 0,
    counts: { followers, following: followingN, friends: friendsN },
    memories,
    plans,
  };
}
