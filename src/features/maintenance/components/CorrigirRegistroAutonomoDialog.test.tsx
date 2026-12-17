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
 * vai ao banco, inclusive o recálculo de status/abnormality_found — que para
 * medida sai da faixa do modelo, como no registro original, e não do clique.
 */

const { update, eq, modelo } = vi.hoisted(() => ({
  update: vi.fn(),
  eq: vi.fn(),
  modelo: { items: [] as unknown[] },
}));

vi.mock('sonner', () => ({
  toast: Object.assign(vi.fn(), {
    success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn(), dismiss: vi.fn(),
  }),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (tabela: string) => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({ data: { id: 'tpl-1', items: modelo.items }, error: null }),
        }),
      }),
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

/** O modelo que gerou o registro: pressão aceita de 1 a 10 bar. */
const ITENS_DO_MODELO = [
  { id: 'limpeza', label: 'Limpeza da mesa', tipo: 'ok_nao_ok', obrigatorio: true },
  { id: 'pressao', label: 'Pressão da linha', tipo: 'medida', obrigatorio: true, unidade: 'bar', min: 1, max: 10 },
];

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

function montar(registro: RegistroAutonomo = REGISTRO, aoFechar = vi.fn()) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <CorrigirRegistroAutonomoDialog registro={registro} aoFechar={aoFechar} />
    </QueryClientProvider>,
  );
  return aoFechar;
}

/** O modelo é lido por consulta: a tela só fica pronta depois dele. */
async function montarComModelo(registro: RegistroAutonomo = REGISTRO, aoFechar = vi.fn()) {
  const fechar = montar(registro, aoFechar);
  await waitFor(() =>
    expect(screen.getByRole('button', { name: 'Salvar correção' })).not.toBeDisabled(),
  );
  return fechar;
}

beforeEach(() => {
  update.mockClear();
  eq.mockClear();
  modelo.items = ITENS_DO_MODELO;
});

