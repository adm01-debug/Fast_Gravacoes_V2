import type { ReactNode } from 'react';
import { useStoredFileUrl } from '@/lib/useStoredFileUrl';

interface StoredEvidenceLinkProps {
  /** O que esta gravado no banco: caminho do objeto ou URL assinada antiga. */
  stored: string;
  bucket: string;
  children: ReactNode;
  className?: string;
  download?: string;
  /** `Button asChild` repassa o rotulo do botao so-icone para ca. */
  'aria-label'?: string;
}

function isHttpOrRootPath(href: string): boolean {
  return href.startsWith('/') || /^https?:\/\//i.test(href);
}

/**
 * Link para uma evidencia gravada. Registros novos guardam so o caminho do
 * objeto (etapa 021), entao a URL assinada e pedida na hora de exibir.
 */
export function StoredEvidenceLink({ stored, bucket, children, className, download, 'aria-label': ariaLabel }: StoredEvidenceLinkProps) {
  const resolved = useStoredFileUrl(stored, bucket);

  if (!stored) return null;
  if (!isHttpOrRootPath(resolved)) return <span className={className}>{children}</span>;
  return (
    <a href={resolved} target="_blank" rel="noreferrer" className={className} download={download} aria-label={ariaLabel}>
      {children}
    </a>
  );
}