import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';

const supabaseState = vi.hoisted(() => ({
  parent: { data: null as unknown, error: null as unknown },
  children: { data: [] as unknown[], error: null as unknown },
  childrenPending: false,
}));

// O hook faz duas leituras na mesma tabela: a OS pai por `id` e as filhas por
// `parent_job_id`. A coluna do `eq` é o que distingue uma da outra.
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => ({
      select: () => ({
        eq: (column: string) =>
          column === 'id'
            ? { maybeSingle: () => Promise.resolve(supabaseState.parent) }
            : {
                order: () =>
                  supabaseState.childrenPending
                    ? new Promise(() => {})
                    : Promise.resolve(supabaseState.children),
              },
      }),
    }),
  },
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string) => k }),
}));

// Só os tipos vêm do barril de jobs; o runtime não precisa dele nesta suíte.
vi.mock('@/features/jobs', () => ({}));

import { useJobReworkChain, parseReworkReason } from './useJobReworkChain';
import { JobInfoGrid } from '@/components/jobs/JobInfoGrid';
import type { Job } from '../services/jobsService';

const REASON_TRIGGER =
  'RETRABALHO-EMB:11111111-1111-1111-1111-111111111111 | Defeito: Risco na superfície | Severidade: alta | Obs: conferir lote';

const PARENT_JOB = {
  id: 'job-pai',
  order_number: 'OS-100',
  status: 'production',
  rework_reason: null,
  created_at: '2026-01-01T10:00:00Z',
};

const CHILD_JOB = {
  id: 'job-filha',
  order_number: 'OS-100-RW-abc123',
  status: 'queue',
  rework_reason: REASON_TRIGGER,
  created_at: '2026-01-02T10:00:00Z',
};

function makeWrapper() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client }, children);
}

type ChainJob = Pick<Job, 'id' | 'parent_job_id' | 'rework_reason'>;

function jobStub(overrides: Partial<ChainJob>): ChainJob {
  return {
    id: 'job-filha',
    parent_job_id: null,
    rework_reason: null,
    ...overrides,
  };
}

// O JobInfoGrid recebe a OS inteira; só estes campos entram nos blocos novos.
function gridJob(overrides: Partial<Job>): Job {
  return {
    id: 'job-filha',
    client: 'Cliente X',
    product: 'Caneca',
    gravure_color: null,
    estimated_duration: 60,
    scheduled_date: null,
    start_time: null,
    end_time: null,
    parent_job_id: null,
    rework_reason: null,
    ...overrides,
  } as unknown as Job;
}

beforeEach(() => {
  supabaseState.parent = { data: null, error: null };
  supabaseState.children = { data: [], error: null };
  supabaseState.childrenPending = false;
});

describe('parseReworkReason', () => {
  it('separa defeito, severidade e obs do motivo gravado pelo trigger', () => {
    expect(parseReworkReason(REASON_TRIGGER)).toEqual({
      defectType: 'Risco na superfície',
      severity: 'alta',
      notes: 'conferir lote',
      raw: 'Defeito: Risco na superfície | Severidade: alta | Obs: conferir lote',
    });
  });

  it('devolve o motivo inteiro quando foi escrito à mão, sem os rótulos', () => {
    const parsed = parseReworkReason('Cliente recusou a cor do brinde');
    expect(parsed).toEqual({
      defectType: null,
      severity: null,
      notes: null,
      raw: 'Cliente recusou a cor do brinde',
    });
  });

  it('mantém a observação inteira quando o operador usa `|` dentro do texto', () => {
    const parsed = parseReworkReason(
      'RETRABALHO-EMB:abc | Defeito: Risco | Severidade: alta | Obs: conferir lote | avisar cliente',
    );
    expect(parsed?.defectType).toBe('Risco');
    expect(parsed?.notes).toBe('conferir lote | avisar cliente');
  });

  it('trata motivo vazio como ausente', () => {
    expect(parseReworkReason(null)).toBeNull();
    expect(parseReworkReason('   ')).toBeNull();
  });
});

