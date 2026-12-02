import { adminRoute } from "@/lib/server/adminApi";
import { setPoster } from "@/lib/server/events";
import { ApiError, bad } from "@/lib/server/http";

// An event's poster. The dashboard shrinks the picture to a JPEG first, so the server only has to check that what
// arrives really is a reasonably small JPEG. POST ?id= sets or replaces it, DELETE ?id= takes it away.
const MAX_BYTES = 450_000;

function looksLikeJpeg(b: Uint8Array): boolean {
  return b.length > 200 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff && b[b.length - 2] === 0xff && b[b.length - 1] === 0xd9;
}
const idOf = (req: Request) => {
  const id = new URL(req.url).searchParams.get("id") ?? "";
  if (!id || id.length > 60) throw bad();
  return id;
};

export const POST = adminRoute(async ({ userId }, req) => {
  const id = idOf(req);
  if (req.headers.get("content-type") !== "image/jpeg") throw new ApiError(415, "bad_request", "Send a JPEG picture.");
  if (Number(req.headers.get("content-length") ?? "0") > MAX_BYTES) throw new ApiError(413, "bad_request", "That poster is too big.");
  const bytes = new Uint8Array(await req.arrayBuffer());
  if (bytes.length > MAX_BYTES) throw new ApiError(413, "bad_request", "That poster is too big.");
  if (!looksLikeJpeg(bytes)) throw bad("That doesn't look like a picture we can use.");
  await setPoster({ id: userId }, id, bytes);
});

export const DELETE = adminRoute(async ({ userId }, req) => {
  await setPoster({ id: userId }, idOf(req), null);
});
