import { describe, expect, it } from 'vitest';
import { extrairMencoesDeOS, extrairMencoesDeMaquina } from './jobMentions';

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

const MAQUINAS = [
  { id: 'm1', name: 'Tampografica 02', code: 'TG-02' },
  { id: 'm2', name: 'Serigrafia', code: 'SG-1' },
];

describe('extrairMencoesDeMaquina', () => {
  it('encontra a maquina pelo nome completo, sem diferenciar maiuscula', () => {
    expect(extrairMencoesDeMaquina('Verifique a tampografica 02 antes de rodar.', MAQUINAS)).toEqual([
      { machineId: 'm1', nome: 'Tampografica 02', codigo: 'TG-02' },
    ]);
  });

  it('encontra a maquina pelo codigo', () => {
    expect(extrairMencoesDeMaquina('A TG-02 esta parada.', MAQUINAS)).toEqual([
      { machineId: 'm1', nome: 'Tampografica 02', codigo: 'TG-02' },
    ]);
  });

  it('nao linka nome de maquina que nao aparece e deduplica citacao repetida', () => {
    expect(extrairMencoesDeMaquina('Use a prensa termica.', MAQUINAS)).toEqual([]);
    const duas = extrairMencoesDeMaquina('Serigrafia parada. Serigrafia voltou.', MAQUINAS);
    expect(duas).toHaveLength(1);
    expect(duas[0].machineId).toBe('m2');
  });

  it('nao linka codigo curto demais nem palavra comum do texto', () => {
    const curtas = [{ id: 'm3', name: 'Ser', code: 'M1' }];
    expect(extrairMencoesDeMaquina('O ser humano e a M1 do painel.', curtas)).toEqual([]);
  });
});
