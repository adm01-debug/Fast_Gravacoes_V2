import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { KIOSK_CLAIM_STORAGE_KEY, claimKiosk, createTabId, watchKioskClaim } from './kioskClaim';

const CHAVE = `${KIOSK_CLAIM_STORAGE_KEY}:prensa`;

describe('kioskClaim', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  it('grava o dono da máquina por aba', () => {
    const { owner } = claimKiosk('prensa', 'Ana');
    const stored = JSON.parse(localStorage.getItem(CHAVE) ?? '{}');
    expect(stored.tabId).toBe(owner.tabId);
    expect(stored.userName).toBe('Ana');
  });

  it('libera a posse quando a aba dona sai', () => {
    const { release } = claimKiosk('prensa', 'Ana');
    release();
    expect(localStorage.getItem(CHAVE)).toBeNull();
  });

  it('permite a aba já dona registrar o nome sem trocar de dono', () => {
    const { owner, release } = claimKiosk('prensa', 'Ana');
    const mesmoDono = claimKiosk('prensa', 'Bruno', owner.tabId);
    expect(mesmoDono.owner.tabId).toBe(owner.tabId);
    expect(JSON.parse(localStorage.getItem(CHAVE) ?? '{}').userName).toBe('Bruno');
    release();
    expect(localStorage.getItem(CHAVE)).toBeNull();
  });

  it('avisa sobre o dono atual ao começar a observar', () => {
    const { owner } = claimKiosk('prensa', 'Ana');
    const vistos: (string | null)[] = [];
    const stop = watchKioskClaim('prensa', (atual) => vistos.push(atual?.tabId ?? null));
    stop();
    expect(vistos[0]).toBe(owner.tabId);
  });

  it('para de observar sem quebrar quando a aba fecha', () => {
    const { release } = claimKiosk('prensa', 'Ana');
    const stop = watchKioskClaim('prensa', () => {});
    release();
    stop();
    expect(localStorage.getItem(CHAVE)).toBeNull();
  });

  it('gera ids de aba distintos', () => {
    expect(createTabId()).not.toBe(createTabId());
  });
});
