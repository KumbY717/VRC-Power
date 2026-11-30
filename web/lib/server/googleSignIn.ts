// The last step of "Continue with Google": turning a Google identity into a VRC Power account and session.
// Used by the callback (when no emailed code is needed) and by the code check (when it is).
import { hashPassword, randomToken } from "./crypto";
import { db } from "./db";
import type { GoogleProfile } from "./google";

/** The short-lived cookie that holds the emailed-code check for a Google sign-in. Never readable by page scripts. */
export const GV_COOKIE = "vrc_gv";
const PROD = process.env.NODE_ENV === "production";
export const verifyCookie = (challengeId: string) => `${GV_COOKIE}=${challengeId}; Path=/api/auth/google; HttpOnly; SameSite=Lax; Max-Age=900${PROD ? "; Secure" : ""}`;
export const clearVerifyCookie = () => `${GV_COOKIE}=; Path=/api/auth/google; HttpOnly; SameSite=Lax; Max-Age=0${PROD ? "; Secure" : ""}`;

export function readCookie(req: Request, name: string): string | null {
  for (const part of (req.headers.get("cookie") ?? "").split(";")) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return null;
}

/**
 * When Google sign-in asks for an emailed code (GOOGLE_VERIFY in .env):
 *   always (default)  every Google sign-in
 *   new               only the first time (new account, or an existing email account being linked to Google)
 *   off               never: signing in with Google goes straight in
 */
export function googleVerifyMode(): "always" | "new" | "off" {
  const m = (process.env.GOOGLE_VERIFY ?? "always").trim().toLowerCase();
  return m === "off" || m === "new" ? m : "always";
}

/** Who this Google identity belongs to, without changing anything: tells the callback whether to let them in, and whether it's their first time. */
export async function lookUpGoogleUser(g: GoogleProfile): Promise<{ ok: true; known: boolean } | { ok: false; reason: "blocked" }> {
  const known = await db.user.findUnique({ where: { googleId: g.sub } });
  const user = known ?? (await db.user.findUnique({ where: { email: g.email } }));
  if (user && (user.role !== "customer" || user.status !== "active")) return { ok: false, reason: "blocked" };
  return { ok: true, known: !!known };
}

export type GoogleUserResult = { ok: true; user: Awaited<ReturnType<typeof db.user.update>>; isNew: boolean } | { ok: false; reason: "blocked" | "failed" };

/** 1. Known by Google ID. 2. Known by (verified) email: link it. 3. New customer. */
export async function signInGoogleUser(g: GoogleProfile): Promise<GoogleUserResult> {
  let user = await db.user.findUnique({ where: { googleId: g.sub } });
  let isNew = false;
  if (!user) {
    const byEmail = await db.user.findUnique({ where: { email: g.email } });
    if (byEmail) {
      if (byEmail.role !== "customer") return { ok: false, reason: "blocked" };
      user = await db.user.update({ where: { id: byEmail.id }, data: { googleId: g.sub } });
    } else {
      try {
        user = await db.user.create({
          data: {
            role: "customer",
            name: g.name,
            email: g.email,
            googleId: g.sub,
            pictureUrl: g.picture,
            // nobody knows this password; "Forgot password" lets the person set one later if they want
            passwordHash: await hashPassword(randomToken(32)),
          },
        });
        isNew = true;
      } catch {
        return { ok: false, reason: "failed" }; // most likely two sign-ins at once; trying again works
      }
    }
  }
  if (user.role !== "customer" || user.status !== "active") return { ok: false, reason: "blocked" };
  user = await db.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date(), ...(g.picture ? { pictureUrl: g.picture } : {}) } });
  return { ok: true, user, isNew };
}
