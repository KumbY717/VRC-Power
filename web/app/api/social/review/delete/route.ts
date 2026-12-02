import { bad, json, readJson, route, str } from "@/lib/server/http";
import { enforce } from "@/lib/server/rateLimit";
import { requireSession } from "@/lib/server/session";
import { deleteOwnReview, kindOf, socialFor } from "@/lib/server/social";

export const POST = route(async (req) => {
  const s = await requireSession(req, ["customer"]);
  await enforce(`review:${s.user.id}`, 30, 3_600_000);
  const b = await readJson(req, 1_000);
  const kind = kindOf(b.kind);
  const id = str(b.id, 1, 60);
  if (!id) throw bad();
  await deleteOwnReview(s.user.id, kind, id);
  return json(await socialFor(s.user.id, kind, id));
});
