import { useCallback, useEffect, useState } from 'react';
import { logger } from '@/lib/logger';

/**
 * Detecta que o service worker instalou uma versao nova. O `sw.js` faz
 * `skipWaiting()` no install, entao a atualizacao fica pronta na hora, mas a
 * aba aberta continua rodando o bundle antigo ate recarregar. Recarregar
 * sozinho perderia formulario/ordem em andamento, por isso apenas avisamos.
 */
/**
 * A.19.59: logica do aviso de atualizacao isolada do hook para poder ser
 * testada. Chama `aoFicarPronto` quando um build novo termina de instalar em
 * uma aba que ja estava controlada pelo service worker antigo.
 */
export function observarAtualizacaoDoWorker(
  registration: ServiceWorkerRegistration,
  aoFicarPronto: () => void,
): void {
  const acompanhar = (worker: ServiceWorker) => {
    const conferir = () => {
      if (worker.state === 'installed' && navigator.serviceWorker.controller) {
        aoFicarPronto();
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
}

export function useServiceWorkerUpdate(): {
  updateReady: boolean;
  reload: () => void;
} {
  const [updateReady, setUpdateReady] = useState(false);

  useEffect(() => {
    if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;

    let cancelled = false;

    const observar = (registration: ServiceWorkerRegistration) => {
      observarAtualizacaoDoWorker(registration, () => {
        if (!cancelled) setUpdateReady(true);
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
