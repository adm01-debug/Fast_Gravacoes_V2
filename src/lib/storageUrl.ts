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
  if (!clean) return null;

  // A migration 20261129250000 grava `<balde>/<caminho>` nas colunas de
  // evidencia. Quando o primeiro segmento e o proprio balde, ele nao pode
  // repetir no caminho — senao a assinatura aponta para um objeto inexistente
  // e a evidencia antiga sumiria da tela.
  if (clean.startsWith(`${fallbackBucket}/`)) {
    const path = clean.slice(fallbackBucket.length + 1);
    return path ? { bucket: fallbackBucket, path } : null;
  }

  return { bucket: fallbackBucket, path: clean };
}

/**
 * Devolve a URL canonica (`URL#href`) que pode ir para `img`/`iframe`/`a`:
 * so `https:`, `http:` ou caminho absoluto do proprio site. Qualquer outro
 * esquema (`javascript:`, `data:`, `vbscript:`) vira string vazia.
 */
export function sanitizeStorageUrl(raw: string | null | undefined): string {
  if (!raw) return '';
  const isLocal = raw.startsWith('/') && !raw.startsWith('//');
  let parsed: URL | null = null;
  try {
    parsed = new URL(raw, 'https://storage.invalid');
  } catch {
    return '';
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return '';
  return isLocal ? parsed.pathname : parsed.href;
}

/** `true` quando `sanitizeStorageUrl` aceitaria o valor. */
export function isStorageDisplayUrl(url: string | null | undefined): url is string {
  return sanitizeStorageUrl(url) !== '';
}
