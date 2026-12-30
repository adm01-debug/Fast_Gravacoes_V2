import { beforeEach, describe, expect, it } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import React from 'react';
import { UserPreferencesProvider, useUserPreferences } from './UserPreferencesContext';

function wrapper({ children }: { children: React.ReactNode }) {
  return React.createElement(UserPreferencesProvider, null, children);
}

const KEY = 'user-preferences';

describe('UserPreferencesContext - propagacao entre abas (A.18.150)', () => {
  beforeEach(() => {
    localStorage.clear();
    delete document.documentElement.dataset.density;
    delete document.documentElement.dataset.fontScale;
  });

  it('aplica preferencia visual gravada por outra aba', () => {
    const { result } = renderHook(() => useUserPreferences(), { wrapper });
    expect(result.current.preferences.compactMode).toBe(false);

    act(() => {
      localStorage.setItem(
        KEY,
        JSON.stringify({ ...result.current.preferences, compactMode: true, fontScale: 'maior' }),
      );
      window.dispatchEvent(new Event('storage'));
    });

    expect(result.current.preferences.compactMode).toBe(true);
    expect(result.current.preferences.fontScale).toBe('maior');
    expect(document.documentElement.dataset.density).toBe('compact');
    expect(document.documentElement.dataset.fontScale).toBe('maior');
  });

  it('propaga som e atalhos, nao so a vibracao', () => {
    const { result } = renderHook(() => useUserPreferences(), { wrapper });

    act(() => {
      localStorage.setItem(
        KEY,
        JSON.stringify({ ...result.current.preferences, soundEnabled: false, shortcutsEnabled: false }),
      );
      window.dispatchEvent(new Event('user-preferences-changed'));
    });

    expect(result.current.preferences.soundEnabled).toBe(false);
    expect(result.current.preferences.shortcutsEnabled).toBe(false);
  });

  it('mantem o estado quando o storage esta vazio ou corrompido', () => {
    const { result } = renderHook(() => useUserPreferences(), { wrapper });
    const anterior = result.current.preferences;

    act(() => {
      localStorage.setItem(KEY, '{ nao e json');
      window.dispatchEvent(new Event('storage'));
    });

    expect(result.current.preferences).toEqual(anterior);
  });
});
