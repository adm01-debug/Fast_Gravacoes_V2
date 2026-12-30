import type { ReactNode } from 'react';
import { ImageOff } from 'lucide-react';
import { useStoredFileUrl } from '@/hooks/useStoredFileUrl';
import { cn } from '@/lib/utils';

interface StoredImageProps {
  /** Referência gravada: `<balde>/<caminho>` ou URL assinada antiga. */
  value: string | null | undefined;
  alt: string;
  className?: string;
}

/**
 * Exibe uma imagem guardada por referência (etapa 021/022), resolvendo a URL
 * assinada na hora. Referência não resolvível vira espaço reservado em vez de
 * imagem quebrada.
 */
export function StoredImage({ value, alt, className }: StoredImageProps) {
  const url = useStoredFileUrl(value);

  if (!url) {
    return (
      <div
        className={cn('flex items-center justify-center rounded-lg border border-border bg-muted', className)}
        role="img"
        aria-label={`${alt} — indisponível`}
      >
        <ImageOff className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
      </div>
    );
  }

  return <img src={url} alt={alt} className={cn('rounded-lg border border-border object-cover', className)} />;
}
/**
 * Link de download de um arquivo guardado por referência (etapa 021/022).
 * Resolve a URL assinada na hora — o `href` gravado no banco deixa de ser uma
 * URL vencida ou um caminho cru.
 */
export function StoredFileDownloadLink({
  value,
  fileName,
  children,
  className,
}: {
  value: string | null | undefined;
  fileName?: string | null;
  children: ReactNode;
  className?: string;
}) {
  const url = useStoredFileUrl(value);
  if (!url) return null;
  return (
    <a href={url} download={fileName ?? undefined} className={className}>
      {children}
    </a>
  );
}