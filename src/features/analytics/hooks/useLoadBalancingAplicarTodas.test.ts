import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import { format } from 'date-fns';

// Espelha o banco: `authenticated` so tem UPDATE por coluna em jobs, entao o
// upsert volta 42501; UPDATE barrado pela RLS volta sem erro e com 0 linhas.
const banco = vi.hoisted(() => ({
  falhas: {} as Record<string, 'erro' | 'rls'>,
  updates: [] as { id: string; valores: Record<string, unknown> }[],
  emAndamento: 0,
  maximoSimultaneo: 0,
  duracao: 200,
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => ({
      upsert: () =>
        Promise.resolve({
          data: null,
          error: { code: '42501', message: 'permission denied' },
        }),
      update: (valores: Record<string, unknown>) => ({
        eq: (_coluna: string, id: string) => {
          banco.updates.push({ id, valores });
          const falha = banco.falhas[id];
          const resposta = {
            data: falha ? (falha === 'rls' ? [] : null) : [{ id }],
            error:
              falha === 'erro'
                ? { code: '42501', message: 'permission denied' }
                : null,
          };
          return {
            select: async () => {
              banco.emAndamento += 1;
              banco.maximoSimultaneo = Math.max(
                banco.maximoSimultaneo,
                banco.emAndamento
              );
              await new Promise((r) => setTimeout(r, 1));
              banco.emAndamento -= 1;
              return resposta;
            },
          };
        },
      }),
    }),
  },
}));
vi.mock('sonner', () => ({
  toast: { success: vi.fn(), warning: vi.fn(), info: vi.fn(), error: vi.fn() },
}));
vi.mock('@/lib/errorHandling', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/errorHandling')>()),
  showErrorToast: vi.fn(),
}));
vi.mock('@/features/admin', () => ({
  useBusinessConfig: () => ({
    getConfig: () => ({ start: '07:00', end: '18:00' }),
    isLoading: false,
  }),
}));
vi.mock('@/features/jobs', () => ({
  useJobs: () => ({
    data: ['1', '2', '3'].map((n) => ({
      id: `job-${n}`,
      machine_id: 'maquina-1',
      status: 'ready',
      priority: 'medium',
      estimated_duration: banco.duracao,
      scheduled_date: format(new Date(), 'yyyy-MM-dd'),
      order_number: `OS-${n}`,
    })),
  }),
  useTechniques: () => ({ data: [{ id: 'tecnica-1', name: 'Tecnica' }] }),
}));
vi.mock('@/features/production', () => ({
  useMachines: () => ({
    data: [
      { id: 'maquina-1', name: 'M1', technique_id: 'tecnica-1' },
      { id: 'maquina-2', name: 'M2', technique_id: 'tecnica-1' },
    ],
  }),
}));

import { toast } from 'sonner';
import { showErrorToast } from '@/lib/errorHandling';
import { useLoadBalancingWithActions } from './useLoadBalancingWithActions';

function render() {
  const client = new QueryClient();
  return renderHook(() => useLoadBalancingWithActions(), {
    wrapper: ({ children }: { children: React.ReactNode }) =>
      React.createElement(QueryClientProvider, { client }, children),
  });
}

async function aplicarTodas() {
  const { result } = render();
  expect(result.current.suggestions).toHaveLength(3);
  let retorno: { jobId: string; success: boolean }[] = [];
  let erro: unknown;
  await act(async () => {
    await result.current.applyAllSuggestions().then(
      (r) => {
        retorno = r;
      },
      (e: unknown) => {
        erro = e;
      }
    );
  });
  return { retorno, erro };
}

describe('useLoadBalancingWithActions - aplicar todas', () => {
  beforeEach(() => {
    banco.falhas = {};
    banco.updates = [];
    banco.emAndamento = 0;
    banco.maximoSimultaneo = 0;
    banco.duracao = 200;
    vi.clearAllMocks();
  });

  it('grava so machine_id, um update por job', async () => {
    const { erro } = await aplicarTodas();
    expect(erro).toBeUndefined();
    expect(banco.updates.map((u) => u.id).sort()).toEqual([
      'job-1',
      'job-2',
      'job-3',
    ]);
    expect(
      banco.updates.every(
        (u) => JSON.stringify(u.valores) === '{"machine_id":"maquina-2"}'
      )
    ).toBe(true);
    expect(toast.success).toHaveBeenCalledWith(
      '3 job(s) redistribuído(s) com sucesso'
    );
    expect(toast.warning).not.toHaveBeenCalled();
  });

  it('grava um de cada vez, para o banco recusar horario sobreposto', async () => {
    await aplicarTodas();
    expect(banco.updates).toHaveLength(3);
    expect(banco.maximoSimultaneo).toBe(1);
  });

  it('nao sugere alem da capacidade do dia da maquina de destino', () => {
    banco.duracao = 300; // destino tem 660 min: cabem 2 das 3
    const { result } = render();
    expect(result.current.suggestions).toHaveLength(2);
  });

  it('avisa quantas falharam, inclusive a barrada pela RLS sem erro', async () => {
    banco.falhas = { 'job-2': 'erro', 'job-3': 'rls' };
    const { retorno, erro } = await aplicarTodas();
    expect(erro).toBeUndefined();
    expect(retorno.filter((r) => r.success).map((r) => r.jobId)).toEqual([
      'job-1',
    ]);
    expect(toast.warning).toHaveBeenCalledWith(
      '1 job(s) redistribuído(s), 2 com falha',
      {
        description: 'Não movidos: OS-2, OS-3',
      }
    );
    expect(toast.success).not.toHaveBeenCalled();
  });

  it('rejeita sem toast de sucesso quando nenhuma grava', async () => {
    banco.falhas = { 'job-1': 'rls', 'job-2': 'rls', 'job-3': 'erro' };
    const { erro } = await aplicarTodas();
    expect(erro).toMatchObject({ code: 'FORBIDDEN' });
    expect(showErrorToast).toHaveBeenCalledWith(
      erro,
      'Erro ao redistribuir: nenhum dos 3 job(s) foi movido (OS-1, OS-2, OS-3)'
    );
    expect(toast.success).not.toHaveBeenCalled();
    expect(toast.warning).not.toHaveBeenCalled();
  });
});
