import { deletePersonalEvent, parsePersonalEvent, savePersonalEvent } from "@/lib/server/events";
import { bad, json, readJson, route, str } from "@/lib/server/http";
import { enforce } from "@/lib/server/rateLimit";
import { requireSession } from "@/lib/server/session";

// A customer's own events (calendar only). POST { ...event } adds or changes one (send id to change); POST { id, delete: true } removes it.
export const POST = route(async (req) => {
  const s = await requireSession(req, ["customer"]);
  await enforce(`personal:${s.user.id}`, 30, 60_000);
  const b = await readJson(req, 6_000);
  if (b.delete === true) {
    const id = str(b.id, 1, 60);
    if (!id) throw bad();
    await deletePersonalEvent(s.user.id, id);
    return json({ ok: true });
  }
  const id = await savePersonalEvent(s.user.id, parsePersonalEvent(b));
  return json({ ok: true, id });
});
