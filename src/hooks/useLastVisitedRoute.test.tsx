import { describe, it, expect, beforeEach, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import {
  readLastVisited,
  writeLastVisited,
  useLastVisitedRoute,
  readableRouteLabel,
} from './useLastVisitedRoute';

vi.mock('@/lib/routeLabels', () => ({
  routeLabel: (path: string) => (path === '/kanban' ? 'Kanban' : undefined),
  segmentLabel: (segment: string) => segment.charAt(0).toUpperCase() + segment.slice(1),
}));

describe('useLastVisitedRoute (A.18.130)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('grava e le a ultima tela por usuario', () => {
    writeLastVisited('u1', '/kanban');
    expect(readLastVisited('u1')).toMatchObject({ path: '/kanban', label: 'Kanban' });
    expect(readLastVisited('u2')).toBeNull();
  });

  it('cai para o ultimo segmento quando a rota nao tem rotulo', () => {
    expect(readableRouteLabel('/relatorios/abc-costing')).toBe('Abc-costing');
  });

  it('ignora conteudo invalido no armazenamento', () => {
    localStorage.setItem('fg:last-visited:u1', '{nao-json');
    expect(readLastVisited('u1')).toBeNull();
    localStorage.setItem('fg:last-visited:u1', JSON.stringify({ path: 'sem-barra' }));
    expect(readLastVisited('u1')).toBeNull();
  });

  it('descarta a retomada ao limpar', () => {
    writeLastVisited('u1', '/kanban');
    const { result } = renderHook(() => useLastVisitedRoute('u1'));
    expect(result.current.lastVisited?.path).toBe('/kanban');
    act(() => result.current.clearLastVisited());
    expect(result.current.lastVisited).toBeNull();
    expect(readLastVisited('u1')).toBeNull();
  });
});
