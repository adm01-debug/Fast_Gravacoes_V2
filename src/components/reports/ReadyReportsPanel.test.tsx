import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const getABCCosts = vi.fn();
const getOEEMetrics = vi.fn();
const getDailySummaries = vi.fn();

vi.mock('@/features/admin/services/reportsService', () => ({
  ReportsService: {
    getABCCosts: (...args: unknown[]) => getABCCosts(...args),
    getOEEMetrics: (...args: unknown[]) => getOEEMetrics(...args),
    getDailySummaries: (...args: unknown[]) => getDailySummaries(...args),
  },
}));

const maquinas = [{ id: 'm1', code: 'GRAV-01', name: 'Gravadora 1' }];

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => ({
      select: () => ({
        eq: () => ({
          order: () => Promise.resolve({ data: maquinas, error: null }),
        }),
      }),
    }),
  },
}));

import { ReadyReportsPanel } from './ReadyReportsPanel';

function montar() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <ReadyReportsPanel />
    </QueryClientProvider>,
  );
}

// jsdom não implementa as APIs de ponteiro que o Radix Select usa para abrir.
Element.prototype.hasPointerCapture = Element.prototype.hasPointerCapture ?? (() => false);
Element.prototype.releasePointerCapture = Element.prototype.releasePointerCapture ?? (() => undefined);
Element.prototype.scrollIntoView = Element.prototype.scrollIntoView ?? (() => undefined);

describe('ReadyReportsPanel (A.14.33)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getOEEMetrics.mockResolvedValue([
      { id: 'r1', machine_id: 'm1', oee_score: 71.5, period_start: '2026-11-01' },
    ]);
    getABCCosts.mockResolvedValue([{ id: 'c1', job_id: 'j1', total_cost: 1234.5 }]);
    getDailySummaries.mockResolvedValue([{ id: 'd1', date: '2026-11-30', summary_type: 'producao' }]);
  });

  it('começa no OEE e mostra a prévia dos dados', async () => {
    montar();
    await waitFor(() => expect(getOEEMetrics).toHaveBeenCalled());
    expect(await screen.findByText(/1 registros/)).toBeInTheDocument();
    expect(screen.getByText('oee score')).toBeInTheDocument();
  });

  it('troca para custos ABC e consulta o serviço correspondente', async () => {
    montar();
    await waitFor(() => expect(getOEEMetrics).toHaveBeenCalled());

    await userEvent.click(screen.getByRole('combobox', { name: 'Tipo de relatório pronto' }));
    await userEvent.click(await screen.findByRole('option', { name: 'Custos ABC' }));

    await waitFor(() => expect(getABCCosts).toHaveBeenCalled());
    expect(await screen.findByText('total cost')).toBeInTheDocument();
  });

  it('avisa quando o período não tem registro', async () => {
    getDailySummaries.mockResolvedValue([]);
    montar();

    await userEvent.click(screen.getByRole('combobox', { name: 'Tipo de relatório pronto' }));
    await userEvent.click(await screen.findByRole('option', { name: 'Resumos diários' }));

    expect(await screen.findByText('Nenhum registro no período.')).toBeInTheDocument();
  });
});