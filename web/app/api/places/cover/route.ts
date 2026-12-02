import { db } from "@/lib/server/db";
import { ApiError, route } from "@/lib/server/http";
import { enforce } from "@/lib/server/rateLimit";
import { requireSession } from "@/lib/server/session";

// A place's cover picture. The address carries ?v=<version> so the browser can keep it and still see a new one at once.
export const GET = route(async (req) => {
  const s = await requireSession(req);
  await enforce(`cover:${s.user.id}`, 400, 60_000);
  const id = new URL(req.url).searchParams.get("id") ?? "";
  if (!id || id.length > 60) throw new ApiError(404, "not_found", "Not found.");
  const row = await db.placeCover.findUnique({ where: { placeId: id } });
  if (!row) throw new ApiError(404, "not_found", "Not found.");
  return new Response(new Uint8Array(row.data), {
    headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'" },
  });
});
