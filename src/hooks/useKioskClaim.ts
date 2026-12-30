import { useCallback, useEffect, useRef, useState } from 'react';
import { claimKiosk, createTabId, watchKioskClaim, type KioskClaimOwner } from '@/lib/kioskClaim';

/**
 * A.2.18 — controla qual aba é a dona da máquina do quiosque. A primeira aba
 * assume; as outras só observam até alguém clicar em "Assumir aqui".
 */
export function useKioskClaim(machineKey: string, userName?: string) {
  const [tabId] = useState<string>(() => createTabId());
  const [owner, setOwner] = useState<KioskClaimOwner | null>(null);
  const [ready, setReady] = useState(false);
  const releaseRef = useRef<(() => void) | null>(null);
  const userNameRef = useRef(userName);

  useEffect(() => {
    userNameRef.current = userName;
  }, [userName]);

  useEffect(() => {
    if (!machineKey) return;
    const stopWatch = watchKioskClaim(machineKey, (next) => {
      setOwner(next);
      setReady(true);
    });
    return () => {
      stopWatch();
      releaseRef.current?.();
      releaseRef.current = null;
    };
  }, [machineKey]);

  const isOwner = Boolean(owner && owner.tabId === tabId);
  const isClaimedByOthers = Boolean(owner && owner.tabId !== tabId);

  const assume = useCallback(() => {
    if (!machineKey) return;
    releaseRef.current?.();
    const claimed = claimKiosk(machineKey, userNameRef.current || 'Operador', tabId);
    releaseRef.current = claimed.release;
    setOwner(claimed.owner);
  }, [machineKey, tabId]);

  // Aba sozinha na máquina assume sozinha; com dono, só mostramos o aviso.
  useEffect(() => {
    if (!ready || owner) return;
    assume();
  }, [ready, owner, assume]);

  return { owner, isOwner, isClaimedByOthers, assume };
}
