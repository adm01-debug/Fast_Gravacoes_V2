import { renderHook, act } from '@testing-library/react';
import { describe, it, expect, beforeEach } from 'vitest';
import { useLocalStorage } from './useLocalStorage';

// A.18.150: preferencia gravada em outra aba precisa chegar nesta.
function dispararStorage(key: string, newValue: string | null) {
  act(() => {
    window.dispatchEvent(new StorageEvent('storage', { key, newValue }));
  });
}

describe('useLocalStorage - propagacao entre abas', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('adota o valor gravado por outra aba', () => {
    const { result } = renderHook(() => useLocalStorage('app:teste', { filtro: 'todos' }));
    expect(result.current[0]).toEqual({ filtro: 'todos' });

    dispararStorage('app:teste', JSON.stringify({ filtro: 'atrasados' }));

    expect(result.current[0]).toEqual({ filtro: 'atrasados' });
  });

  it('ignora evento de outra chave', () => {
    const { result } = renderHook(() => useLocalStorage('app:teste', 1));

    dispararStorage('app:outra', '99');

    expect(result.current[0]).toBe(1);
  });

  it('volta ao inicial quando outra aba remove a chave', () => {
    const { result } = renderHook(() => useLocalStorage('app:teste', 'padrao'));
    act(() => result.current[1]('alterado'));
    expect(result.current[0]).toBe('alterado');

    dispararStorage('app:teste', null);

    expect(result.current[0]).toBe('padrao');
  });

  it('mantem o valor atual quando o JSON gravado esta corrompido', () => {
    const { result } = renderHook(() => useLocalStorage('app:teste', 'atual'));

    dispararStorage('app:teste', '{quebrado');

    expect(result.current[0]).toBe('atual');
  });
});
