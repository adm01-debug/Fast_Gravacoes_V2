import type { ReactNode } from 'react';
import { useStoredFileUrl } from '@/lib/useStoredFileUrl';

interface StoredEvidenceLinkProps {
  /** O que esta gravado no banco: caminho do objeto ou URL assinada antiga. */
  stored: string;
  bucket: string;
  children: ReactNode;
  className?: string;
  download?: string;
}

/**
 * Link para uma evidencia gravada. Registros novos guardam so o caminho do
 * objeto (etapa 021), entao a URL assinada e pedida na hora de exibir.
 */
export function StoredEvidenceLink({ stored, bucket, children, className, download }: StoredEvidenceLinkProps) {
  const href = useStoredFileUrl(stored, bucket);

  if (!stored) return null;
  return (
    <a href={href || undefined} target="_blank" rel="noreferrer" className={className} download={download}>
      {children}
    </a>
  );
}
