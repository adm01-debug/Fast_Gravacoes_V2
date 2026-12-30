import { supabase } from '@/integrations/supabase/client';

/**
 * Object path of a stored pointer. Returns the value untouched when it is a
 * legacy 30-day signed URL, reading the path out of `/object/sign/<bucket>/`.
 */
export function storagePathFrom(value: string): string {
  const match = /\/object\/sign\/[^/]+\/([^?#]+)/.exec(value);
  return match ? decodeURIComponent(match[1]) : value;
}

/**
 * Uploads a file to a private storage bucket under the authenticated user's
 * ownership prefix (`<uid>/...`), required by the storage RLS policies
 * (see migrations 20260712231142 / 20260712231328).
 * Returns the owned path and a short-lived signed URL for immediate preview.
 * Persist the path: a long-lived signed URL stops working when it expires.
 */
export async function uploadOwnedFile(
  bucket: string,
  path: string,
  file: File,
  expiresInSeconds = 60 * 5
): Promise<{ path: string; signedUrl: string }> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Não autenticado');

  const ownedPath = `${user.id}/${path}`;
  const { error: uploadError } = await supabase.storage
    .from(bucket)
    .upload(ownedPath, file, { cacheControl: '3600', upsert: false });
  if (uploadError) throw uploadError;

  const { data, error: urlError } = await supabase.storage
    .from(bucket)
    .createSignedUrl(ownedPath, expiresInSeconds);
  if (urlError) throw urlError;

  return { path: ownedPath, signedUrl: data?.signedUrl ?? '' };
}

/** Short-lived signed URL for the current session (display / download). */
export async function getStorageUrl(
  bucket: string,
  value: string,
  expiresInSeconds = 60 * 10
): Promise<string> {
  if (!value || /^[a-z]+:\/\//i.test(value)) return value;
  const { data, error } = await supabase.storage
    .from(bucket)
    .createSignedUrl(storagePathFrom(value), expiresInSeconds);
  if (error) return value;
  return data?.signedUrl ?? '';
}

/** Storage URL for a whole column/array of pointers, keeping order. */
export async function resolveStorageUrls(
  bucket: string,
  values: string[] | null | undefined,
  expiresInSeconds = 60 * 10
): Promise<string[]> {
  if (!values || values.length === 0) return [];
  return Promise.all(values.map((value) => getStorageUrl(bucket, value, expiresInSeconds)));
}
