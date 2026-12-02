import { adminRoute, idOf } from "@/lib/server/adminApi";
import { adminDeleteReview } from "@/lib/server/social";

export const POST = adminRoute(async ({ userId, body }) => {
  await adminDeleteReview({ id: userId }, idOf((await body()).id));
});
