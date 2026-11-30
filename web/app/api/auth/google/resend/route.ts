import { auditSafe } from "@/lib/server/audit";
import { makeOtp, otpHash, randomToken } from "@/lib/server/crypto";
import { db } from "@/lib/server/db";
import { codeMail, emailConsoleMode, sendEmail } from "@/lib/server/email";
import { GV_COOKIE, readCookie, verifyCookie } from "@/lib/server/googleSignIn";
import { ApiError, clientIp, json, route } from "@/lib/server/http";
import { enforce } from "@/lib/server/rateLimit";

// "Send a new code" on the Google code screen. The old code stops working; the person keeps the same sign-in.
export const POST = route(async (req) => {
  const ip = clientIp(req);
  const gone = new ApiError(400, "expired", "That sign-in has expired. Start again with Google.");
  const oldId = readCookie(req, GV_COOKIE);
  if (!oldId) throw gone;
  const old = await db.challenge.findUnique({ where: { id: oldId } });
  if (!old || old.purpose !== "google" || old.usedAt || !old.payload || old.createdAt.getTime() < Date.now() - 30 * 60_000) throw gone;
  await enforce(`mail-to:${old.email}`, 5, 3_600_000);
  await enforce(`mail-ip:${ip}`, 10, 3_600_000);

  const id = randomToken(24);
  const otp = makeOtp();
  const p = JSON.parse(old.payload) as Record<string, unknown>;
  await db.challenge.create({
    data: {
      id,
      purpose: "google",
      email: old.email,
      codeHash: otpHash(otp, id),
      payload: JSON.stringify({ ...p, devCode: emailConsoleMode() ? otp : undefined }),
      expiresAt: new Date(Date.now() + 10 * 60_000),
    },
  });
  await sendEmail(codeMail(old.email, "google", otp)); // if this fails the old code stays usable
  await db.challenge.updateMany({ where: { id: oldId, usedAt: null }, data: { usedAt: new Date() } });
  await auditSafe({ actorRole: "anonymous", action: "google_code_resent", target: old.email, ip });
  return json({ ok: true, devCode: emailConsoleMode() ? otp : undefined }, { cookies: [verifyCookie(id)] });
});