describe('useJobReworkChain', () => {
  it('carrega a OS pai e o defeito quando a OS é de retrabalho', async () => {
    supabaseState.parent = { data: PARENT_JOB, error: null };

    const { result } = renderHook(
      () => useJobReworkChain(jobStub({ parent_job_id: 'job-pai', rework_reason: REASON_TRIGGER })),
      { wrapper: makeWrapper() },
    );

    await waitFor(() => expect(result.current.parentJob?.order_number).toBe('OS-100'));
    expect(result.current.isRework).toBe(true);
    expect(result.current.reason?.defectType).toBe('Risco na superfície');
    expect(result.current.reason?.severity).toBe('alta');
    expect(result.current.reworkJobs).toEqual([]);
  });

  it('lista os retrabalhos gerados pela OS original', async () => {
    supabaseState.children = { data: [CHILD_JOB], error: null };

    const { result } = renderHook(() => useJobReworkChain(jobStub({ id: 'job-pai' })), {
      wrapper: makeWrapper(),
    });

    await waitFor(() => expect(result.current.reworkJobs).toHaveLength(1));
    expect(result.current.reworkJobs[0].order_number).toBe('OS-100-RW-abc123');
    expect(result.current.isRework).toBe(false);
    expect(result.current.parentJob).toBeNull();
  });

  it('marca erro quando a leitura da OS pai falha', async () => {
    supabaseState.parent = { data: null, error: { message: 'permission denied' } };

    const { result } = renderHook(
      () => useJobReworkChain(jobStub({ parent_job_id: 'job-pai', rework_reason: REASON_TRIGGER })),
      { wrapper: makeWrapper() },
    );

    await waitFor(() => expect(result.current.isParentError).toBe(true));
    expect(result.current.parentJob).toBeNull();
  });
});

describe('JobInfoGrid — vínculo de retrabalho', () => {
  it('mostra de qual OS o retrabalho veio e o defeito que o gerou', async () => {
    supabaseState.parent = { data: PARENT_JOB, error: null };

    render(
      React.createElement(
        QueryClientProvider,
        { client: new QueryClient({ defaultOptions: { queries: { retry: false } } }) },
        React.createElement(JobInfoGrid, {
          job: gridJob({ parent_job_id: 'job-pai', rework_reason: REASON_TRIGGER }),
        }),
      ),
    );

    expect(screen.getByText('Retrabalho da OS')).toBeTruthy();
    await waitFor(() => expect(screen.getByText('OS-100')).toBeTruthy());
    expect(screen.getByText(/Defeito: Risco na superfície/)).toBeTruthy();
    expect(screen.getByText(/Severidade: alta/)).toBeTruthy();
  });

  it('mostra na OS original a lista de retrabalhos gerados', async () => {
    supabaseState.children = { data: [CHILD_JOB], error: null };

    render(
      React.createElement(
        QueryClientProvider,
        { client: new QueryClient({ defaultOptions: { queries: { retry: false } } }) },
        React.createElement(JobInfoGrid, { job: gridJob({ id: 'job-pai' }) }),
      ),
    );

    await waitFor(() => expect(screen.getByText('Retrabalhos gerados (1)')).toBeTruthy());
    expect(screen.getByText(/OS-100-RW-abc123/)).toBeTruthy();
    expect(screen.getByText(/Risco na superfície/)).toBeTruthy();
  });

  it('avisa que os retrabalhos da OS ainda estão carregando', () => {
    supabaseState.parent = { data: PARENT_JOB, error: null };
    supabaseState.childrenPending = true;

    render(
      React.createElement(
        QueryClientProvider,
        { client: new QueryClient({ defaultOptions: { queries: { retry: false } } }) },
        React.createElement(JobInfoGrid, {
          job: gridJob({ parent_job_id: 'job-pai', rework_reason: REASON_TRIGGER }),
        }),
      ),
    );

    expect(screen.getByText('Carregando retrabalhos desta OS...')).toBeTruthy();
  });

  it('não mostra bloco de retrabalho em OS sem pai nem filhas', async () => {
    render(
      React.createElement(
        QueryClientProvider,
        { client: new QueryClient({ defaultOptions: { queries: { retry: false } } }) },
        React.createElement(JobInfoGrid, { job: gridJob({}) }),
      ),
    );

    await waitFor(() => expect(screen.queryByText(/Carregando retrabalhos/)).toBeNull());
    expect(screen.queryByText('Retrabalho da OS')).toBeNull();
    expect(screen.queryByText(/Retrabalhos gerados/)).toBeNull();
  });

  it('avisa quando não consegue carregar a OS de origem', async () => {
    supabaseState.parent = { data: null, error: { message: 'permission denied' } };

    render(
      React.createElement(
        QueryClientProvider,
        { client: new QueryClient({ defaultOptions: { queries: { retry: false } } }) },
        React.createElement(JobInfoGrid, {
          job: gridJob({ parent_job_id: 'job-pai', rework_reason: REASON_TRIGGER }),
        }),
      ),
    );

    await waitFor(() =>
      expect(screen.getByText('Não foi possível carregar a OS de origem')).toBeTruthy(),
    );
  });
});
