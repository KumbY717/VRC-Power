import type { AdminPostDto, AdminReviewDto, RatingSummary, SocialDto, StoryGroupDto, TargetKind } from "@/lib/appTypes";
import { shortName } from "@/lib/placeInfo";
import { audit } from "./audit";
import { db } from "./db";
import { ApiError, bad, str } from "./http";
import { followingIds, toneOf } from "./people";

const DAY = 86_400_000;
export const MAX_PHOTOS = 5;
export const MAX_PHOTO_BYTES = 360_000;
const HIDE_AFTER_REPORTS = 3;

export function kindOf(v: unknown): TargetKind {
  if (v === "place" || v === "event") return v;
  throw bad();
}

export { toneOf };

/** The place or event must exist and be visible. Ratings and memories on events open when the event starts. */
async function assertTarget(kind: TargetKind, id: string): Promise<void> {
  if (kind === "place") {
    const p = await db.place.findUnique({ where: { id }, select: { status: true } });
    if (!p || p.status !== "published") throw new ApiError(404, "not_found", "That place isn't available.");
    return;
  }
  const e = await db.event.findUnique({ where: { id }, select: { status: true, startsAt: true, ownerId: true } });
  if (!e || e.status !== "published" || e.ownerId) throw new ApiError(404, "not_found", "That event isn't available.");
  if (e.startsAt.getTime() > Date.now()) throw bad("Ratings and memories open when the event starts.");
}

/* ------------------------------------------------------------------ summaries (used by the place and event lists) */

export async function ratingSummaries(kind: TargetKind, ids: string[]): Promise<Map<string, RatingSummary>> {
  const out = new Map<string, RatingSummary>();
  if (!ids.length) return out;
  const rows = await db.review.groupBy({ by: ["targetId"], where: { targetKind: kind, targetId: { in: ids } }, _avg: { rating: true }, _count: { rating: true } });
  for (const r of rows as { targetId: string; _avg: { rating: number | null }; _count: { rating: number } }[]) {
    out.set(r.targetId, { avg: Math.round((r._avg.rating ?? 0) * 10) / 10, count: r._count.rating });
  }
  return out;
}

export async function memoryCounts(kind: TargetKind, ids: string[]): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  if (!ids.length) return out;
  const rows = await db.post.groupBy({ by: ["targetId"], where: { targetKind: kind, targetId: { in: ids }, status: "visible" }, _count: { _all: true } });
  for (const r of rows as { targetId: string; _count: { _all: number } }[]) out.set(r.targetId, r._count._all);
  return out;
}

/* ------------------------------------------------------------------ one place or event: ratings and memories */

export async function socialFor(userId: string, kind: TargetKind, id: string): Promise<SocialDto> {
  const [reviews, dist, posts] = await Promise.all([
    db.review.findMany({ where: { targetKind: kind, targetId: id }, orderBy: { updatedAt: "desc" }, take: 50, include: { user: { select: { id: true, name: true } } } }),
    db.review.groupBy({ by: ["rating"], where: { targetKind: kind, targetId: id }, _count: { rating: true } }),
    db.post.findMany({
      where: { targetKind: kind, targetId: id, status: "visible" },
      orderBy: { createdAt: "desc" },
      take: 40,
      include: { user: { select: { id: true, name: true } }, _count: { select: { likes: true } } },
    }),
  ]);
  const liked = posts.length ? await db.postLike.findMany({ where: { userId, postId: { in: posts.map((p: { id: string }) => p.id) } }, select: { postId: true } }) : [];
  const likedSet = new Set(liked.map((l: { postId: string }) => l.postId));
  const d = [0, 0, 0, 0, 0];
  let total = 0;
  let count = 0;
  for (const r of dist as { rating: number; _count: { rating: number } }[]) {
    if (r.rating >= 1 && r.rating <= 5) {
      d[r.rating - 1] = r._count.rating;
      total += r.rating * r._count.rating;
      count += r._count.rating;
    }
  }
  type R = { id: string; userId: string; rating: number; comment: string; createdAt: Date; updatedAt: Date; user: { id: string; name: string } };
  type P = { id: string; userId: string; text: string; photoCount: number; createdAt: Date; user: { id: string; name: string }; _count: { likes: number } };
  const mine = (reviews as R[]).find((r) => r.userId === userId);
  return {
    summary: { avg: count ? Math.round((total / count) * 10) / 10 : 0, count, dist: d },
    mine: mine ? { rating: mine.rating, comment: mine.comment } : null,
    reviews: (reviews as R[]).filter((r) => r.comment || r.userId === userId).map((r) => ({
      id: r.id,
      authorId: r.userId,
      author: shortName(r.user.name),
      tone: toneOf(r.userId),
      rating: r.rating,
      comment: r.comment,
      at: r.updatedAt.getTime(),
      mine: r.userId === userId,
    })),
    posts: (posts as P[]).map((p) => ({
      id: p.id,
      authorId: p.userId,
      author: shortName(p.user.name),
      tone: toneOf(p.userId),
      text: p.text,
      at: p.createdAt.getTime(),
      photos: p.photoCount,
      likes: p._count.likes,
      liked: likedSet.has(p.id),
      mine: p.userId === userId,
    })),
  };
}

