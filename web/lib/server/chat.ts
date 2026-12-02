import type { ChatCardDto, ChatKind, ChatListDto, MessageDto, PersonLite, ThreadDto, ThreadHead, ThreadViewDto } from "@/lib/appTypes";
import { db } from "./db";
import { ApiError, bad, str } from "./http";
import { areFriends, familyIdOf, friendIds, lite, liteUsers, sameFamily } from "./people";
import { creditCash, lockWallet, spendCash } from "./wallet";

// Chat between friends and inside a family. Plain polling, no sockets. Photos are small JPEGs kept in the database.

export const MAX_CHAT_PHOTO = 400_000;
const MIN_SEND = 50; // cents
const MAX_SEND = 5_000;
const DAILY_SEND = 10_000;
const DAY = 86_400_000;

type Row = { id: string; senderId: string; toUserId: string | null; familyId: string | null; kind: string; text: string; refId: string | null; amountCents: number | null; createdAt: Date };
const SELECT = { id: true, senderId: true, toUserId: true, familyId: true, kind: true, text: true, refId: true, amountCents: true, createdAt: true } as const;
const KINDS: ChatKind[] = ["text", "photo", "moment", "credits", "event", "place", "station"];

export type Peer = { kind: "dm"; userId: string } | { kind: "family"; familyId: string };
export function parseKey(v: unknown): Peer {
  if (typeof v !== "string") throw bad();
  if (v.startsWith("u:") && v.length <= 64) return { kind: "dm", userId: v.slice(2) };
  if (v.startsWith("f:") && v.length <= 64) return { kind: "family", familyId: v.slice(2) };
  throw bad();
}

/** Throws unless the person may chat with this peer. */
async function authorize(userId: string, peer: Peer): Promise<void> {
  if (peer.kind === "dm") {
    if (peer.userId === userId || !(await areFriends(userId, peer.userId))) throw new ApiError(403, "forbidden", "You can only chat with friends.");
  } else if ((await familyIdOf(userId)) !== peer.familyId) throw new ApiError(403, "forbidden", "That isn't your family.");
}

/* ------------------------------------------------------------------ turning rows into what the app shows */

async function toDtos(viewerId: string, rows: Row[]): Promise<MessageDto[]> {
  const ids = (k: ChatKind) => Array.from(new Set(rows.filter((r) => r.kind === k && r.refId).map((r) => r.refId as string)));
  const [people, events, places, stations, posts]: [Map<string, PersonLite>, { id: string; title: string; venue: string; category: string; startsAt: Date; endsAt: Date; ownerId: string | null; visibility: string; status: string }[], { id: string; name: string; category: string; address: string; status: string }[], { id: string; name: string; venue: string }[], { id: string; text: string; photoCount: number; targetKind: string; targetId: string; status: string }[]] = await Promise.all([
    liteUsers(rows.map((r) => r.senderId)),
    ids("event").length ? db.event.findMany({ where: { id: { in: ids("event") } }, select: { id: true, title: true, venue: true, category: true, startsAt: true, endsAt: true, ownerId: true, visibility: true, status: true } }) : [],
    ids("place").length ? db.place.findMany({ where: { id: { in: ids("place") } }, select: { id: true, name: true, category: true, address: true, status: true } }) : [],
    ids("station").length ? db.station.findMany({ where: { id: { in: ids("station") } }, select: { id: true, name: true, venue: true } }) : [],
    ids("moment").length ? db.post.findMany({ where: { id: { in: ids("moment") } }, select: { id: true, text: true, photoCount: true, targetKind: true, targetId: true, status: true } }) : [],
  ]);
  const evBy = new Map(events.map((e) => [e.id, e]));
  const plBy = new Map(places.map((p) => [p.id, p]));
  const stBy = new Map(stations.map((s) => [s.id, s]));
  const poBy = new Map(posts.map((p) => [p.id, p]));
  const tIds = (k: string) => posts.filter((p) => p.targetKind === k).map((p) => p.targetId);
  const [tEv, tPl]: [{ id: string; title: string }[], { id: string; name: string }[]] = await Promise.all([
    tIds("event").length ? db.event.findMany({ where: { id: { in: tIds("event") } }, select: { id: true, title: true } }) : [],
    tIds("place").length ? db.place.findMany({ where: { id: { in: tIds("place") } }, select: { id: true, name: true } }) : [],
  ]);
  const tName = new Map<string, string>([...tEv.map((e) => [`event:${e.id}`, e.title] as [string, string]), ...tPl.map((p) => [`place:${p.id}`, p.name] as [string, string])]);

  return rows.map((r): MessageDto => {
    let card: ChatCardDto | null = null;
    const kind = (KINDS.includes(r.kind as ChatKind) ? r.kind : "text") as ChatKind;
    if (kind === "event" && r.refId) {
      const e = evBy.get(r.refId);
      if (e && e.status === "published" && !(e.ownerId && e.ownerId !== viewerId && e.ownerId !== r.senderId) && e.visibility !== "private") card = { title: e.title, sub: e.venue && e.venue !== "Anywhere" ? e.venue : "", category: e.category, startsAt: e.startsAt.getTime(), endsAt: e.endsAt.getTime() };
      else if (e && e.ownerId === viewerId) card = { title: e.title, sub: e.venue, category: e.category, startsAt: e.startsAt.getTime(), endsAt: e.endsAt.getTime() };
    } else if (kind === "place" && r.refId) {
      const p = plBy.get(r.refId);
      if (p && p.status === "published") card = { title: p.name, sub: p.address, category: p.category };
    } else if (kind === "station" && r.refId) {
      const s = stBy.get(r.refId);
      if (s) card = { title: s.name, sub: s.venue };
    } else if (kind === "moment" && r.refId) {
      const p = poBy.get(r.refId);
      if (p && (p.status === "visible" || r.senderId === viewerId)) {
        const k = p.targetKind === "event" ? "event" : "place";
        card = { title: tName.get(`${k}:${p.targetId}`) ?? "A memory", sub: p.text, photos: p.photoCount, target: { kind: k, id: p.targetId } };
      }
    }
    return {
      id: r.id,
      mine: r.senderId === viewerId,
      from: people.get(r.senderId) ?? { id: r.senderId, name: "Someone", tone: 0 },
      kind,
      text: r.text,
      refId: r.refId,
      amount: r.amountCents === null ? null : r.amountCents / 100,
      photo: kind === "photo",
      at: r.createdAt.getTime(),
      card,
    };
  });
}

