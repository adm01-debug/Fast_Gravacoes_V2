/**
 * Prefixo de uma URL do Supabase Storage gravada no banco:
 * `/storage/v1/object/sign/<balde>/<caminho>?token=...` (assinada) e também
 * `/object/public/` e `/object/authenticated/`. Entre 22/05 e 21/11/2026 o app
 * gravava `getPublicUrl` de balde privado (corrigido na #242); esse link nunca
 * abre, então o caminho é extraído e reassinado como qualquer outro.
 */
const SIGNED_URL_RE = /\/storage\/v1\/object\/(?:sign|public|authenticated)\/([^/]+)\/([^?]+)/;
const ABSOLUTE_URL_RE = /^(?:https?|data|blob):/i;

/** Baldes de arquivo do projeto (migrations 20260712231142 / 20260712231328). */
const KNOWN_BUCKETS = ['production-photos', 'tpm-evidences', 'execution-evidence', 'technical-documents'];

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
  // Caminho cru gravado antes da etapa 021 guarda <uid>/... logo apos o
  // prefixo <balde>/ (ex.: tpm-evidences/<uid>/execution-evidences/x.jpg).
  const clean = stored.replace(/^\/+/, '');
  // A migration 20261129250000 grava `<balde>/<caminho>`: o balde informado
  // tambem conta como prefixo, senao ele repetiria no caminho e a assinatura
  // apontaria para um objeto inexistente (evidencia antiga sumiria da tela).
  const known = [...KNOWN_BUCKETS, fallbackBucket].find(bucket => clean.startsWith(bucket + '/'));
  if (known) {
    const path = clean.slice(known.length + 1);
    return path ? { bucket: known, path } : null;
  }
  return clean ? { bucket: fallbackBucket, path: clean } : null;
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
