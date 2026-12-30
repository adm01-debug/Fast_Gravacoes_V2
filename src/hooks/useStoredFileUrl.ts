import { useEffect, useState } from 'react';
import { resolveStoredFileUrl } from '@/lib/storage';

const isHttp = (v: string | null | undefined): v is string =>
  typeof v === 'string' && /^https?:\/\//i.test(v);

/**
 * Resolve a URL exibível de uma referência gravada no banco (etapa 021/022).
 *
 * Aceita tanto o caminho novo (`<balde>/<caminho>`) quanto a URL assinada
 * antiga. Enquanto resolve, devolve `null`; a tela mostra o espaço reservado.
 * `undefined`/vazio = nada a exibir.
 */
export function useStoredFileUrl(value: string | null | undefined): string | null {
  const [resolved, setResolved] = useState<{ source: string; url: string | null } | null>(null);

  useEffect(() => {
    if (!value || isHttp(value)) return;
    let cancelled = false;
    resolveStoredFileUrl(value)
      .then((url) => { if (!cancelled) setResolved({ source: value, url }); })
      .catch(() => { if (!cancelled) setResolved({ source: value, url: null }); });
    return () => { cancelled = true; };
  }, [value]);

  // URL externa (ou já assinada) não precisa de round-trip.
  if (isHttp(value)) return value;
  if (!value) return null;
  // Evita exibir a URL de um valor anterior durante a troca de referência.
  return resolved?.source === value ? resolved.url : null;
}