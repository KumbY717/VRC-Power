import { adminRoute } from "@/lib/server/adminApi";
import { parsePlace, savePlace } from "@/lib/server/places";

// Adds a place or changes one. The admin chooses whether customers get a notification about it.
export const POST = adminRoute(async ({ userId, body }) => {
  return { placeId: await savePlace({ id: userId }, parsePlace(await body())) };
});
