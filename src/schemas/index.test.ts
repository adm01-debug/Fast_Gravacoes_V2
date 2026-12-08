import { describe, expect, it } from 'vitest';
import { jobEditFieldsSchema, jobFormFieldsSchema, jobQuantityFromInput, jobSchema, settingsSchema } from './index';

// A.18b.2: o barril era codigo morto. Agora e a porta unica dos schemas do
// formulario (NewJobPage e JobDetailsModal) e este teste garante que ele
// continua exportando as regras que essas telas dependem.
describe('@/schemas — porta unica dos schemas de formulario', () => {
  it('recusa quantidade zero e quantidade acima do teto no campo de texto', () => {
    expect(jobQuantityFromInput.safeParse('0').success).toBe(false);
    expect(jobQuantityFromInput.safeParse('1000001').success).toBe(false);
    expect(jobQuantityFromInput.safeParse('150').success).toBe(true);
  });

  // Campos obrigatorios da OS (order_number/client/product/technique_id) mais a
  // quantidade, que e o que cada tela preenche antes de enviar.
  const OS_MINIMA = {
    order_number: 'OS-1',
    client: 'Cliente X',
    product: 'Faca',
    technique_id: 'bordado',
    quantity: 5,
  };

  it('formulario de criacao assume os padroes de texto vazio', () => {
    const resultado = jobFormFieldsSchema.parse({ ...OS_MINIMA, quantity: '10' });
    expect(resultado).toMatchObject({ quantity: '10', notes: '', gravure_color: '', machine_id: '' });
  });

  it('edicao aceita OS valida e recusa quantidade negativa', () => {
    expect(jobEditFieldsSchema.safeParse(OS_MINIMA).success).toBe(true);
    expect(jobEditFieldsSchema.safeParse({ ...OS_MINIMA, quantity: -1 }).success).toBe(false);
  });

  it('schema de leitura aceita relacoes extras da consulta e rejeita OS sem numero', () => {
    const linha = { ...OS_MINIMA, id: 'a1111111-1111-1111-1111-000000000001', machines: { name: 'X' } };
    expect(jobSchema.safeParse(linha).success).toBe(true);
    expect(jobSchema.safeParse({ ...linha, order_number: '' }).success).toBe(false);
    expect(typeof settingsSchema.safeParse).toBe('function');
  });
});
