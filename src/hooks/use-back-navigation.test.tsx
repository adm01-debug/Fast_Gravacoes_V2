import { describe, expect, it, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import React from 'react';
import { useBackNavigation } from './use-back-navigation';

const navigate = vi.fn();
vi.mock('react-router-dom', async () => {
  const real = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return { ...real, useNavigate: () => navigate };
});
// canGoBack=false reproduz a chegada por link direto (sem historico interno),
// que e o caso do QR lido no celular.
vi.mock('@/hooks/use-smart-back', () => ({
  useSmartBack: (destino: string) => ({
    canGoBack: false,
    goBack: () => navigate(destino, { replace: true }),
  }),
}));
vi.mock('@/contexts/DirtyFormContext', () => ({ useDirtyGuard: () => ({ confirmIfDirty: (fn: () => void) => fn() }) }));
vi.mock('@/components/navigation/DialogHistoryGuard', () => ({ hasActiveDialogSentinel: () => false }));
vi.mock('@/lib/navTelemetry', () => ({ trackNavBack: vi.fn(), trackDeepLinkExit: vi.fn() }));

function wrapper(initialEntry: string) {
  return ({ children }: { children: React.ReactNode }) =>
    React.createElement(MemoryRouter, { initialEntries: [initialEntry] }, children);
}

describe('useBackNavigation - retorno ao scanner (A.6.7)', () => {
  beforeEach(() => {
    navigate.mockReset();
  });

  it('sem historico interno, link do scanner devolve ao leitor', () => {
    const { result } = renderHook(
      () => useBackNavigation({ origin: 'button' }),
      { wrapper: wrapper('/kanban?modal=job&id=abc&os=OS-1&origem=%2Fscanner') },
    );
    act(() => result.current.voltar());
    expect(navigate).toHaveBeenCalledWith('/scanner', { replace: true });
  });

  it('sem origem, mantem o pai logico da rota', () => {
    const { result } = renderHook(
      () => useBackNavigation({ origin: 'button' }),
      { wrapper: wrapper('/kanban?modal=job&id=abc') },
    );
    act(() => result.current.voltar());
    const destino = navigate.mock.calls[0][0] as string;
    expect(destino).not.toBe('/scanner');
  });

  it('sem historico, usa state.from vindo da busca (A.18.142)', () => {
    const { result } = renderHook(
      () => useBackNavigation({ origin: 'button' }),
      { wrapper: wrapper({ pathname: '/machines/m1', state: { from: '/kanban?tab=em-andamento' } } as never) },
    );
    act(() => result.current.voltar());
    expect(navigate).toHaveBeenCalledWith('/kanban?tab=em-andamento', { replace: true });
  });

  it('ignora state.from externo e cai no pai logico', () => {
    const { result } = renderHook(
      () => useBackNavigation({ origin: 'button' }),
      { wrapper: wrapper({ pathname: '/machines/m1', state: { from: '//evil.example/x' } } as never) },
    );
    act(() => result.current.voltar());
    const destino = navigate.mock.calls[0][0] as string;
    expect(destino.startsWith('/')).toBe(true);
    expect(destino).not.toContain('evil');
  });
});
