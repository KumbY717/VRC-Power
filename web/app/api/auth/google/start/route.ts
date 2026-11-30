import { clientIp, route } from "@/lib/server/http";
import { enforce } from "@/lib/server/rateLimit";
import { googleConfigured, newAttempt, redirectUri, startCookie } from "@/lib/server/google";

// Step 1 of "Continue with Google": send the browser to Google's sign-in page.
export const GET = route(async (req) => {
  const home = new URL("/", redirectUri(req)).origin;
  if (!googleConfigured()) return Response.redirect(`${home}/?google=off`, 302);
  await enforce(`google-start-ip:${clientIp(req)}`, 30, 15 * 60_000);
  const a = newAttempt(req);
  return new Response(null, {
    status: 302,
    headers: { Location: a.url, "Cache-Control": "no-store", "Set-Cookie": startCookie(a.cookie) },
  });
});
