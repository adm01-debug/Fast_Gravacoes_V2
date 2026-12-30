import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import path from 'path';

// Trava a migration 20261206213000_tecnicas_do_seed_ausentes_em_producao.sql:
// os 11 ids que o Promo Design manda no os.closed precisam existir em
// public.techniques com os MESMOS valores do seed original
// (20251212212803_e2782029-...sql). Valor divergente do seed ou ON CONFLICT
// trocado por UPDATE sobrescreveria ajuste local da operacao.
const migrationsDir = path.resolve(__dirname, '../../supabase/migrations');
const SEED = path.join(
  migrationsDir,
  '20251212212803_e2782029-230e-4f88-9202-4824107dd660.sql'
);
const NOVA = path.join(
  migrationsDir,
  '20261206213000_tecnicas_do_seed_ausentes_em_producao.sql'
);

const IDS = [
  'fiber-laser',
  'laser-co2',
  'laser-uv',
  'silk-textile',
  'silk-vinyl-flat',
  'silk-vinyl-rotative',
  'silk-decal',
  'decal-oven',
  'thermal-press',
  'sublimation-mug',
  'dtf-uv-application',
];

type Linha = [
  name: string,
  shortName: string,
  color: string,
  setupTime: number,
];

function linhasDeTecnica(sql: string): Map<string, Linha> {
  const linhas = new Map<string, Linha>();
  const re =
    /\(\s*'([^']+)'\s*,\s*'([^']+)'\s*,\s*'([^']+)'\s*,\s*'([^']+)'\s*,\s*(\d+)\s*\)/g;
  for (const m of sql.matchAll(re)) {
    linhas.set(m[1], [m[2], m[3], m[4], Number(m[5])]);
  }
  return linhas;
}

describe('migration: tecnicas do seed ausentes em producao', () => {
  const nova = readFileSync(NOVA, 'utf8');
  const seed = linhasDeTecnica(readFileSync(SEED, 'utf8'));
  const inseridas = linhasDeTecnica(nova);

  it('insere exatamente os 11 ids, com os valores do seed', () => {
    expect([...inseridas.keys()].sort()).toEqual([...IDS].sort());
    for (const id of IDS) {
      expect(seed.get(id), `seed sem ${id}`).toBeDefined();
      expect(inseridas.get(id), id).toEqual(seed.get(id));
    }
  });

  it('e idempotente e nao sobrescreve tecnica existente', () => {
    expect(nova).toMatch(/ON CONFLICT \(id\) DO NOTHING;/);
    expect(nova).not.toMatch(
      /DO UPDATE|\bUPDATE\s+public\.techniques|\bDELETE\b/i
    );
  });
});
