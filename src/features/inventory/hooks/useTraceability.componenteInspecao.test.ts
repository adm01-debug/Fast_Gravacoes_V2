import { describe, it, expect, vi, beforeEach, Mock } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';

vi.mock('@/lib/realtimeChannel', () => ({
  useRealtimeChannel: vi.fn(),
  usePresenceChannel: vi.fn(() => null),
  __resetRealtimeRegistryForTests: vi.fn(),
}));

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() },
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: vi.fn() },
}));

import { useTraceabilityMutations } from './useTraceability';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

function createWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } },
  });
  return ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client: queryClient }, children);
}

// `row` null = policy barrou: PostgREST devolve 204 sem linha e sem erro.
function mockWriteReturning(verbo: 'update' | 'delete', row: { id: string } | null) {
  const maybeSingle = vi.fn().mockResolvedValue({ data: row, error: null });
  const select = vi.fn(() => ({ maybeSingle }));
  const eq = vi.fn(() => ({ select }));
  const acao = vi.fn(() => ({ eq }));
  (supabase.from as unknown as Mock).mockReturnValue({ [verbo]: acao });
  return { acao, eq, select, maybeSingle };
}

describe('useTraceabilityMutations — corrigir e excluir componente e inspeção', () => {
  beforeEach(() => vi.clearAllMocks());

  it('updateComponent falha quando nenhuma linha é alterada e não confirma sucesso', async () => {
    const { select } = mockWriteReturning('update', null);
    const { result } = renderHook(() => useTraceabilityMutations(), { wrapper: createWrapper() });

    await expect(
      result.current.updateComponent.mutateAsync({ id: 'comp-1', lot_id: 'lot-1', quantity_used: 5 })
    ).rejects.toThrow('Nenhum componente foi alterado');

    expect(select).toHaveBeenCalledWith('id');
    expect(toast.success).not.toHaveBeenCalled();
  });

  it('updateComponent grava sem enviar lot_id como coluna e confirma com a linha alterada', async () => {
    const { acao, eq } = mockWriteReturning('update', { id: 'comp-1' });
    const { result } = renderHook(() => useTraceabilityMutations(), { wrapper: createWrapper() });

    await act(async () => {
      await result.current.updateComponent.mutateAsync({ id: 'comp-1', lot_id: 'lot-1', component_name: 'Tinta Azul', quantity_used: 7 });
    });

    expect(acao).toHaveBeenCalledWith({ component_name: 'Tinta Azul', quantity_used: 7 });
    expect(eq).toHaveBeenCalledWith('id', 'comp-1');
    expect(toast.success).toHaveBeenCalledWith('Componente atualizado');
  });

  it('deleteComponent falha quando nenhuma linha é excluída', async () => {
    const { select } = mockWriteReturning('delete', null);
    const { result } = renderHook(() => useTraceabilityMutations(), { wrapper: createWrapper() });

    await expect(
      result.current.deleteComponent.mutateAsync({ id: 'comp-1', lot_id: 'lot-1' })
    ).rejects.toThrow('Nenhum componente foi excluído');

    expect(select).toHaveBeenCalledWith('id');
    expect(toast.success).not.toHaveBeenCalled();
  });

  it('deleteComponent confirma quando a linha excluída volta', async () => {
    const { eq } = mockWriteReturning('delete', { id: 'comp-1' });
    const { result } = renderHook(() => useTraceabilityMutations(), { wrapper: createWrapper() });

    await act(async () => {
      await result.current.deleteComponent.mutateAsync({ id: 'comp-1', lot_id: 'lot-1' });
    });

    expect(eq).toHaveBeenCalledWith('id', 'comp-1');
    expect(toast.success).toHaveBeenCalledWith('Componente excluído');
  });

  it('updateInspection falha quando nenhuma linha é alterada', async () => {
    mockWriteReturning('update', null);
    const { result } = renderHook(() => useTraceabilityMutations(), { wrapper: createWrapper() });

    await expect(
      result.current.updateInspection.mutateAsync({ id: 'insp-1', lot_id: 'lot-1', result: 'rejected' })
    ).rejects.toThrow('Nenhuma inspeção foi alterada');

    expect(toast.success).not.toHaveBeenCalled();
  });

  it('updateInspection corrige o resultado e confirma com a linha alterada', async () => {
    const { acao } = mockWriteReturning('update', { id: 'insp-1' });
    const { result } = renderHook(() => useTraceabilityMutations(), { wrapper: createWrapper() });

    await act(async () => {
      await result.current.updateInspection.mutateAsync({ id: 'insp-1', lot_id: 'lot-1', result: 'rejected', defects_found: 3 });
    });

    expect(acao).toHaveBeenCalledWith({ result: 'rejected', defects_found: 3 });
    expect(toast.success).toHaveBeenCalledWith('Inspeção atualizada');
  });

  it('deleteInspection falha quando nenhuma linha é excluída', async () => {
    mockWriteReturning('delete', null);
    const { result } = renderHook(() => useTraceabilityMutations(), { wrapper: createWrapper() });

    await expect(
      result.current.deleteInspection.mutateAsync({ id: 'insp-1', lot_id: 'lot-1' })
    ).rejects.toThrow('Nenhuma inspeção foi excluída');

    expect(toast.success).not.toHaveBeenCalled();
  });

  it('deleteInspection confirma quando a linha excluída volta', async () => {
    const { eq } = mockWriteReturning('delete', { id: 'insp-1' });
    const { result } = renderHook(() => useTraceabilityMutations(), { wrapper: createWrapper() });

    await act(async () => {
      await result.current.deleteInspection.mutateAsync({ id: 'insp-1', lot_id: 'lot-1' });
    });

    expect(eq).toHaveBeenCalledWith('id', 'insp-1');
    expect(toast.success).toHaveBeenCalledWith('Inspeção excluída');
  });
});
