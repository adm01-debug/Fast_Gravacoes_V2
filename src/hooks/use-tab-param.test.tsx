import { describe, it, expect } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import type { ReactNode } from 'react';
import { useTabParam } from './use-tab-param';

const TABS = ['geral', 'seguranca', 'backup'] as const;

function wrapperFor(initialUrl: string) {
  return ({ children }: { children: ReactNode }) => (
    <MemoryRouter initialEntries={[initialUrl]}>{children}</MemoryRouter>
  );
}

describe('useTabParam (A.18.44)', () => {
  it('usa a aba padrao quando a URL nao tem ?tab=', () => {
    const { result } = renderHook(() => useTabParam('geral', TABS), {
      wrapper: wrapperFor('/config'),
    });
    expect(result.current[0]).toBe('geral');
  });

  it('respeita o ?tab= da URL quando o valor existe', () => {
    const { result } = renderHook(() => useTabParam('geral', TABS), {
      wrapper: wrapperFor('/config?tab=seguranca'),
    });
    expect(result.current[0]).toBe('seguranca');
  });

  it('cai na aba padrao quando o ?tab= e invalido', () => {
    const { result } = renderHook(() => useTabParam('geral', TABS), {
      wrapper: wrapperFor('/config?tab=inexistente'),
    });
    expect(result.current[0]).toBe('geral');
  });

  it('escreve a aba na URL e remove o parametro ao voltar para a padrao', () => {
    const url: string[] = [];
    const Spy = () => {
      const location = useLocation();
      url.push(location.pathname + location.search);
      return null;
    };
    const { result } = renderHook(() => useTabParam('geral', TABS), {
      wrapper: ({ children }: { children: ReactNode }) => (
        <MemoryRouter initialEntries={['/config']}>
          <Spy />
          {children}
        </MemoryRouter>
      ),
    });

    act(() => result.current[1]('backup'));
    expect(result.current[0]).toBe('backup');
    expect(url[url.length - 1]).toContain('tab=backup');

    act(() => result.current[1]('geral'));
    expect(result.current[0]).toBe('geral');
    expect(url[url.length - 1]).not.toContain('tab=');
  });

  it('aceita outro nome de parametro e nao mexe no ?tab= da pagina', () => {
    const url: string[] = [];
    const Spy = () => {
      const location = useLocation();
      url.push(location.pathname + location.search);
      return null;
    };
    const { result } = renderHook(() => useTabParam('geral', TABS, 'jobTab'), {
      wrapper: ({ children }: { children: ReactNode }) => (
        <MemoryRouter initialEntries={['/agenda?tab=backup']}>
          <Spy />
          {children}
        </MemoryRouter>
      ),
    });

    expect(result.current[0]).toBe('geral');

    act(() => result.current[1]('seguranca'));
    expect(result.current[0]).toBe('seguranca');
    const atual = url[url.length - 1];
    expect(atual).toContain('jobTab=seguranca');
    expect(atual).toContain('tab=backup');
  });
});