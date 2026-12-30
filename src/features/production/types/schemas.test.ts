import { describe, expect, it } from 'vitest';
import { machineFormSchema } from './machine.schema';
import { maintenanceSchema } from './maintenance.schema';
import { operatorEditSchema } from './operator.schema';

const mensagens = (r: { success: boolean; error?: { issues: Array<{ message: string }> } }) =>
  r.success ? [] : (r.error?.issues ?? []).map((i) => i.message);

describe('machineFormSchema', () => {
  it('aceita technique_id em texto, como a coluna do banco', () => {
    const r = machineFormSchema.safeParse({
      name: 'Laser Fibra 3',
      code: 'LSR-03',
      technique_id: 'laser',
      is_active: true,
    });
    expect(r.success).toBe(true);
  });

  it('recusa codigo fora do padrao e tecnica em branco', () => {
    const r = machineFormSchema.safeParse({ name: 'Laser', code: 'lsr 03', technique_id: '', is_active: true });
    expect(r.success).toBe(false);
    expect(mensagens(r)).toEqual(
      expect.arrayContaining([
        expect.stringContaining('letras, números, hífen'),
        expect.stringContaining('Escolha a técnica'),
      ]),
    );
  });
});

describe('operatorEditSchema', () => {
  it('aceita telefone vazio, porque o campo e opcional', () => {
    expect(operatorEditSchema.safeParse({ full_name: 'Ana Souza', phone: '' }).success).toBe(true);
  });

  it('aceita telefone no formato brasileiro', () => {
    expect(operatorEditSchema.safeParse({ full_name: 'Ana Souza', phone: '(11)99999-9999' }).success).toBe(true);
  });

  it('cobra nome obrigatorio antes de cobrar o minimo de 3 letras', () => {
    expect(mensagens(operatorEditSchema.safeParse({ full_name: '', phone: '' }))[0]).toBe('Nome é obrigatório');
    expect(mensagens(operatorEditSchema.safeParse({ full_name: 'An', phone: '' }))[0]).toBe(
      'Nome deve ter pelo menos 3 caracteres',
    );
  });

  it('recusa telefone que ninguem consegue discar', () => {
    expect(mensagens(operatorEditSchema.safeParse({ full_name: 'Ana Souza', phone: '1234' }))[0]).toContain(
      'Formato inválido',
    );
  });
});

describe('maintenanceSchema', () => {
  it('recusa parada negativa e custo negativo em portugues', () => {
    expect(mensagens(maintenanceSchema.shape.downtime_minutes.safeParse(-500))[0]).toBe(
      'Tempo de parada não pode ser negativo',
    );
    expect(mensagens(maintenanceSchema.shape.total_cost.safeParse(-1))[0]).toBe(
      'Custo total não pode ser negativo',
    );
  });
});
