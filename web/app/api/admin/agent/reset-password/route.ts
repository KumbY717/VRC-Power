import { adminRoute, idOf, reasonOf } from "@/lib/server/adminApi";
import { resetAgentPassword } from "@/lib/server/admin";

// Gives an agent a new one-time password (agents have no email to reset from). Shown once, to the admin, and never stored in readable form.
export const POST = adminRoute(async ({ userId, body }) => {
  const b = await body();
  const r = await resetAgentPassword({ id: userId }, idOf(b.agentId), reasonOf(b.reason));
  return { tempPassword: r.tempPassword };
});
