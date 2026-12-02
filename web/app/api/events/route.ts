import { personalEventsFor, publicEvents } from "@/lib/server/events";
import { json, route } from "@/lib/server/http";
import { enforce } from "@/lib/server/rateLimit";
import { requireSession } from "@/lib/server/session";

// The upcoming events shown on the map and in the events panel. Any signed-in person can read them.
export const GET = route(async (req) => {
  const s = await requireSession(req);
  await enforce(`events:${s.user.id}`, 120, 60_000);
  // `mine` = the person's own calendar events and the ones friends shared with them (never on the map or in the lists)
  const [events, mine] = await Promise.all([publicEvents(s.user.id), s.user.role === "customer" ? personalEventsFor(s.user.id) : Promise.resolve([])]);
  return json({ now: Date.now(), events, mine });
});
