import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { PricePerPieceCard } from '@/components/settings/PricePerPieceCard';
import { RateLimitSettings } from '@/features/admin/components/security/RateLimitSettings';

const gravarPreco = vi.fn();
const criarRegra = vi.fn();
const toastError = vi.fn();

vi.mock('@/features/admin', () => ({
  useBusinessConfig: () => ({ getConfig: (_k: string, padrao: number) => padrao, updateConfig: gravarPreco, isUpdating: false }),
}));
vi.mock('@/features/admin/hooks/useRateLimitLogs', () => ({
  useRateLimitSettings: () => ({ data: [], isLoading: false }),
  useUpdateRateLimitSetting: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useCreateRateLimitSetting: () => ({ mutateAsync: criarRegra, isPending: false }),
  useDeleteRateLimitSetting: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));
vi.mock('@/contexts/ConfirmationContext', () => ({ useConfirmation: () => ({ confirm: vi.fn() }) }));
vi.mock('sonner', () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: (...a: unknown[]) => toastError(...a) }) }));

// O Switch do Radix mede o próprio tamanho; o jsdom não tem ResizeObserver.
vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });

beforeEach(() => vi.clearAllMocks());

describe('tetos nas telas de configuração (AT.102)', () => {
  it('preço por peça acima do teto avisa e não grava', () => {
    render(<PricePerPieceCard />);
    fireEvent.change(screen.getByLabelText('Valor em R$ por peça produzida'), { target: { value: '100001' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(toastError).toHaveBeenCalledWith('Valor inválido', { description: expect.stringContaining('máximo') });
    expect(gravarPreco).not.toHaveBeenCalled();
  });

  it('rate limit acima do teto mostra o erro no campo e não grava', () => {
    render(<RateLimitSettings />);
    fireEvent.click(screen.getByRole('button', { name: 'Nova Regra' }));
    fireEvent.change(screen.getByLabelText('Padrão do Endpoint'), { target: { value: '*' } });
    const janela = screen.getByLabelText('Janela (seg)');
    expect(janela).toHaveAttribute('max', '86400');
    fireEvent.change(janela, { target: { value: '90000' } });
    expect(screen.getByRole('alert')).toHaveTextContent('O valor máximo é 86400.');
    const salvar = screen.getByRole('button', { name: /^(Criar|Salvar)/ });
    expect(salvar).toBeEnabled();
    fireEvent.click(salvar);
    expect(criarRegra).not.toHaveBeenCalled();
  });
});
