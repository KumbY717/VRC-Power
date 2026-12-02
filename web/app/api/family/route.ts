import { closeFamily, createFamily, familyState, inviteToFamily, leaveFamily, poolDeposit, poolWithdraw, removeFromFamily, renameFamily, respondFamily } from "@/lib/server/family";
import { bad, json, readJson, route } from "@/lib/server/http";
import { enforce } from "@/lib/server/rateLimit";
import { requireSession } from "@/lib/server/session";

// GET: my family and my invites. POST { action: "create"|"rename"|"invite"|"respond"|"leave"|"remove"|"close"|"deposit"|"withdraw", ... }
export const GET = route(async (req) => {
  const s = await requireSession(req, ["customer"]);
  await enforce(`family:${s.user.id}`, 120, 60_000);
  return json(await familyState(s.user.id));
});

export const POST = route(async (req) => {
  const s = await requireSession(req, ["customer"]);
  await enforce(`familyact:${s.user.id}`, 40, 60_000);
  const b = await readJson(req, 2_000);
  const u = s.user.id;
  switch (b.action) {
    case "create": await createFamily(u, b.name); break;
    case "rename": await renameFamily(u, b.name); break;
    case "invite": await inviteToFamily(u, b.id); break;
    case "respond": await respondFamily(u, b.familyId, b.accept === true); break;
    case "leave": await leaveFamily(u); break;
    case "remove": await removeFromFamily(u, b.id); break;
    case "close": await closeFamily(u); break;
    case "deposit": await poolDeposit(u, b.amount); break;
    case "withdraw": await poolWithdraw(u, b.amount); break;
    default: throw bad();
  }
  return json(await familyState(u));
});
