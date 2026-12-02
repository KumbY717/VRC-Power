import { bad, json, readJson, route, str } from "@/lib/server/http";
import { enforce } from "@/lib/server/rateLimit";
import { requireSession } from "@/lib/server/session";
import { reportPost } from "@/lib/server/social";

// "Report" on someone's post. Enough reports hide it until an admin has looked.
export const POST = route(async (req) => {
  const s = await requireSession(req, ["customer"]);
  await enforce(`report:${s.user.id}`, 20, 3_600_000);
  const id = str((await readJson(req, 1_000)).id, 1, 60);
  if (!id) throw bad();
  await reportPost(s.user.id, id);
  return json({ ok: true });
});
