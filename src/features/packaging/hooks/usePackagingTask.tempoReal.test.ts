import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import { usePackagingTask } from './usePackagingTask';

interface Inscricao {
  nome: string;
  specs: Array<{ event?: string; table?: string; filter?: string }>;
  onChange: () => void;
}

const mocks = vi.hoisted(() => ({
  listDefects: vi.fn(),
  getTask: vi.fn(),
  inscricoes: new Map<string, { nome: string; specs: unknown[]; onChange: () => void }>(),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: () => ({ update: () => ({ eq: () => Promise.resolve({ error: null }) }) }) },
}));

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

vi.mock('@/lib/realtimeChannel', () => ({
  useRealtimeChannel: (
    nome: string | (() => string),
    specs: unknown[],
    onChange: () => void,
  ) => {
    const resolvido = typeof nome === 'function' ? nome() : nome;
    mocks.inscricoes.set(resolvido, { nome: resolvido, specs, onChange });
  },
}));

vi.mock('../services/packagingService', () => ({
  packagingService: {
    getTask: (id: string) => mocks.getTask(id),
    listDefects: (id: string) => mocks.listDefects(id),
    assignToMe: vi.fn(),
    updateStatus: vi.fn(),
    registerPackaging: vi.fn(),
    recordDefect: vi.fn(),
  },
}));

function criarWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 0 }, mutations: { retry: false } },
  });
  const wrapper = ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client: queryClient }, children);
  return { wrapper, queryClient };
}

function wrapper() {
  return criarWrapper().wrapper;
}

function inscricaoDeDefeitos(): Inscricao | undefined {
  for (const entrada of mocks.inscricoes.values()) {
    const specs = entrada.specs as Inscricao['specs'];
    if (specs.some((s) => s.table === 'packaging_defects')) {
      return { nome: entrada.nome, specs, onChange: entrada.onChange };
    }
  }
  return undefined;
}

describe('usePackagingTask — defeitos em tempo real', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.inscricoes.clear();
    mocks.listDefects.mockResolvedValue([]);
    mocks.getTask.mockResolvedValue({
      id: 'task-1',
      status: 'packaging',
      received_quantity: 10,
      approved_quantity: 10,
      rejected_quantity: 0,
    });
  });

  it('assina packaging_defects filtrando pela tarefa aberta', async () => {
    renderHook(() => usePackagingTask('task-1'), { wrapper: wrapper() });

    await waitFor(() => expect(inscricaoDeDefeitos()).toBeDefined());
    const inscricao = inscricaoDeDefeitos()!;
    expect(inscricao.nome).toBe('packaging-task-defects-task-1');
    expect(inscricao.specs).toContainEqual({
      event: '*',
      table: 'packaging_defects',
      filter: 'packaging_task_id=eq.task-1',
    });
  });

  it('defeito registrado por outra pessoa entra na lista sem recarregar a tela', async () => {
    mocks.listDefects.mockResolvedValueOnce([]);
    const { result } = renderHook(() => usePackagingTask('task-1'), { wrapper: wrapper() });

    await waitFor(() => expect(mocks.listDefects).toHaveBeenCalledTimes(1));
    expect(result.current.defects).toEqual([]);

    mocks.listDefects.mockResolvedValue([
      { id: 'defeito-1', defect_type: 'scratch', severity: 'minor', decision: 'rework', quantity: 2 },
    ]);
    inscricaoDeDefeitos()!.onChange();

    await waitFor(() => expect(result.current.defects).toHaveLength(1));
    expect(result.current.defects[0]).toMatchObject({ id: 'defeito-1' });
  });

  it('sem tarefa selecionada nao assina nenhuma tabela', () => {
    renderHook(() => usePackagingTask(null), { wrapper: wrapper() });

    expect(inscricaoDeDefeitos()).toBeUndefined();
  });

  // O mesmo INSERT que cria o defeito poe a tarefa em `on_hold` e mexe nas
  // quantidades na mesma transacao. Se o handler invalidar so a lista, o
  // cabecalho (Recebido/Aprovado/Rejeitado), o badge de status e o botao
  // "Marcar como pronto para envio" ficam com o dado velho ao lado da lista
  // fresca — e o operador age como se nada tivesse acontecido.
  it('defeito critico de outra pessoa atualiza o cabecalho e o status da tarefa', async () => {
    const { result } = renderHook(() => usePackagingTask('task-1'), { wrapper: wrapper() });

    await waitFor(() => expect(result.current.task).not.toBeNull());
    expect(result.current.task).toMatchObject({ status: 'packaging', rejected_quantity: 0 });

    mocks.getTask.mockResolvedValue({
      id: 'task-1',
      status: 'on_hold',
      received_quantity: 10,
      approved_quantity: 7,
      rejected_quantity: 3,
    });
    inscricaoDeDefeitos()!.onChange();

    await waitFor(() => expect(result.current.task?.status).toBe('on_hold'));
    expect(result.current.task).toMatchObject({ approved_quantity: 7, rejected_quantity: 3 });
  });

  it('invalida tambem a fila e a timeline do historico da mesma tarefa', async () => {
    const { wrapper: envolver, queryClient } = criarWrapper();
    renderHook(() => usePackagingTask('task-1'), { wrapper: envolver });

    await waitFor(() => expect(inscricaoDeDefeitos()).toBeDefined());
    const invalidar = vi.spyOn(queryClient, 'invalidateQueries');
    inscricaoDeDefeitos()!.onChange();

    const chaves = invalidar.mock.calls.map(([arg]) => JSON.stringify(arg?.queryKey));
    expect(chaves).toEqual([
      JSON.stringify(['packaging-tasks']),
      JSON.stringify(['packaging-task', 'task-1']),
      JSON.stringify(['packaging-task-defects', 'task-1']),
      JSON.stringify(['packaging-audit-timeline', 'task-1']),
    ]);
  });
});
