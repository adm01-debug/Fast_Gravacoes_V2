import { describe, it, expect } from 'vitest';
import { jobSchema, jobFormSchema, jobFormFieldsSchema, jobEditFieldsSchema } from './job.schema';

// Linha como o PostgREST devolve de public.jobs: technique_id textual
// (public.techniques.id) e as relações juntadas na consulta de jobsService.
const linhaDoBanco = {
  id: '11111111-1111-4111-8111-111111111111',
  order_number: 'ORD-1795640986154',
  client: 'Test Client',
  product: 'Test Product',
  quantity: 1000,
  technique_id: 'bordado',
  machine_id: null,
  priority: 'medium',
  status: 'queue',
  estimated_duration: 520,
  created_at: '2026-11-25T12:00:00.000Z',
  machines: { name: 'Bordado 1', code: 'BRD1' },
  techniques: { id: 'bordado', name: 'Bordado' },
};

describe('jobSchema', () => {
  it('valida a OS com a técnica textual usada no banco', () => {
    expect(jobSchema.safeParse(linhaDoBanco).success).toBe(true);
  });

  it('recusa OS sem técnica', () => {
    const resultado = jobSchema.safeParse({ ...linhaDoBanco, technique_id: '' });
    expect(resultado.success).toBe(false);
    expect(resultado.error?.issues[0].message).toBe('Técnica é obrigatória');
  });

  it('preserva as relações e os timestamps que a consulta traz', () => {
    const job = jobSchema.parse(linhaDoBanco) as unknown as Record<string, unknown>;
    expect(job.machines).toEqual({ name: 'Bordado 1', code: 'BRD1' });
    expect(job.techniques).toEqual({ id: 'bordado', name: 'Bordado' });
    expect(job.created_at).toBe('2026-11-25T12:00:00.000Z');
  });

  it('aceita os ids fora do padrão RFC-4122 que o seed usa', () => {
    const resultado = jobSchema.safeParse({
      ...linhaDoBanco,
      id: 'a1111111-1111-1111-1111-000000000001',
      machine_id: '77777777-7777-7777-7777-777777777777',
    });
    expect(resultado.success).toBe(true);
  });

  // Etapa 054: public.techniques.id e text (bordado, laser, ...); exigir UUID
  // fazia toda leitura cair no fallback do jobsService.
  it('aceita qualquer identificador textual de tecnica, inclusive slug com hifen', () => {
    const resultado = jobSchema.safeParse({ ...linhaDoBanco, technique_id: 'silk-textile' });
    expect(resultado.success).toBe(true);
  });

  it('o schema do formulario segue descartando os campos fora do contrato', () => {
    const form = jobFormSchema.parse({
      order_number: 'ORD-1', client: 'Cliente', product: 'Caneca', quantity: 10,
      technique_id: 'bordado', machine_id: null, priority: 'medium',
      status: 'queue', produced_quantity: 40, lost_pieces: 2,
      created_at: '2026-11-25T12:00:00.000Z',
    }) as unknown as Record<string, unknown>;
    expect('status' in form).toBe(false);
    expect('produced_quantity' in form).toBe(false);
    expect('created_at' in form).toBe(false);
  });
});

// Etapa 055: criacao, edicao e leitura tem que recusar a mesma coisa.
describe('mesma regra de OS nos tres formularios (etapa 055)', () => {
  const base = {
    order_number: 'ORD-1', client: 'Cliente', product: 'Caneca',
    technique_id: 'bordado', priority: 'medium',
  };

  it('a criacao recusa quantidade acima de 1.000.000', () => {
    const ok = jobFormFieldsSchema.safeParse({ ...base, quantity: '1000' });
    if (!ok.success) console.log('ISSUES ' + JSON.stringify(ok.error.issues));
    expect(ok.success).toBe(true);

    const alto = jobFormFieldsSchema.safeParse({ ...base, quantity: '1000001' });
    expect(alto.success).toBe(false);

    const zero = jobFormFieldsSchema.safeParse({ ...base, quantity: '0' });
    expect(zero.success).toBe(false);
  });

  it('a edicao recusa quantidade acima de 1.000.000', () => {
    const okEdit = jobEditFieldsSchema.safeParse({ ...base, quantity: 1000 });
    if (!okEdit.success) console.log(JSON.stringify(okEdit.error.issues));
    expect(okEdit.success).toBe(true);
    expect(jobEditFieldsSchema.safeParse({ ...base, quantity: 1_000_001 }).success).toBe(false);
  });

  it('a leitura recusa quantidade acima de 1.000.000', () => {
    const completo = { ...base, id: '11111111-1111-1111-1111-111111111111' };
    expect(jobSchema.safeParse({ ...completo, quantity: 1000 }).success).toBe(true);
    expect(jobSchema.safeParse({ ...completo, quantity: 1_000_001 }).success).toBe(false);
  });

  it('os dois formularios cobram o mesmo limite de observacoes', () => {
    const longa = 'x'.repeat(2001);
    expect(jobFormFieldsSchema.safeParse({ ...base, quantity: '1', notes: longa }).success).toBe(false);
    expect(jobEditFieldsSchema.safeParse({ ...base, quantity: 1, notes: longa }).success).toBe(false);
  });
  it('a data-limite de despacho e opcional e so aceita dia que existe', () => {
    const semPrazo = jobFormFieldsSchema.safeParse({ ...base, quantity: '1' });
    expect(semPrazo.success && semPrazo.data.dispatch_deadline).toBe('');
    expect(jobFormFieldsSchema.safeParse({ ...base, quantity: '1', dispatch_deadline: '2026-12-30' }).success).toBe(true);
    expect(jobEditFieldsSchema.safeParse({ ...base, quantity: 1, dispatch_deadline: '2026-12-30' }).success).toBe(true);
    for (const invalida of ['30/12/2026', '2026-02-30', '2026-13-01', 'amanha']) {
      expect(jobFormFieldsSchema.safeParse({ ...base, quantity: '1', dispatch_deadline: invalida }).success).toBe(false);
      expect(jobEditFieldsSchema.safeParse({ ...base, quantity: 1, dispatch_deadline: invalida }).success).toBe(false);
    }
  });

  it('a leitura aceita os estados de espera e a data-limite vinda do banco', () => {
    const completo = { ...base, id: '11111111-1111-1111-1111-111111111111', quantity: 10, dispatch_deadline: '2026-12-30' };
    for (const status of ['waiting_art', 'waiting_material']) {
      const lida = jobSchema.safeParse({ ...completo, status });
      expect(lida.success && lida.data.status).toBe(status);
      expect(lida.success && lida.data.dispatch_deadline).toBe('2026-12-30');
    }
  });
});