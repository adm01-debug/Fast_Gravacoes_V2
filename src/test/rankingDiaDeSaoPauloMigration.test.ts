import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'fs';
import path from 'path';

// O banco roda em UTC e o cron do ranking dispara pouco depois das 23h de Sao Paulo: a definicao
// vigente de refresh_operator_rankings nao pode voltar a usar o dia UTC.
const PASTA = path.resolve(__dirname, '../../supabase/migrations');

const vigente = readdirSync(PASTA)
  .filter((f) => f.endsWith('.sql'))
  .sort()
  .map((f) => readFileSync(path.join(PASTA, f), 'utf-8').replace(/--.*$/gm, ''))
  .flatMap((sql) => sql.match(/FUNCTION public\.refresh_operator_rankings\(p_type[\s\S]*?\n\$\$;/gi) ?? [])
  .at(-1)!;

describe('refresh_operator_rankings', () => {
  it('recorta o periodo e a producao pelo dia de Sao Paulo', () => {
    expect(vigente).not.toMatch(/CURRENT_DATE|actual_end_time::date/i);
    expect(vigente).toMatch(/v_hoje DATE := \(now\(\) AT TIME ZONE 'America\/Sao_Paulo'\)::date;/);
    expect(vigente).toMatch(/\(j\.actual_end_time AT TIME ZONE 'America\/Sao_Paulo'\)::date BETWEEN v_inicio AND v_fim/);
  });

  it('recalcula o periodo que fechou ontem', () => {
    expect(vigente).toMatch(/FOREACH v_ref IN ARRAY ARRAY\[v_hoje - 1, v_hoje\]/);
    expect(vigente).toMatch(/CONTINUE WHEN v_ref < v_hoje AND v_inicio = date_trunc\(v_unidade, v_hoje\)::date;/);
  });

  it('mantem SECURITY DEFINER e search_path', () => {
    expect(vigente).toMatch(/SECURITY DEFINER\s+SET search_path = public, pg_temp/);
  });
});
