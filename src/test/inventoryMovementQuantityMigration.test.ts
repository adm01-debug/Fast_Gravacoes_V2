import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import path from 'path';

// G13: a tela recusa quantidade <= 0, mas o banco aceitava OUT com quantidade
// negativa (saldo - (-N) = saldo sobe). A regra tem de viver no banco.
const sql = readFileSync(
  path.resolve(
    __dirname,
    '../../supabase/migrations/20261209163000_g13_movimento_de_estoque_quantidade_positiva.sql',
  ),
  'utf8',
);

describe('G13 — quantidade de movimento de estoque no banco', () => {
  it('cria o CHECK de domínio em inventory_movements', () => {
    expect(sql).toMatch(/ADD CONSTRAINT inventory_movements_quantity_domain_check/);
  });

  it('exige quantidade positiva em IN/OUT e >= 0 em ADJUST/TRANSFER', () => {
    expect(sql).toMatch(/type IN \('ADJUST', 'TRANSFER'\) AND quantity >= 0/);
    expect(sql).toMatch(/type IN \('IN', 'OUT'\) AND quantity > 0/);
  });

  it('não bloqueia a transferência atômica, que grava TRANSFER com quantity 0', () => {
    const rpc = readFileSync(
      path.resolve(
        __dirname,
        '../../supabase/migrations/20261205190000_f150_transferir_itens_atomico.sql',
      ),
      'utf8',
    );
    expect(rpc).toMatch(/'TRANSFER'/);
    expect(sql).not.toMatch(/'TRANSFER'\)\s+AND quantity > 0/);
  });

  it('é NOT VALID, idempotente e não apaga nada', () => {
    expect(sql).toMatch(/NOT VALID;/);
    expect(sql).toMatch(/conname = 'inventory_movements_quantity_domain_check'/);
    expect(sql).not.toMatch(/\bDROP\b/i);
  });
});