describe('CorrigirRegistroAutonomoDialog', () => {
  it('corrigir o item marcado errado grava as respostas e encerra a abnormalidade do registro', async () => {
    const aoFechar = await montarComModelo();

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
    await montarComModelo();

    fireEvent.click(screen.getByRole('button', { name: 'OK — Limpeza da mesa' }));
    expect(screen.getByText('ficará como concluído')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Medida de Pressão da linha'), { target: { value: '40' } });
    expect(screen.getByText('ficará como abnormalidade')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Salvar correção' }));

    await waitFor(() => expect(update).toHaveBeenCalledTimes(1));
    expect(update.mock.calls[0][1]).toMatchObject({ status: 'abnormalidade', abnormality_found: true });
  });

  it('medida corrigida para fora da faixa do modelo vira abnormalidade, não "ok"', async () => {
    // O caso de negócio da branch: o operador digitou 5 onde a máquina marcava
    // 90 bar. Corrigir o valor não pode fazer a abnormalidade real sumir — o
    // status da medida sai de `avaliarMedida`, como no INSERT.
    await montarComModelo();

    fireEvent.change(screen.getByLabelText('Medida de Pressão da linha'), { target: { value: '90' } });
    expect(screen.getByText('fora da faixa')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Salvar correção' }));

    await waitFor(() => expect(update).toHaveBeenCalledTimes(1));
    const payload = update.mock.calls[0][1] as {
      responses: Array<Record<string, unknown>>;
      status: string;
      abnormality_found: boolean;
    };
    expect(payload.responses[1]).toEqual({
      item_id: 'pressao', label: 'Pressão da linha', status: 'nao_ok', valor: 90, unidade: 'bar',
    });
    expect(payload).toMatchObject({ status: 'abnormalidade', abnormality_found: true });
  });

  it('corrige a medida para dentro da faixa, mantendo a unidade do registro', async () => {
    await montarComModelo();

    fireEvent.change(screen.getByLabelText('Medida de Pressão da linha'), { target: { value: '9' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar correção' }));

    await waitFor(() => expect(update).toHaveBeenCalledTimes(1));
    const respostas = (update.mock.calls[0][1] as { responses: Array<Record<string, unknown>> }).responses;
    expect(respostas[1]).toEqual({
      item_id: 'pressao', label: 'Pressão da linha', status: 'ok', valor: 9, unidade: 'bar',
    });
  });

  it('não grava checklist obrigatório sem resposta como concluído', async () => {
    await montarComModelo();

    fireEvent.click(screen.getByRole('button', { name: 'N/A — Limpeza da mesa' }));
    fireEvent.change(screen.getByLabelText('Medida de Pressão da linha'), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar correção' }));

    expect(await screen.findByText('Faltam respostas obrigatórias')).toBeInTheDocument();
    expect(screen.getByText('Responda "Limpeza da mesa".')).toBeInTheDocument();
    expect(screen.getByText('Informe a medida de "Pressão da linha".')).toBeInTheDocument();
    expect(update).not.toHaveBeenCalled();
  });

  it('medida sem unidade e sem valor ainda tem campo para preencher', async () => {
    // `unidade` e `valor` nulos não dizem nada sobre o tipo do item: quem diz é
    // o modelo. Sem isso, justamente a medida que faltava não tinha onde ser
    // digitada.
    modelo.items = [
      { id: 'folga', label: 'Folga do eixo', tipo: 'medida', obrigatorio: false, min: 0, max: 2 },
    ];
    await montarComModelo({
      ...REGISTRO,
      responses: [{ item_id: 'folga', label: 'Folga do eixo', status: 'na', valor: null, unidade: null }],
    });

    fireEvent.change(screen.getByLabelText('Medida de Folga do eixo'), { target: { value: '1.5' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar correção' }));

    await waitFor(() => expect(update).toHaveBeenCalledTimes(1));
    const respostas = (update.mock.calls[0][1] as { responses: Array<Record<string, unknown>> }).responses;
    expect(respostas[0]).toMatchObject({ item_id: 'folga', status: 'ok', valor: 1.5 });
  });

  it('a correção não apaga a nota de quem encerrou a abnormalidade', async () => {
    // Não existe `closed_by`/`closed_at`: a linha do encerramento é a única
    // prova de que a gestão tratou a ocorrência.
    await montarComModelo({
      ...REGISTRO,
      notes: 'Vazamento de ar\nEncerrada pela gestão: Mangueira trocada.',
    });

    expect(screen.getByLabelText('Observações')).toHaveValue('Vazamento de ar');

    fireEvent.change(screen.getByLabelText('Observações'), { target: { value: 'Vazamento no engate' } });
    fireEvent.click(screen.getByRole('button', { name: 'OK — Limpeza da mesa' }));
    fireEvent.click(screen.getByRole('button', { name: 'Salvar correção' }));

    await waitFor(() => expect(update).toHaveBeenCalledTimes(1));
    expect(update.mock.calls[0][1]).toMatchObject({
      notes: 'Vazamento no engate\nEncerrada pela gestão: Mangueira trocada.',
    });
  });

  it('salvar sem mudar nada não reabre abnormalidade já encerrada pela gestão', async () => {
    // O encerramento zera `abnormality_found` e preserva as respostas do
    // operador: recalcular pelas respostas devolveria a ocorrência à lista de
    // pendências a cada correção.
    await montarComModelo({
      ...REGISTRO,
      status: 'concluido',
      abnormality_found: false,
      notes: 'Mesa suja\nEncerrada pela gestão: Mesa limpa na parada.',
    });

    fireEvent.click(screen.getByRole('button', { name: 'Salvar correção' }));

    await waitFor(() => expect(update).toHaveBeenCalledTimes(1));
    expect(update.mock.calls[0][1]).toMatchObject({ status: 'concluido', abnormality_found: false });
  });

  it('observação apagada vira nulo, não string vazia', async () => {
    await montarComModelo();

    fireEvent.change(screen.getByLabelText('Observações'), { target: { value: '   ' } });
    fireEvent.click(screen.getByRole('button', { name: 'OK — Limpeza da mesa' }));
    fireEvent.click(screen.getByRole('button', { name: 'Salvar correção' }));

    await waitFor(() => expect(update).toHaveBeenCalledTimes(1));
    expect(update.mock.calls[0][1]).toMatchObject({ notes: null });
  });
});