/* ------------------------------------------------------------------ the list of chats */

export async function chatList(userId: string): Promise<ChatListDto> {
  const [friends, fid] = await Promise.all([friendIds(userId), familyIdOf(userId)]);
  const where = { OR: [{ senderId: userId, NOT: { toUserId: null } }, { toUserId: userId }, ...(fid ? [{ familyId: fid }] : [])] };
  const [rows, reads, users, fam]: [Row[], { peer: string; seenAt: Date }[], { id: string; name: string; tag: string | null }[], { id: string; name: string } | null] = await Promise.all([
    db.message.findMany({ where, orderBy: { createdAt: "desc" }, take: 500, select: SELECT }),
    db.chatRead.findMany({ where: { userId } }),
    friends.length ? db.user.findMany({ where: { id: { in: friends }, status: "active" }, select: { id: true, name: true, tag: true } }) : [],
    fid ? db.family.findUnique({ where: { id: fid }, select: { id: true, name: true } }) : null,
  ]);
  const seen = new Map(reads.map((r) => [r.peer, r.seenAt.getTime()]));
  const keyOf = (r: Row) => (r.familyId ? `f:${r.familyId}` : `u:${r.senderId === userId ? r.toUserId : r.senderId}`);
  const lastBy = new Map<string, Row>();
  const unreadBy = new Map<string, number>();
  for (const r of rows) {
    const k = keyOf(r);
    if (!lastBy.has(k)) lastBy.set(k, r);
    if (r.senderId !== userId && r.createdAt.getTime() > (seen.get(k) ?? 0)) unreadBy.set(k, (unreadBy.get(k) ?? 0) + 1);
  }
  const lastDtos = await toDtos(userId, Array.from(lastBy.values()));
  const lastDto = new Map(Array.from(lastBy.keys()).map((k, i) => [k, lastDtos[i]]));
  const kin = new Set(fid ? (await db.familyMember.findMany({ where: { familyId: fid, status: "active" }, select: { userId: true } })).map((m: { userId: string }) => m.userId) : []);

  const threads: ThreadDto[] = users.map((u) => {
    const key = `u:${u.id}`;
    return { key, kind: "dm", id: u.id, name: lite(u).name, tone: lite(u).tone, ...(u.tag ? { tag: u.tag } : {}), kin: kin.has(u.id), last: lastDto.get(key) ?? null, unread: unreadBy.get(key) ?? 0 };
  });
  if (fam) {
    const key = `f:${fam.id}`;
    threads.push({ key, kind: "family", id: fam.id, name: fam.name, tone: 0, kin: true, last: lastDto.get(key) ?? null, unread: unreadBy.get(key) ?? 0 });
  }
  threads.sort((a, b) => (b.last?.at ?? 0) - (a.last?.at ?? 0) || a.name.localeCompare(b.name));
  return { threads, unread: threads.reduce((n, t) => n + t.unread, 0) };
}

