import type { FamilyDto, FamilyInviteDto, FamilyLogDto, FamilyMemberDto, FamilyState } from "@/lib/appTypes";
import { shortName } from "@/lib/placeInfo";
import { db } from "./db";
import { ApiError, bad, str } from "./http";
import { areFriends, ensureTag, familyIdOf, lite, liteUsers } from "./people";
import { Tx, creditCash, lockWallet, spendCash } from "./wallet";

// Families: a small group (up to 8) of people who trust each other. Members count as friends of each other, can
// see each other's family plans, chat together and share a credit pool. Personal ("Only me") events stay private.

const MAX_MEMBERS = 8;
const MIN_POOL = 50; // cents
const MAX_POOL = 20_000; // cents per move

type Member = { familyId: string; userId: string; role: string; status: string; createdAt: Date };
type FamilyRow = { id: string; name: string; ownerId: string; poolCents: number };

export async function familyState(userId: string): Promise<FamilyState> {
  const mine: Member | null = await db.familyMember.findFirst({ where: { userId, status: "active" } });
  const inv: Member[] = await db.familyMember.findMany({ where: { userId, status: "invited" }, take: 10, orderBy: { createdAt: "desc" } });
  const invites: FamilyInviteDto[] = [];
  if (inv.length) {
    const fams: (FamilyRow & { ownerId: string })[] = await db.family.findMany({ where: { id: { in: inv.map((i) => i.familyId) } } });
    const owners = await liteUsers(fams.map((f) => f.ownerId));
    for (const f of fams) {
      const n: number = await db.familyMember.count({ where: { familyId: f.id, status: "active" } });
      const from = owners.get(f.ownerId);
      if (from) invites.push({ familyId: f.id, name: f.name, from, members: n });
    }
  }
  if (!mine) return { family: null, invites };

  const fam: FamilyRow | null = await db.family.findUnique({ where: { id: mine.familyId } });
  if (!fam) return { family: null, invites };
  const [members, logs]: [Member[], { id: string; userId: string; kind: string; amountCents: number; createdAt: Date }[]] = await Promise.all([
    db.familyMember.findMany({ where: { familyId: fam.id }, orderBy: { createdAt: "asc" }, take: 20 }),
    db.familyLog.findMany({ where: { familyId: fam.id }, orderBy: { createdAt: "desc" }, take: 25 }),
  ]);
  const users: { id: string; name: string; tag: string | null }[] = await db.user.findMany({
    where: { id: { in: Array.from(new Set([...members.map((m) => m.userId), ...logs.map((l) => l.userId)])) }, status: "active" },
    select: { id: true, name: true, tag: true },
  });
  const by = new Map(users.map((u) => [u.id, u]));
  const memberDtos: FamilyMemberDto[] = [];
  for (const m of members) {
    const u = by.get(m.userId);
    if (!u) continue;
    memberDtos.push({ ...lite(u), ...(u.tag ? { tag: u.tag } : {}), kin: true, role: m.role === "owner" ? "owner" : "member", status: m.status === "active" ? "active" : "invited" });
  }
  const log: FamilyLogDto[] = logs.map((l) => ({
    id: l.id,
    who: by.has(l.userId) ? shortName(by.get(l.userId)!.name) : "Someone",
    kind: (["deposit", "withdraw", "join", "leave", "remove"].includes(l.kind) ? l.kind : "join") as FamilyLogDto["kind"],
    amount: l.amountCents / 100,
    at: l.createdAt.getTime(),
  }));
  const family: FamilyDto = { id: fam.id, name: fam.name, ownerId: fam.ownerId, pool: fam.poolCents / 100, members: memberDtos, log, me: mine.role === "owner" ? "owner" : "member" };
  return { family, invites };
}

async function myFamily(userId: string): Promise<{ fam: FamilyRow; role: string }> {
  const m: Member | null = await db.familyMember.findFirst({ where: { userId, status: "active" } });
  const fam: FamilyRow | null = m ? await db.family.findUnique({ where: { id: m.familyId } }) : null;
  if (!m || !fam) throw bad("You're not in a family yet.");
  return { fam, role: m.role };
}

