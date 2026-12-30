import { afterEach, describe, expect, it } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useDeepLinkFlag } from './useDeepLinkFlag';

const irPara = (url: string) => window.history.replaceState({}, '', url);

afterEach(() => irPara('/'));

describe('useDeepLinkFlag — gatilho de tela pela URL (A.18b.16)', () => {
  it('reconhece o parametro ligado e limpa depois de consumir', () => {
    irPara('/?editar=1');
    const { result } = renderHook(() => useDeepLinkFlag('editar'));
    expect(result.current).toBe(true);
    expect(window.location.search).toBe('');
  });

  it('nao liga com valor diferente de 1 e preserva os outros parametros', () => {
    irPara('/operators?novo=0&tecnica=x');
    const { result } = renderHook(() => useDeepLinkFlag('novo'));
    expect(result.current).toBe(false);

    irPara('/operators?novo=1&tecnica=x');
    const segundo = renderHook(() => useDeepLinkFlag('novo'));
    expect(segundo.result.current).toBe(true);
    expect(window.location.search).toBe('?tecnica=x');
  });
});
