import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';

// Calendários leem a janela visível: OS finalizada antiga não está na lista
// recente (30 dias) e sumia ao navegar para meses passados.

const { getAllMock, filtros, janela } = vi.hoisted(() => ({
  getAllMock: vi.fn(),
  filtros: [] as Array<[string, string, string]>,
  janela: { data: [] as unknown[], error: null as { message: string } | null },
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => {
      const q = {
        select: () => q,
        order: () => q,
        gte: (col: string, v: string) => (filtros.push(['gte', col, v]), q),
        lte: (col: string, v: string) => (filtros.push(['lte', col, v]), q),
        range: () => Promise.resolve(janela),
        then: (ok: (r: { data: unknown[]; error: null }) => unknown) => Promise.resolve({ data: [], error: null }).then(ok),
      };
      return q;
    },
  },
}));
vi.mock('../services/jobsService', () => ({ jobsService: { getAll: getAllMock } }));
vi.mock('../../production/services/machinesService', () => ({ machinesService: { getAll: vi.fn().mockResolvedValue([]) } }));
vi.mock('@/features/auth', () => ({ useAuth: () => ({ user: { id: 'u1' } }) }));

import { useSchedulingData } from './useSchedulingData';

const mesPassado = { start: '2026-09-28', end: '2026-11-01' };
const antiga = { id: 'antiga', status: 'finished', scheduled_date: '2026-10-05' };
const aberta = { id: 'aberta', status: 'queue', scheduled_date: '2026-12-20' };

const renderizar = (intervalo?: { start: string; end: string }) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return renderHook(() => useSchedulingData(intervalo), {
    wrapper: ({ children }) => React.createElement(QueryClientProvider, { client }, children),
  });
};

describe('useSchedulingData com intervalo', () => {
  beforeEach(() => {
    getAllMock.mockReset().mockResolvedValue([aberta]);
    filtros.length = 0;
    janela.data = [antiga, aberta];
    janela.error = null;
  });

  it('traz a OS finalizada antiga do mês passado, sem repetir a que já era recente', async () => {
    const { result } = renderizar(mesPassado);

    await waitFor(() => expect(result.current.jobs.map((j) => j.id)).toEqual(['aberta', 'antiga']));
    expect(filtros).toEqual([
      ['gte', 'scheduled_date', '2026-09-28'],
      ['lte', 'scheduled_date', '2026-11-01'],
    ]);
    expect(result.current.isLoadingJobs).toBe(false);
  });

  it('sem intervalo não lê janela nenhuma', async () => {
    const { result } = renderizar();

    await waitFor(() => expect(result.current.jobs.map((j) => j.id)).toEqual(['aberta']));
    expect(filtros).toEqual([]);
  });
});
