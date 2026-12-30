import { zodResolver } from '@hookform/resolvers/zod';
import type { Resolver } from 'react-hook-form';
import { z } from 'zod';

import {
  defectTriageFormSchema,
  type DefectTriageForm,
  type DefectTriageFormInput,
} from './packaging.schema';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const DEFECT_PHOTO_REF_MESSAGE = 'Foto inválida: anexe o arquivo novamente.';

/**
 * `true` para o caminho de objeto que `packagingService.uploadDefectPhoto`
 * devolve: `<uid>/packaging/<tarefa>/<arquivo>` no balde `production-photos`.
 */
export function isDefectPhotoStoragePath(value: string): boolean {
  const parts = value.split('/');
  if (parts.length !== 4) return false;
  const [uid, scope, task, file] = parts;
  if (!UUID_RE.test(uid) || scope !== 'packaging') return false;
  return [task, file].every(
    (part) => part !== '' && part !== '.' && part !== '..' && !part.includes('\\')
  );
}

/** `true` para a URL http(s) gravada antes da etapa 021 (evidência legada). */
export function isLegacyDefectPhotoUrl(value: string): boolean {
  try {
    const { protocol } = new URL(value);
    return protocol === 'http:' || protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Referência aceita no campo `photo_url`: caminho do storage, URL legada
 * http(s) ou vazio (foto opcional).
 */
export const defectPhotoRefSchema = z
  .string()
  .refine((value) => value === '' || isDefectPhotoStoragePath(value) || isLegacyDefectPhotoUrl(value), {
    message: DEFECT_PHOTO_REF_MESSAGE,
  });

/**
 * URL marcadora enviada ao esquema compartilhado no lugar do caminho do
 * storage. `packaging.schema.ts:66` ainda valida `photo_url` com
 * `z.string().url()`, então o caminho reprovava com "Invalid URL" e o
 * `superRefine` (foto obrigatória, observação obrigatória) nem rodava: o
 * defeito não era registrado e o retrabalho não abria. A troca vale só para a
 * validação — o valor devolvido ao formulário é sempre o que o upload deu.
 */
const SHARED_SCHEMA_URL_PLACEHOLDER = 'https://production-photos.invalid/defeito';

const sharedResolver = zodResolver(defectTriageFormSchema);

/**
 * Resolver local da triagem de defeito: valida `photo_url` com
 * `defectPhotoRefSchema` e delega o resto ao esquema compartilhado.
 */
export const defectTriageResolver: Resolver<DefectTriageFormInput, unknown, DefectTriageForm> = async (
  values,
  context,
  options
) => {
  const ref = typeof values.photo_url === 'string' ? values.photo_url : '';
  const refValid = defectPhotoRefSchema.safeParse(ref).success;
  const probe =
    ref === '' || isLegacyDefectPhotoUrl(ref)
      ? values
      : { ...values, photo_url: SHARED_SCHEMA_URL_PLACEHOLDER };

  const result = await sharedResolver(probe, context, options);
  const errors = refValid
    ? result.errors
    : { ...result.errors, photo_url: { type: 'custom', message: DEFECT_PHOTO_REF_MESSAGE } };

  if (Object.keys(errors).length > 0) {
    return { values: {}, errors };
  }
  return { values: { ...(result.values as DefectTriageForm), photo_url: ref }, errors: {} };
};
