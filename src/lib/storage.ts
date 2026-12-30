import { supabase } from '@/integrations/supabase/client';

/**
 * Referência estável a um arquivo no storage, gravável no banco.
 *
 * `stored` é `<balde>/<caminho>` (ex.: `tpm-evidences/<uid>/foto.jpg`), o mesmo
 * formato que a migration 20261129250000 (etapa 022) escreveu nas colunas de
 * evidência. Guardar isto em vez da URL assinada é o ponto da etapa 021: a URL
 * expira em 30 dias, o caminho não.
 */
export interface OwnedFileUpload {
  /** `<balde>/<caminho>` — use este valor na coluna do banco. */
  stored: string;
  /** Caminho dentro do balde (sem o prefixo do balde). */
  path: string;
  /** URL assinada pronta para exibir agora. Expira; não persista. */
  signedUrl: string;
}

/** Monta a referência gravável a partir do balde e do caminho interno. */
export function toStoredFileRef(bucket: string, path: string): string {
  return `${bucket}/${path}`;
}

/**
 * Separa uma referência gravada em `{ bucket, path }`.
 *
 * Aceita os dois formatos em circulação: `<balde>/<caminho...>` (o que esta
 * etapa passou a gravar) e a URL assinada antiga, cujo caminho vem embutido em
 * `/storage/v1/object/sign/<balde>/<caminho>?token=`. Devolve `null` para valor
 * vazio ou para URL externa (http que não seja do próprio storage), para a tela
 * saber que não há o que reassinar.
 */
export function parseStoredFileRef(value: string | null | undefined): { bucket: string; path: string } | null {
  if (!value) return null
  const trimmed = value.trim()
  if (!trimmed) return null

  const signed = trimmed.match(/\/storage\/v1\/object\/(?:sign|public|authenticated)\/([^/]+)\/([^?]+)/)
  if (signed) return { bucket: signed[1], path: decodeURIComponent(signed[2]) }

  if (/^https?:\/\//i.test(trimmed)) return null

  const slash = trimmed.indexOf('/')
  if (slash <= 0 || slash === trimmed.length - 1) return null
  return { bucket: trimmed.slice(0, slash), path: trimmed.slice(slash + 1) }
}

/**
 * Devolve uma URL assinada utilizável para o valor gravado no banco, seja ele
 * o caminho novo (`<balde>/<caminho>`) ou a URL antiga já vencida.
 * `null` = não há arquivo resolvível (link externo ou valor vazio).
 */
export async function resolveStoredFileUrl(
  value: string | null | undefined,
  expiresInSeconds = 60 * 60
): Promise<string | null> {
  const ref = parseStoredFileRef(value)
  if (!ref) return null
  const raw = (value ?? '').trim()
  // URL do próprio storage ainda utilizável: usa direto, sem round-trip.
  if (/^https?:\/\//i.test(raw) && /\/storage\/v1\/object\/(sign|public|authenticated)\//.test(raw)) {
    return raw
  }
  const { data, error } = await supabase.storage
    .from(ref.bucket)
    .createSignedUrl(ref.path, expiresInSeconds)
  if (error) throw error
  return data?.signedUrl ?? null
}

/**
 * Uploads a file to a private storage bucket under the authenticated user's
 * ownership prefix (`<uid>/...`), required by the storage RLS policies
 * (see migrations 20260712231142 / 20260712231328).
 *
 * Devolve `stored` (para gravar no banco) e `signedUrl` (para exibir agora).
 * Ver etapa 021: persistir a URL assinada é o que fazia a evidência virar
 * link morto depois de 30 dias.
 */
export async function uploadOwnedFile(
  bucket: string,
  path: string,
  file: File,
  expiresInSeconds = 60 * 60 * 24 * 30
): Promise<OwnedFileUpload> {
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

  return {
    stored: toStoredFileRef(bucket, ownedPath),
    path: ownedPath,
    signedUrl: data?.signedUrl ?? '',
  };
}
