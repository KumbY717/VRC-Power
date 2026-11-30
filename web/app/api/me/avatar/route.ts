import { auditSafe } from "@/lib/server/audit";
import { db } from "@/lib/server/db";
import { ApiError, bad, clientIp, json, route } from "@/lib/server/http";
import { enforce } from "@/lib/server/rateLimit";
import { requireSession, toPublicUser } from "@/lib/server/session";

// The person's own profile photo. The browser shrinks it to a 256 px JPEG before sending, so the server only
// has to check that what arrives really is a small JPEG. POST = set or replace it, DELETE = go back to the
// Google photo (or the cartoon avatar).
const MAX_BYTES = 120_000;

function looksLikeJpeg(b: Uint8Array): boolean {
  return b.length > 200 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff && b[b.length - 2] === 0xff && b[b.length - 1] === 0xd9;
}

export const POST = route(async (req) => {
  const s = await requireSession(req);
  await enforce(`avatar:${s.user.id}`, 15, 3_600_000);
  if (req.headers.get("content-type") !== "image/jpeg") throw new ApiError(415, "bad_request", "Send a JPEG picture.");
  const declared = Number(req.headers.get("content-length") ?? "0");
  if (declared > MAX_BYTES) throw new ApiError(413, "bad_request", "That picture is too big.");
  const bytes = new Uint8Array(await req.arrayBuffer());
  if (bytes.length > MAX_BYTES) throw new ApiError(413, "bad_request", "That picture is too big.");
  if (!looksLikeJpeg(bytes)) throw bad("That doesn't look like a picture we can use.");

  const user = await db.$transaction(async (tx) => {
    await tx.avatar.upsert({ where: { userId: s.user.id }, create: { userId: s.user.id, data: Buffer.from(bytes) }, update: { data: Buffer.from(bytes) } });
    // the number only ever grows in size (removed = negative), so a new photo never reuses an address the browser has cached
    const cur = await tx.user.findUniqueOrThrow({ where: { id: s.user.id }, select: { avatarVer: true } });
    return tx.user.update({ where: { id: s.user.id }, data: { avatarVer: Math.abs(cur.avatarVer) + 1 } });
  });
  await auditSafe({ actorId: user.id, actorRole: s.user.role, action: "avatar_set", detail: "", ip: clientIp(req) });
  return json({ session: toPublicUser(user) });
});

export const DELETE = route(async (req) => {
  const s = await requireSession(req);
  await enforce(`avatar:${s.user.id}`, 15, 3_600_000);
  const user = await db.$transaction(async (tx) => {
    await tx.avatar.deleteMany({ where: { userId: s.user.id } });
    const cur = await tx.user.findUniqueOrThrow({ where: { id: s.user.id }, select: { avatarVer: true } });
    return tx.user.update({ where: { id: s.user.id }, data: { avatarVer: -Math.abs(cur.avatarVer) } });
  });
  await auditSafe({ actorId: user.id, actorRole: s.user.role, action: "avatar_removed", detail: "", ip: clientIp(req) });
  return json({ session: toPublicUser(user) });
});
