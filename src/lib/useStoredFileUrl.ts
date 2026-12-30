import { useEffect, useState } from 'react';
import { resolveStoredFileUrl } from '@/lib/storage';
import { isStorageDisplayUrl, parseStoragePath } from '@/lib/storageUrl';

/**
 * Resolve para URL assinada o que esta gravado no banco: registros novos
 * guardam so o caminho do objeto e os antigos a URL assinada de 30 dias, que
 * ja pode ter expirado (etapa 021). O retorno passa por `isStorageDisplayUrl`,
 * entao um valor gravado com esquema estranho nunca chega a um `href`.
 */
export function useStoredFileUrl(stored: string | null | undefined, bucket: string): string {
  const initial = isStorageDisplayUrl(stored) ? stored : '';
  const [resolved, setResolved] = useState<{ key: string; url: string }>({ key: '', url: initial });

  useEffect(() => {
    if (!stored || !parseStoragePath(stored, bucket)) return;
    let cancelled = false;
    const key = `${bucket}|${stored}`;
    resolveStoredFileUrl(stored, bucket)
      .then(url => { if (!cancelled) setResolved({ key, url: isStorageDisplayUrl(url) ? url : '' }); })
      .catch(() => { if (!cancelled) setResolved({ key, url: '' }); });
    return () => { cancelled = true; };
  }, [stored, bucket]);

  return resolved.key === `${bucket}|${stored}` ? resolved.url : initial;
}