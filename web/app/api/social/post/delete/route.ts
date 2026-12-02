import { bad, json, readJson, route, str } from "@/lib/server/http";
import { enforce } from "@/lib/server/rateLimit";
import { requireSession } from "@/lib/server/session";
import { deletePost } from "@/lib/server/social";

export const POST = route(async (req) => {
  const s = await requireSession(req, ["customer"]);
  await enforce(`postdel:${s.user.id}`, 30, 3_600_000);
  const id = str((await readJson(req, 1_000)).id, 1, 60);
  if (!id) throw bad();
  await deletePost({ id: s.user.id, role: s.user.role }, id);
  return json({ ok: true });
});
