import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useIdleTimeout } from './useIdleTimeout';

describe('useIdleTimeout (A.18.134)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('marca inatividade depois do tempo sem interacao', () => {
    const onIdle = vi.fn();
    const { result } = renderHook(() => useIdleTimeout({ timeoutMs: 1000, onIdle }));
    expect(result.current.isIdle).toBe(false);
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(result.current.isIdle).toBe(true);
    expect(onIdle).toHaveBeenCalledTimes(1);
  });

  it('o toque reinicia a contagem', () => {
    const { result } = renderHook(() => useIdleTimeout({ timeoutMs: 1000 }));
    act(() => {
      vi.advanceTimersByTime(800);
    });
    act(() => {
      window.dispatchEvent(new Event('pointerdown'));
      vi.advanceTimersByTime(800);
    });
    expect(result.current.isIdle).toBe(false);
  });

  it('retomar limpa o bloqueio', () => {
    const { result } = renderHook(() => useIdleTimeout({ timeoutMs: 500 }));
    act(() => {
      vi.advanceTimersByTime(500);
    });
    expect(result.current.isIdle).toBe(true);
    act(() => result.current.retomar());
    expect(result.current.isIdle).toBe(false);
  });

  it('desligado nao bloqueia a tela', () => {
    const { result } = renderHook(() => useIdleTimeout({ timeoutMs: 500, enabled: false }));
    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(result.current.isIdle).toBe(false);
  });
});
