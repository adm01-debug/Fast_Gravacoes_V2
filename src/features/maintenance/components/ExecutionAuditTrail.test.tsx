import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ExecutionAuditTrail } from './ExecutionAuditTrail';

const { fromMock } = vi.hoisted(() => ({ fromMock: vi.fn() }));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: fromMock },
}));

function resposta(resultado: { data?: unknown; error?: unknown }) {
  const chain = {
    select: () => chain,
    eq: () => chain,
    order: () => chain,
    limit: () => Promise.resolve(resultado),
  };
  return chain;
}

function wrapper({ children }: { children: React.ReactNode }) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

describe('ExecutionAuditTrail', () => {
  beforeEach(() => fromMock.mockReset());

  it('mostra a mudanca de status com o rotulo em portugues', async () => {
    fromMock.mockReturnValue(
      resposta({
        data: [
          {
            id: 'l1',
            field_name: 'status',
            old_value: 'pending',
            new_value: 'approved',
            created_at: '2026-12-05T12:00:00.000Z',
            changed_by: 'u1',
          },
        ],
        error: null,
      }),
    );

    render(<ExecutionAuditTrail recordId="r1" />, { wrapper });

    expect(await screen.findByText('Status')).toBeInTheDocument();
    expect(screen.getByText('Pendente')).toBeInTheDocument();
    expect(screen.getByText('Aprovada')).toBeInTheDocument();
  });

  it('explica que a trilha comeca vazia em vez de dizer que falhou', async () => {
    fromMock.mockReturnValue(resposta({ data: [], error: null }));

    render(<ExecutionAuditTrail recordId="r1" />, { wrapper });

    expect(await screen.findByText(/Nenhuma alteração registrada/)).toBeInTheDocument();
  });

  it('erro de leitura nao aparece como trilha vazia', async () => {
    fromMock.mockReturnValue(resposta({ data: null, error: { message: 'permission denied' } }));

    render(<ExecutionAuditTrail recordId="r1" />, { wrapper });

    expect(await screen.findByText(/Não foi possível ler a trilha/)).toBeInTheDocument();
    expect(screen.queryByText(/Nenhuma alteração registrada/)).not.toBeInTheDocument();
  });
});
