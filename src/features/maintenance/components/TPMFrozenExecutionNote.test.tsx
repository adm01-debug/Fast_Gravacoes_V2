import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const estado = vi.hoisted(() => ({
  resposta: { data: null as unknown, error: null as null | { message: string } },
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => {
      const b: Record<string, unknown> = {};
      Object.assign(b, {
        select: () => b,
        eq: () => b,
        maybeSingle: () => Promise.resolve(estado.resposta),
      });
      return b;
    },
  },
}));

import { TPMFrozenExecutionNote } from './TPMFrozenExecutionNote';

function renderizar(notas: string | null) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <TPMFrozenExecutionNote recordId="r1" currentNotes={notas} />
    </QueryClientProvider>,
  );
}

describe('TPMFrozenExecutionNote', () => {
  beforeEach(() => {
    estado.resposta = { data: null, error: null };
  });

  it('não mostra nada enquanto a execução não foi aprovada (sem cópia congelada)', async () => {
    const { container } = renderizar('x');
    await waitFor(() => expect(container.textContent).toBe(''));
  });

  it('mostra a data do congelamento quando a observação é a mesma', async () => {
    estado.resposta = { data: { id: 'r1', status: 'approved', notes: 'ok', finished_at: null, created_at: '2026-12-09T12:00:00Z' }, error: null };
    renderizar(' ok ');
    expect(await screen.findByText(/Congelada na aprovação em/)).toBeInTheDocument();
    expect(screen.queryByText(/foi alterada depois/)).toBeNull();
  });

  it('avisa quando a observação mudou depois da aprovação', async () => {
    estado.resposta = { data: { id: 'r1', status: 'approved', notes: 'versão 1', finished_at: null, created_at: null }, error: null };
    renderizar('versão 2');
    expect(await screen.findByText(/foi alterada depois da aprovação/)).toBeInTheDocument();
  });

  it('avisa quando a leitura falha', async () => {
    estado.resposta = { data: null, error: { message: 'boom' } };
    renderizar('x');
    expect(await screen.findByRole('alert')).toHaveTextContent(/Não foi possível ler/);
  });
});
