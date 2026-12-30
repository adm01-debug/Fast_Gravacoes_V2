import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useThrottle } from './useThrottle';

describe('useThrottle', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('executa na hora e descarta as chamadas dentro da janela (sem trailing)', () => {
    const espiao = vi.fn();
    const { result } = renderHook(() => useThrottle(espiao, 100));

    act(() => {
      result.current();
    });
    act(() => {
      result.current();
      result.current();
    });

    expect(espiao).toHaveBeenCalledTimes(1);

    act(() => {
      vi.advanceTimersByTime(100);
    });
    // Janela sem trailing: chamadas extras nao viram disparo atrasado.
    expect(espiao).toHaveBeenCalledTimes(1);
  });

  it('volta a executar depois da janela', () => {
    const espiao = vi.fn();
    const { result } = renderHook(() => useThrottle(espiao, 100));

    act(() => {
      result.current();
    });
    act(() => {
      vi.advanceTimersByTime(101);
    });
    act(() => {
      result.current();
    });

    expect(espiao).toHaveBeenCalledTimes(2);
  });

  it('com trailing ligado dispara uma vez no fim da janela', () => {
    const espiao = vi.fn();
    const { result } = renderHook(() => useThrottle(espiao, 100, { trailing: true }));

    act(() => {
      result.current();
    });
    act(() => {
      result.current();
    });
    act(() => {
      vi.advanceTimersByTime(100);
    });

    expect(espiao).toHaveBeenCalledTimes(2);
  });

  it('limpa o temporal pendente no unmount', () => {
    const espiao = vi.fn();
    const { result, unmount } = renderHook(() => useThrottle(espiao, 100, { trailing: true }));

    act(() => {
      result.current();
      result.current();
    });
    unmount();
    act(() => {
      vi.advanceTimersByTime(500);
    });

    expect(espiao).toHaveBeenCalledTimes(1);
  });
});