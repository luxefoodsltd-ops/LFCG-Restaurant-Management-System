import type { SupabaseClient } from "@supabase/supabase-js";

/** Default ceiling for uploaded image files (5 MB). */
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export type UploadImageOptions = {
  /** Target storage bucket, e.g. "branding" or "menu-images". */
  bucket: string;
  /** Folder prefix — typically the restaurant id, keeping tenants apart. */
  folder: string;
  /** Short label used in the generated filename, e.g. "logo" or "item". */
  prefix?: string;
  /** Optional per-call size ceiling in bytes. */
  maxBytes?: number;
};

/**
 * Uploads an image to a public Supabase storage bucket and returns its public
 * URL. Throws a user-friendly Error on validation or upload failure so callers
 * can surface the message directly in a toast.
 */
export async function uploadPublicImage(
  client: SupabaseClient,
  file: File,
  { bucket, folder, prefix = "img", maxBytes = MAX_IMAGE_BYTES }: UploadImageOptions,
): Promise<string> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Please choose an image file (PNG or JPG).");
  }
  if (file.size > maxBytes) {
    throw new Error(
      `Image must be ${Math.max(1, Math.round(maxBytes / (1024 * 1024)))} MB or smaller.`,
    );
  }

  const safeName = file.name.replace(/[^a-zA-Z0-9.]+/g, "_");
  const path = `${folder}/${prefix}-${Date.now()}-${safeName}`;

  const { error } = await client.storage
    .from(bucket)
    .upload(path, file, { cacheControl: "3600", upsert: false });
  if (error) throw new Error(error.message);

  const { data } = client.storage.from(bucket).getPublicUrl(path);
  return data.publicUrl;
}
