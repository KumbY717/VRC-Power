import { adminRoute, idOf } from "@/lib/server/adminApi";
import { deleteEvent } from "@/lib/server/events";

export const POST = adminRoute(async ({ userId, body }) => {
  const b = await body();
  await deleteEvent({ id: userId }, idOf(b.id));
});
