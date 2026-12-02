import { db } from "@/lib/server/db";
import { ApiError, route } from "@/lib/server/http";
import { enforce } from "@/lib/server/rateLimit";
import { requireSession } from "@/lib/server/session";

// An event's poster. The address carries ?v=<version>, so the browser can keep it for a long time and still see a
// new poster at once. Only signed-in people can load it.
export const GET = route(async (req) => {
  const s = await requireSession(req);
  await enforce(`poster:${s.user.id}`, 300, 60_000);
  const id = new URL(req.url).searchParams.get("id") ?? "";
  if (!id || id.length > 60) throw new ApiError(404, "not_found", "Not found.");
  const row = await db.eventPoster.findUnique({ where: { eventId: id } });
  if (!row) throw new ApiError(404, "not_found", "Not found.");
  return new Response(new Uint8Array(row.data), {
    headers: {
      "Content-Type": "image/jpeg",
      "Cache-Control": "private, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'",
    },
  });
});
