import { describe, it, expect, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { MemoryRouter, useLocation, useNavigate, useNavigationType } from 'react-router-dom';
import { useEffect, type ReactNode } from 'react';
import { useSmartBack } from './use-smart-back';
import { recordLocation, resetNavHistory } from '@/lib/navHistory';

// Espelha o tracker montado em AnimatedRoutes — sem ele internalDepth()
// não conhece as entradas do MemoryRouter.
function HistoryTracker() {
  const location = useLocation();
  const navType = useNavigationType();
  useEffect(() => {
    recordLocation(navType, location.key, location.pathname);
  }, [navType, location.key, location.pathname]);
  return null;
}

function makeWrapper(initialEntries: string[], initialIndex = 0) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return (
      <MemoryRouter initialEntries={initialEntries} initialIndex={initialIndex}>
        <HistoryTracker />
        {children}
        <LocationProbe />
      </MemoryRouter>
    );
  };
}

let currentPath = '';
function LocationProbe() {
  const location = useLocation();
  useEffect(() => {
    currentPath = location.pathname;
  }, [location.pathname]);
  return null;
}

describe('useSmartBack', () => {
  beforeEach(() => resetNavHistory());

  it('reporta canGoBack=false em deep-link (primeira entrada "default")', () => {
    const { result } = renderHook(() => useSmartBack(), {
      wrapper: makeWrapper(['/jobs']),
    });
    expect(result.current.canGoBack).toBe(false);
  });

  it('vai para o fallback quando não há entrada interna', () => {
    const { result } = renderHook(() => useSmartBack(), {
      wrapper: makeWrapper(['/jobs']),
    });
    act(() => result.current.goBack());
    expect(currentPath).toBe('/');
  });

  it('usa fallbackTo customizado quando não há entrada interna', () => {
    const { result } = renderHook(() => useSmartBack('/kanban'), {
      wrapper: makeWrapper(['/jobs/123']),
    });
    act(() => result.current.goBack());
    expect(currentPath).toBe('/kanban');
  });

  it('volta uma entrada do histórico quando há entrada interna', () => {
    const { result } = renderHook(
      () => ({ back: useSmartBack(), navigate: useNavigate() }),
      { wrapper: makeWrapper(['/jobs']) }
    );
    // Navega de verdade para o tracker registrar a entrada interna
    act(() => result.current.navigate('/jobs/123'));
    expect(result.current.back.canGoBack).toBe(true);
    act(() => result.current.back.goBack());
    expect(currentPath).toBe('/jobs');
  });

  // A.18.127 — Voltar em oscilação P→Q→P.
  it('corta o loop A→B→A quando o ciclo começa na primeira entrada', () => {
    const { result } = renderHook(
      () => ({ back: useSmartBack('/kanban'), navigate: useNavigate() }),
      { wrapper: makeWrapper(['/jobs']) }
    );
    act(() => result.current.navigate('/kanban'));
    act(() => result.current.navigate('/jobs'));
    expect(currentPath).toBe('/jobs');
    // Voltar nativo cairia em /kanban e o próximo Voltar voltaria a /jobs.
    act(() => result.current.back.goBack());
    expect(currentPath).toBe('/kanban');
    expect(result.current.back.canGoBack).toBe(false);
  });

  it('corta o loop e cai na entrada anterior ao ciclo quando existe', () => {
    const { result } = renderHook(
      () => ({ back: useSmartBack(), navigate: useNavigate() }),
      { wrapper: makeWrapper(['/settings']) }
    );
    act(() => result.current.navigate('/jobs'));
    act(() => result.current.navigate('/kanban'));
    act(() => result.current.navigate('/jobs'));
    expect(currentPath).toBe('/jobs');
    act(() => result.current.back.goBack());
    expect(currentPath).toBe('/settings');
  });

  it('não mexe no voltar normal quando não há oscilação', () => {
    const { result } = renderHook(
      () => ({ back: useSmartBack(), navigate: useNavigate() }),
      { wrapper: makeWrapper(['/settings']) }
    );
    act(() => result.current.navigate('/jobs'));
    act(() => result.current.navigate('/jobs/123'));
    act(() => result.current.back.goBack());
    expect(currentPath).toBe('/jobs');
    act(() => result.current.back.goBack());
    expect(currentPath).toBe('/settings');
  });
});
