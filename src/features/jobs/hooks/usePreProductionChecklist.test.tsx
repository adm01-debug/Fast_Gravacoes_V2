import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import { JobQualityTab } from '@/components/jobs/JobQualityTab';

const maybeSingle = vi.fn();
const fromSpy = vi.fn();
const selectSpy = vi.fn();
const eqSpy = vi.fn();
const orderSpy = vi.fn();
const limitSpy = vi.fn();

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (...a: unknown[]) => {
      fromSpy(...a);
      return {
        select: (...b: unknown[]) => {
          selectSpy(...b);
          return {
            eq: (...c: unknown[]) => {
              eqSpy(...c);
              return {
                order: (...d: unknown[]) => {
                  orderSpy(...d);
                  return {
                    limit: (...e: unknown[]) => {
                      limitSpy(...e);
                      return { maybeSingle: (...f: unknown[]) => maybeSingle(...f) };
                    },
                  };
                },
              };
            },
          };
        },
      };
    },
  },
}));

// A aba de qualidade também lê parâmetros SPC; aqui só o checklist importa.
vi.mock('@/features/analytics/hooks/useSPC', () => ({
  useSPCParameters: () => ({ data: [], isLoading: false }),
  useSPCMeasurements: () => ({ data: [], isLoading: false }),
  useSPCMutations: () => ({ addMeasurement: { mutate: vi.fn(), isPending: false } }),
}));

function renderTab() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <JobQualityTab
        jobId="job-1"
        techniqueId="tec-1"
        machineId={null}
        job={{
          id: 'job-1',
          order_number: 'OS-1',
          client: 'Cliente',
          product: 'Produto',
          status: 'in_progress',
          quantity: 10,
          produced_quantity: 0,
          lost_pieces: 0,
          created_at: '2026-12-05T10:00:00.000Z',
        }}
      />
    </QueryClientProvider>
  );
}

const checklistBase = {
  id: 'chk-1',
  job_id: 'job-1',
  checked_by_name: 'Maria Operadora',
  material_verified: true,
  color_verified: true,
  machine_clean: false,
  tools_ready: false,
  notes: 'Faltou álcool isopropílico',
  completed_at: null as string | null,
  created_at: '2026-12-05T10:00:00.000Z',
};

describe('usePreProductionChecklist na aba de qualidade', () => {
  beforeEach(() => {
    maybeSingle.mockReset();
    [fromSpy, selectSpy, eqSpy, orderSpy, limitSpy].forEach(spy => spy.mockClear());
  });

  it('marca como incompleto o checklist sem completed_at', async () => {
    maybeSingle.mockResolvedValue({ data: { ...checklistBase }, error: null });

    renderTab();

    expect(await screen.findByText('Incompleto')).toBeInTheDocument();
    expect(screen.queryByText('Concluído')).not.toBeInTheDocument();
    // O conteúdo preenchido pelo operador agora é legível na supervisão.
    expect(screen.getByText('Material correto verificado')).toBeInTheDocument();
    expect(screen.getByText(/Faltou álcool isopropílico/)).toBeInTheDocument();
    expect(screen.getByText(/Maria Operadora/)).toBeInTheDocument();
  });

  it('marca como concluído quando completed_at existe', async () => {
    maybeSingle.mockResolvedValue({
      data: { ...checklistBase, machine_clean: true, tools_ready: true, completed_at: '2026-12-05T11:00:00.000Z' },
      error: null,
    });

    renderTab();

    expect(await screen.findByText('Concluído')).toBeInTheDocument();
    expect(screen.queryByText('Incompleto')).not.toBeInTheDocument();
  });

  it('mostra estado vazio quando a OS não tem checklist', async () => {
    maybeSingle.mockResolvedValue({ data: null, error: null });

    renderTab();

    expect(
      await screen.findByText('Nenhum checklist de pré-produção registrado para esta OS.')
    ).toBeInTheDocument();
  });

  // Sem unique em job_id a escrita e insert puro: cada salvamento cria uma linha,
  // entao a leitura precisa pegar a mais recente ou mostra dado velho.
  it('consulta o registro mais recente da OS com os campos preenchidos', async () => {
    maybeSingle.mockResolvedValue({ data: { ...checklistBase }, error: null });

    renderTab();

    expect(await screen.findByText('Incompleto')).toBeInTheDocument();
    expect(fromSpy).toHaveBeenCalledWith('pre_production_checklists');
    expect(eqSpy).toHaveBeenCalledWith('job_id', 'job-1');
    expect(orderSpy).toHaveBeenCalledWith('created_at', { ascending: false });
    expect(limitSpy).toHaveBeenCalledWith(1);
    const selected = String(selectSpy.mock.calls[0][0]);
    ['completed_at', 'checked_by_name', 'notes', 'material_verified'].forEach(col =>
      expect(selected).toContain(col)
    );
  });

  it('mostra erro quando a leitura falha', async () => {
    maybeSingle.mockResolvedValue({ data: null, error: { message: 'permission denied' } });

    renderTab();

    await waitFor(() =>
      expect(
        screen.getByText('Não foi possível carregar o checklist de pré-produção.')
      ).toBeInTheDocument()
    );
  });
});
