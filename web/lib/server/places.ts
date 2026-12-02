import type { AdminPlaceDto, PersonLite, PlaceCategory, PlaceDto } from "@/lib/appTypes";
import { safeLink } from "@/lib/eventInfo";
import { positionProblem } from "@/lib/geo";
import { PLACE_CATEGORY_IDS } from "@/lib/placeInfo";
import { audit } from "./audit";
import { db } from "./db";
import { ApiError, bad, oneOf, str } from "./http";
import { friendIds, liteUsers } from "./people";
import { memoryCounts, ratingSummaries } from "./social";

const A = (a: { id: string }) => ({ actorId: a.id, actorRole: "admin" });

type Row = {
  id: string; name: string; category: string; summary: string; description: string; address: string; lat: number; lng: number;
  hours: string; price: string; phone: string; link: string; stationIds: string; featured: boolean; status: string; coverVer: number; createdAt: Date;
};

async function dtos(rows: Row[]): Promise<Omit<PlaceDto, "saved" | "friends">[]> {
  const ids = rows.map((r) => r.id);
  const [ratings, memories] = await Promise.all([ratingSummaries("place", ids), memoryCounts("place", ids)]);
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    category: (PLACE_CATEGORY_IDS as string[]).includes(r.category) ? (r.category as PlaceCategory) : "other",
    summary: r.summary,
    description: r.description,
    address: r.address,
    lat: r.lat,
    lng: r.lng,
    hours: r.hours,
    price: r.price,
    phone: r.phone,
    link: r.link,
    stationIds: r.stationIds ? r.stationIds.split(",").filter(Boolean) : [],
    featured: r.featured,
    coverVer: Math.max(0, r.coverVer),
    rating: ratings.get(r.id) ?? { avg: 0, count: 0 },
    memories: memories.get(r.id) ?? 0,
  }));
}

/** What customers see: every published place, featured ones first. */
export async function publicPlaces(userId: string): Promise<PlaceDto[]> {
  const rows = await db.place.findMany({ where: { status: "published" }, orderBy: [{ featured: "desc" }, { name: "asc" }], take: 300 });
  const saved = await db.placeSave.findMany({ where: { userId }, select: { placeId: true } });
  const set = new Set(saved.map((s: { placeId: string }) => s.placeId));
  // friends who saved each place (up to 5), so a place can say "Tendai M. and 2 friends saved this"
  const friends = await friendIds(userId);
  const byPlace = new Map<string, PersonLite[]>();
  if (friends.length && rows.length) {
    const theirs: { userId: string; placeId: string }[] = await db.placeSave.findMany({ where: { userId: { in: friends }, placeId: { in: rows.map((r: Row) => r.id) } }, select: { userId: true, placeId: true }, take: 800 });
    const people = await liteUsers(theirs.map((t) => t.userId));
    for (const t of theirs) {
      const p = people.get(t.userId);
      if (!p) continue;
      const list = byPlace.get(t.placeId) ?? [];
      if (list.length < 5) list.push(p);
      byPlace.set(t.placeId, list);
    }
  }
  return (await dtos(rows)).map((p) => ({ ...p, saved: set.has(p.id), friends: byPlace.get(p.id) ?? [] }));
}

export async function adminPlaces(): Promise<AdminPlaceDto[]> {
  const rows = await db.place.findMany({ orderBy: [{ featured: "desc" }, { name: "asc" }], take: 300 });
  const list = await dtos(rows);
  return list.map((p, i) => ({ ...p, status: rows[i].status === "hidden" ? "hidden" : "published", createdAt: rows[i].createdAt.getTime() }));
}

export type PlaceInput = {
  id?: string; name: string; category: PlaceCategory; summary: string; description: string; address: string; lat: number; lng: number;
  hours: string; price: string; phone: string; link: string; stationIds: string[]; featured: boolean; status: "published" | "hidden"; notify: boolean;
};

