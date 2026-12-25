import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import ExecutiveDashboard from './ExecutiveDashboard';

const updateConfig = vi.fn();
const configs: Record<string, unknown> = {};
let papel = { isManager: true };

vi.mock('@/components/layout/MainLayout', () => ({
  MainLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock('@/components/navigation/Breadcrumbs', () => ({ Breadcrumbs: () => null }));
vi.mock('@/contexts/BreadcrumbContext', () => ({
  useBreadcrumbContext: () => ({ setBreadcrumbs: () => undefined, breadcrumbs: [] }),
  BreadcrumbProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
vi.mock('@/features/admin', () => ({
  useBusinessConfig: () => ({
    getConfig: (key: string, fallback: unknown) => configs[key] ?? fallback,
    updateConfig,
    isUpdating: false,
    configs: [],
    isLoading: false,
  }),
}));
vi.mock('@/features/auth', () => ({
  useRBAC: () => papel,
  useAuth: () => ({ user: { id: 'u1' }, ...papel }),
}));
vi.mock('@/features/jobs', () => ({ useTechniques: () => ({ data: [] }) }));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: () => ({ select: () => ({ order: () => Promise.resolve({ data: [], error: null }) }) }) },
}));
vi.mock('@/features/analytics/hooks/useExecutiveDashboard', async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return {
    ...actual,
    useExecutiveDashboard: () => ({
      data: {
        totalPiecesProduced: 100, totalJobsCompleted: 2, productionEfficiency: 90, qualityRate: 99,
        totalPiecesLost: 1, avgLeadTimeHours: 4, onTimeDeliveryRate: 95, estimatedRevenue: 250,
        activeMachines: 3, totalMachines: 5, machineUtilization: 78.5,
        trends: { production: 1, efficiency: 1, quality: 1, leadTime: 1, onTime: 1, revenue: 1 },
      },
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    }),
  };
});
vi.mock('@/features/analytics/components/executive/ExecutiveNorthStar', () => ({ ExecutiveNorthStar: () => null }));
vi.mock('@/features/analytics/components/executive/ExecutiveChartsRow1', () => ({ ExecutiveChartsRow1: () => null }));
vi.mock('@/features/analytics/components/executive/ExecutiveChartsRow2', () => ({ ExecutiveChartsRow2: () => null }));

const renderPage = () =>
  render(
<<<<<<< HEAD
    <>
=======
>>>>>>> d45706d436 (fix: faz o diálogo de confirmação existir e conclui limpeza de UI pendente)
      <MemoryRouter>
        <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })}>
          <ExecutiveDashboard />
        </QueryClientProvider>
      </MemoryRouter>
<<<<<<< HEAD
    </>,
=======
>>>>>>> d45706d436 (fix: faz o diálogo de confirmação existir e conclui limpeza de UI pendente)
  );

describe('ExecutiveDashboard — meta salva de verdade (etapa 197)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    for (const k of Object.keys(configs)) delete configs[k];
    papel = { isManager: true };
    updateConfig.mockResolvedValue({});
  });

  it('mostra a meta vinda de business_config, nao o 85 fixo', () => {
    configs.kpi_thresholds = { oee_target: 92, quality_target: 95 };
    renderPage();

    expect(screen.getByText('Meta: 92%')).toBeInTheDocument();
  });

  it('sem valor salvo cai na reserva de 85%', () => {
    renderPage();

    expect(screen.getByText('Meta: 85%')).toBeInTheDocument();
  });

  it('salvar grava em kpi_thresholds preservando as outras metas', async () => {
    configs.kpi_thresholds = { oee_target: 85, quality_target: 95, performance_target: 90, availability_target: 90 };
    renderPage();

    fireEvent.click(screen.getByTitle('Configurar Metas'));
    fireEvent.change(screen.getByLabelText('Meta OEE (%)'), { target: { value: '88' } });
    fireEvent.click(screen.getByRole('button', { name: /Salvar Alterações/i }));

    await waitFor(() => expect(updateConfig).toHaveBeenCalledTimes(1));
    expect(updateConfig).toHaveBeenCalledWith({
      key: 'kpi_thresholds',
      value: { oee_target: 88, quality_target: 95, performance_target: 90, availability_target: 90 },
    });
  });

  it('valor fora de 0-100 nao grava', async () => {
    renderPage();

    fireEvent.click(screen.getByTitle('Configurar Metas'));
    fireEvent.change(screen.getByLabelText('Meta OEE (%)'), { target: { value: '140' } });
    fireEvent.click(screen.getByRole('button', { name: /Salvar Alterações/i }));

    await waitFor(() => expect(updateConfig).not.toHaveBeenCalled());
  });

  it('quem nao e gestor nao ve o botao de configurar meta (a policy recusaria)', () => {
    papel = { isManager: false };
    renderPage();

    expect(screen.queryByTitle('Configurar Metas')).toBeNull();
    expect(screen.getByText('Meta: 85%')).toBeInTheDocument();
  });
});
