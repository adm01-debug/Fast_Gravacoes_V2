import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';

const { fromMock, insertMock, updateMock, eqUpdateMock, getUserMock, toastMock } = vi.hoisted(() => ({
  fromMock: vi.fn(),
  insertMock: vi.fn(),
  updateMock: vi.fn(),
  eqUpdateMock: vi.fn(),
  getUserMock: vi.fn(),
  toastMock: { success: vi.fn(), error: vi.fn() },
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: fromMock, auth: { getUser: getUserMock } },
}));
vi.mock('sonner', () => ({ toast: toastMock }));

import {
  usePrimeiraPeca,
  useRegistrarPrimeiraPeca,
  useDecidirPrimeiraPeca,
} from './useFirstPieceApproval';

function wrapper() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client }, children);
}

const peca = (over: Record<string, unknown>) => ({
  id: 'p1', job_id: 'j1', fotos: ['u1/1.jpg'], observacao: null, status: 'pendente',
  registrado_por: 'user-1', registrado_em: '2026-12-16T10:00:00Z',
  decidido_por: null, decidido_em: null, motivo_reprovacao: null, ...over,
});

beforeEach(() => {
  vi.clearAllMocks();
  getUserMock.mockResolvedValue({ data: { user: { id: 'user-1' } } });
  eqUpdateMock.mockResolvedValue({ error: null });
  updateMock.mockReturnValue({ eq: eqUpdateMock });
  insertMock.mockResolvedValue({ error: null });
  fromMock.mockReturnValue({ insert: insertMock, update: updateMock });
});

describe('usePrimeiraPeca (FAST[17])', () => {
  it('peça pendente é a vigente e não libera a produção', async () => {
    const order = vi.fn().mockResolvedValue({ data: [peca({})], error: null });
    const eq = vi.fn(() => ({ order }));
    fromMock.mockReturnValue({ select: vi.fn(() => ({ eq })) });

    const { result } = renderHook(() => usePrimeiraPeca('j1'), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.vigente?.id).toBe('p1');
    expect(result.current.aprovada).toBe(false);
  });

  it('só a peça aprovada libera o fechamento da produção', async () => {
    const order = vi.fn().mockResolvedValue({
      data: [peca({ status: 'aprovada', decidido_por: 'coordenacao', decidido_em: '2026-12-16T11:00:00Z' })],
      error: null,
    });
    const eq = vi.fn(() => ({ order }));
    fromMock.mockReturnValue({ select: vi.fn(() => ({ eq })) });

    const { result } = renderHook(() => usePrimeiraPeca('j1'), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.aprovada).toBe(true);
    expect(result.current.vigente?.status).toBe('aprovada');
  });

  it('peça reprovada não é vigente: o operador precisa registrar outra', async () => {
    const order = vi.fn().mockResolvedValue({
      data: [peca({ status: 'reprovada', motivo_reprovacao: 'cor fora do padrão' })],
      error: null,
    });
    const eq = vi.fn(() => ({ order }));
    fromMock.mockReturnValue({ select: vi.fn(() => ({ eq })) });

    const { result } = renderHook(() => usePrimeiraPeca('j1'), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(result.current.vigente).toBeNull();
    expect(result.current.aprovada).toBe(false);
  });
});

describe('registro e decisão da primeira peça', () => {
  it('registro sem foto é recusado antes de chamar o banco', async () => {
    const { result } = renderHook(() => useRegistrarPrimeiraPeca(), { wrapper: wrapper() });
    await act(async () => {
      await result.current.mutateAsync({ jobId: 'j1', fotos: [] }).catch(() => undefined);
    });
    expect(insertMock).not.toHaveBeenCalled();
    expect(toastMock.error).toHaveBeenCalled();
  });

  it('registro grava as fotos e o autor da sessão', async () => {
    const { result } = renderHook(() => useRegistrarPrimeiraPeca(), { wrapper: wrapper() });
    await act(async () => {
      await result.current.mutateAsync({ jobId: 'j1', fotos: ['u1/1.jpg'], observacao: '  Pantone 186C ' });
    });
    expect(insertMock).toHaveBeenCalledWith({
      job_id: 'j1', fotos: ['u1/1.jpg'], observacao: 'Pantone 186C', registrado_por: 'user-1',
    });
  });

  it('reprovar exige motivo e não toca no banco sem ele', async () => {
    const { result } = renderHook(() => useDecidirPrimeiraPeca(), { wrapper: wrapper() });
    await act(async () => {
      await result.current.mutateAsync({ id: 'p1', aprovada: false, motivo: '   ' }).catch(() => undefined);
    });
    expect(updateMock).not.toHaveBeenCalled();
    expect(toastMock.error).toHaveBeenCalled();
  });

  it('aprovar limpa qualquer motivo anterior', async () => {
    const { result } = renderHook(() => useDecidirPrimeiraPeca(), { wrapper: wrapper() });
    await act(async () => {
      await result.current.mutateAsync({ id: 'p1', aprovada: true });
    });
    expect(updateMock).toHaveBeenCalledWith({ status: 'aprovada', motivo_reprovacao: null });
    expect(eqUpdateMock).toHaveBeenCalledWith('id', 'p1');
  });
});
