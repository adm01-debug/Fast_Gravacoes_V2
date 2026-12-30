import { describe, it, expect, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

// A grade monta o bloco de retrabalho via useJobReworkChain; aqui a OS não tem
// pai nem filhas, então as duas leituras devolvem vazio.
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: () => Promise.resolve({ data: null, error: null }),
          order: () => Promise.resolve({ data: [], error: null }),
        }),
      }),
    }),
  },
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string) => k }),
}));

vi.mock('@/features/jobs', () => ({}));

import { JobInfoGrid } from './JobInfoGrid';
import type { DbJob } from '@/features/jobs';

function jobDaGrade(overrides: Partial<DbJob>): DbJob {
  return {
    id: 'job-1',
    client: 'Cliente X',
    product: 'Caneca',
    gravure_color: null,
    estimated_duration: 60,
    scheduled_date: null,
    start_time: null,
    end_time: null,
    parent_job_id: null,
    rework_reason: null,
    loss_category: null,
    ...overrides,
  } as unknown as DbJob;
}

function renderizar(job: DbJob) {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <JobInfoGrid job={job} />
    </QueryClientProvider>,
  );
}

describe('JobInfoGrid — motivo da perda', () => {
  it('mostra o motivo da perda gravado pelo ERP', async () => {
    renderizar(jobDaGrade({ loss_category: 'Quebra no manuseio' }));

    await waitFor(() => expect(screen.getByText('Motivo da perda')).toBeTruthy());
    expect(screen.getByText('Quebra no manuseio')).toBeTruthy();
  });

  it('não mostra o bloco quando a OS não tem motivo de perda', async () => {
    renderizar(jobDaGrade({ loss_category: null }));

    await waitFor(() => expect(screen.getByText('jobs.client')).toBeTruthy());
    expect(screen.queryByText('Motivo da perda')).toBeNull();
  });

  it('não mostra o bloco quando o motivo vem só com espaços', async () => {
    renderizar(jobDaGrade({ loss_category: '   ' }));

    await waitFor(() => expect(screen.getByText('jobs.client')).toBeTruthy());
    expect(screen.queryByText('Motivo da perda')).toBeNull();
  });
});
