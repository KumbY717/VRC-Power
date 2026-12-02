// Turns any picture the person picks (a phone photo, a screenshot, a PNG, a WebP…) into a small square JPEG.
// Everything happens in the browser, so a 12 MB camera photo never has to be uploaded.

const SIZE = 256;

export async function pictureToJpeg(file: File): Promise<Blob> {
  if (!file.type.startsWith("image/")) throw new Error("Choose a picture (JPG, PNG or WebP).");
  if (file.size > 25_000_000) throw new Error("That picture is too big. Choose one under 25 MB.");

  let bitmap: ImageBitmap | HTMLImageElement;
  try {
    // imageOrientation "from-image" turns phone photos the right way up
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    bitmap = await new Promise<HTMLImageElement>((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        resolve(img);
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error("We couldn't open that picture. Try a JPG or PNG."));
      };
      img.src = url;
    });
  }

  const w = "naturalWidth" in bitmap ? bitmap.naturalWidth : bitmap.width;
  const h = "naturalHeight" in bitmap ? bitmap.naturalHeight : bitmap.height;
  if (!w || !h) throw new Error("We couldn't open that picture. Try a JPG or PNG.");
  const side = Math.min(w, h); // centre square
  const canvas = document.createElement("canvas");
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This browser can't prepare pictures.");
  ctx.fillStyle = "#ffffff"; // transparent PNGs get a white background (JPEG has no transparency)
  ctx.fillRect(0, 0, SIZE, SIZE);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bitmap, (w - side) / 2, (h - side) / 2, side, side, 0, 0, SIZE, SIZE);
  if ("close" in bitmap) bitmap.close();

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
  if (!blob) throw new Error("We couldn't prepare that picture.");
  return blob;
}

/**
 * An event poster: any picture, shrunk so its longest side is at most 1000 px, kept at its own shape, as a JPEG.
 * (Posters are not cropped: the map card and the detail page crop them to fit.)
 */
export async function posterToJpeg(file: File): Promise<Blob> {
  if (!file.type.startsWith("image/")) throw new Error("Choose a picture (JPG, PNG or WebP).");
  if (file.size > 25_000_000) throw new Error("That picture is too big. Choose one under 25 MB.");
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new Error("We couldn't open that picture. Try a JPG or PNG.");
  }
  const scale = Math.min(1, 1000 / Math.max(bitmap.width, bitmap.height));
  const w = Math.max(1, Math.round(bitmap.width * scale));
  const h = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This browser can't prepare pictures.");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, w, h);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  for (const q of [0.82, 0.7, 0.55]) {
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", q));
    if (blob && blob.size <= 420_000) return blob;
  }
  throw new Error("That picture is too detailed to shrink enough. Try a simpler one.");
}

/** A memory picture: shrunk so its longest side is at most 1280 px and it weighs under 360 KB, as a JPEG. */
export async function memoryToJpeg(file: File): Promise<Blob> {
  if (!file.type.startsWith("image/")) throw new Error("Choose pictures only (JPG, PNG or WebP).");
  if (file.size > 25_000_000) throw new Error("That picture is too big. Choose one under 25 MB.");
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new Error("We couldn't open that picture. Try a JPG or PNG.");
  }
  let scale = Math.min(1, 1280 / Math.max(bitmap.width, bitmap.height));
  for (let round = 0; round < 3; round++) {
    const w = Math.max(1, Math.round(bitmap.width * scale));
    const h = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("This browser can't prepare pictures.");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, w, h);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bitmap, 0, 0, w, h);
    for (const q of [0.8, 0.68, 0.55]) {
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", q));
      if (blob && blob.size <= 360_000) {
        bitmap.close();
        return blob;
      }
    }
    scale *= 0.75;
  }
  bitmap.close();
  throw new Error("That picture is too detailed to shrink enough. Try another one.");
}
