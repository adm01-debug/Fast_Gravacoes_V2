import { describe, it, expect } from 'vitest';
import { podeMostrarDesfazer } from './inventoryHistoryRollback';

// A.5.6: desfazer TRANSFER/ADJUST apagava o registro sem reverter o saldo/local.
describe('podeMostrarDesfazer - botoes de desfazer no historico (A.5.6)', () => {
  const dono = { user_id: 'u1' };

  it.each(['IN', 'OUT'])('mostra para %s do proprio usuario com permissao', (type) => {
    expect(podeMostrarDesfazer({ type, ...dono }, true, 'u1')).toBe(true);
  });

  it.each(['TRANSFER', 'ADJUST'])('esconde para %s mesmo do proprio usuario', (type) => {
    expect(podeMostrarDesfazer({ type, ...dono }, true, 'u1')).toBe(false);
  });

  it('exige permissao e autoria da movimentacao', () => {
    expect(podeMostrarDesfazer({ type: 'IN', ...dono }, false, 'u1')).toBe(false);
    expect(podeMostrarDesfazer({ type: 'IN', ...dono }, true, 'u2')).toBe(false);
    expect(podeMostrarDesfazer({ type: 'IN', user_id: null }, true, 'u1')).toBe(false);
    expect(podeMostrarDesfazer({ type: 'IN', user_id: undefined }, true, undefined)).toBe(false);
  });
});
