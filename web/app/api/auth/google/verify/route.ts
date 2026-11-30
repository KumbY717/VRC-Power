import { auditSafe } from "@/lib/server/audit";
import { otpHash, safeEqualHex } from "@/lib/server/crypto";
import { db } from "@/lib/server/db";
import { GV_COOKIE, clearVerifyCookie, readCookie, signInGoogleUser } from "@/lib/server/googleSignIn";
import { ApiError, bad, clientIp, json, readJson, route, str } from "@/lib/server/http";
import { enforce } from "@/lib/server/rateLimit";
import { createSession, sessionCookie, toPublicUser } from "@/lib/server/session";

const MAX_TRIES = 5;
const MIN = 60_000;

// The second half of "Continue with Google": the person types the 6-digit code we emailed them. The sign-in this code
// belongs to is held in an httpOnly cookie, so the code only works in the browser that started the sign-in.
export const POST = route(async (req) => {
  const body = await readJson(req);
  const code = str(body.code, 6, 6);
  if (!code || !/^\d{6}$/.test(code)) throw bad("Enter the 6-digit code.");
  const ip = clientIp(req);
  await enforce(`otp-verify-ip:${ip}`, 40, 15 * MIN);

  const expired = new ApiError(400, "expired", "That code has expired. Ask for a new one.");
  const id = readCookie(req, GV_COOKIE);
  if (!id) throw expired;
  const row = await db.challenge.findUnique({ where: { id } });
  if (!row || row.purpose !== "google" || row.usedAt || row.expiresAt.getTime() <= Date.now()) throw expired;
  if (row.attempts >= MAX_TRIES) throw new ApiError(429, "too_many", "Too many wrong codes. Ask for a new one.", { triesLeft: 0 });

  // Count the guess BEFORE checking it, so parallel guesses can't sneak extra tries in.
  const updated = await db.challenge.update({ where: { id }, data: { attempts: { increment: 1 } } });
  if (updated.attempts > MAX_TRIES) throw new ApiError(429, "too_many", "Too many wrong codes. Ask for a new one.", { triesLeft: 0 });
  if (!safeEqualHex(otpHash(code, id), row.codeHash)) {
    await auditSafe({ actorRole: "anonymous", action: "otp_failed", target: row.email, detail: "google", ip });
    throw new ApiError(400, "invalid_code", "That code isn't right.", { triesLeft: Math.max(0, MAX_TRIES - updated.attempts) });
  }

  // Claim the challenge first so a code can only ever sign in once.
  const claim = await db.challenge.updateMany({ where: { id, usedAt: null }, data: { usedAt: new Date(), verifiedAt: new Date() } });
  if (claim.count !== 1 || !row.payload) throw expired;
  const p = JSON.parse(row.payload) as { sub: string; name: string; picture: string | null };

  const r = await signInGoogleUser({ sub: p.sub, email: row.email, name: p.name, picture: p.picture ?? null });
  if (!r.ok) throw new ApiError(403, "blocked", r.reason === "blocked" ? "That Google account can't be used to sign in here." : "We couldn't sign you in. Please try again.");

  const { token, expiresAt } = await createSession(r.user.id, "customer", ip, req.headers.get("user-agent"));
  await auditSafe({ actorId: r.user.id, actorRole: "customer", action: r.isNew ? "signup_google" : "login_google", target: row.email, ip });
  return json({ session: toPublicUser(r.user) }, { cookies: [sessionCookie(token, expiresAt), clearVerifyCookie()] });
});
