import { bad, json, route, str } from "@/lib/server/http";
import { enforce } from "@/lib/server/rateLimit";
import { requireSession } from "@/lib/server/session";
import { kindOf, socialFor } from "@/lib/server/social";

// Ratings, comments and memories for one place or event: /api/social?kind=place&id=...
export const GET = route(async (req) => {
  const s = await requireSession(req);
  await enforce(`social:${s.user.id}`, 120, 60_000);
  const q = new URL(req.url).searchParams;
  const id = str(q.get("id"), 1, 60);
  if (!id) throw bad();
  return json(await socialFor(s.user.id, kindOf(q.get("kind")), id));
});
