import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';

/**
 * A.4.62 / g18 — encerramento da abnormalidade pela gestão.
 *
 * A policy de UPDATE "Autor ou gestao atualiza registro autonomo" existe em
 * produção desde 20261207170000 (conferida no snapshot do banco vivo em
 * `origin/contexto`) e nenhuma linha do aplicativo chamava `.update` nesta
 * tabela: a abnormalidade apontada no turno ficava no painel para sempre.
 * Este teste prova o que vai ao banco quando a gestão encerra.
 */

const { update, eq } = vi.hoisted(() => ({ update: vi.fn(), eq: vi.fn() }));

vi.mock('sonner', () => ({
  toast: Object.assign(vi.fn(), {
    success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn(), dismiss: vi.fn(),
  }),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (tabela: string) => ({
      update: (patch: Record<string, unknown>) => {
        update(tabela, patch);
        return {
          eq: (coluna: string, valor: string) => {
            eq(coluna, valor);
            return { select: () => ({ single: async () => ({ data: { id: valor }, error: null }) }) };
          },
        };
      },
    }),
  },
}));

import { EncerrarAbnormalidadeDialog } from './EncerrarAbnormalidadeDialog';
import type { AbnormalidadeAutonoma } from '@/hooks/useManutencaoAutonoma';

const ABNORMALIDADE: AbnormalidadeAutonoma = {
  check_id: 'check-1',
  machine_id: 'maq-1',
  machine_name: 'Silk 01',
  operator_id: 'op-1',
  completed_at: '2026-12-16T13:45:00.000Z',
  notes: 'Vazamento de ar na mangueira',
};

function montar(aoFechar = vi.fn()) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <EncerrarAbnormalidadeDialog abnormalidade={ABNORMALIDADE} aoFechar={aoFechar} />
    </QueryClientProvider>,
  );
  return aoFechar;
}

beforeEach(() => {
  update.mockClear();
  eq.mockClear();
});

describe('EncerrarAbnormalidadeDialog', () => {
  it('encerra o registro e soma a nota da gestão à observação do operador', async () => {
    const aoFechar = montar();

    fireEvent.change(screen.getByLabelText('O que foi feito'), {
      target: { value: 'Mangueira trocada e pressão conferida.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Encerrar abnormalidade' }));

    await waitFor(() => expect(update).toHaveBeenCalledTimes(1));
    expect(update).toHaveBeenCalledWith('autonomous_maintenance_checks', {
      status: 'concluido',
      abnormality_found: false,
      notes: 'Vazamento de ar na mangueira\nEncerrada pela gestão: Mangueira trocada e pressão conferida.',
    });
    expect(eq).toHaveBeenCalledWith('id', 'check-1');
    await waitFor(() => expect(aoFechar).toHaveBeenCalled());
  });

  it('sem dizer o que foi feito, não encerra nada', () => {
    montar();

    fireEvent.click(screen.getByRole('button', { name: 'Encerrar abnormalidade' }));

    expect(update).not.toHaveBeenCalled();
    expect(screen.getByText('Descreva o que foi feito')).toBeInTheDocument();
  });

  it('mostra a observação do operador antes de encerrar', () => {
    montar();

    expect(screen.getByText('Vazamento de ar na mangueira')).toBeInTheDocument();
  });
});
