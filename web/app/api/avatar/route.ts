import { db } from "@/lib/server/db";
import { ApiError, route } from "@/lib/server/http";
import { requireSession } from "@/lib/server/session";

// Serves the signed-in person's own uploaded profile photo, so photos are never public.
// The address carries ?v=<version>, so the browser can keep it for a long time and still see a new photo at once.
export const GET = route(async (req) => {
  const s = await requireSession(req);
  const row = await db.avatar.findUnique({ where: { userId: s.user.id } });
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
