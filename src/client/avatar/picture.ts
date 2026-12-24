import { PICTURE_MAX, PICTURE_SIDE } from "../../core/avatar.ts";

/**
 * The middle square of a picture as a small JPEG, in base64. Only its pixels
 * go in: nothing else of the file (where and when it was taken) is ever sent.
 * Throws when the browser cannot read it.
 */
export async function toPicture(file: Blob): Promise<string> {
  const image = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = PICTURE_SIDE;
  const to = canvas.getContext("2d");
  if (!to) throw new Error("no canvas");
  const side = Math.min(image.width, image.height);
  const [x, y] = [(image.width - side) / 2, (image.height - side) / 2];
  to.fillStyle = "#fff"; // a JPEG has no see-through parts
  to.fillRect(0, 0, PICTURE_SIDE, PICTURE_SIDE);
  to.imageSmoothingQuality = "high";
  to.drawImage(image, x, y, side, side, 0, 0, PICTURE_SIDE, PICTURE_SIDE);
  image.close();
  for (const quality of [0.85, 0.7, 0.5, 0.3]) {
    const blob = await new Promise<Blob | null>((done) =>
      canvas.toBlob(done, "image/jpeg", quality),
    );
    if (!blob || blob.size > PICTURE_MAX) continue;
    const bytes = new Uint8Array(await blob.arrayBuffer());
    return btoa(String.fromCharCode(...bytes));
  }
  throw new Error("the picture stays too large");
}
