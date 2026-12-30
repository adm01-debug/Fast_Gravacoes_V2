import { describe, it, expect } from 'vitest';
import { lotFormSchema, LOT_STATUSES, lotSchema } from './lot.schema';

const loteValido = {
  lot_number: 'LOT-20261223-AB12',
  product_name: 'Caneca branca 325ml',
  quantity: 100,
  job_id: null,
  notes: null,
};

describe('lotFormSchema', () => {
  it('aceita um lote valido sem job e sem observacao', () => {
    expect(lotFormSchema.safeParse(loteValido).success).toBe(true);
  });

  it('recusa quantidade fracionada, que a checagem manual da tela deixava passar', () => {
    for (const quantity of [2.5, NaN]) {
      const r = lotFormSchema.safeParse({ ...loteValido, quantity });
      expect(r.error?.issues[0].message).toBe('Quantidade deve ser um número inteiro');
    }
  });

  it('recusa quantidade acima do teto de 1.000.000', () => {
    const r = lotFormSchema.safeParse({ ...loteValido, quantity: 1_000_001 });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0].message).toBe('Quantidade muito alta');
  });

  it('recusa numero de lote acima do limite da coluna', () => {
    const r = lotFormSchema.safeParse({ ...loteValido, lot_number: 'L'.repeat(101) });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0].message).toBe('Número do lote muito longo');
  });

  it('recusa job_id que nao e uuid', () => {
    const r = lotFormSchema.safeParse({ ...loteValido, job_id: 'job-123' });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0].message).toBe('Job é obrigatório');
  });

  it('cobra numero do lote e produto com mensagem propria, nao uma generica', () => {
    const semNumero = lotFormSchema.safeParse({ ...loteValido, lot_number: '' });
    expect(semNumero.error?.issues[0].message).toBe('Número do lote é obrigatório');
    const semProduto = lotFormSchema.safeParse({ ...loteValido, product_name: '' });
    expect(semProduto.error?.issues[0].message).toBe('Produto é obrigatório');
  });

  it('o formulario nao envia status: quem define o inicial e o banco', () => {
    expect(Object.keys(lotFormSchema.shape)).not.toContain('status');
    expect(LOT_STATUSES).toEqual(['active', 'quarantine', 'consumed', 'expired']);
    expect(lotSchema.shape.status.safeParse('in_production').success).toBe(false);
  });
});
