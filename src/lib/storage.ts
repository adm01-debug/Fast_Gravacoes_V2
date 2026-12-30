import { supabase } from '@/integrations/supabase/client';

export interface OwnedFileUpload {
  /** Objeto no balde, `<uid>/...` — e isto que deve ser gravado no banco. */
  path: string;
  /** URL assinada curta, so para exibir logo apos o envio. */
  signedUrl: string;
}

/**
 * Uploads a file to a private storage bucket under the authenticated user's
 * ownership prefix (`<uid>/...`), required by the storage RLS policies
 * (see migrations 20260712231142 / 20260712231328).
 *
 * Devolve o caminho do objeto junto da URL curta. Gravar a URL assinada de 30
 * dias no banco fazia a evidencia parar de abrir quando ela expirava (etapa
 * 021): quem persiste guarda `path` e resolve a URL na hora de exibir.
 */
export async function uploadOwnedFile(
  bucket: string,
  path: string,
  file: File,
  expiresInSeconds = 60 * 60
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

  return { path: ownedPath, signedUrl: data?.signedUrl ?? '' };
}

/** Prefixo de uma URL assinada do Supabase Storage (`/storage/v1/object/sign/<balde>/<caminho>?token=...`). */
const SIGNED_URL_RE = /\/storage\/v1\/object\/sign\/([^/]+)\/([^?]+)/;

export interface StoredFileRef {
  bucket: string;
  path: string;
}

/**
 * Le do banco o que foi gravado: registros novos guardam o caminho cru
 * (`<uid>/...`), os antigos guardam a URL assinada (etapa 021 deixou a
 * migracao do historico para a etapa 022). Devolve o par balde + caminho nos
 * dois formatos, para a tela conseguir pedir uma URL nova.
 */
export function parseStoredFileRef(stored: string, bucket: string): StoredFileRef | null {
  if (!stored) return null;
  const signed = stored.match(SIGNED_URL_RE);
  if (signed) {
    return { bucket: signed[1], path: decodeURIComponent(signed[2]) };
  }
  if (/^https?:\/\//i.test(stored)) return null;
  const clean = stored.replace(/^\/+/, '');
  return clean ? { bucket, path: clean } : null;
}

/**
 * URL de exibicao de uma evidencia gravada: pede uma assinatura nova (a
 * anterior pode ter expirado) e cai para o valor gravado quando ele ja e uma
 * URL externa ou quando a assinatura falha.
 */
export async function resolveStoredFileUrl(
  stored: string | null | undefined,
  bucket: string,
  expiresInSeconds = 60 * 10
): Promise<string> {
  if (!stored) return '';
  const ref = parseStoredFileRef(stored, bucket);
  if (!ref) return stored;
  const { data, error } = await supabase.storage.from(ref.bucket).createSignedUrl(ref.path, expiresInSeconds);
  if (error || !data?.signedUrl) return stored;
  return data.signedUrl;
}
