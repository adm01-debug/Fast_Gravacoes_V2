import { useQueryClient } from '@tanstack/react-query';
import { RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';

/**
 * A.18b.39: "Tentar de novo" remonta a tela e zera as consultas que falharam,
 * sem recarregar o documento — antes a consulta em erro voltava na hora e a
 * tela quebrava de novo no mesmo ponto.
 */
export function RouteRetryButton({ onRetry }: { onRetry: () => void }) {
  const queryClient = useQueryClient();
  return (
    <Button
      onClick={() => {
        void queryClient.resetQueries({ predicate: (query) => query.state.status === 'error' });
        onRetry();
      }}
    >
      <RefreshCw className="h-4 w-4 mr-2" />
      Tentar de novo
    </Button>
  );
}
