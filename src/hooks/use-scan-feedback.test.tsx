import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';

const trigger = vi.fn();
vi.mock('@/hooks/use-haptic-feedback', () => ({
  useHapticFeedback: () => ({ trigger, isSupported: true, enabled: true, setEnabled: vi.fn() }),
}));

const showSuccess = vi.fn();
const showError = vi.fn();
vi.mock('@/components/feedback/FeedbackProvider', () => ({
  useFeedback: () => ({ showSuccess, showError }),
}));

import { useScanFeedback } from './use-scan-feedback';

describe('useScanFeedback (A.8.28/A.8.58)', () => {
  beforeEach(() => {
    trigger.mockClear();
    showSuccess.mockClear();
    showError.mockClear();
  });

  it('leitura aceita vibra no padrao de sucesso e mostra o toast do FeedbackProvider', () => {
    const { result } = renderHook(() => useScanFeedback());

    act(() => result.current.scanAccepted('Job 123 identificado!', 'Escolha uma ação'));

    expect(trigger).toHaveBeenCalledWith('success');
    expect(showSuccess).toHaveBeenCalledWith('Job 123 identificado!', 'Escolha uma ação');
    expect(showError).not.toHaveBeenCalled();
  });

  it('leitura recusada vibra no padrao de erro — operador distingue sem olhar a tela', () => {
    const { result } = renderHook(() => useScanFeedback());

    act(() => result.current.scanRejected('Job não encontrado'));

    expect(trigger).toHaveBeenCalledWith('error');
    expect(showError).toHaveBeenCalledWith('Job não encontrado', undefined);
    expect(showSuccess).not.toHaveBeenCalled();
  });
});
