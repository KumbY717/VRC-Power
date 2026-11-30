import { db } from "@/lib/server/db";
import { emailConsoleMode } from "@/lib/server/email";
import { GV_COOKIE, readCookie } from "@/lib/server/googleSignIn";
import { ApiError, json, route } from "@/lib/server/http";

// Which email address is the Google sign-in code waiting for? Lets the code screen say "we emailed a code to k***@gmail.com".
export const GET = route(async (req) => {
  const id = readCookie(req, GV_COOKIE);
  const row = id ? await db.challenge.findUnique({ where: { id } }) : null;
  if (!row || row.purpose !== "google" || row.usedAt || row.expiresAt.getTime() <= Date.now()) throw new ApiError(400, "expired", "That sign-in has expired. Start again with Google.");
  let devCode: string | undefined;
  if (emailConsoleMode() && row.payload) devCode = (JSON.parse(row.payload) as { devCode?: string }).devCode;
  return json({ email: row.email, devCode });
});