export async function createFamily(userId: string, nameRaw: unknown): Promise<void> {
  const name = str(nameRaw, 2, 30);
  if (!name) throw bad("Give your family a name (2 to 30 characters).");
  if (await familyIdOf(userId)) throw bad("You're already in a family. Leave it first.");
  await ensureTag(userId);
  await db.$transaction(async (tx) => {
    const f: { id: string } = await tx.family.create({ data: { name, ownerId: userId } });
    await tx.familyMember.create({ data: { familyId: f.id, userId, role: "owner", status: "active" } });
    await tx.familyLog.create({ data: { familyId: f.id, userId, kind: "join" } });
  });
}

export async function renameFamily(userId: string, nameRaw: unknown): Promise<void> {
  const { fam, role } = await myFamily(userId);
  if (role !== "owner") throw new ApiError(403, "forbidden", "Only the family owner can rename it.");
  const name = str(nameRaw, 2, 30);
  if (!name) throw bad("Give your family a name (2 to 30 characters).");
  await db.family.update({ where: { id: fam.id }, data: { name } });
}

/** The owner invites a friend. They have to accept. */
export async function inviteToFamily(userId: string, targetId: unknown): Promise<void> {
  const id = str(targetId, 1, 60);
  if (!id) throw bad();
  const { fam, role } = await myFamily(userId);
  if (role !== "owner") throw new ApiError(403, "forbidden", "Only the family owner can invite people.");
  if (id === userId) throw bad();
  if (!(await areFriends(userId, id))) throw bad("You can only invite friends. Add them as a friend first.");
  if (await familyIdOf(id)) throw bad("They are already in a family.");
  const n: number = await db.familyMember.count({ where: { familyId: fam.id } });
  if (n >= MAX_MEMBERS) throw bad(`A family has room for ${MAX_MEMBERS} people.`);
  const exists: unknown = await db.familyMember.findUnique({ where: { familyId_userId: { familyId: fam.id, userId: id } } });
  if (exists) throw bad("They already have an invite.");
  const me: { name: string } | null = await db.user.findUnique({ where: { id: userId }, select: { name: true } });
  await db.familyMember.create({ data: { familyId: fam.id, userId: id, role: "member", status: "invited", invitedBy: userId } });
  await db.notification.create({ data: { userId: id, kind: "family", personId: userId, title: `${shortName(me?.name ?? "Someone")} invited you to the ${fam.name} family`, body: "Open People to accept." } });
}

export async function respondFamily(userId: string, familyId: unknown, accept: boolean): Promise<void> {
  const fid = str(familyId, 1, 60);
  if (!fid) throw bad();
  const row: Member | null = await db.familyMember.findUnique({ where: { familyId_userId: { familyId: fid, userId } } });
  if (!row || row.status !== "invited") throw new ApiError(404, "not_found", "That invite isn't there any more.");
  if (!accept) {
    await db.familyMember.delete({ where: { familyId_userId: { familyId: fid, userId } } });
    return;
  }
  if (await familyIdOf(userId)) throw bad("You're already in a family. Leave it first.");
  await db.$transaction(async (tx) => {
    await tx.familyMember.update({ where: { familyId_userId: { familyId: fid, userId } }, data: { status: "active" } });
    await tx.familyLog.create({ data: { familyId: fid, userId, kind: "join" } });
  });
}

async function disband(tx: Tx, fam: FamilyRow, refundTo: string) {
  if (fam.poolCents > 0) {
    const log: { id: string } = await tx.familyLog.create({ data: { familyId: fam.id, userId: refundTo, kind: "withdraw", amountCents: fam.poolCents } });
    await creditCash(tx, refundTo, fam.poolCents, { kind: "family", title: `Family pool paid back: ${fam.name}`, refId: log.id });
  }
  await tx.message.deleteMany({ where: { familyId: fam.id } });
  await tx.chatRead.deleteMany({ where: { peer: `f:${fam.id}` } });
  await tx.familyLog.deleteMany({ where: { familyId: fam.id } });
  await tx.familyMember.deleteMany({ where: { familyId: fam.id } });
  await tx.family.delete({ where: { id: fam.id } });
}

