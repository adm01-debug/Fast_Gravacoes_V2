import { describe, expect, it } from 'vitest';
import { avaliarRespostas, itensObrigatoriosPendentes, ITENS_PADRAO_POR_TECNICA } from './useAutonomousMaintenance';

describe('avaliarRespostas (A.4.62)', () => {
  it('checklist inteiro OK fecha como concluido, sem abnormalidade', () => {
    expect(avaliarRespostas([
      { item_id: 'limpeza', label: 'Limpeza', status: 'ok' },
      { item_id: 'ruido', label: 'Ruído', status: 'na' },
    ])).toEqual({ status: 'concluido', abnormality_found: false });
  });

  it('um único item anormal marca o registro como abnormalidade', () => {
    expect(avaliarRespostas([
      { item_id: 'limpeza', label: 'Limpeza', status: 'ok' },
      { item_id: 'oleo', label: 'Óleo', status: 'nao_ok' },
    ])).toEqual({ status: 'abnormalidade', abnormality_found: true });
  });
});

describe('itensObrigatoriosPendentes (A.4.62)', () => {
  const itens = ITENS_PADRAO_POR_TECNICA.default;

  it('lista os obrigatórios sem resposta', () => {
    const pendentes = itensObrigatoriosPendentes(itens, { limpeza: 'ok' });
    expect(pendentes).toHaveLength(itens.length - 1);
    expect(pendentes).not.toContain('Máquina limpa (resíduos removidos)');
  });

  it('sem nenhuma resposta, nenhum item obrigatório foi cumprido', () => {
    expect(itensObrigatoriosPendentes(itens, {})).toHaveLength(itens.length);
  });

  it('item não obrigatório não bloqueia o envio', () => {
    const comOpcional = [...itens, { id: 'extra', label: 'Extra', obrigatorio: false }];
    const respostas = Object.fromEntries(itens.map((i) => [i.id, 'ok' as const]));
    expect(itensObrigatoriosPendentes(comOpcional, respostas)).toEqual([]);
  });
});