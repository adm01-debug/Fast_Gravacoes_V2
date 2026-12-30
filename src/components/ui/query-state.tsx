import type { ReactNode } from 'react';
import { RefreshCw } from 'lucide-react';
import { EmptyState } from './empty-state';
import { Skeleton } from './skeleton';

interface QueryStateProps {
  /** Qualquer valor verdadeiro mostra o erro, que vence o carregamento. */
  error?: unknown;
  isLoading?: boolean;
  isEmpty?: boolean;
  onRetry: () => void;
  errorTitle: string;
  errorDescription?: string;
  /** Use `h1` quando o erro substitui a tela inteira, que senão fica sem título. */
  titleAs?: 'h1' | 'h2' | 'h3';
  /** Esqueleto próprio da tela; sem ele entra um bloco genérico. */
  skeleton?: ReactNode;
  empty?: ReactNode;
  children?: ReactNode;
}

/** A.18b.36 — os estados de uma leitura (erro, carregando, vazio, conteúdo) num lugar só. */
export function QueryState({
  error,
  isLoading,
  isEmpty,
  onRetry,
  errorTitle,
  errorDescription,
  titleAs,
  skeleton,
  empty,
  children,
}: QueryStateProps) {
  if (error) {
    return (
      <EmptyState
        variant="error"
        titleAs={titleAs}
        title={errorTitle}
        description={errorDescription}
        action={{ label: 'Tentar novamente', onClick: onRetry, icon: <RefreshCw className="h-4 w-4" /> }}
      />
    );
  }
  if (isLoading) {
    return <>{skeleton ?? <Skeleton className="h-64 w-full" aria-label="Carregando" />}</>;
  }
  if (isEmpty) return <>{empty}</>;
  return <>{children}</>;
}
