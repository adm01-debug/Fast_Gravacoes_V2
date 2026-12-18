/**
 * A.2.18 — duas abas do quiosque na mesma máquina faziam dois operadores
 * registrarem a mesma peça. Cada aba "assume" a máquina via BroadcastChannel
 * (fallback `storage`); a aba que assume primeiro é a dona, as outras veem
 * "Assumir aqui" e precisam tomar a posse de propósito.
 */
export interface KioskClaimOwner {
  tabId: string;
  userName: string;
  claimedAt: number;
}

export type KioskClaimState =
  | { role: 'owner'; owner: KioskClaimOwner }
  | { role: 'spectator'; owner: KioskClaimOwner };

type ClaimMessage =
  | { type: 'claim'; owner: KioskClaimOwner }
  | { type: 'ping'; from: string }
  | { type: 'release'; from: string };

export const KIOSK_CLAIM_STORAGE_KEY = 'fg-kiosk-claim';

function storageKey(machineKey: string): string {
  return `${KIOSK_CLAIM_STORAGE_KEY}:${machineKey}`;
}

function readStored(machineKey: string): KioskClaimOwner | null {
  try {
    const raw = localStorage.getItem(storageKey(machineKey));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as KioskClaimOwner;
    return parsed && typeof parsed.tabId === 'string' ? parsed : null;
  } catch {
    return null;
  }
}

function persist(machineKey: string, owner: KioskClaimOwner | null): void {
  try {
    if (owner) localStorage.setItem(storageKey(machineKey), JSON.stringify(owner));
    else localStorage.removeItem(storageKey(machineKey));
  } catch {
    // storage indisponível — o canal entre abas ainda funciona
  }
}

function createChannel(machineKey: string): BroadcastChannel | null {
  if (typeof BroadcastChannel === 'undefined') return null;
  try {
    return new BroadcastChannel(`fg-kiosk-claim:${machineKey}`);
  } catch {
    return null;
  }
}

export function createTabId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  return `tab-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Assume a posse da máquina para esta aba. `alreadyOwnedBy` permite a aba que
 * já é dona registrar o nome do operador sem trocar de dono.
 */
export function claimKiosk(
  machineKey: string,
  userName: string,
  alreadyOwnedBy?: string,
): { owner: KioskClaimOwner; release: () => void } {
  const owner: KioskClaimOwner = {
    tabId: alreadyOwnedBy ?? createTabId(),
    userName,
    claimedAt: Date.now(),
  };
  const channel = createChannel(machineKey);
  persist(machineKey, owner);
  channel?.postMessage({ type: 'claim', owner } satisfies ClaimMessage);

  const release = () => {
    const current = readStored(machineKey);
    if (current?.tabId !== owner.tabId) {
      channel?.close();
      return;
    }
    persist(machineKey, null);
    channel?.postMessage({ type: 'release', from: owner.tabId } satisfies ClaimMessage);
    channel?.close();
  };

  return { owner, release };
}

/**
 * Acompanha quem é o dono da máquina. `onOwnerChange` recebe `null` quando
 * nenhuma aba tem a posse (aí esta aba pode assumir).
 */
export function watchKioskClaim(
  machineKey: string,
  onOwnerChange: (owner: KioskClaimOwner | null) => void,
): () => void {
  const channel = createChannel(machineKey);
  onOwnerChange(readStored(machineKey));

  const handleMessage = (event: MessageEvent<ClaimMessage>) => {
    const message = event.data;
    if (!message) return;
    if (message.type === 'claim') onOwnerChange(message.owner);
    else if (message.type === 'release') onOwnerChange(readStored(machineKey));
    else if (message.type === 'ping') onOwnerChange(readStored(machineKey));
  };

  const handleStorage = (event: StorageEvent) => {
    if (event.key !== storageKey(machineKey)) return;
    onOwnerChange(readStored(machineKey));
  };

  channel?.addEventListener('message', handleMessage as EventListener);
  if (typeof window !== 'undefined') window.addEventListener('storage', handleStorage);

  return () => {
    channel?.removeEventListener('message', handleMessage as EventListener);
    channel?.close();
    if (typeof window !== 'undefined') window.removeEventListener('storage', handleStorage);
  };
}
