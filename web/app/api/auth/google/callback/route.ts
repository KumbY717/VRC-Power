import { auditSafe } from "@/lib/server/audit";
import { makeOtp, otpHash, safeEqualHex, sha256Hex, randomToken } from "@/lib/server/crypto";
import { db } from "@/lib/server/db";
import { codeMail, emailConsoleMode, sendEmail } from "@/lib/server/email";
import { clearStartCookie, exchangeCode, googleConfigured, GOOGLE_COOKIE, redirectUri } from "@/lib/server/google";
import { googleVerifyMode, lookUpGoogleUser, readCookie, signInGoogleUser, verifyCookie } from "@/lib/server/googleSignIn";
import { clientIp, route } from "@/lib/server/http";
import { consume } from "@/lib/server/rateLimit";
import { createSession, sessionCookie } from "@/lib/server/session";

// Step 2: Google sends the person back here with a one-time code. We check it and work out who they are.
// Then either (a) sign them straight in, or (b) email a 6-digit code to their Google address and ask for it first
// (GOOGLE_VERIFY decides; the default is to ask every time). Problems go back to the app as ?google=<reason>.
export const GET = route(async (req) => {
  const home = new URL("/", redirectUri(req)).origin;
  const back = (reason: string, extraCookies: string[] = [clearStartCookie()]) => {
    const h = new Headers({ Location: `${home}/?google=${reason}`, "Cache-Control": "no-store" });
    for (const c of extraCookies) h.append("Set-Cookie", c);
    return new Response(null, { status: 302, headers: h });
  };
  if (!googleConfigured()) return back("off");

  const ip = clientIp(req);
  const limit = await consume(`google-cb-ip:${ip}`, 30, 15 * 60_000);
  if (!limit.ok) return back("busy");

  const url = new URL(req.url);
  if (url.searchParams.get("error")) return back("cancelled");
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const saved = readCookie(req, GOOGLE_COOKIE)?.split(".");
  if (!code || !state || !saved || saved.length !== 3) return back("failed");
  const [savedState, verifier, nonce] = saved;
  // compare as hashes so the check takes the same time whatever the guess
  if (!safeEqualHex(sha256Hex(state), sha256Hex(savedState))) return back("failed");

  const g = await exchangeCode(req, code, verifier, nonce);
  if (!g) return back("failed");

  const who = await lookUpGoogleUser(g);
  if (!who.ok) return back("blocked");

  const mode = googleVerifyMode();
  const needsCode = mode === "always" || (mode === "new" && !who.known);

  if (!needsCode) {
    const r = await signInGoogleUser(g);
    if (!r.ok) return back(r.reason);
    const { token, expiresAt } = await createSession(r.user.id, "customer", ip, req.headers.get("user-agent"));
    await auditSafe({ actorId: r.user.id, actorRole: "customer", action: r.isNew ? "signup_google" : "login_google", target: g.email, ip });
    return back("ok", [sessionCookie(token, expiresAt), clearStartCookie()]);
  }

  // Email a code to the Google address. Nobody is signed in (and nothing is created) until the code is entered.
  const mail = await consume(`mail-to:${g.email}`, 5, 3_600_000);
  const mailIp = await consume(`mail-ip:${ip}`, 10, 3_600_000);
  if (!mail.ok || !mailIp.ok) return back("busy");
  const challengeId = randomToken(24);
  const otp = makeOtp();
  await db.challenge.create({
    data: {
      id: challengeId,
      purpose: "google",
      email: g.email,
      codeHash: otpHash(otp, challengeId),
      payload: JSON.stringify({ sub: g.sub, name: g.name, picture: g.picture, devCode: emailConsoleMode() ? otp : undefined }),
      expiresAt: new Date(Date.now() + 10 * 60_000),
    },
  });
  try {
    await sendEmail(codeMail(g.email, "google", otp));
  } catch {
    return back("mail"); // the reason is already in the server log
  }
  await auditSafe({ actorRole: "anonymous", action: "google_code_sent", target: g.email, ip });
  return back("verify", [verifyCookie(challengeId), clearStartCookie()]);
});
