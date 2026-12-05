import { describe, it, expect, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useNotificationPreferences } from './useNotificationPreferences';

// Etapa 198: a preferencia por categoria passou a ter tela nas configuracoes.
// O teste garante que desligar uma categoria persiste e que o portao
// `shouldNotify` respeita isso e o canal escolhido.
describe('useNotificationPreferences', () => {
  beforeEach(() => localStorage.clear());

  it('desligar uma categoria persiste e bloqueia o aviso', () => {
    const { result, unmount } = renderHook(() => useNotificationPreferences());

    act(() => result.current.updateCategory('buffer', { enabled: false }));

    expect(result.current.shouldNotify('buffer', 'inApp')).toBe(false);
    expect(result.current.shouldNotify('alerts', 'inApp')).toBe(true);
    unmount();

    const { result: reaberto } = renderHook(() => useNotificationPreferences());
    expect(reaberto.current.preferences.categories.find(c => c.id === 'buffer')?.enabled).toBe(false);
  });

  it('desligar um canal mantem os outros e sobrevive ao recarregar', () => {
    const { result, unmount } = renderHook(() => useNotificationPreferences());

    act(() => result.current.updateCategoryChannel('alerts', 'inApp', false));

    expect(result.current.shouldNotify('alerts', 'inApp')).toBe(false);
    expect(result.current.shouldNotify('alerts', 'email')).toBe(true);
    unmount();

    const { result: reaberto } = renderHook(() => useNotificationPreferences());
    expect(reaberto.current.shouldNotify('alerts', 'inApp')).toBe(false);
    expect(reaberto.current.shouldNotify('alerts', 'email')).toBe(true);
  });

  it('restaurar padroes liga tudo de volta', () => {
    const { result } = renderHook(() => useNotificationPreferences());

    act(() => result.current.updateCategory('alerts', { enabled: false }));
    act(() => result.current.resetToDefaults());

    expect(result.current.shouldNotify('alerts', 'inApp')).toBe(true);
  });
});