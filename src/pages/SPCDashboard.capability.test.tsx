import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import React from 'react';
import SPCDashboard from './SPCDashboard';
import { useSPCCapability, useSPCMutations, useSPCMeasurements, useSPCParameters, useSPCAlerts } from '@/features/analytics/hooks/useSPC';

vi.mock('@/components/layout/MainLayout', () => ({
  MainLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

vi.mock('@/components/navigation/Breadcrumbs', () => ({ Breadcrumbs: () => null }));

vi.mock('@/features/analytics/components/spc/SPCControlChart', () => ({
  SPCControlChart: () => <div data-testid="mock-control-chart" />,
}));

vi.mock('@/features/analytics/components/spc/QualityHistogram', () => ({
  QualityHistogram: () => <div data-testid="mock-histogram" />,
}));

vi.mock('@/features/analytics/components/spc/SPCCreateParameterModal', () => ({
  SPCCreateParameterModal: () => null,
}));

vi.mock('@/features/analytics/hooks/useSPC', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/features/analytics/hooks/useSPC')>();
  return {
    ...actual,
    useSPCParameters: vi.fn(),
    useSPCMeasurements: vi.fn(),
    useSPCAlerts: vi.fn(),
    useSPCCapability: vi.fn(),
    useSPCMutations: vi.fn(),
  };
});

const PARAMETRO = {
  id: 'param-1',
  name: 'Diâmetro base',
  product_name: null,
  technique_id: null,
  machine_id: null,
  measurement_type: 'dimensional',
  unit: 'mm',
  target_value: 10,
  upper_spec_limit: 10.5,
  lower_spec_limit: 9.5,
  upper_control_limit: 10.3,
  lower_control_limit: 9.7,
  sample_size: 5,
  frequency_minutes: 60,
  is_active: true,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
};

function medicao(idx: number, mean: number) {
  return {
    id: `m-${idx}`,
    parameter_id: 'param-1',
    job_id: null,
    lot_id: null,
    sample_number: idx,
    values: [mean, mean + 0.01, mean - 0.01],
    mean_value: mean,
    range_value: 0.02,
    std_deviation: 0.01,
    is_in_control: true,
    out_of_control_type: null,
    operator_id: null,
    operator_name: null,
    notes: null,
    measured_at: `2026-02-0${idx}T08:00:00Z`,
    created_at: `2026-02-0${idx}T08:00:00Z`,
  };
}

const MEDICOES = [1, 2, 3, 4, 5, 6].map(i => medicao(i, 10 + i * 0.01));

function renderPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return render(
<<<<<<< HEAD
    <>
=======
>>>>>>> d45706d436 (fix: faz o diálogo de confirmação existir e conclui limpeza de UI pendente)
      <MemoryRouter>
        <QueryClientProvider client={queryClient}>
          <SPCDashboard />
        </QueryClientProvider>
      </MemoryRouter>
<<<<<<< HEAD
    </>
=======
>>>>>>> d45706d436 (fix: faz o diálogo de confirmação existir e conclui limpeza de UI pendente)
  );
}

describe('SPCDashboard — histórico de capacidade', () => {
  const mutate = vi.fn();
  const updateMutate = vi.fn();
  const deleteMutate = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useSPCParameters).mockReturnValue({ data: [PARAMETRO], isLoading: false } as never);
    vi.mocked(useSPCMeasurements).mockReturnValue({ data: MEDICOES } as never);
    vi.mocked(useSPCAlerts).mockReturnValue({ data: [] } as never);
    vi.mocked(useSPCCapability).mockReturnValue({ data: null, isLoading: false, isError: false } as never);
    vi.mocked(useSPCMutations).mockReturnValue({
      createParameter: { mutate: vi.fn(), isPending: false },
      updateParameter: { mutate: updateMutate, isPending: false },
      deleteMeasurement: { mutate: deleteMutate, isPending: false },
      addMeasurement: { mutate: vi.fn(), isPending: false },
      acknowledgeAlert: { mutate: vi.fn() },
      calculateControlLimits: { mutate: vi.fn(), isPending: false },
      saveCapabilitySnapshot: { mutate, isPending: false },
    } as never);
  });

  it('mostra o estado vazio do histórico e grava a capacidade atual pelo botão da tela', async () => {
    renderPage();

    // Entrada na interface: seleciona o parâmetro na lista.
    fireEvent.click(screen.getByLabelText('Selecionar parâmetro Diâmetro base'));

    expect(screen.getByText('Histórico de Capacidade do Processo')).toBeInTheDocument();
    expect(screen.getByText(/Nenhuma capacidade registrada para este parâmetro/)).toBeInTheDocument();

    // O hook de leitura do histórico é chamado com o parâmetro selecionado.
    expect(vi.mocked(useSPCCapability)).toHaveBeenCalledWith('param-1');

    fireEvent.click(screen.getByRole('button', { name: /Registrar capacidade atual/i }));

    await waitFor(() => expect(mutate).toHaveBeenCalledTimes(1));
    const payload = mutate.mock.calls[0][0];
    expect(payload.parameter_id).toBe('param-1');
    expect(payload.sample_count).toBe(MEDICOES.length);
    // period_start/period_end são DATE no banco: dia puro, não timestamp ISO.
    expect(payload.period_start).toBe('2026-02-01');
    expect(payload.period_end).toBe('2026-02-06');
    expect(typeof payload.mean).toBe('number');
    expect(typeof payload.std_deviation).toBe('number');
    expect(typeof payload.cp).toBe('number');
    expect(typeof payload.cpk).toBe('number');
  });

  // Furo 4: medição das 23h em Brasília (UTC-3) já é o dia seguinte em UTC. O
  // dia gravado tem que ser o dia local do usuário.
  it('usa o dia LOCAL da medição no período, não o dia em UTC', async () => {
    const madrugada = MEDICOES.map((m, i) => ({
      ...m,
      measured_at: i === 0 ? '2026-02-01T02:00:00Z' : m.measured_at,
    }));
    vi.mocked(useSPCMeasurements).mockReturnValue({ data: madrugada } as never);

    renderPage();
    fireEvent.click(screen.getByLabelText('Selecionar parâmetro Diâmetro base'));
    fireEvent.click(screen.getByRole('button', { name: /Registrar capacidade atual/i }));

    await waitFor(() => expect(mutate).toHaveBeenCalledTimes(1));
    // 2026-02-01T02:00:00Z = 31/01/2026 23:00 em São Paulo (TZ fixo dos testes).
    expect(mutate.mock.calls[0][0].period_start).toBe('2026-01-31');
  });

  it('exibe o último registro persistido quando existe histórico', () => {
    vi.mocked(useSPCCapability).mockReturnValue({
      data: {
        id: 'cap-1',
        parameter_id: 'param-1',
        period_start: '2026-02-01T08:00:00Z',
        period_end: '2026-02-06T08:00:00Z',
        sample_count: 6,
        mean: 10.03,
        std_deviation: 0.02,
        cp: 1.42,
        cpk: 1.21,
        pp: null,
        ppk: null,
        calculated_at: '2026-02-06T09:00:00Z',
      },
      isLoading: false,
      isError: false,
    } as never);

    renderPage();
    fireEvent.click(screen.getByLabelText('Selecionar parâmetro Diâmetro base'));

    // A.18b.73: Cp/Cpk passam por formatarNumero; a tela mostra 1,42.
    expect(screen.getByText('1,42')).toBeInTheDocument();
    expect(screen.getByText('1,21')).toBeInTheDocument();
  });

  it('mostra erro de carregamento do histórico sem quebrar a tela', () => {
    vi.mocked(useSPCCapability).mockReturnValue({ data: null, isLoading: false, isError: true } as never);

    renderPage();
    fireEvent.click(screen.getByLabelText('Selecionar parâmetro Diâmetro base'));

    expect(screen.getByText(/Não foi possível carregar o histórico de capacidade/)).toBeInTheDocument();
  });

  // A.9.9/A.9.50: antes o parâmetro só podia ser criado — corrigir limite ou
  // tirar uma amostra errada exigia SQL direto no banco.
  it('edita o parâmetro pela lista e envia os novos limites', async () => {
    renderPage();

    fireEvent.click(screen.getByLabelText('Editar parâmetro Diâmetro base'));
    expect(await screen.findByText('Editar Parâmetro de Controle')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Salvar/i }));

    await waitFor(() => expect(updateMutate).toHaveBeenCalledTimes(1));
    expect(updateMutate.mock.calls[0][0].id).toBe('param-1');
  });

  it('anula uma amostra errada exigindo motivo', async () => {
    renderPage();

    fireEvent.click(screen.getByLabelText('Selecionar parâmetro Diâmetro base'));
    fireEvent.click(await screen.findByLabelText('Anular amostra 1'));

    const anular = screen.getByRole('button', { name: 'Anular' });
    expect(anular).toBeDisabled();

    fireEvent.change(screen.getByPlaceholderText(/instrumento descalibrado/i), {
      target: { value: 'Leitura fora do padrão' },
    });
    fireEvent.click(anular);

    await waitFor(() => expect(deleteMutate).toHaveBeenCalledTimes(1));
    expect(deleteMutate.mock.calls[0][0].measurement.id).toBe('m-1');
    expect(deleteMutate.mock.calls[0][0].reason).toBe('Leitura fora do padrão');
  });
});
