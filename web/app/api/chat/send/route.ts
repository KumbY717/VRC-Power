import { sendMessage } from "@/lib/server/chat";
import { json, readJson, route } from "@/lib/server/http";
import { enforce } from "@/lib/server/rateLimit";
import { requireSession } from "@/lib/server/session";

// Send a message: { key, kind: "text"|"moment"|"credits"|"event"|"place"|"station", text?, refId?, amount? }.
export const POST = route(async (req) => {
  const s = await requireSession(req, ["customer"]);
  await enforce(`send:${s.user.id}`, 60, 60_000);
  const b = await readJson(req, 4_000);
  const kind = typeof b.kind === "string" ? b.kind : "";
  return json({ message: await sendMessage(s.user.id, b.key, { kind: kind as never, text: b.text, refId: b.refId, amount: b.amount }) });
});
