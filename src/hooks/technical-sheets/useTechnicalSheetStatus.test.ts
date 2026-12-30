import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import { useTechnicalSheetStatus } from './useTechnicalSheetStatus';

const mocks = vi.hoisted(() => ({
  update: vi.fn(),
  eq: vi.fn(),
  select: vi.fn(),
  from: vi.fn(),
  getUser: vi.fn(),
  toast: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    auth: { getUser: mocks.getUser },
    from: (tabela: string) => {
      mocks.from(tabela);
      return { update: mocks.update };
    },
  },
}));

vi.mock('sonner', () => {
  const fn = Object.assign((...a: unknown[]) => mocks.toast(...a), {
    error: (...a: unknown[]) => mocks.toast(...a),
    success: (...a: unknown[]) => mocks.toast(...a),
    warning: (...a: unknown[]) => mocks.toast(...a),
    info: (...a: unknown[]) => mocks.toast(...a),
    dismiss: vi.fn(),
  });
  return { toast: fn };
});

function renderStatusHook() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const invalidate = vi.spyOn(queryClient, 'invalidateQueries');
  const wrapper = ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client: queryClient }, children);
  return { ...renderHook(() => useTechnicalSheetStatus(), { wrapper }), invalidate };
}

describe('useTechnicalSheetStatus', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getUser.mockResolvedValue({ data: { user: { id: 'coord-1' } }, error: null });
    mocks.select.mockResolvedValue({ data: [{ id: 'sheet-1' }], error: null });
    mocks.eq.mockImplementation(() => ({ select: mocks.select }));
    mocks.update.mockImplementation(() => ({ eq: mocks.eq }));
  });

  it('publica a ficha gravando status published na linha certa', async () => {
    const { result } = renderStatusHook();

    result.current.setStatus.mutate({ id: 'sheet-1', status: 'published' });

    await waitFor(() => expect(result.current.setStatus.isSuccess).toBe(true));
    expect(mocks.from).toHaveBeenCalledWith('technical_sheets');
    expect(mocks.update).toHaveBeenCalledWith({ status: 'published', updated_by: 'coord-1' });
    expect(mocks.eq).toHaveBeenCalledWith('id', 'sheet-1');
    expect(mocks.toast).toHaveBeenCalledWith('Ficha homologada!');
  });

  it('invalida as queries da ficha para a tela sair de rascunho', async () => {
    const { result, invalidate } = renderStatusHook();

    result.current.setStatus.mutate({ id: 'sheet-1', status: 'published' });

    await waitFor(() => expect(result.current.setStatus.isSuccess).toBe(true));
    const chaves = invalidate.mock.calls.map(([arg]) => (arg as { queryKey: string[] }).queryKey);
    expect(chaves).toEqual([['technical-sheets'], ['technical-sheet'], ['technical-sheet-audit']]);
  });

  it('marca revisão gravando review_needed', async () => {
    const { result } = renderStatusHook();

    result.current.setStatus.mutate({ id: 'sheet-2', status: 'review_needed' });

    await waitFor(() => expect(result.current.setStatus.isSuccess).toBe(true));
    expect(mocks.update).toHaveBeenCalledWith({ status: 'review_needed', updated_by: 'coord-1' });
    expect(mocks.toast).toHaveBeenCalledWith('Ficha marcada para revisão!');
  });

  it('avisa o erro quando a policy recusa a gravação', async () => {
    mocks.select.mockResolvedValue({ data: null, error: new Error('new row violates row-level security policy') });
    const { result } = renderStatusHook();

    result.current.setStatus.mutate({ id: 'sheet-1', status: 'published' });

    await waitFor(() => expect(result.current.setStatus.isError).toBe(true));
    expect(mocks.toast).toHaveBeenCalledWith(
      'Erro ao alterar status',
      expect.objectContaining({ description: expect.any(String) }),
    );
  });

  it('não mente sucesso quando a policy filtra a linha sem erro', async () => {
    mocks.select.mockResolvedValue({ data: [], error: null });
    const { result, invalidate } = renderStatusHook();

    result.current.setStatus.mutate({ id: 'sheet-1', status: 'published' });

    await waitFor(() => expect(result.current.setStatus.isError).toBe(true));
    expect(mocks.toast).toHaveBeenCalledWith(
      'Erro ao alterar status',
      expect.objectContaining({ description: expect.any(String) }),
    );
    expect(mocks.toast).not.toHaveBeenCalledWith('Ficha homologada!');
    expect(invalidate).not.toHaveBeenCalled();
  });
});
