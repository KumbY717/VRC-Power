import { publicPlaces } from "@/lib/server/places";
import { json, route } from "@/lib/server/http";
import { enforce } from "@/lib/server/rateLimit";
import { requireSession } from "@/lib/server/session";

// The places customers can browse, with their ratings and whether this person saved each one.
export const GET = route(async (req) => {
  const s = await requireSession(req);
  await enforce(`places:${s.user.id}`, 120, 60_000);
  return json({ places: await publicPlaces(s.user.id) });
});
