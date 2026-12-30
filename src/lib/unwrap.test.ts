import { describe, it, expect } from 'vitest';
import { unwrap } from './unwrap';

describe('unwrap', () => {
  it('devolve o data quando não há erro, inclusive vazio', () => {
    expect(unwrap({ data: [1], error: null })).toEqual([1]);
    expect(unwrap({ data: null, error: null })).toBeNull();
  });

  it('lança o próprio erro do Supabase', () => {
    const erro = { message: 'permission denied', code: '42501' };
    let lancado: unknown;
    try {
      unwrap({ data: null, error: erro });
    } catch (e) {
      lancado = e;
    }
    expect(lancado).toBe(erro);
  });
});
