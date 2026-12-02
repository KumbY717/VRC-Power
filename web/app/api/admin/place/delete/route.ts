import { adminRoute, idOf } from "@/lib/server/adminApi";
import { deletePlace } from "@/lib/server/places";

export const POST = adminRoute(async ({ userId, body }) => {
  await deletePlace({ id: userId }, idOf((await body()).id));
});
