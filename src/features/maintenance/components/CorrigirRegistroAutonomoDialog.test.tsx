import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';

/**
 * A.4.62 / g18 — correção do registro já gravado.
 *
 * A tela só inseria (`.insert` em src/hooks/useManutencaoAutonoma.ts): item
 * marcado errado ficava errado para sempre, mesmo com a policy de UPDATE
 * ("Autor ou gestao atualiza registro autonomo") viva em produção desde
 * 20261207170000. Este teste prova a correção ponta a ponta até o payload que
 * vai ao banco, inclusive o recálculo de status/abnormality_found.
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
            return {
              select: () => ({
                single: async () => ({
                  data: { id: valor, abnormality_found: patch.abnormality_found },
                  error: null,
                }),
              }),
            };
          },
        };
      },
    }),
  },
}));

import { CorrigirRegistroAutonomoDialog } from './CorrigirRegistroAutonomoDialog';
import type { RegistroAutonomo } from '@/hooks/useManutencaoAutonoma';

const REGISTRO: RegistroAutonomo = {
  id: 'check-1',
  machine_id: 'maq-1',
  operator_id: 'op-1',
  template_id: 'tpl-1',
  shift: 'manha',
  status: 'abnormalidade',
  abnormality_found: true,
  notes: 'Marquei errado',
  completed_at: '2026-12-16T13:45:00.000Z',
  responses: [
    { item_id: 'limpeza', label: 'Limpeza da mesa', status: 'nao_ok', valor: null, unidade: null },
    { item_id: 'pressao', label: 'Pressão da linha', status: 'ok', valor: 5, unidade: 'bar' },
  ],
};

function montar(aoFechar = vi.fn()) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <CorrigirRegistroAutonomoDialog registro={REGISTRO} aoFechar={aoFechar} />
    </QueryClientProvider>,
  );
  return aoFechar;
}

beforeEach(() => {
  update.mockClear();
  eq.mockClear();
});

describe('CorrigirRegistroAutonomoDialog', () => {
  it('corrigir o item marcado errado grava as respostas e encerra a abnormalidade do registro', async () => {
    const aoFechar = montar();

    fireEvent.click(screen.getByRole('button', { name: 'OK — Limpeza da mesa' }));
    fireEvent.change(screen.getByLabelText('Observações'), { target: { value: 'Item estava OK.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar correção' }));

    await waitFor(() => expect(update).toHaveBeenCalledTimes(1));
    expect(update).toHaveBeenCalledWith('autonomous_maintenance_checks', {
      responses: [
        { item_id: 'limpeza', label: 'Limpeza da mesa', status: 'ok', valor: null, unidade: null },
        { item_id: 'pressao', label: 'Pressão da linha', status: 'ok', valor: 5, unidade: 'bar' },
      ],
      status: 'concluido',
      abnormality_found: false,
      notes: 'Item estava OK.',
    });
    expect(eq).toHaveBeenCalledWith('id', 'check-1');
    await waitFor(() => expect(aoFechar).toHaveBeenCalled());
  });

  it('marcar um item como não OK devolve o registro para abnormalidade', async () => {
    montar();

    fireEvent.click(screen.getByRole('button', { name: 'OK — Limpeza da mesa' }));
    expect(screen.getByText('ficará como concluído')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Não OK — Pressão da linha' }));
    expect(screen.getByText('ficará como abnormalidade')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Salvar correção' }));

    await waitFor(() => expect(update).toHaveBeenCalledTimes(1));
    expect(update.mock.calls[0][1]).toMatchObject({ status: 'abnormalidade', abnormality_found: true });
  });

  it('corrige a medida digitada errada, mantendo a unidade do registro', async () => {
    montar();

    fireEvent.change(screen.getByLabelText('Medida de Pressão da linha'), { target: { value: '9' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar correção' }));

    await waitFor(() => expect(update).toHaveBeenCalledTimes(1));
    const respostas = (update.mock.calls[0][1] as { responses: Array<Record<string, unknown>> }).responses;
    expect(respostas[1]).toEqual({
      item_id: 'pressao', label: 'Pressão da linha', status: 'ok', valor: 9, unidade: 'bar',
    });
  });

  it('observação apagada vira nulo, não string vazia', async () => {
    montar();

    fireEvent.change(screen.getByLabelText('Observações'), { target: { value: '   ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar correção' }));

    await waitFor(() => expect(update).toHaveBeenCalledTimes(1));
    expect(update.mock.calls[0][1]).toMatchObject({ notes: null });
  });
});
