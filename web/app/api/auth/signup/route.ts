import { auditSafe } from "@/lib/server/audit";
import { hashPassword, makeOtp, otpHash, randomToken } from "@/lib/server/crypto";
import { db } from "@/lib/server/db";
import { codeMail, emailConsoleMode, existingAccountMail, sendEmail } from "@/lib/server/email";
import { bad, clientIp, json, readJson, route, str } from "@/lib/server/http";
import { passwordProblem } from "@/lib/server/policy";
import { enforce } from "@/lib/server/rateLimit";
import { isEmail, normalizeEmail } from "@/lib/validate";

const HOUR = 3_600_000;

// Step 1 of signing up: check the details, then email a code. The account is only created after the code is confirmed.
// No phone number is needed: it can be added later in Settings.
export const POST = route(async (req) => {
  const body = await readJson(req);
  const name = str(body.name, 2, 60);
  const emailRaw = str(body.email, 3, 120);
  const password = str(body.password, 1, 200, { trim: false });
  if (!name || !emailRaw || !isEmail(emailRaw) || password === null) throw bad();
  const email = normalizeEmail(emailRaw);
  const problem = passwordProblem(password, email);
  if (problem) throw bad(problem);

  const ip = clientIp(req);
  // Sending mail can be abused (to spam someone), so sends are limited per address and per email.
  await enforce(`mail-ip:${ip}`, 10, HOUR);
  await enforce(`mail-to:${email}`, 5, HOUR);

  // Same work and same response whether or not the address already has an account, so this
  // can't be used to find out who is registered. The owner is told by email instead.
  const exists = await db.user.findUnique({ where: { email } });
  const passwordHash = await hashPassword(password);
  const code = makeOtp();
  const challengeId = randomToken(24);
  await db.challenge.create({
    data: {
      id: challengeId,
      purpose: "signup",
      email,
      codeHash: otpHash(code, challengeId),
      payload: JSON.stringify({ name, passwordHash }),
      expiresAt: new Date(Date.now() + 10 * 60_000),
    },
  });
  if (exists) {
    await sendEmail(existingAccountMail(email));
    await auditSafe({ actorId: exists.id, actorRole: "anonymous", action: "signup_existing_email", target: email, ip });
  } else {
    await sendEmail(codeMail(email, "signup", code));
  }
  return json({ challengeId, devCode: emailConsoleMode() && !exists ? code : undefined });
});
