import { bad, json, readJson, route, str } from "@/lib/server/http";
import { enforce } from "@/lib/server/rateLimit";
import { requireSession } from "@/lib/server/session";
import { setLike } from "@/lib/server/social";

export const POST = route(async (req) => {
  const s = await requireSession(req, ["customer"]);
  await enforce(`like:${s.user.id}`, 120, 60_000);
  const b = await readJson(req, 1_000);
  const id = str(b.id, 1, 60);
  if (!id || typeof b.on !== "boolean") throw bad();
  await setLike(s.user.id, id, b.on);
  return json({ ok: true });
});
