/**
 * O espelho de `src/contracts/edgeFunctions.ts` tem de aceitar, recusar e
 * transformar exatamente como o schema que a Edge Function aplica.
 */
import { describe, expect, it } from 'vitest';
import * as cliente from '@/contracts/edgeFunctions';
import * as edge from '../../supabase/functions/_shared/validation';

const UUID = '11111111-1111-4111-8111-111111111111';

const operador = { email: 'ana@exemplo.com', password: 'Abcdef12', full_name: 'Ana' };

const casos: Record<keyof typeof cliente & keyof typeof edge, unknown[]> = {
  mlPredictionPayloadSchema: [
    {},
    { action: 'batch_analyze' },
    { action: 'single_machine', machine_id: UUID },
    { action: 'batch_analyze', machine_ids: Array(10).fill(UUID) },
    { action: 'batch_analyze', machine_ids: Array(11).fill(UUID) },
    { action: 'predict' },
    { machine_id: 'maq-1' },
    { machine_ids: ['maq-1'] },
  ],
  approvePasswordResetSchema: [
    { requestId: UUID, action: 'approve', redirectUrl: 'https://app.exemplo.com/reset-password' },
    { requestId: UUID, action: 'reject', rejectionReason: '' },
    { requestId: 'req-1', action: 'approve' },
    { requestId: UUID, action: 'cancel' },
    { requestId: UUID, action: 'approve', redirectUrl: 'reset-password' },
    {},
  ],
  updateOperatorSchema: [
    { operator_id: UUID, full_name: '  Ana  ', phone: ' 11 99999-9999 ' },
    { operator_id: UUID, full_name: 'a'.repeat(120), phone: null },
    { operator_id: UUID, full_name: 'a'.repeat(121) },
    { operator_id: UUID, full_name: '   ' },
    { operator_id: UUID, full_name: 'Ana', phone: '1'.repeat(30) },
    { operator_id: UUID, full_name: 'Ana', phone: '1'.repeat(31) },
    { operator_id: 'op-1', full_name: 'Ana' },
  ],
  createOperatorSchema: [
    operador,
    { ...operador, email: '  ana@exemplo.com  ', full_name: ' Ana ', phone: '' },
    { ...operador, email: 'ana' },
    { ...operador, email: `${'a'.repeat(250)}@x.co` },
    { ...operador, password: 'Abcde12' },
    { ...operador, password: `Aa1${'a'.repeat(69)}` },
    { ...operador, password: `Aa1${'a'.repeat(70)}` },
    { ...operador, password: 'abcdefg1' },
    { ...operador, password: 'ABCDEFG1' },
    { ...operador, password: 'Abcdefgh' },
    { ...operador, password: 12345678 },
    { ...operador, full_name: 'a'.repeat(121) },
    { ...operador, phone: '1'.repeat(31) },
    {},
  ],
};

function resultado(
  schema: { safeParse: (v: unknown) => { success: boolean; data?: unknown; error?: { issues: { message: string }[] } } },
  valor: unknown,
) {
  const r = schema.safeParse(valor);
  return r.success ? { ok: true, data: r.data } : { ok: false, erros: r.error!.issues.map((i) => i.message) };
}

describe('contratos das edge functions: cliente x servidor', () => {
  for (const [nome, valores] of Object.entries(casos)) {
    const chave = nome as keyof typeof casos;
    it.each(valores.map((v, i) => [i, v] as const))(`${nome} caso %i`, (_i, valor) => {
      expect(resultado(cliente[chave], valor)).toEqual(resultado(edge[chave], valor));
    });
  }

  it('cobre todos os schemas espelhados', () => {
    const espelhados = Object.keys(cliente).filter((k) => k.endsWith('Schema')).sort();
    expect(Object.keys(casos).sort()).toEqual(espelhados);
  });
});
