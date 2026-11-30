import { auditSafe } from "@/lib/server/audit";
import { makeOtp, otpHash, randomToken } from "@/lib/server/crypto";
import { db } from "@/lib/server/db";
import { codeMail, emailConsoleMode, sendEmail } from "@/lib/server/email";
import { bad, clientIp, json, readJson, route, str } from "@/lib/server/http";
import { enforce } from "@/lib/server/rateLimit";
import { isEmail, normalizeEmail } from "@/lib/validate";

const HOUR = 3_600_000;

// Step 1 of resetting a password. Always answers the same way, whether or not the address has an account.
export const POST = route(async (req) => {
  const body = await readJson(req);
  const emailRaw = str(body.email, 3, 120);
  if (!emailRaw || !isEmail(emailRaw)) throw bad("Enter the email address you signed up with.");
  const email = normalizeEmail(emailRaw);
  const ip = clientIp(req);
  await enforce(`mail-ip:${ip}`, 10, HOUR);
  await enforce(`mail-to:${email}`, 5, HOUR);

  const user = await db.user.findUnique({ where: { email } });
  const eligible = !!user && user.status === "active" && user.role !== "admin";
  const code = makeOtp();
  const challengeId = randomToken(24);
  // A challenge row is stored even when there is no account, so every later step behaves identically.
  await db.challenge.create({
    data: { id: challengeId, purpose: "reset", email, codeHash: otpHash(code, challengeId), expiresAt: new Date(Date.now() + 10 * 60_000) },
  });
  if (eligible) {
    await sendEmail(codeMail(email, "reset", code));
    await auditSafe({ actorId: user.id, actorRole: user.role, action: "reset_requested", ip });
  }
  return json({ challengeId, devCode: emailConsoleMode() && eligible ? code : undefined });
});
