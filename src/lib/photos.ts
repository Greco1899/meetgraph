import { supabase } from "./supabase";

export const album = supabase.storage.from("event-photos");

export type Photo = {
  id: string;
  path: string;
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

const MAX_EDGE = 1600;

/**
 * Re-encode a picked image as a JPEG no larger than MAX_EDGE on its long side.
 * Phone photos are often 5–12 MB and sometimes HEIC; this keeps uploads quick on event Wi-Fi,
 * under the bucket's 6 MB limit, and in a format every browser can show.
 * Throws if the browser can't decode the file.
 */
export async function shrinkPhoto(file: File): Promise<{ blob: Blob; width: number; height: number }> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
  const width = Math.round(bitmap.width * scale);
  const height = Math.round(bitmap.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("No canvas");
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.82));
  if (!blob) throw new Error("Couldn't encode");
  return { blob, width, height };
}

/** Upload one picked file into the pool and record it. Returns the stored row. */
export async function sharePhoto(file: File, participantId: string | null): Promise<Photo> {
  const { blob, width, height } = await shrinkPhoto(file);
  const path = `${crypto.randomUUID()}.jpg`;
  const { error: uploadError } = await album.upload(path, blob, { contentType: "image/jpeg" });
  if (uploadError) throw uploadError;

  const insert = (participant_id: string | null) =>
    supabase.from("photos").insert({ path, participant_id, width, height }).select(PHOTO_COLUMNS).single<Photo>();
  let { data, error } = await insert(participantId);
  // A stale local identity (participant no longer exists) shouldn't block sharing: share anonymously.
  if (error?.code === "23503") ({ data, error } = await insert(null));
  if (error || !data) throw error ?? new Error("No row");
  return data;
}
