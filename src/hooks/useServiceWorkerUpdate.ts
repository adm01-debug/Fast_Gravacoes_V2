import { useCallback, useEffect, useState } from 'react';
import { logger } from '@/lib/logger';

/**
 * Detecta que o service worker instalou uma versao nova. O `sw.js` faz
 * `skipWaiting()` no install, entao a atualizacao fica pronta na hora, mas a
 * aba aberta continua rodando o bundle antigo ate recarregar. Recarregar
 * sozinho perderia formulario/ordem em andamento, por isso apenas avisamos.
 */
export function useServiceWorkerUpdate(): {
  updateReady: boolean;
  reload: () => void;
} {
  const [updateReady, setUpdateReady] = useState(false);

  useEffect(() => {
    if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;

    let cancelled = false;

    const observar = (registration: ServiceWorkerRegistration) => {
      const acompanhar = (worker: ServiceWorker) => {
        const conferir = () => {
          if (!cancelled && worker.state === 'installed' && navigator.serviceWorker.controller) {
            setUpdateReady(true);
          }
        };
        if (worker.state === 'installed') conferir();
        else worker.addEventListener('statechange', conferir);
      };

      // Atualizacao ja instalada antes deste componente montar.
      if (registration.waiting) {
        acompanhar(registration.waiting);
        return;
      }
      registration.addEventListener('updatefound', () => {
        const installing = registration.installing;
        if (installing) acompanhar(installing);
      });
    };

    navigator.serviceWorker.ready
      .then((registration) => {
        if (!cancelled) observar(registration);
      })
      .catch((error) => {
        logger.warn('Nao foi possivel observar atualizacao do service worker', error, 'sw');
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const reload = useCallback(() => {
    window.location.reload();
  }, []);

  return { updateReady, reload };
}