/* ------------------------------------------------------------------ one chat */

async function head(userId: string, peer: Peer): Promise<ThreadHead> {
  if (peer.kind === "family") {
    const f: { id: string; name: string } | null = await db.family.findUnique({ where: { id: peer.familyId }, select: { id: true, name: true } });
    if (!f) throw new ApiError(404, "not_found", "That family isn't there any more.");
    return { key: `f:${f.id}`, kind: "family", id: f.id, name: f.name, tone: 0, kin: true };
  }
  const u: { id: string; name: string; tag: string | null } | null = await db.user.findUnique({ where: { id: peer.userId }, select: { id: true, name: true, tag: true } });
  if (!u) throw new ApiError(404, "not_found", "That person isn't on VRC Power.");
  return { key: `u:${u.id}`, kind: "dm", id: u.id, name: lite(u).name, tone: lite(u).tone, ...(u.tag ? { tag: u.tag } : {}), kin: await sameFamily(userId, u.id) };
}

/** The latest messages of a chat (or only the ones after `after`), and the chat counts as read. */
export async function openThread(userId: string, key: unknown, after?: number): Promise<ThreadViewDto> {
  const peer = parseKey(key);
  await authorize(userId, peer);
  const base =
    peer.kind === "dm"
      ? { OR: [{ senderId: userId, toUserId: peer.userId }, { senderId: peer.userId, toUserId: userId }] }
      : { familyId: peer.familyId };
  const rows: Row[] = await db.message.findMany({
    where: after && Number.isFinite(after) ? { AND: [base, { createdAt: { gt: new Date(after) } }] } : base,
    orderBy: { createdAt: "desc" },
    take: 100,
    select: SELECT,
  });
  rows.reverse();
  const peerKey = peer.kind === "dm" ? `u:${peer.userId}` : `f:${peer.familyId}`;
  await db.chatRead.upsert({ where: { userId_peer: { userId, peer: peerKey } }, create: { userId, peer: peerKey }, update: { seenAt: new Date() } });
  return { thread: await head(userId, peer), messages: await toDtos(userId, rows) };
}

/* ------------------------------------------------------------------ sending */

export type SendInput = { kind: ChatKind; text?: unknown; refId?: unknown; amount?: unknown };

function target(peer: Peer) {
  return peer.kind === "dm" ? { toUserId: peer.userId, familyId: null } : { toUserId: null, familyId: peer.familyId };
}