/** Leave the family. The owner leaving hands it to the longest-standing member, or closes it if nobody is left. */
export async function leaveFamily(userId: string): Promise<void> {
  const { fam, role } = await myFamily(userId);
  await db.$transaction(async (tx) => {
    const others: Member[] = await tx.familyMember.findMany({ where: { familyId: fam.id, status: "active", NOT: { userId } }, orderBy: { createdAt: "asc" } });
    if (others.length === 0) return disband(tx, fam, userId);
    if (role === "owner") {
      await tx.familyMember.update({ where: { familyId_userId: { familyId: fam.id, userId: others[0].userId } }, data: { role: "owner" } });
      await tx.family.update({ where: { id: fam.id }, data: { ownerId: others[0].userId } });
    }
    await tx.familyMember.delete({ where: { familyId_userId: { familyId: fam.id, userId } } });
    await tx.familyLog.create({ data: { familyId: fam.id, userId, kind: "leave" } });
  });
}

export async function removeFromFamily(userId: string, targetId: unknown): Promise<void> {
  const id = str(targetId, 1, 60);
  if (!id) throw bad();
  const { fam, role } = await myFamily(userId);
  if (role !== "owner") throw new ApiError(403, "forbidden", "Only the family owner can remove people.");
  if (id === userId) throw bad("Use Leave family instead.");
  const m: Member | null = await db.familyMember.findUnique({ where: { familyId_userId: { familyId: fam.id, userId: id } } });
  if (!m) throw new ApiError(404, "not_found", "They aren't in your family.");
  await db.$transaction(async (tx) => {
    await tx.familyMember.delete({ where: { familyId_userId: { familyId: fam.id, userId: id } } });
    if (m.status === "active") await tx.familyLog.create({ data: { familyId: fam.id, userId: id, kind: "remove" } });
  });
}

export async function closeFamily(userId: string): Promise<void> {
  const { fam, role } = await myFamily(userId);
  if (role !== "owner") throw new ApiError(403, "forbidden", "Only the family owner can close the family.");
  await db.$transaction((tx) => disband(tx, fam, userId));
}

function poolAmount(v: unknown): number {
  const n = typeof v === "number" ? Math.round(v * 100) : NaN;
  if (!Number.isFinite(n) || n < MIN_POOL || n > MAX_POOL) throw bad(`Choose an amount from $${MIN_POOL / 100} to $${MAX_POOL / 100}.`);
  return n;
}

/** Put some of your cash credits into the family pool. */
export async function poolDeposit(userId: string, dollars: unknown): Promise<void> {
  const cents = poolAmount(dollars);
  const { fam } = await myFamily(userId);
  await db.$transaction(async (tx) => {
    await lockWallet(tx, userId);
    const log: { id: string } = await tx.familyLog.create({ data: { familyId: fam.id, userId, kind: "deposit", amountCents: cents } });
    await spendCash(tx, userId, cents, { kind: "family", title: `Added to the ${fam.name} pool`, refId: log.id });
    await tx.family.update({ where: { id: fam.id }, data: { poolCents: { increment: cents } } });
  });
}

/** Take credits out of the pool into your own wallet. Everyone in the family can, and everyone can see it in the log. */
export async function poolWithdraw(userId: string, dollars: unknown): Promise<void> {
  const cents = poolAmount(dollars);
  const { fam } = await myFamily(userId);
  await db.$transaction(async (tx) => {
    await lockWallet(tx, userId);
    const r: { count: number } = await tx.family.updateMany({ where: { id: fam.id, poolCents: { gte: cents } }, data: { poolCents: { decrement: cents } } });
    if (r.count === 0) throw bad("The family pool doesn't have that much.");
    const log: { id: string } = await tx.familyLog.create({ data: { familyId: fam.id, userId, kind: "withdraw", amountCents: cents } });
    await creditCash(tx, userId, cents, { kind: "family", title: `Used from the ${fam.name} pool`, refId: log.id });
  });
}
