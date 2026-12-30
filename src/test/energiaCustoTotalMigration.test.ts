import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import path from 'path';

// Em producao `energy_consumption.total_cost` e coluna comum; nas migrations e GENERATED.
// A migration precisa funcionar nos dois bancos sem apagar a coluna.
const sql = readFileSync(
  path.resolve(__dirname, '../../supabase/migrations/20261231245000_energia_custo_total_calculado_no_banco.sql'),
  'utf-8',
).replace(/--.*$/gm, '');

describe('custo total da leitura de energia', () => {
  it('calcula no banco com a mesma formula da coluna gerada', () => {
    expect(sql).toMatch(/NEW\.total_cost := NEW\.consumption_kwh \* NEW\.cost_per_kwh;/);
    expect(sql).toMatch(
      /BEFORE INSERT OR UPDATE OF consumption_kwh, cost_per_kwh, total_cost ON public\.energy_consumption/,
    );
  });

  it('so cria o gatilho onde a coluna nao e gerada', () => {
    expect(sql).toMatch(/attgenerated = ''\s*\)\s*THEN\s*CREATE OR REPLACE TRIGGER/);
  });

  it('preenche apenas leitura sem custo e nao apaga nada', () => {
    expect(sql).toMatch(/SET total_cost = consumption_kwh \* cost_per_kwh\s+WHERE total_cost IS NULL/);
    expect(sql).not.toMatch(/\b(DROP|DELETE|TRUNCATE)\b/i);
  });
});