export async function sendMessage(userId: string, key: unknown, input: SendInput): Promise<MessageDto> {
  const peer = parseKey(key);
  await authorize(userId, peer);
  const kind = KINDS.includes(input.kind) && input.kind !== "photo" ? input.kind : null;
  if (!kind) throw bad();
  const clean = (v: unknown, max: number) => str(typeof v === "string" ? v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "") : "", 0, max);
  let row: Row;

  if (kind === "text") {
    const text = clean(input.text, 1000);
    if (!text) throw bad("Write a message first (up to 1000 characters).");
    row = await db.message.create({ data: { senderId: userId, kind, text, ...target(peer) }, select: SELECT });
  } else if (kind === "credits") {
    if (peer.kind !== "dm") throw bad("Credits can only be sent to one person.");
    const cents = typeof input.amount === "number" ? Math.round(input.amount * 100) : NaN;
    if (!Number.isFinite(cents) || cents < MIN_SEND || cents > MAX_SEND) throw bad(`Send from $${MIN_SEND / 100} to $${MAX_SEND / 100} at a time.`);
    const note = clean(input.text, 140);
    if (note === null) throw bad("Keep the note under 140 characters.");
    const sent = await db.ledgerEntry.aggregate({ _sum: { amountCents: true }, where: { userId, kind: "gift", amountCents: { lt: 0 }, at: { gte: new Date(Date.now() - DAY) } } });
    if (-(sent._sum.amountCents ?? 0) + cents > DAILY_SEND) throw bad(`You can send up to $${DAILY_SEND / 100} a day.`);
    const names: { id: string; name: string }[] = await db.user.findMany({ where: { id: { in: [userId, peer.userId] } }, select: { id: true, name: true } });
    const nameOf = (id: string) => lite(names.find((n) => n.id === id) ?? { id, name: "A friend" }).name;
    row = await db.$transaction(async (tx) => {
      const [a, b] = [userId, peer.userId].sort();
      await lockWallet(tx, a);
      await lockWallet(tx, b);
      const m: Row = await tx.message.create({ data: { senderId: userId, kind, text: note, amountCents: cents, toUserId: peer.userId }, select: SELECT });
      await spendCash(tx, userId, cents, { kind: "gift", title: `Sent to ${nameOf(peer.userId)}`, note, refId: `${m.id}:out` });
      await creditCash(tx, peer.userId, cents, { kind: "gift", title: `From ${nameOf(userId)}`, note, refId: `${m.id}:in` });
      return m;
    });
  } else {
    const refId = str(input.refId, 1, 60);
    if (!refId) throw bad();
    let text = "";
    if (kind === "moment") {
      const p: { userId: string; text: string; status: string } | null = await db.post.findUnique({ where: { id: refId }, select: { userId: true, text: true, status: true } });
      if (!p || p.userId !== userId || p.status !== "visible") throw bad("Pick one of your own memories.");
      text = p.text;
    } else if (kind === "event") {
      const e: { ownerId: string | null; visibility: string; status: string } | null = await db.event.findUnique({ where: { id: refId }, select: { ownerId: true, visibility: true, status: true } });
      if (!e || e.status !== "published") throw bad("That event isn't available.");
      if (e.ownerId) {
        if (e.ownerId !== userId && !(await areFriends(userId, e.ownerId))) throw bad("That event isn't available.");
        if (e.visibility === "private") throw bad("That event is only visible to you. Change it to share with friends first.");
        if (e.visibility === "family" && peer.kind !== "family") throw bad("That's a family event. You can share it in the family chat.");
      }
    } else if (kind === "place") {
      if (!(await db.place.count({ where: { id: refId, status: "published" } }))) throw bad("That place isn't available.");
    } else if (kind === "station") {
      if (!(await db.station.count({ where: { id: refId } }))) throw bad("That station isn't available.");
    }
    row = await db.message.create({ data: { senderId: userId, kind, refId, text, ...target(peer) }, select: SELECT });
  }
  return (await toDtos(userId, [row]))[0];
}

function looksLikeJpeg(b: Uint8Array): boolean {
  return b.length > 200 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff && b[b.length - 2] === 0xff && b[b.length - 1] === 0xd9;
}

export async function sendPhoto(userId: string, key: unknown, caption: unknown, bytes: Uint8Array): Promise<MessageDto> {
  const peer = parseKey(key);
  await authorize(userId, peer);
  if (bytes.length > MAX_CHAT_PHOTO) throw new ApiError(413, "bad_request", "That picture is too big.");
  if (!looksLikeJpeg(bytes)) throw bad("That picture can't be used.");
  const text = str(typeof caption === "string" ? caption : "", 0, 300);
  if (text === null) throw bad("Keep the caption under 300 characters.");
  const row: Row = await db.message.create({ data: { senderId: userId, kind: "photo", text, photo: Buffer.from(bytes), ...target(peer) }, select: SELECT });
  return (await toDtos(userId, [row]))[0];
}

/** The picture of a photo message, only for the people in that chat. */
export async function messagePhoto(userId: string, id: string): Promise<Uint8Array | null> {
  const m: { senderId: string; toUserId: string | null; familyId: string | null; photo: Uint8Array | null } | null = await db.message.findUnique({ where: { id }, select: { senderId: true, toUserId: true, familyId: true, photo: true } });
  if (!m || !m.photo) return null;
  const ok = m.senderId === userId || m.toUserId === userId || (m.familyId !== null && (await familyIdOf(userId)) === m.familyId);
  return ok ? new Uint8Array(m.photo) : null;
}
