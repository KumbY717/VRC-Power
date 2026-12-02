import { markNotificationsSeen, notificationsFor } from "@/lib/server/events";
import { json, route } from "@/lib/server/http";
import { enforce } from "@/lib/server/rateLimit";
import { requireSession } from "@/lib/server/session";

// GET: the customer's notifications and how many are unread. POST: they opened the list, so everything counts as read.
export const GET = route(async (req) => {
  const s = await requireSession(req, ["customer"]);
  await enforce(`notes:${s.user.id}`, 120, 60_000);
  return json(await notificationsFor(s.user.id));
});

export const POST = route(async (req) => {
  const s = await requireSession(req, ["customer"]);
  await enforce(`notes-seen:${s.user.id}`, 60, 60_000);
  await markNotificationsSeen(s.user.id);
  return json({ ok: true });
});
