import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';

// Ciclo da execução TPM (A.4.85): iniciar, concluir e aprovar.

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() } }));
vi.mock('@/lib/errorHandling', () => ({ showErrorToast: vi.fn() }));

const banco = vi.hoisted(() => ({
  linhas: {} as Record<string, unknown>,
  inseridos: [] as Array<{ tabela: string; linha: Record<string, unknown> }>,
  rpcs: [] as Array<{ fn: string; params: Record<string, unknown> }>,
  erroRpc: null as { message: string } | null,
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (tabela: string) => {
      const ler = () => Promise.resolve({ data: banco.linhas[tabela] ?? null, error: null });
      const consulta = { eq: () => consulta, maybeSingle: ler, single: ler };
      return {
        select: () => consulta,
        insert: (linha: Record<string, unknown>) => {
          banco.inseridos.push({ tabela, linha });
          return { select: () => ({ single: () => Promise.resolve({ data: { id: 'rec-novo' }, error: null }) }) };
        },
      };
    },
    rpc: (fn: string, params: Record<string, unknown>) => {
      banco.rpcs.push({ fn, params });
      return Promise.resolve({ data: null, error: banco.erroRpc });
    },
  },
}));

import { useTPMLifecycleMutations } from './useTPMLifecycleMutations';
import { useTPMApprovalMutations } from './useTPMApprovalMutations';

function renderizar() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } },
  });
  const wrapper = ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client: queryClient }, children);
  const props = { schedules: [], alerts: [] };
  return renderHook(
    () => ({ ...useTPMLifecycleMutations(props), ...useTPMApprovalMutations(props) }),
    { wrapper },
  ).result;
}

beforeEach(() => {
  banco.linhas = {};
  banco.inseridos = [];
  banco.rpcs = [];
  banco.erroRpc = null;
});

describe('startMaintenance', () => {
  const dados = { schedule_id: 'sched-1', performed_by: 'u1', performed_by_name: 'Ana' };

  it('abre o registro em andamento com a máquina e o tipo do agendamento', async () => {
    banco.linhas.maintenance_schedules = { id: 'sched-1', machine_id: 'm1', maintenance_type_id: 't1' };

    await renderizar().current.startMaintenance.mutateAsync(dados);

    expect(banco.inseridos).toEqual([
      {
        tabela: 'maintenance_records',
        linha: { ...dados, machine_id: 'm1', maintenance_type_id: 't1', status: 'in_progress' },
      },
    ]);
  });

  it('não grava nada quando o agendamento não existe', async () => {
    await expect(renderizar().current.startMaintenance.mutateAsync(dados)).rejects.toThrow(
      /Agendamento não encontrado/,
    );
    expect(banco.inseridos).toHaveLength(0);
  });
});

describe('completeMaintenance', () => {
  beforeEach(() => {
    banco.linhas.maintenance_records = { id: 'rec-1', status: 'in_progress' };
  });

  it('envia tudo numa única RPC transacional, com a assinatura', async () => {
    await renderizar().current.completeMaintenance.mutateAsync({
      record_id: 'rec-1',
      signature: 'assinatura-do-tecnico',
      parts: [{ name: 'Correia', quantity: 1 }],
    });

    expect(banco.rpcs).toHaveLength(1);
    expect(banco.rpcs[0].fn).toBe('complete_maintenance_record');
    expect(banco.rpcs[0].params.payload).toMatchObject({
      record_id: 'rec-1',
      update: { signature: 'assinatura-do-tecnico' },
      parts: [{ part_name: 'Correia', quantity: 1 }],
    });
  });

  it('barra item de qualidade reprovado sem justificativa', async () => {
    await expect(
      renderizar().current.completeMaintenance.mutateAsync({
        record_id: 'rec-1',
        quality_checklist_results: [{ item: 'Registro', status: 'fail' }] as never,
      }),
    ).rejects.toThrow(/justificativa/);
    expect(banco.rpcs).toHaveLength(0);
  });
});

describe('approveMaintenance', () => {
  const aprovar = () =>
    renderizar().current.approveMaintenance.mutateAsync({ record_id: 'rec-1', approver_id: 'outra-pessoa' });

  const registro = (extra: Record<string, unknown> = {}) => ({
    id: 'rec-1',
    signature_url: 'assinaturas/rec-1.png',
    responses: [],
    schedule: { id: 'sched-1', interval_days: 7 },
    ...extra,
  });

  it('não aprova sem assinatura', async () => {
    banco.linhas.maintenance_records = registro({ signature_url: null });

    await expect(aprovar()).rejects.toThrow(/Assinatura obrigatória/);
    expect(banco.rpcs).toHaveLength(0);
  });

  it('não aprova sem foto quando o checklist exige evidência', async () => {
    banco.linhas.maintenance_records = registro({
      responses: [{ checklist_item: { requires_photo: true }, photo_url: null }],
    });

    await expect(aprovar()).rejects.toThrow(/foto de evidência/);
    expect(banco.rpcs).toHaveLength(0);
  });

  it('aprova pela RPC, agenda a próxima pelo intervalo e não envia o aprovador', async () => {
    banco.linhas.maintenance_records = registro();
    const antes = Date.now();

    await aprovar();

    expect(banco.rpcs).toHaveLength(1);
    const { fn, params } = banco.rpcs[0];
    expect(fn).toBe('approve_maintenance_record');
    // O banco grava o aprovador pelo auth.uid(): o cliente não pode informá-lo.
    expect(Object.keys(params).sort()).toEqual(['p_next_due', 'p_record_id', 'p_schedule_id']);
    expect(params.p_schedule_id).toBe('sched-1');
    const dias = (new Date(params.p_next_due as string).getTime() - antes) / 86_400_000;
    expect(Math.round(dias)).toBe(7);
  });

  it('propaga a recusa do banco', async () => {
    banco.linhas.maintenance_records = registro();
    banco.erroRpc = { message: 'Registro já aprovado' };

    await expect(aprovar()).rejects.toMatchObject({ message: 'Registro já aprovado' });
  });
});
