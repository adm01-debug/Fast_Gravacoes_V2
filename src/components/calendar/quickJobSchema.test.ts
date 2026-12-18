import { describe, it, expect } from 'vitest';
import { quickJobSchema } from './quickJobSchema';

// AT.102 — o job rápido escrevia direto em `jobs` sem teto de texto e com
// `parseInt` silencioso. Estes casos travam o que o formulário recusa.

const VALIDO = {
  order_number: 'OS-123',
  client: 'Promo Brindes',
  product: 'Caneca',
  quantity: '10',
  technique_id: 'tec-1',
  machine_id: 'maq-1',
  start_time: '08:00',
  end_time: '09:00',
};

describe('quickJobSchema', () => {
  it('aceita um job rápido completo e apara espaços', () => {
    const r = quickJobSchema.safeParse({ ...VALIDO, order_number: '  OS-123  ' });
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.order_number).toBe('OS-123');
  });

  it('recusa quantidade não numérica (que virava NaN no insert)', () => {
    const r = quickJobSchema.safeParse({ ...VALIDO, quantity: 'abc' });
    expect(r.success).toBe(false);
  });

  it('recusa quantidade zero', () => {
    const r = quickJobSchema.safeParse({ ...VALIDO, quantity: '0' });
    expect(r.success).toBe(false);
  });

  it('recusa quantidade acima do limite', () => {
    const r = quickJobSchema.safeParse({ ...VALIDO, quantity: '100001' });
    expect(r.success).toBe(false);
  });

  it('recusa texto acima do teto', () => {
    expect(quickJobSchema.safeParse({ ...VALIDO, client: 'x'.repeat(121) }).success).toBe(false);
    expect(quickJobSchema.safeParse({ ...VALIDO, product: 'x'.repeat(121) }).success).toBe(false);
    expect(quickJobSchema.safeParse({ ...VALIDO, order_number: 'x'.repeat(61) }).success).toBe(false);
  });

  it('recusa horário fora de HH:MM', () => {
    expect(quickJobSchema.safeParse({ ...VALIDO, start_time: '8h' }).success).toBe(false);
    expect(quickJobSchema.safeParse({ ...VALIDO, end_time: '' }).success).toBe(false);
  });
});