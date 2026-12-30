import { validateFileMagicBytes } from '@/lib/file-validation';
import { compressImage } from '@/lib/imageCompression';

/**
 * A.1.44: a evidencia de manutencao e uma foto (accept="image/*"), mas o
 * content-type vem do navegador: um arquivo qualquer renomeado para .jpg
 * passava e chegava ao balde. Confere os magic bytes antes de comprimir/subir.
 */
export type EvidenciaPreparada =
  | { ok: true; arquivo: File }
  | { ok: false; erro: string };

export async function prepararEvidenciaDeManutencao(file: File): Promise<EvidenciaPreparada> {
  const validacao = await validateFileMagicBytes(file);
  if (!validacao.isValid) {
    return { ok: false, erro: `Arquivo recusado: ${validacao.error}` };
  }
  return { ok: true, arquivo: await compressImage(file) };
}
