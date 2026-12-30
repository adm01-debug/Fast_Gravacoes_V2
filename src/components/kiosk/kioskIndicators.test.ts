import { describe, it, expect } from 'vitest';
import { ritmoDaOs } from './kioskIndicators';

const inicio = '2026-12-07T08:00:00.000Z';
const fim = '2026-12-07T18:00:00.000Z'; // janela de 10h

describe('ritmoDaOs', () => {
  it('sem quantidade, prazo ou início não afirma nada', () => {
    expect(ritmoDaOs({ quantity: 0, actualStartTime: inicio, endTime: fim })).toBeNull();
    expect(ritmoDaOs({ quantity: 100 })).toBeNull();
    expect(ritmoDaOs({ quantity: 100, actualStartTime: inicio })).toBeNull();
  });

  it('data inválida não vira "atrasado"', () => {
    const r = ritmoDaOs(
      { quantity: 100, produced: 10, actualStartTime: 'ontem', endTime: fim },
      new Date('2026-12-07T13:00:00.000Z'),
    );
    expect(r).toBeNull();
  });

  it('metade do tempo com metade das peças está no ritmo', () => {
    const r = ritmoDaOs({ quantity: 100, produced: 50, actualStartTime: inicio, endTime: fim },
      new Date('2026-12-07T13:00:00.000Z'));
    expect(r?.texto).toBe('No ritmo');
  });

  it('variação dentro de 5% da quantidade não conta como atraso', () => {
    // esperado 50, feito 47 -> diferença 3 < tolerância 5
    const r = ritmoDaOs({ quantity: 100, produced: 47, actualStartTime: inicio, endTime: fim },
      new Date('2026-12-07T13:00:00.000Z'));
    expect(r?.texto).toBe('No ritmo');
  });

  it('produção muito abaixo do esperado mostra quantas peças atrás', () => {
    // esperado 50, feito 20 -> 30 atrás
    const r = ritmoDaOs({ quantity: 100, produced: 20, actualStartTime: inicio, endTime: fim },
      new Date('2026-12-07T13:00:00.000Z'));
    expect(r?.texto).toBe('30 atrás');
    expect(r?.classe).toContain('destructive');
  });

  it('não conta peças além do prazo como folga infinita', () => {
    // depois do prazo o decorrido satura em totalMs -> esperado = quantity
    const r = ritmoDaOs({ quantity: 100, produced: 100, actualStartTime: inicio, endTime: fim },
      new Date('2026-12-07T20:00:00.000Z'));
    expect(r?.texto).toBe('No prazo');
  });

  it('produzido nulo é tratado como zero', () => {
    const r = ritmoDaOs({ quantity: 100, actualStartTime: inicio, endTime: fim },
      new Date('2026-12-07T13:00:00.000Z'));
    expect(r?.texto).toBe('50 atrás');
  });
});
