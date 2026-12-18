import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useNavFeedback } from './useNavFeedback';
import { SoundFeedback } from '@/lib/soundFeedback';
import { useHapticFeedback } from '@/hooks/use-haptic-feedback';

vi.mock('@/hooks/use-haptic-feedback', () => ({ useHapticFeedback: vi.fn() }));
vi.mock('@/lib/soundFeedback', () => ({ SoundFeedback: { navForward: vi.fn(), navBack: vi.fn() } }));

describe('useNavFeedback (A.18.73)', () => {
  const trigger = vi.fn();
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useHapticFeedback).mockReturnValue({ trigger } as unknown as ReturnType<typeof useHapticFeedback>);
  });

  it('avancar vibra e toca o som de ida', () => {
    const { result } = renderHook(() => useNavFeedback());
    act(() => result.current.avancar());
    expect(trigger).toHaveBeenCalledWith('light');
    expect(SoundFeedback.navForward).toHaveBeenCalledTimes(1);
  });

  it('voltar vibra e toca o som de retorno', () => {
    const { result } = renderHook(() => useNavFeedback());
    act(() => result.current.voltar());
    expect(SoundFeedback.navBack).toHaveBeenCalledTimes(1);
  });
});
