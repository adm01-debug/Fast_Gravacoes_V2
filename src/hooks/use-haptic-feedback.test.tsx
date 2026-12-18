import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useHapticFeedback } from './use-haptic-feedback';

const vibrate = vi.fn(() => true);

beforeEach(() => {
  localStorage.clear();
  vibrate.mockClear();
  Object.defineProperty(navigator, 'vibrate', { value: vibrate, configurable: true, writable: true });
});

afterEach(() => {
  delete (navigator as unknown as Record<string, unknown>).vibrate;
});

describe('useHapticFeedback — preferência do usuário (A.18.111)', () => {
  it('vibra por padrão quando o usuário nunca escolheu', () => {
    const { result } = renderHook(() => useHapticFeedback());
    expect(result.current.enabled).toBe(true);
    act(() => result.current.trigger('light'));
    expect(vibrate).toHaveBeenCalledWith(10);
  });

  it('não vibra quando a preferência está desligada', () => {
    localStorage.setItem('user-preferences', JSON.stringify({ hapticEnabled: false }));
    const { result } = renderHook(() => useHapticFeedback());
    expect(result.current.enabled).toBe(false);
    act(() => result.current.trigger('success'));
    expect(vibrate).not.toHaveBeenCalled();
  });

  it('desligar pelo setEnabled persiste a escolha e para de vibrar', () => {
    const { result } = renderHook(() => useHapticFeedback());
    act(() => result.current.setEnabled(false));
    expect(vibrate).not.toHaveBeenCalled();
    expect(JSON.parse(localStorage.getItem('user-preferences') ?? '{}').hapticEnabled).toBe(false);
    act(() => result.current.trigger('heavy'));
    expect(vibrate).not.toHaveBeenCalled();
  });

  it('reage a mudança feita em outro lugar (evento de preferência)', () => {
    const { result } = renderHook(() => useHapticFeedback());
    expect(result.current.enabled).toBe(true);
    act(() => {
      localStorage.setItem('user-preferences', JSON.stringify({ hapticEnabled: false }));
      window.dispatchEvent(new CustomEvent('user-preferences-changed'));
    });
    expect(result.current.enabled).toBe(false);
    act(() => result.current.trigger('medium'));
    expect(vibrate).not.toHaveBeenCalled();
  });

  it('mantém as demais preferências ao gravar a vibração', () => {
    localStorage.setItem('user-preferences', JSON.stringify({ soundEnabled: false, compactMode: true }));
    const { result } = renderHook(() => useHapticFeedback());
    act(() => result.current.setEnabled(false));
    const salvo = JSON.parse(localStorage.getItem('user-preferences') ?? '{}');
    expect(salvo).toMatchObject({ soundEnabled: false, compactMode: true, hapticEnabled: false });
  });
});