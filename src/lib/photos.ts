import { supabase } from "./supabase";

export const album = supabase.storage.from("event-photos");

export type Photo = {
  id: string;
  path: string;
  /** Small copy for the grid; null on photos shared before thumbnails existed. */
  thumb_path?: string | null;
  participant_id: string | null;
  caption: string | null;
  width: number | null;
  height: number | null;
  created_at: string;
  participants?: { name: string } | null;
};

/** Columns to select, with the sharer's name embedded through the participant_id foreign key. */
export const PHOTO_COLUMNS = "*, participants(name)";

export const photoUrl = (path: string) => album.getPublicUrl(path).data.publicUrl;
/** The grid image: the thumbnail when there is one, else the full photo. */
export const thumbUrl = (photo: Photo) => photoUrl(photo.thumb_path ?? photo.path);

const MAX_EDGE = 1600;
/** Grid tiles are at most ~300 CSS px wide; 480px covers 2x screens at a fraction of the bytes. */
const THUMB_EDGE = 480;

/** Why a share failed: the browser couldn't read the file, or it didn't reach the server. */
export class ShareError extends Error {
  constructor(public kind: "decode" | "network", cause?: unknown) {
    super(kind === "decode" ? "Couldn't read this photo" : "Photo didn't send", { cause });
  }
}

async function encode(bitmap: ImageBitmap, maxEdge: number, quality: number) {
  const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height));
  const width = Math.round(bitmap.width * scale);
  const height = Math.round(bitmap.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("No canvas");
  ctx.drawImage(bitmap, 0, 0, width, height);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
  if (!blob) throw new Error("Couldn't encode");
  return { blob, width, height };
}

/**
 * Re-encode a picked image as a JPEG no larger than MAX_EDGE on its long side, plus a small thumbnail.
 * Phone photos are often 5–12 MB and sometimes HEIC; this keeps uploads quick on event Wi-Fi,
 * under the bucket's 6 MB limit, and in a format every browser can show.
 * Throws ShareError("decode") if the browser can't read the file.
 */
export async function shrinkPhoto(file: File) {
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    try {
      const full = await encode(bitmap, MAX_EDGE, 0.82);
      const thumb = await encode(bitmap, THUMB_EDGE, 0.75);
      return { full, thumb };
    } finally {
      bitmap.close();
    }
  } catch (cause) {
    throw new ShareError("decode", cause);
  }
}

const newPath = () => `${crypto.randomUUID()}.jpg`;

/** Upload one picked file (and its thumbnail) into the pool and record it. Returns the stored row. */
export async function sharePhoto(file: File, participantId: string | null): Promise<Photo> {
  const { full, thumb } = await shrinkPhoto(file);
  const path = newPath();
  const { error: uploadError } = await album.upload(path, full.blob, { contentType: "image/jpeg" });
  if (uploadError) throw new ShareError("network", uploadError);

  // The thumbnail is a nicety: if it doesn't make it, the grid falls back to the full image.
  let thumb_path: string | null = newPath();
  const { error: thumbError } = await album.upload(thumb_path, thumb.blob, { contentType: "image/jpeg" });
  if (thumbError) thumb_path = null;

  const { width, height } = full;
  const insert = (participant_id: string | null) =>
    supabase
      .from("photos")
      .insert({ path, thumb_path, participant_id, width, height })
      .select(PHOTO_COLUMNS)
      .single<Photo>();
  let { data, error } = await insert(participantId);
  // A stale local identity (participant no longer exists) shouldn't block sharing: share anonymously.
  if (error?.code === "23503") ({ data, error } = await insert(null));
  if (error || !data) throw new ShareError("network", error);
  return data;
}
