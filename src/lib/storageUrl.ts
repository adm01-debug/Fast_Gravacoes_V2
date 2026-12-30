/**
 * Prefixo de uma URL assinada do Supabase Storage
 * (`/storage/v1/object/sign/<balde>/<caminho>?token=...`).
 */
const SIGNED_URL_RE = /\/storage\/v1\/object\/sign\/([^/]+)\/([^?]+)/;
const ABSOLUTE_URL_RE = /^(?:https?|data|blob):/i;

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/**
 * Separa o que esta gravado no banco em balde + caminho do objeto.
 * Devolve `null` quando o valor nao aponta para um objeto do Storage (URL
 * externa, `data:` de pre-visualizacao, `blob:` local); nesse caso o valor
 * gravado e usado como esta.
 */
export interface StoredFileRef {
  bucket: string;
  path: string;
}

export function parseStoragePath(stored: string, fallbackBucket: string): StoredFileRef | null {
  if (!stored) return null;
  const signed = SIGNED_URL_RE.exec(stored);
  if (signed) {
    const path = safeDecode(signed[2]).replace(/^\/+/, '');
    return path ? { bucket: signed[1], path } : null;
  }
  if (ABSOLUTE_URL_RE.test(stored)) return null;
  const clean = stored.replace(/^\/+/, '');
  return clean ? { bucket: fallbackBucket, path: clean } : null;
}

/**
 * So aceita como origem de `img`/`iframe`/`a` o que o Storage devolve ou o
 * caminho absoluto do proprio site — nunca esquema de terceiros.
 */
export function isStorageDisplayUrl(url: string | null | undefined): url is string {
  if (!url) return false;
  if (url.startsWith('/')) return true;
  return /^https?:\/\/[^\s"'<>]+$/i.test(url);
}