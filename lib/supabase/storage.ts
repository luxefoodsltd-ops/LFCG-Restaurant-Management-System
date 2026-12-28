import type { SupabaseClient } from "@supabase/supabase-js";

/** Default ceiling for uploaded image files (5 MB). */
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

/** Default ceiling for uploaded media files, including video (50 MB). */
export const MAX_MEDIA_BYTES = 50 * 1024 * 1024;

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

export type UploadFileOptions = UploadImageOptions & {
  /** Allowed MIME prefixes, e.g. ["image/"] or ["image/", "video/"]. */
  allowedPrefixes?: string[];
  /** Human label used in validation errors, e.g. "image or video". */
  kindLabel?: string;
};

/**
 * Uploads a file to a public Supabase storage bucket and returns its public
 * URL. Throws a user-friendly Error on validation or upload failure so callers
 * can surface the message directly in a toast.
 */
export async function uploadPublicFile(
  client: SupabaseClient,
  file: File,
  {
    bucket,
    folder,
    prefix = "file",
    maxBytes = MAX_IMAGE_BYTES,
    allowedPrefixes = ["image/"],
    kindLabel = "image",
  }: UploadFileOptions,
): Promise<string> {
  if (!allowedPrefixes.some((mime) => file.type.startsWith(mime))) {
    throw new Error(`Please choose an ${kindLabel} file.`);
  }
  if (file.size > maxBytes) {
    throw new Error(
      `File must be ${Math.max(1, Math.round(maxBytes / (1024 * 1024)))} MB or smaller.`,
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

/**
 * Uploads an image to a public Supabase storage bucket and returns its public
 * URL. Throws a user-friendly Error on validation or upload failure so callers
 * can surface the message directly in a toast.
 */
export async function uploadPublicImage(
  client: SupabaseClient,
  file: File,
  options: UploadImageOptions,
): Promise<string> {
  return uploadPublicFile(client, file, {
    ...options,
    prefix: options.prefix ?? "img",
    allowedPrefixes: ["image/"],
    kindLabel: "image (PNG or JPG)",
  });
}
