import { describe, it, expect } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import type { ReactNode } from 'react';
import { useFilterParams } from './use-filter-params';

const PADROES = { q: '', maquina: 'all', status: 'all' } as const;

function wrapperFor(initialUrl: string) {
  return ({ children }: { children: ReactNode }) => (
    <MemoryRouter initialEntries={[initialUrl]}>{children}</MemoryRouter>
  );
}

describe('useFilterParams (A.18.47)', () => {
  it('devolve os padroes quando a URL nao tem filtro', () => {
    const { result } = renderHook(() => useFilterParams(PADROES), {
      wrapper: wrapperFor('/operadores'),
    });
    expect(result.current.valores).toEqual({ q: '', maquina: 'all', status: 'all' });
  });

  it('le cada filtro da URL', () => {
    const { result } = renderHook(() => useFilterParams(PADROES), {
      wrapper: wrapperFor('/operadores?q=ana&maquina=m1&status=active'),
    });
    expect(result.current.valores).toEqual({ q: 'ana', maquina: 'm1', status: 'active' });
  });

  it('grava o filtro e remove a chave quando volta ao padrao', () => {
    const url: string[] = [];
    const Spy = () => {
      const location = useLocation();
      url.push(location.pathname + location.search);
      return null;
    };
    const { result } = renderHook(() => useFilterParams(PADROES), {
      wrapper: ({ children }: { children: ReactNode }) => (
        <MemoryRouter initialEntries={['/operadores']}>
          <Spy />
          {children}
        </MemoryRouter>
      ),
    });

    act(() => result.current.setFiltro('maquina', 'm1'));
    expect(result.current.valores.maquina).toBe('m1');
    expect(url[url.length - 1]).toContain('maquina=m1');

    act(() => result.current.setFiltro('maquina', 'all'));
    expect(result.current.valores.maquina).toBe('all');
    expect(url[url.length - 1]).not.toContain('maquina=');
  });

  it('limpa todos os filtros de uma vez', () => {
    const { result } = renderHook(() => useFilterParams(PADROES), {
      wrapper: wrapperFor('/operadores?q=ana&maquina=m1&status=active&page=2'),
    });

    act(() => result.current.limpar());
    expect(result.current.valores).toEqual({ q: '', maquina: 'all', status: 'all' });
  });

  it('nao mexe em parametros que nao sao filtro (aba, modal, pagina)', () => {
    const url: string[] = [];
    const Spy = () => {
      const location = useLocation();
      url.push(location.pathname + location.search);
      return null;
    };
    const { result } = renderHook(() => useFilterParams(PADROES), {
      wrapper: ({ children }: { children: ReactNode }) => (
        <MemoryRouter initialEntries={['/operadores?page=2']}>
          <Spy />
          {children}
        </MemoryRouter>
      ),
    });

    act(() => result.current.setFiltro('q', 'ana'));
    expect(url[url.length - 1]).toContain('page=2');
    expect(url[url.length - 1]).toContain('q=ana');
  });
});