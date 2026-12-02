import { chatList } from "@/lib/server/chat";
import { json, route } from "@/lib/server/http";
import { enforce } from "@/lib/server/rateLimit";
import { requireSession } from "@/lib/server/session";

// The list of chats (friends and the family), with the last message and how many are unread.
export const GET = route(async (req) => {
  const s = await requireSession(req, ["customer"]);
  await enforce(`chats:${s.user.id}`, 240, 60_000);
  return json(await chatList(s.user.id));
});