export async function saveReview(userId: string, kind: TargetKind, id: string, rating: unknown, comment: unknown): Promise<void> {
  if (typeof rating !== "number" || !Number.isInteger(rating) || rating < 1 || rating > 5) throw bad("Choose 1 to 5 stars.");
  const text = str(comment ?? "", 0, 400);
  if (text === null) throw bad("Keep the comment under 400 characters.");
  await assertTarget(kind, id);
  await db.review.upsert({
    where: { userId_targetKind_targetId: { userId, targetKind: kind, targetId: id } },
    create: { userId, targetKind: kind, targetId: id, rating, comment: text },
    update: { rating, comment: text },
  });
}

export async function deleteOwnReview(userId: string, kind: TargetKind, id: string): Promise<void> {
  await db.review.deleteMany({ where: { userId, targetKind: kind, targetId: id } });
}

/* ------------------------------------------------------------------ memories (posts with pictures) */

export async function createPost(userId: string, kind: TargetKind, id: string, text: string, photos: Uint8Array[]): Promise<void> {
  if (!text && photos.length === 0) throw bad("Add a picture or a few words.");
  if (photos.length > MAX_PHOTOS) throw bad(`Up to ${MAX_PHOTOS} pictures.`);
  await assertTarget(kind, id);
  await db.$transaction(async (tx) => {
    const post = await tx.post.create({ data: { userId, targetKind: kind, targetId: id, text, photoCount: photos.length } });
    for (let i = 0; i < photos.length; i++) await tx.postPhoto.create({ data: { postId: post.id, idx: i, data: Buffer.from(photos[i]) } });
  });
}

/** The owner can delete their own memory; an admin can delete anyone's (and it is logged). */
export async function deletePost(actor: { id: string; role: string }, postId: string): Promise<void> {
  const post = await db.post.findUnique({ where: { id: postId }, select: { userId: true, targetKind: true, targetId: true } });
  if (!post) return;
  if (post.userId !== actor.id && actor.role !== "admin") throw new ApiError(403, "forbidden", "You can only delete your own posts.");
  await db.$transaction(async (tx) => {
    await tx.post.delete({ where: { id: postId } });
    if (actor.role === "admin") await audit({ actorId: actor.id, actorRole: "admin", action: "post_deleted", target: `${post.targetKind}:${post.targetId}` }, tx);
  });
}

export async function setLike(userId: string, postId: string, on: boolean): Promise<void> {
  const post = await db.post.findUnique({ where: { id: postId }, select: { status: true } });
  if (!post || post.status !== "visible") throw new ApiError(404, "not_found", "That post isn't available.");
  if (on) await db.postLike.upsert({ where: { userId_postId: { userId, postId } }, create: { userId, postId }, update: {} });
  else await db.postLike.deleteMany({ where: { userId, postId } });
}

/** A report from a customer. Enough reports hide the post until an admin looks at it. */
export async function reportPost(userId: string, postId: string): Promise<void> {
  const post = await db.post.findUnique({ where: { id: postId }, select: { userId: true } });
  if (!post) return;
  if (post.userId === userId) throw bad("That's your own post.");
  await db.postReport.upsert({ where: { userId_postId: { userId, postId } }, create: { userId, postId }, update: {} });
  const reports = await db.postReport.count({ where: { postId } });
  await db.post.update({ where: { id: postId }, data: { reports, ...(reports >= HIDE_AFTER_REPORTS ? { status: "hidden" } : {}) } });
}

/** One picture of a memory. Hidden posts only show to their owner and admins. */
export async function postPhoto(viewer: { id: string; role: string }, postId: string, idx: number): Promise<Uint8Array | null> {
  if (!Number.isInteger(idx) || idx < 0 || idx >= MAX_PHOTOS) return null;
  const row = await db.postPhoto.findUnique({ where: { postId_idx: { postId, idx } }, include: { post: { select: { status: true, userId: true } } } });
  if (!row) return null;
  if (row.post.status !== "visible" && row.post.userId !== viewer.id && viewer.role !== "admin") return null;
  return new Uint8Array(row.data);
}

/* ------------------------------------------------------------------ the stories strip */

