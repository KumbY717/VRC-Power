import { publicEvents } from "@/lib/server/events";
import { json, route } from "@/lib/server/http";
import { enforce } from "@/lib/server/rateLimit";
import { requireSession } from "@/lib/server/session";

// The upcoming events shown on the map and in the events panel. Any signed-in person can read them.
export const GET = route(async (req) => {
  const s = await requireSession(req);
  await enforce(`events:${s.user.id}`, 120, 60_000);
  return json({ now: Date.now(), events: await publicEvents(s.user.id) });
});
