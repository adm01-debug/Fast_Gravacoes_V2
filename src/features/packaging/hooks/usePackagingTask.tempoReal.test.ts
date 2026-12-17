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
    getTask: () => Promise.resolve({ id: 'task-1', status: 'in_triage' }),
    listDefects: (id: string) => mocks.listDefects(id),
    assignToMe: vi.fn(),
    updateStatus: vi.fn(),
    registerPackaging: vi.fn(),
    recordDefect: vi.fn(),
  },
}));

function wrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 0 }, mutations: { retry: false } },
  });
  return ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client: queryClient }, children);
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
});
