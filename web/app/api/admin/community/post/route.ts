import { adminRoute, idOf } from "@/lib/server/adminApi";
import { bad, oneOf } from "@/lib/server/http";
import { adminSetPostStatus, deletePost } from "@/lib/server/social";

// Moderate a memory: { id, action: "hide" | "show" | "delete" }
export const POST = adminRoute(async ({ userId, body }) => {
  const b = await body();
  const id = idOf(b.id);
  const action = oneOf(b.action, ["hide", "show", "delete"] as const);
  if (!action) throw bad();
  if (action === "delete") await deletePost({ id: userId, role: "admin" }, id);
  else await adminSetPostStatus({ id: userId }, id, action === "hide" ? "hidden" : "visible");
});
