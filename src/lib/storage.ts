
import { parseStoragePath } from '@/lib/storageUrl';

import type { StoredFileRef } from '@/lib/storageUrl';

export type { StoredFileRef };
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

/**
 * Le do banco o que foi gravado: registros novos guardam o caminho cru
 * (<uid>/...), os antigos guardam a URL assinada (etapa 021 deixou a
 * migracao do historico para a etapa 022). Devolve o par balde + caminho nos
 * dois formatos, para a tela conseguir pedir uma URL nova.
 */
export function parseStoredFileRef(stored: string, bucket: string): StoredFileRef | null {
  return parseStoragePath(stored, bucket);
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

/**
 * Apaga do balde o objeto gravado no banco.
 *
 * O storage-api aplica a policy de DELETE de storage.objects (migration
 * 20261206121500) e, quando ela barra o pedido, responde 200 com lista VAZIA
 * em vez de erro — o mesmo 204 com 0 linhas do PostgREST. Sem conferir o que
 * voltou, a tela diria "removido" com o arquivo intacto no servidor.
 *
 * Devolve `false` quando o valor gravado nao aponta para objeto do Storage
 * (URL externa, `data:`, `blob:`): nao ha o que apagar. Levanta erro quando o
 * pedido falha ou quando o objeto CONTINUA no balde, para quem chama nao
 * anunciar sucesso; objeto que ja nao existe conta como apagado.
 */
export async function removeStoredFile(
  stored: string | null | undefined,
  bucket: string
): Promise<boolean> {
  if (!stored) return false;
  const ref = parseStoredFileRef(stored, bucket);
  if (!ref) return false;

  const { data, error } = await supabase.storage.from(ref.bucket).remove([ref.path]);
  if (error) throw error;
  if (!data || data.length === 0) {
    // Lista vazia significa "policy barrou" OU "objeto nao existe mais" — o
    // storage-api nao distingue. Sem esta conferencia, a linha de um documento
    // cujo arquivo ja saiu do balde ficaria indeletavel para sempre.
    const dir = ref.path.includes('/') ? ref.path.slice(0, ref.path.lastIndexOf('/')) : '';
    const name = ref.path.slice(ref.path.lastIndexOf('/') + 1);
    const { data: achados } = await supabase.storage.from(ref.bucket).list(dir, { search: name });
    if (achados?.some((o) => o.name === name)) {
      throw new Error(`Arquivo não removido do servidor: ${ref.bucket}/${ref.path}`);
    }
    return true;
  }
  return true;
}