export function parsePlace(b: Record<string, unknown>): PlaceInput {
  const name = str(b.name, 2, 80);
  if (!name) throw bad("Give the place a name (2 to 80 characters).");
  const category = oneOf(b.category, PLACE_CATEGORY_IDS) ?? "other";
  const problem = positionProblem(b.lat, b.lng);
  if (problem) throw bad(problem.replace("station's", "place's"));
  const limited = (v: unknown, max: number, what: string) => {
    const s = str(v ?? "", 0, max);
    if (s === null) throw bad(`${what} is too long (${max} characters at most).`);
    return s;
  };
  const link = limited(b.link, 200, "The web address");
  if (link !== "" && !safeLink(link)) throw bad("The web address must start with https://");
  const phone = limited(b.phone, 30, "The phone number");
  if (phone !== "" && !/^[+\d][\d\s()-]{5,}$/.test(phone)) throw bad("The phone number can only have digits, spaces, + ( ) and -.");
  const ids = Array.isArray(b.stationIds) ? b.stationIds.filter((x): x is string => typeof x === "string").slice(0, 12) : [];
  const id = b.id === undefined || b.id === null ? undefined : str(b.id, 1, 60) ?? undefined;
  if (b.id !== undefined && b.id !== null && !id) throw bad();
  return {
    id,
    name,
    category,
    summary: limited(b.summary, 140, "The short line"),
    description: limited(b.description, 2000, "The description"),
    address: limited(b.address, 120, "The address"),
    lat: Math.round((b.lat as number) * 1e6) / 1e6,
    lng: Math.round((b.lng as number) * 1e6) / 1e6,
    hours: limited(b.hours, 120, "The opening hours"),
    price: limited(b.price, 60, "The price note"),
    phone,
    link,
    stationIds: Array.from(new Set(ids.map((x) => x.trim()).filter(Boolean))),
    featured: b.featured === true,
    status: b.status === "hidden" ? "hidden" : "published",
    notify: b.notify === true,
  };
}

export async function savePlace(admin: { id: string }, i: PlaceInput): Promise<string> {
  if (i.stationIds.length && (await db.station.count({ where: { id: { in: i.stationIds } } })) !== i.stationIds.length) throw bad("One of those stations doesn't exist.");
  const data = {
    name: i.name, category: i.category, summary: i.summary, description: i.description, address: i.address, lat: i.lat, lng: i.lng,
    hours: i.hours, price: i.price, phone: i.phone, link: i.link, stationIds: i.stationIds.join(","), featured: i.featured, status: i.status,
  };
  return db.$transaction(async (tx) => {
    let id = i.id;
    if (id) {
      if (!(await tx.place.findUnique({ where: { id } }))) throw new ApiError(404, "not_found", "That place no longer exists.");
      await tx.place.update({ where: { id }, data });
    } else {
      id = (await tx.place.create({ data })).id;
    }
    if (i.notify && i.status === "published") {
      await tx.notification.create({ data: { kind: "place", placeId: id, title: `${i.id ? "Updated" : "New place"}: ${i.name}`, body: i.summary || i.address || "Tap to have a look." } });
    }
    await audit({ ...A(admin), action: i.id ? "place_updated" : "place_created", target: i.name, detail: `${i.category}${i.featured ? ", featured" : ""}${i.status === "hidden" ? ", hidden" : ""}` }, tx);
    return id as string;
  });
}

export async function deletePlace(admin: { id: string }, id: string): Promise<void> {
  await db.$transaction(async (tx) => {
    const p = await tx.place.findUnique({ where: { id } });
    if (!p) throw new ApiError(404, "not_found", "That place no longer exists.");
    await tx.notification.deleteMany({ where: { placeId: id } });
    await tx.placeSave.deleteMany({ where: { placeId: id } });
    await tx.review.deleteMany({ where: { targetKind: "place", targetId: id } });
    await tx.post.deleteMany({ where: { targetKind: "place", targetId: id } });
    await tx.place.delete({ where: { id } });
    await audit({ ...A(admin), action: "place_deleted", target: p.name }, tx);
  });
}

export async function setCover(admin: { id: string }, id: string, bytes: Uint8Array | null): Promise<void> {
  await db.$transaction(async (tx) => {
    const p = await tx.place.findUnique({ where: { id } });
    if (!p) throw new ApiError(404, "not_found", "That place no longer exists.");
    if (bytes) {
      await tx.placeCover.upsert({ where: { placeId: id }, create: { placeId: id, data: Buffer.from(bytes) }, update: { data: Buffer.from(bytes) } });
      await tx.place.update({ where: { id }, data: { coverVer: Math.abs(p.coverVer) + 1 } });
    } else {
      await tx.placeCover.deleteMany({ where: { placeId: id } });
      await tx.place.update({ where: { id }, data: { coverVer: -Math.abs(p.coverVer) } });
    }
    await audit({ ...A(admin), action: bytes ? "place_cover_set" : "place_cover_removed", target: p.name }, tx);
  });
}

export async function setSaved(userId: string, placeId: string, on: boolean): Promise<void> {
  if (on) {
    const p = await db.place.findUnique({ where: { id: placeId }, select: { status: true } });
    if (!p || p.status !== "published") throw new ApiError(404, "not_found", "That place isn't available.");
    await db.placeSave.upsert({ where: { userId_placeId: { userId, placeId } }, create: { userId, placeId }, update: {} });
  } else await db.placeSave.deleteMany({ where: { userId, placeId } });
}
