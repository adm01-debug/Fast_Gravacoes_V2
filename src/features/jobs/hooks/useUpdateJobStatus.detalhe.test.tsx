import { describe, it, expect, vi } from 'vitest';
import React from 'react';
import { act, renderHook } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { QUERY_KEYS } from '@/lib/queryConfig';
import { useUpdateJobStatus } from './useJobs';

vi.mock('../services/jobsService', () => ({
  jobsService: { updateStatus: vi.fn(async () => ({ id: 'job-1', status: 'paused' })) },
}));

describe('useUpdateJobStatus - leitura do detalhe da OS', () => {
  it('invalida o detalhe da OS alterada, para não reabrir com o status antigo', async () => {
    const client = new QueryClient();
    const chave = [QUERY_KEYS.JOBS, 'byId', 'job-1'];
    client.setQueryData(chave, { id: 'job-1', status: 'production' });
    const { result } = renderHook(() => useUpdateJobStatus(), {
      wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
    });

    await act(async () => {
      await result.current.mutateAsync({ jobId: 'job-1', status: 'paused' });
    });

    expect(client.getQueryState(chave)?.isInvalidated).toBe(true);
  });
});
