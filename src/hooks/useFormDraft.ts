import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { FieldValues, UseFormWatch } from 'react-hook-form';
import { sanitizeControlChars } from '@/lib/sanitize';
import { useDebouncedCallback } from '@/hooks/useDebounce';

const DRAFT_PREFIX = 'fg-form-draft';

export interface FormDraftOptions {
  /** Identificador do formulario (ex.: 'handover', 'quick-job'). */
  formId: string;
  /** Usuario atual: separa rascunhos entre contas no mesmo navegador. */
  userId?: string;
  /** Versao do formulario: rascunho de versao antiga e descartado. */
  version?: number;
}

export interface StoredFormDraft<T> {
  values: T;
  saved_at: string;
}

function storageKey({ formId, userId, version = 1 }: FormDraftOptions) {
  return `${DRAFT_PREFIX}:${formId}:v${version}:${userId ?? 'anon'}`;
}

/**
 * A.18b.124: o rascunho e o primeiro lugar onde texto livre do usuario sai da
 * tela — colar um campo com bytes de controle (do Excel, de um PDF, de um
 * copiar/colar quebrado) envenenava o localStorage e voltava para o formulario.
 */
function limparCaracteresDeControle<T>(valor: T): T {
  if (typeof valor === 'string') return sanitizeControlChars(valor) as T;
  if (Array.isArray(valor)) return valor.map(limparCaracteresDeControle) as T;
  if (valor instanceof Date || valor instanceof Blob) return valor;
  if (valor && typeof valor === 'object') {
    const saida: Record<string, unknown> = {};
    for (const [chave, item] of Object.entries(valor as Record<string, unknown>)) {
      saida[chave] = limparCaracteresDeControle(item);
    }
    return saida as T;
  }
  return valor;
}

/**
 * A.18.122: rascunho automatico para os formularios longos. Quem preenche
 * varios campos e perde a conexao (ou fecha a aba sem querer) retoma de onde
 * parou. O rascunho e por usuario; ao enviar, `clearDraft()` apaga.
 */
export function useFormDraft<T extends FieldValues>({
  formId,
  userId,
  version = 1,
}: FormDraftOptions) {
  const key = useMemo(() => storageKey({ formId, userId, version }), [formId, userId, version]);
  const [draft, setDraft] = useState<StoredFormDraft<T> | null>(() => readDraft<T>(key));
  const [hasRestored, setHasRestored] = useState(() => readDraft<T>(key) !== null);
  // Evita apagar o rascunho no primeiro render vazio, antes da restauracao.
  const restoredRef = useRef(false);

  const clearDraft = useCallback(() => {
    setDraft(null);
    setHasRestored(false);
    try {
      localStorage.removeItem(key);
    } catch {
      /* storage indisponivel */
    }
  }, [key]);

  /** Grava o estado atual; sem conteudo util, apaga o rascunho. */
  const saveDraft = useCallback(
    (values: T, isEmpty?: (values: T) => boolean) => {
      if (isEmpty?.(values)) {
        clearDraft();
        return;
      }
      const payload: StoredFormDraft<T> = {
        values: limparCaracteresDeControle(values),
        saved_at: new Date().toISOString(),
      };
      try {
        localStorage.setItem(key, JSON.stringify(payload));
        setDraft(payload);
      } catch {
        /* storage cheio ou bloqueado: rascunho e opcional */
      }
    },
    [key, clearDraft],
  );

  /** Liga o rascunho ao react-hook-form: grava a cada alteracao. */
  const { debouncedCallback: salvarComAtraso, flush: gravarAgora } = useDebouncedCallback(
    (...args: unknown[]) =>
      saveDraft(args[0] as T, args[1] as ((values: T) => boolean) | undefined),
    300,
  );

  const watchForDraft = useCallback(
    (watch: UseFormWatch<T>, isEmpty?: (values: T) => boolean) => {
      const subscription = watch((values) => {
        if (!restoredRef.current && hasRestored) {
          restoredRef.current = true;
          return;
        }
        salvarComAtraso(values, isEmpty);
      });
      return () => {
        subscription.unsubscribe();
        gravarAgora();
      };
    },
    [salvarComAtraso, gravarAgora, hasRestored],
  );

  return { draft, draftValues: draft?.values ?? null, hasRestored, saveDraft, clearDraft, watchForDraft, storageKey: key };
}

function readDraft<T>(key: string): StoredFormDraft<T> | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredFormDraft<T>;
    return parsed?.values ? parsed : null;
  } catch {
    return null;
  }
}

/** Grava o rascunho do formulario a cada alteracao (atalho para o efeito). */
export function usePersistFormDraft<T extends FieldValues>(
  watch: UseFormWatch<T>,
  persist: (values: T) => void,
) {
  useEffect(() => {
    const subscription = watch((values) => persist(values as T));
    return () => subscription.unsubscribe();
  }, [watch, persist]);
}
