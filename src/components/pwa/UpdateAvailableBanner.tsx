import { useState } from 'react';
import { RefreshCw, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useServiceWorkerUpdate } from '@/hooks/useServiceWorkerUpdate';

/**
 * Aviso de versao nova. Aparece quando o service worker termina de instalar um
 * build novo; o operador decide quando recarregar para nao perder o que esta
 * preenchendo.
 */
export function UpdateAvailableBanner() {
  const { updateReady, reload } = useServiceWorkerUpdate();
  const [dismissed, setDismissed] = useState(false);

  if (!updateReady || dismissed) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="flex items-center justify-between gap-3 border-b border-primary/30 bg-primary/10 px-3 py-2 text-sm"
    >
      <span className="flex min-w-0 items-center gap-2">
        <RefreshCw className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
        <span className="truncate">Nova versao disponivel. Recarregue para usar as correcoes mais recentes.</span>
      </span>
      <span className="flex shrink-0 items-center gap-2">
        <Button size="sm" onClick={reload}>
          Recarregar agora
        </Button>
        <Button
          size="icon"
          variant="ghost"
          className="h-7 w-7"
          aria-label="Ocultar aviso de nova versao"
          onClick={() => setDismissed(true)}
        >
          <X className="h-4 w-4" />
        </Button>
      </span>
    </div>
  );
}
