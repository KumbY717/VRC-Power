import { ApiError, bad, json, route, str } from "@/lib/server/http";
import { enforce } from "@/lib/server/rateLimit";
import { requireSession } from "@/lib/server/session";
import { MAX_PHOTOS, MAX_PHOTO_BYTES, createPost, kindOf, socialFor } from "@/lib/server/social";

// Post a memory: a few words and up to 5 pictures, sent as a form (kind, id, text, photo0..photo4).
// The browser shrinks every picture to a JPEG first, so the server only checks that each one really is a small JPEG.
function looksLikeJpeg(b: Uint8Array): boolean {
  return b.length > 200 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff && b[b.length - 2] === 0xff && b[b.length - 1] === 0xd9;
}

export const POST = route(async (req) => {
  const s = await requireSession(req, ["customer"]);
  await enforce(`post:${s.user.id}`, 12, 3_600_000);
  if (Number(req.headers.get("content-length") ?? "0") > MAX_PHOTOS * MAX_PHOTO_BYTES + 20_000) throw new ApiError(413, "bad_request", "Those pictures are too big.");
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    throw bad("That request wasn't valid.");
  }
  const kind = kindOf(form.get("kind"));
  const id = str(form.get("id"), 1, 60);
  if (!id) throw bad();
  const text = str((form.get("text") ?? "").toString().replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, ""), 0, 300);
  if (text === null) throw bad("Keep it under 300 characters.");
  const photos: Uint8Array[] = [];
  for (let i = 0; i < MAX_PHOTOS; i++) {
    const f = form.get(`photo${i}`);
    if (!f || typeof f === "string") continue;
    const bytes = new Uint8Array(await f.arrayBuffer());
    if (bytes.length > MAX_PHOTO_BYTES) throw new ApiError(413, "bad_request", "One of the pictures is too big.");
    if (!looksLikeJpeg(bytes)) throw bad("One of the pictures can't be used.");
    photos.push(bytes);
  }
  await createPost(s.user.id, kind, id, text, photos);
  return json(await socialFor(s.user.id, kind, id));
});
