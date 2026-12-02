import { json, route } from "@/lib/server/http";
import { enforce } from "@/lib/server/rateLimit";
import { requireSession } from "@/lib/server/session";
import { storyGroups } from "@/lib/server/social";

// The strip of places and events with fresh memories.
export const GET = route(async (req) => {
  const s = await requireSession(req);
  await enforce(`stories:${s.user.id}`, 60, 60_000);
  return json({ groups: await storyGroups(s.user.id) });
});
