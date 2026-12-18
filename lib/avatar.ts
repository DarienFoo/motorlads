import type { SupabaseClient } from "@supabase/supabase-js";

// Profile photos live in the public "avatars" bucket, one file per rider in avatars/<their id>/.
// The address is built from the project URL, so it works on the server and in the browser.
export function avatarUrl(path: string | null | undefined): string | null {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  return path && base ? `${base}/storage/v1/object/public/avatars/${path}` : null;
}

const SIZE = 512;
const TARGET_BYTES = 100 * 1024;

function toBlob(canvas: HTMLCanvasElement, type: string, quality: number) {
  return new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));
}

// Crop to a centred square, shrink to 512 px and compress (WebP, or JPEG where the phone can't
// make WebP) until it is under 100 KB, so photos stay tiny in storage and fast to load.
export async function shrinkPhoto(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no canvas");
  ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, SIZE, SIZE);
  bitmap.close();

  let best: Blob | null = null;
  for (const quality of [0.82, 0.7, 0.58, 0.45]) {
    let blob = await toBlob(canvas, "image/webp", quality);
    if (!blob || blob.type !== "image/webp") blob = await toBlob(canvas, "image/jpeg", quality);
    if (!blob) continue;
    best = blob;
    if (blob.size <= TARGET_BYTES) break;
  }
  if (!best) throw new Error("couldn't read photo");
  return best;
}

// Replace the rider's photo: upload the new file, point the profile at it, then delete the old one,
// so there is only ever one photo per rider. Returns the new path.
export async function replacePhoto(
  supabase: SupabaseClient,
  userId: string,
  file: File,
  oldPath: string | null,
): Promise<string> {
  const blob = await shrinkPhoto(file);
  const path = `${userId}/${Date.now()}.${blob.type === "image/webp" ? "webp" : "jpg"}`;
  const up = await supabase.storage.from("avatars").upload(path, blob, { contentType: blob.type, cacheControl: "31536000" });
  if (up.error) throw up.error;
  const set = await supabase.rpc("set_avatar", { p_path: path });
  if (set.error) {
    await supabase.storage.from("avatars").remove([path]);
    throw set.error;
  }
  if (oldPath && oldPath !== path) await supabase.storage.from("avatars").remove([oldPath]);
  return path;
}

export async function removePhoto(supabase: SupabaseClient, oldPath: string | null) {
  const set = await supabase.rpc("set_avatar", { p_path: null });
  if (set.error) throw set.error;
  if (oldPath) await supabase.storage.from("avatars").remove([oldPath]);
}
