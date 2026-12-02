import { adminRoute } from "@/lib/server/adminApi";
import { parseEvent, saveEvent } from "@/lib/server/events";

// Adds an event, or changes one. The admin chooses whether customers get a notification about it.
export const POST = adminRoute(async ({ userId, body }) => {
  return { eventId: await saveEvent({ id: userId }, parseEvent(await body())) };
});
