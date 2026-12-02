import { ApiError, route } from "@/lib/server/http";
import { enforce } from "@/lib/server/rateLimit";
import { requireSession } from "@/lib/server/session";
import { postPhoto } from "@/lib/server/social";

// One picture of a memory: /api/social/photo?post=...&i=0. Only signed-in people can load it.
export const GET = route(async (req) => {
  const s = await requireSession(req);
  await enforce(`photo:${s.user.id}`, 600, 60_000);
  const q = new URL(req.url).searchParams;
  const post = q.get("post") ?? "";
  const bytes = post && post.length <= 60 ? await postPhoto(s.user, post, Number(q.get("i") ?? "0")) : null;
  if (!bytes) throw new ApiError(404, "not_found", "Not found.");
  return new Response(bytes as BodyInit, {
    headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, max-age=86400", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'" },
  });
});
