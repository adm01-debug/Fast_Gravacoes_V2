import { describe, it, expect } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import type { ReactNode } from 'react';
import { useTabDefault } from './use-tab-default';

function montar(rota: string) {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <MemoryRouter initialEntries={[rota]}>{children}</MemoryRouter>
  );
  return renderHook(
    () => ({
      ...useTabDefault('list', ['list', 'matrix', 'ranking']),
      local: useLocation(),
    }),
    { wrapper }
  );
}

describe('useTabDefault (A.18.46 onda 2)', () => {
  it('sem ?tab= usa a aba padrao', () => {
    const { result } = montar('/operadores');
    expect(result.current.aba).toBe('list');
    expect(result.current.propriedadesAbas.defaultValue).toBe('list');
  });

  it('lê ?tab= valido da URL', () => {
    const { result } = montar('/operadores?tab=ranking');
    expect(result.current.aba).toBe('ranking');
  });

  it('?tab= invalido cai na padrao em vez de abrir tela vazia', () => {
    const { result } = montar('/operadores?tab=nao-existe');
    expect(result.current.aba).toBe('list');
  });

  it('irParaAba grava ?tab= e remove o parametro quando volta para a padrao', () => {
    const { result } = montar('/operadores');
    act(() => result.current.irParaAba('matrix'));
    expect(result.current.local.search).toBe('?tab=matrix');
    act(() => result.current.irParaAba('list'));
    expect(result.current.local.search).toBe('');
  });

  it('preserva os outros parametros da URL', () => {
    const { result } = montar('/operadores?busca=ana&tab=matrix');
    act(() => result.current.irParaAba('ranking'));
    expect(result.current.local.search).toContain('busca=ana');
    expect(result.current.local.search).toContain('tab=ranking');
  });
});
