import { describe, it, expect } from 'vitest';
import { defectTriageFormSchema, packagingRegisterFormSchema } from './packaging.schema';

// Etapa 212: o modulo de embalagem tinha o servico e o esquema sem teste
// nenhum, e e por onde passa o apontamento de defeito — o que decide se a peca
// e retrabalhada, descartada ou aceita. Estes casos travam as regras que
// protegem dado e dinheiro.

const defeitoBase = {
  quantity: 3,
  defect_type: 'print_misalignment',
  severity: 'minor',
  decision: 'discard',
} as const;

describe('defectTriageFormSchema', () => {
  it('aceita o apontamento minimo', () => {
    expect(defectTriageFormSchema.safeParse(defeitoBase).success).toBe(true);
  });

  it('recusa quantidade zero, negativa ou fracionada', () => {
    for (const quantity of [0, -1, 2.5]) {
      const r = defectTriageFormSchema.safeParse({ ...defeitoBase, quantity });
      expect(r.success, `deveria recusar ${quantity}`).toBe(false);
    }
  });

  it('converte quantidade que vem como texto do formulario', () => {
    const r = defectTriageFormSchema.safeParse({ ...defeitoBase, quantity: '4' });
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.quantity).toBe(4);
  });

  // Defeito critico sem foto e perda de evidencia: nao da para auditar a decisao
  // depois.
  it('exige foto quando a severidade e critica', () => {
    const r = defectTriageFormSchema.safeParse({ ...defeitoBase, severity: 'critical' });
    expect(r.success).toBe(false);
    if (!r.success) {
      expect(r.error.issues.some((i) => i.path.includes('photo_url'))).toBe(true);
      expect(r.error.issues.some((i) => /crítico/i.test(i.message))).toBe(true);
    }
  });

  it('exige foto quando a decisao e retrabalho', () => {
    const r = defectTriageFormSchema.safeParse({ ...defeitoBase, decision: 'rework' });
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error.issues.some((i) => i.path.includes('photo_url'))).toBe(true);
  });

  it('aceita critico quando a foto vem', () => {
    const r = defectTriageFormSchema.safeParse({
      ...defeitoBase,
      severity: 'critical',
      photo_url: 'https://exemplo/foto.jpg',
    });
    expect(r.success).toBe(true);
  });

  // "Aceitar com nota" sem a nota deixa a peca passar sem justificativa escrita.
  it('exige observacao ao aceitar com nota', () => {
    const r = defectTriageFormSchema.safeParse({ ...defeitoBase, decision: 'accept_with_note' });
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error.issues.some((i) => i.path.includes('notes'))).toBe(true);

    const comNota = defectTriageFormSchema.safeParse({
      ...defeitoBase,
      decision: 'accept_with_note',
      notes: 'Cliente aprovou a variacao de tom',
    });
    expect(comNota.success).toBe(true);
  });

  it('observacao em branco nao conta como observacao', () => {
    const r = defectTriageFormSchema.safeParse({ ...defeitoBase, decision: 'accept_with_note', notes: '   ' });
    expect(r.success).toBe(false);
  });

  it('recusa tipo, severidade e decisao fora da lista', () => {
    expect(defectTriageFormSchema.safeParse({ ...defeitoBase, defect_type: 'qualquer' }).success).toBe(false);
    expect(defectTriageFormSchema.safeParse({ ...defeitoBase, severity: 'urgente' }).success).toBe(false);
    expect(defectTriageFormSchema.safeParse({ ...defeitoBase, decision: 'sei_la' }).success).toBe(false);
  });
});

describe('packagingRegisterFormSchema', () => {
  const registroBase = { package_type: 'caixa', packages_count: 2, approved_quantity: 100 };

  it('aceita o registro minimo', () => {
    expect(packagingRegisterFormSchema.safeParse(registroBase).success).toBe(true);
  });

  it('exige tipo de embalagem', () => {
    expect(packagingRegisterFormSchema.safeParse({ ...registroBase, package_type: '' }).success).toBe(false);
  });

  it('recusa numero de pacotes zero ou fracionado', () => {
    expect(packagingRegisterFormSchema.safeParse({ ...registroBase, packages_count: 0 }).success).toBe(false);
    expect(packagingRegisterFormSchema.safeParse({ ...registroBase, packages_count: 1.5 }).success).toBe(false);
  });

  // Quantidade aprovada negativa viraria estoque negativo.
  it('recusa quantidade aprovada negativa e aceita zero', () => {
    expect(packagingRegisterFormSchema.safeParse({ ...registroBase, approved_quantity: -1 }).success).toBe(false);
    expect(packagingRegisterFormSchema.safeParse({ ...registroBase, approved_quantity: 0 }).success).toBe(true);
  });

  it('recusa peso negativo', () => {
    expect(packagingRegisterFormSchema.safeParse({ ...registroBase, total_weight_kg: -0.1 }).success).toBe(false);
  });
});

describe('packagingRegisterFormSchema — R5.1/R5.2 (limites do banco no formulário)', () => {
  const base = {
    package_type: 'caixa',
    approved_quantity: 10,
  };

  it('recusa mais de 500 pacotes antes de chegar ao banco', () => {
    const r = packagingRegisterFormSchema.safeParse({ ...base, packages_count: 501 });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0].path).toEqual(['packages_count']);
  });

  it('aceita exatamente 500 pacotes (limite da constraint)', () => {
    expect(packagingRegisterFormSchema.safeParse({ ...base, packages_count: 500 }).success).toBe(true);
  });

  it('recusa peso por pacote acima de 30 kg apontando o campo de peso', () => {
    const r = packagingRegisterFormSchema.safeParse({
      ...base,
      packages_count: 2,
      total_weight_kg: 61,
    });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0].path).toEqual(['total_weight_kg']);
  });

  it('aceita exatamente 30 kg por pacote', () => {
    const r = packagingRegisterFormSchema.safeParse({
      ...base,
      packages_count: 2,
      total_weight_kg: 60,
    });
    expect(r.success).toBe(true);
  });
});
