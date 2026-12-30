import { useStoredFileUrl } from '@/lib/useStoredFileUrl';

interface StoredEvidenceImageProps {
  /** O que esta gravado no banco: caminho do objeto ou URL assinada antiga. */
  stored: string;
  bucket: string;
  alt: string;
  className?: string;
}

/**
 * Imagem de uma evidencia gravada. Registros novos guardam so o caminho do
 * objeto (etapa 021), entao a URL assinada e pedida na hora de exibir.
 */
export function StoredEvidenceImage({ stored, bucket, alt, className }: StoredEvidenceImageProps) {
  const src = useStoredFileUrl(stored, bucket);

  if (!src.startsWith('/') && !src.startsWith('https://') && !src.startsWith('http://')) {
    return <div className={`${className ?? ''} bg-muted animate-pulse`} aria-label={alt} role="img" />;
  }
  return <img src={src} alt={alt} className={className} loading="lazy" />;
}