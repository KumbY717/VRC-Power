import { setGoing } from "@/lib/server/events";
import { bad, json, readJson, route, str } from "@/lib/server/http";
import { enforce } from "@/lib/server/rateLimit";
import { requireSession } from "@/lib/server/session";

// "I'm going" with an optional reminder ("1h", "3h", "1d"). { id, on, remind }
export const POST = route(async (req) => {
  const s = await requireSession(req, ["customer"]);
  await enforce(`going:${s.user.id}`, 60, 60_000);
  const b = await readJson(req, 2_000);
  const id = str(b.id, 1, 60);
  if (!id || typeof b.on !== "boolean") throw bad();
  await setGoing(s.user.id, id, b.on, b.remind);
  return json({ ok: true });
});
