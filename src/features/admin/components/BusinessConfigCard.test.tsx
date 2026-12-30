import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { BusinessConfigCard } from './BusinessConfigCard';

const mocks = vi.hoisted(() => ({
  estado: {
    valores: {} as Record<string, unknown>,
    isLoading: false,
    isUpdating: false,
    error: null as Error | null,
  },
  papeis: { isManager: true },
  updateConfig: vi.fn(),
  toastError: vi.fn(),
  toastInfo: vi.fn(),
}));

vi.mock('@/features/admin/hooks/useBusinessConfig', () => ({
  useBusinessConfig: () => ({
    configs: [],
    isLoading: mocks.estado.isLoading,
    isUpdating: mocks.estado.isUpdating,
    error: mocks.estado.error,
    getConfig: (chave: string, padrao: unknown) =>
      chave in mocks.estado.valores ? mocks.estado.valores[chave] : padrao,
    updateConfig: mocks.updateConfig,
  }),
}));

vi.mock('@/features/auth', () => ({ useRBAC: () => ({ ...mocks.papeis }) }));

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: mocks.toastError, info: mocks.toastInfo },
}));

describe('BusinessConfigCard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.estado.valores = {
      buffer_size: 3,
      quality_threshold_warning: 95,
      operating_hours: { start: '07:00', end: '18:00', extended_end: '20:00' },
    };
    mocks.estado.isLoading = false;
    mocks.estado.isUpdating = false;
    mocks.estado.error = null;
    mocks.papeis.isManager = true;
    mocks.updateConfig.mockResolvedValue({ key: 'ok' });
  });

  it('grava no banco o limite de qualidade que o gestor alterou', async () => {
    render(<BusinessConfigCard />);

    const campo = screen.getByLabelText('Qualidade — atenção (%)');
    expect(campo).toHaveValue(95);

    fireEvent.change(campo, { target: { value: '92' } });
    fireEvent.click(screen.getByRole('button', { name: /salvar parâmetros/i }));

    await waitFor(() =>
      expect(mocks.updateConfig).toHaveBeenCalledWith({ key: 'quality_threshold_warning', value: 92 })
    );
    expect(mocks.updateConfig).toHaveBeenCalledTimes(1);
  });

  it('mescla a jornada para nao apagar extended_end', async () => {
    render(<BusinessConfigCard />);

    fireEvent.change(screen.getByLabelText('Jornada — fim'), { target: { value: '20:00' } });
    fireEvent.click(screen.getByRole('button', { name: /salvar parâmetros/i }));

    await waitFor(() =>
      expect(mocks.updateConfig).toHaveBeenCalledWith({
        key: 'operating_hours',
        value: { start: '07:00', end: '20:00', extended_end: '20:00' },
      })
    );
  });

  it('recusa valor fora da faixa sem chamar o banco', () => {
    render(<BusinessConfigCard />);

    fireEvent.change(screen.getByLabelText('Buffer mínimo por técnica (OS)'), { target: { value: '-1' } });
    fireEvent.click(screen.getByRole('button', { name: /salvar parâmetros/i }));

    expect(mocks.updateConfig).not.toHaveBeenCalled();
    expect(mocks.toastError).toHaveBeenCalled();
  });

  it('esconde o salvar e desabilita os campos para quem nao e gestor', () => {
    mocks.papeis.isManager = false;
    render(<BusinessConfigCard />);

    expect(screen.queryByRole('button', { name: /salvar parâmetros/i })).toBeNull();
    expect(screen.getByLabelText('Buffer mínimo por técnica (OS)')).toBeDisabled();
    expect(screen.getByText(/somente gestores/i)).toBeInTheDocument();
  });

  it('mostra estado de carregando e de erro em vez de default como se fosse do banco', () => {
    mocks.estado.isLoading = true;
    const { unmount } = render(<BusinessConfigCard />);
    expect(screen.queryByLabelText('Buffer mínimo por técnica (OS)')).toBeNull();
    unmount();

    mocks.estado.isLoading = false;
    mocks.estado.error = new Error('falha de leitura');
    render(<BusinessConfigCard />);
    expect(screen.getByText(/não foi possível carregar os parâmetros/i)).toBeInTheDocument();
    expect(screen.queryByLabelText('Buffer mínimo por técnica (OS)')).toBeNull();
  });
});
