import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const estado = vi.hoisted(() => ({
  audit: { data: [] as unknown[], error: null as null | { message: string } },
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (tabela: string) => {
      const b: Record<string, unknown> = {};
      Object.assign(b, {
        select: () => b,
        eq: () => b,
        order: () => Promise.resolve(estado.audit),
        in: () => Promise.resolve({ data: [{ id: 'u1', full_name: 'Ana Souza' }], error: null }),
      });
      if (tabela === 'profiles') return b;
      return b;
    },
  },
}));

import { JobStatusAuditLegacy } from './JobStatusAuditLegacy';

function renderizar() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <JobStatusAuditLegacy jobId="j1" />
    </QueryClientProvider>,
  );
}

describe('JobStatusAuditLegacy', () => {
  beforeEach(() => {
    estado.audit = { data: [], error: null };
  });

  it('não mostra nada quando não há histórico (ou a RLS devolve vazio)', async () => {
    const { container } = renderizar();
    await waitFor(() => expect(container.querySelector('section')).toBeNull());
    expect(screen.queryByText(/Histórico antigo/)).toBeNull();
  });

  it('mostra status, produção e perdas antes/depois e quem alterou', async () => {
    estado.audit = {
      data: [
        {
          id: 'a1',
          job_id: 'j1',
          old_status: 'in_progress',
          new_status: 'finished',
          old_produced_quantity: 100,
          new_produced_quantity: 120,
          old_lost_pieces: 5,
          new_lost_pieces: 5,
          changed_by: 'u1',
          changed_at: '2026-05-10T12:00:00Z',
        },
      ],
      error: null,
    };
    renderizar();
    await waitFor(() => expect(screen.getByText(/in_progress → finished/)).toBeInTheDocument());
    expect(screen.getByText(/Produzido: 100 → 120/)).toBeInTheDocument();
    expect(screen.queryByText(/Perdas:/)).toBeNull();
    expect(screen.getByText(/Ana Souza/)).toBeInTheDocument();
  });

  it('avisa quando a leitura falha, sem fingir histórico vazio', async () => {
    estado.audit = { data: [], error: { message: 'boom' } };
    renderizar();
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(/Não foi possível ler/));
  });
});
