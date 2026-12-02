import { openThread } from "@/lib/server/chat";
import { json, route } from "@/lib/server/http";
import { enforce } from "@/lib/server/rateLimit";
import { requireSession } from "@/lib/server/session";

// One chat: GET ?key=u:<id> or f:<id>, and &after=<ms> to get only what is new. Opening it marks it read.
export const GET = route(async (req) => {
  const s = await requireSession(req, ["customer"]);
  await enforce(`thread:${s.user.id}`, 300, 60_000);
  const q = new URL(req.url).searchParams;
  const after = q.get("after");
  return json(await openThread(s.user.id, q.get("key"), after ? Number(after) : undefined));
});
