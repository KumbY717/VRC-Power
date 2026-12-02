import { bad, json, route, str } from "@/lib/server/http";
import { profileOf } from "@/lib/server/people";
import { enforce } from "@/lib/server/rateLimit";
import { requireSession } from "@/lib/server/session";

// One person's profile card: /api/people/profile?id=...
export const GET = route(async (req) => {
  const s = await requireSession(req, ["customer"]);
  await enforce(`profile:${s.user.id}`, 90, 60_000);
  const id = str(new URL(req.url).searchParams.get("id"), 1, 60);
  if (!id) throw bad();
  return json(await profileOf(s.user.id, id));
});
