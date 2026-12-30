import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, act } from '@testing-library/react';
import { APP_SETTINGS_CHANGED_EVENT, areVisualNotificationsEnabled } from '@/lib/visualNotifications';
import { VisualToasters } from './VisualToasters';

const mockUser = vi.hoisted(() => ({ current: { id: 'user-1' } as { id: string } | null }));

vi.mock('@/features/auth', () => ({
  useAuth: () => ({ user: mockUser.current }),
}));

function setSetting(uid: string, notifications: boolean) {
  localStorage.setItem(`app-settings-${uid}`, JSON.stringify({ notifications, sounds: true, autoRefresh: true }));
}

/** Os dois containers que de fato pintam os toasts na tela. */
function toastRegions() {
  return [
    // ToastViewport do shadcn (src/components/ui/toaster.tsx)
    document.querySelector('[role="region"][aria-label*="Notifications"]'),
    // Toaster do sonner (src/components/ui/sonner.tsx)
    document.querySelector('section[aria-live]'),
  ];
}

function expectToastsVisible(visible: boolean) {
  const regions = toastRegions();
  expect(regions.filter(Boolean)).toHaveLength(2);
  for (const region of regions) {
    if (visible) expect(region).toBeVisible();
    else expect(region).not.toBeVisible();
  }
}

describe('areVisualNotificationsEnabled', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('respeita o opt-out gravado em app-settings-<uid>', () => {
    setSetting('user-1', false);
    expect(areVisualNotificationsEnabled('user-1')).toBe(false);
  });

  it('fica ligado quando a preferência está ligada, ausente ou corrompida', () => {
    setSetting('user-1', true);
    expect(areVisualNotificationsEnabled('user-1')).toBe(true);

    localStorage.clear();
    expect(areVisualNotificationsEnabled('user-1')).toBe(true);

    localStorage.setItem('app-settings-user-1', 'não é json');
    expect(areVisualNotificationsEnabled('user-1')).toBe(true);
  });

  it('não lê a chave de outro usuário nem sem identificador', () => {
    setSetting('user-2', false);
    expect(areVisualNotificationsEnabled('user-1')).toBe(true);
    expect(areVisualNotificationsEnabled(null)).toBe(true);
    expect(areVisualNotificationsEnabled(undefined)).toBe(true);
  });
});

describe('VisualToasters', () => {
  beforeEach(() => {
    localStorage.clear();
    mockUser.current = { id: 'user-1' };
    // jsdom não tem matchMedia e o Toaster do sonner o usa ao montar.
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }));
  });

  it('mostra os toasters quando a preferência está ligada', () => {
    setSetting('user-1', true);
    render(<VisualToasters />);
    expectToastsVisible(true);
  });

  it('esconde os toasters quando o usuário desliga Notificações Visuais', () => {
    setSetting('user-1', false);
    render(<VisualToasters />);
    expectToastsVisible(false);
  });

  it('reage ao desligamento na mesma aba, sem recarregar', () => {
    setSetting('user-1', true);
    render(<VisualToasters />);
    expectToastsVisible(true);

    act(() => {
      setSetting('user-1', false);
      window.dispatchEvent(new Event(APP_SETTINGS_CHANGED_EVENT));
    });
    expectToastsVisible(false);

    act(() => {
      setSetting('user-1', true);
      window.dispatchEvent(new Event(APP_SETTINGS_CHANGED_EVENT));
    });
    expectToastsVisible(true);
  });

  it('reage ao desligamento feito em outra aba', () => {
    setSetting('user-1', true);
    render(<VisualToasters />);
    expectToastsVisible(true);

    act(() => {
      setSetting('user-1', false);
      window.dispatchEvent(new StorageEvent('storage', { key: 'app-settings-user-1' }));
    });
    expectToastsVisible(false);
  });
});
