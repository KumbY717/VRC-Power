import { setSaved } from "@/lib/server/places";
import { bad, json, readJson, route, str } from "@/lib/server/http";
import { enforce } from "@/lib/server/rateLimit";
import { requireSession } from "@/lib/server/session";

// The heart on a place. { id, on }
export const POST = route(async (req) => {
  const s = await requireSession(req, ["customer"]);
  await enforce(`save:${s.user.id}`, 90, 60_000);
  const b = await readJson(req, 1_000);
  const id = str(b.id, 1, 60);
  if (!id || typeof b.on !== "boolean") throw bad();
  await setSaved(s.user.id, id, b.on);
  return json({ ok: true });
});