/** Places and events with memories posted in the last two weeks, newest first. */
export async function storyGroups(userId: string): Promise<StoryGroupDto[]> {
  const followed = new Set(await followingIds(userId));
  const rows = await db.post.findMany({
    where: { status: "visible", createdAt: { gte: new Date(Date.now() - 14 * DAY) } },
    orderBy: { createdAt: "desc" },
    take: 300,
    select: { targetKind: true, targetId: true, createdAt: true, userId: true },
  });
  const groups = new Map<string, StoryGroupDto>();
  for (const r of rows as { targetKind: string; targetId: string; createdAt: Date; userId: string }[]) {
    const key = `${r.targetKind}:${r.targetId}`;
    const g = groups.get(key);
    if (g) {
      g.count++;
      if (followed.has(r.userId)) g.fromFollowed = true;
    } else groups.set(key, { kind: r.targetKind as TargetKind, id: r.targetId, title: "", category: "", count: 1, latestAt: r.createdAt.getTime(), fromFollowed: followed.has(r.userId) });
  }
  const list = Array.from(groups.values());
  const placeIds = list.filter((g) => g.kind === "place").map((g) => g.id);
  const eventIds = list.filter((g) => g.kind === "event").map((g) => g.id);
  const [places, events] = await Promise.all([
    placeIds.length ? db.place.findMany({ where: { id: { in: placeIds }, status: "published" }, select: { id: true, name: true, category: true } }) : [],
    eventIds.length ? db.event.findMany({ where: { id: { in: eventIds }, status: "published", ownerId: null }, select: { id: true, title: true, category: true } }) : [],
  ]);
  const names = new Map<string, { t: string; c: string }>();
  for (const p of places as { id: string; name: string; category: string }[]) names.set(`place:${p.id}`, { t: p.name, c: p.category });
  for (const e of events as { id: string; title: string; category: string }[]) names.set(`event:${e.id}`, { t: e.title, c: e.category });
  return list
    .filter((g) => names.has(`${g.kind}:${g.id}`))
    .map((g) => ({ ...g, title: names.get(`${g.kind}:${g.id}`)!.t, category: names.get(`${g.kind}:${g.id}`)!.c }))
    .sort((a, b) => Number(b.fromFollowed) - Number(a.fromFollowed) || b.latestAt - a.latestAt)
    .slice(0, 24);
}

/* ------------------------------------------------------------------ admin: moderation */

async function titles(items: { targetKind: string; targetId: string }[]): Promise<Map<string, string>> {
  const placeIds = Array.from(new Set(items.filter((i) => i.targetKind === "place").map((i) => i.targetId)));
  const eventIds = Array.from(new Set(items.filter((i) => i.targetKind === "event").map((i) => i.targetId)));
  const [places, events] = await Promise.all([
    placeIds.length ? db.place.findMany({ where: { id: { in: placeIds } }, select: { id: true, name: true } }) : [],
    eventIds.length ? db.event.findMany({ where: { id: { in: eventIds } }, select: { id: true, title: true } }) : [],
  ]);
  const m = new Map<string, string>();
  for (const p of places as { id: string; name: string }[]) m.set(`place:${p.id}`, p.name);
  for (const e of events as { id: string; title: string }[]) m.set(`event:${e.id}`, e.title);
  return m;
}

export async function adminPosts(): Promise<AdminPostDto[]> {
  const rows = await db.post.findMany({ orderBy: { createdAt: "desc" }, take: 80, include: { user: { select: { name: true } } } });
  const t = await titles(rows);
  return (rows as { id: string; targetKind: string; targetId: string; text: string; photoCount: number; reports: number; status: string; createdAt: Date; user: { name: string } }[]).map((r) => ({
    id: r.id,
    author: r.user.name,
    kind: r.targetKind as TargetKind,
    target: t.get(`${r.targetKind}:${r.targetId}`) ?? "(removed)",
    text: r.text,
    photos: r.photoCount,
    reports: r.reports,
    status: r.status === "hidden" ? "hidden" : "visible",
    at: r.createdAt.getTime(),
  }));
}

export async function adminReviews(): Promise<AdminReviewDto[]> {
  const rows = await db.review.findMany({ orderBy: { updatedAt: "desc" }, take: 80, include: { user: { select: { name: true } } } });
  const t = await titles(rows);
  return (rows as { id: string; targetKind: string; targetId: string; rating: number; comment: string; updatedAt: Date; user: { name: string } }[]).map((r) => ({
    id: r.id,
    author: r.user.name,
    kind: r.targetKind as TargetKind,
    target: t.get(`${r.targetKind}:${r.targetId}`) ?? "(removed)",
    rating: r.rating,
    comment: r.comment,
    at: r.updatedAt.getTime(),
  }));
}

export async function adminSetPostStatus(admin: { id: string }, postId: string, status: "visible" | "hidden"): Promise<void> {
  const post = await db.post.findUnique({ where: { id: postId }, select: { targetKind: true, targetId: true } });
  if (!post) throw new ApiError(404, "not_found", "That post no longer exists.");
  await db.$transaction(async (tx) => {
    // showing a reported post again clears its reports, so it isn't hidden again straight away
    await tx.post.update({ where: { id: postId }, data: { status, ...(status === "visible" ? { reports: 0 } : {}) } });
    if (status === "visible") await tx.postReport.deleteMany({ where: { postId } });
    await audit({ actorId: admin.id, actorRole: "admin", action: status === "hidden" ? "post_hidden" : "post_shown", target: `${post.targetKind}:${post.targetId}` }, tx);
  });
}

export async function adminDeleteReview(admin: { id: string }, reviewId: string): Promise<void> {
  const r = await db.review.findUnique({ where: { id: reviewId }, select: { targetKind: true, targetId: true } });
  if (!r) return;
  await db.$transaction(async (tx) => {
    await tx.review.delete({ where: { id: reviewId } });
    await audit({ actorId: admin.id, actorRole: "admin", action: "review_deleted", target: `${r.targetKind}:${r.targetId}` }, tx);
  });
}
