import { bad, json, readJson, route, str } from "@/lib/server/http";
import { enforce } from "@/lib/server/rateLimit";
import { requireSession } from "@/lib/server/session";
import { kindOf, saveReview, socialFor } from "@/lib/server/social";

// Rate a place or event (1 to 5 stars, with an optional comment). One per person; sending again replaces it.
export const POST = route(async (req) => {
  const s = await requireSession(req, ["customer"]);
  await enforce(`review:${s.user.id}`, 30, 3_600_000);
  const b = await readJson(req, 3_000);
  const kind = kindOf(b.kind);
  const id = str(b.id, 1, 60);
  if (!id) throw bad();
  await saveReview(s.user.id, kind, id, b.rating, b.comment);
  return json(await socialFor(s.user.id, kind, id));
});
