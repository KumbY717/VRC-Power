import { auditSafe } from "@/lib/server/audit";
import { db } from "@/lib/server/db";
import { ApiError, bad, clientIp, json, readJson, route, str } from "@/lib/server/http";
import { enforce } from "@/lib/server/rateLimit";
import { requireSession, toPublicUser } from "@/lib/server/session";
import { isZwMobile, normalizePhone } from "@/lib/validate";

// The customer's own contact details. The email is what they signed up with and can't be changed here.
// The phone number is optional: send "" to remove it. It isn't verified by a text (those cost money), so it is
// only a contact detail: it never gives access to the account.
export const POST = route(async (req) => {
  const s = await requireSession(req, ["customer"]);
  await enforce(`profile:${s.user.id}`, 20, 3_600_000);
  const body = await readJson(req);

  const data: { name?: string; phone?: string | null } = {};
  if (body.name !== undefined) {
    const name = str(body.name, 2, 60);
    if (!name) throw bad("Enter your name.");
    data.name = name;
  }
  if (body.phone !== undefined) {
    const raw = typeof body.phone === "string" ? body.phone.trim() : null;
    if (raw === null) throw bad("That phone number doesn't look right.");
    if (raw === "") data.phone = null;
    else {
      if (!isZwMobile(raw)) throw bad("Enter a Zimbabwe mobile number, e.g. 077 123 4567.");
      const phone = normalizePhone(raw);
      const other = await db.user.findUnique({ where: { phone } });
      if (other && other.id !== s.user.id) throw new ApiError(409, "phone_taken", "That number can't be used on this account.");
      data.phone = phone;
    }
  }
  if (Object.keys(data).length === 0) throw bad();

  let user;
  try {
    user = await db.user.update({ where: { id: s.user.id }, data });
  } catch {
    throw new ApiError(409, "phone_taken", "That number can't be used on this account.");
  }
  await auditSafe({ actorId: user.id, actorRole: "customer", action: "profile_updated", detail: Object.keys(data).join(","), ip: clientIp(req) });
  return json({ session: toPublicUser(user) });
});
