import { MAX_CHAT_PHOTO, messagePhoto, sendPhoto } from "@/lib/server/chat";
import { ApiError, bad, json, route } from "@/lib/server/http";
import { enforce } from "@/lib/server/rateLimit";
import { requireSession } from "@/lib/server/session";

// POST (a form: key, text, photo): send a picture. GET ?id=: load one, only for the people in that chat.
export const POST = route(async (req) => {
  const s = await requireSession(req, ["customer"]);
  await enforce(`chatphoto:${s.user.id}`, 30, 60_000);
  if (Number(req.headers.get("content-length") ?? "0") > MAX_CHAT_PHOTO + 20_000) throw new ApiError(413, "bad_request", "That picture is too big.");
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    throw bad("That request wasn't valid.");
  }
  const f = form.get("photo");
  if (!f || typeof f === "string") throw bad("Choose a picture.");
  const bytes = new Uint8Array(await f.arrayBuffer());
  return json({ message: await sendPhoto(s.user.id, form.get("key"), form.get("text") ?? "", bytes) });
});

export const GET = route(async (req) => {
  const s = await requireSession(req, ["customer"]);
  await enforce(`chatphotoget:${s.user.id}`, 600, 60_000);
  const id = new URL(req.url).searchParams.get("id") ?? "";
  const bytes = id && id.length <= 60 ? await messagePhoto(s.user.id, id) : null;
  if (!bytes) throw new ApiError(404, "not_found", "Not found.");
  return new Response(bytes as BodyInit, {
    headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, max-age=86400", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'" },
  });
});
