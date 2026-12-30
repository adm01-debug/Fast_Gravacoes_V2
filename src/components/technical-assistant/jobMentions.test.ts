import { describe, expect, it } from 'vitest';
import { extrairMencoesDeOS } from './jobMentions';

const ORDENS = [
  { id: 'j1', order_number: '1234' },
  { id: 'j2', order_number: '0098' },
];

describe('extrairMencoesDeOS', () => {
  it('encontra a OS citada por numero, com e sem o simbolo #', () => {
    expect(extrairMencoesDeOS('A OS 1234 esta atrasada.', ORDENS)).toEqual([
      { jobId: 'j1', orderNumber: '1234' },
    ]);
    expect(extrairMencoesDeOS('Confira a OS #1234.', ORDENS)).toEqual([
      { jobId: 'j1', orderNumber: '1234' },
    ]);
  });

  it('ignora numero que nao corresponde a nenhuma OS aberta', () => {
    expect(extrairMencoesDeOS('A OS 9999 nao esta na fila.', ORDENS)).toEqual([]);
  });

  it('deduplica quando a mesma OS aparece varias vezes e aceita zero a esquerda', () => {
    expect(extrairMencoesDeOS('OS 0098 e depois OS 98 de novo.', ORDENS)).toEqual([
      { jobId: 'j2', orderNumber: '0098' },
    ]);
  });

  it('nao trata "os" de texto corrido como mencao sem OS correspondente', () => {
    expect(extrairMencoesDeOS('os parametros estao corretos', ORDENS)).toEqual([]);
  });
});
