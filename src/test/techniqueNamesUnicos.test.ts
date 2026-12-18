import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'fs';
import path from 'path';

// Trava a 20261208184200_saneia_tecnica_tamposec.sql. A tecnica 'tamposec' foi
// criada a mao em producao com name/short_name identicos aos de 'tampografia',
// entao o seletor de tecnica do cadastro de OS mostrava duas "Tampografia"
// indistinguiveis. Sem esta migration a ambiguidade volta no proximo ambiente.
const migrationsDir = path.resolve(__dirname, '../../supabase/migrations');
const ARQUIVO = path.join(
  migrationsDir,
  '20261208184200_saneia_tecnica_tamposec.sql'
);

function nomesDoCatalogo(): Map<string, string> {
  const nomes = new Map<string, string>();
  const re = /\(\s*'([^']+)'\s*,\s*'([^']+)'\s*,\s*'([^']+)'/g;
  for (const arquivo of readdirSync(migrationsDir)) {
    if (!arquivo.endsWith('.sql')) continue;
    const sql = readFileSync(path.join(migrationsDir, arquivo), 'utf8');
    for (const m of sql.matchAll(re)) {
      nomes.set(m[1], m[2]);
    }
  }
  const seedPath = path.resolve(__dirname, '../../supabase/seed.sql');
  const seed = readFileSync(seedPath, 'utf8');
  for (const m of seed.matchAll(re)) {
    nomes.set(m[1], m[2]);
  }
  return nomes;
}

describe('migration: saneia a tecnica tamposec', () => {
  const sql = readFileSync(ARQUIVO, 'utf8');

  it('renomeia tamposec sem apagar o id que os jobs referenciam', () => {
    expect(sql).toMatch(/UPDATE\s+public\.techniques/i);
    expect(sql).toMatch(/WHERE\s+id\s*=\s*'tamposec'/i);
    expect(sql).not.toMatch(/\bDELETE\b/i);
    expect(sql).not.toMatch(/\bDROP\b/i);
  });

  it('e idempotente: so age enquanto o nome antigo estiver la', () => {
    expect(sql).toMatch(/AND\s+name\s*=\s*'Tampografia'/i);
  });

  it('nao repete um nome que outra tecnica do catalogo ja usa', () => {
    const nomes = nomesDoCatalogo();
    const novoNome = sql.match(/SET\s+name\s*=\s*'([^']+)'/i)?.[1];
    expect(novoNome, 'SET name ausente na migration').toBeTruthy();
    const usados = [...nomes.entries()].filter(([id]) => id !== 'tamposec');
    const colisao = usados.filter(([, nome]) => nome === novoNome);
    expect(
      colisao,
      `nome ${novoNome} ja usado por ${colisao.map(([i]) => i).join(', ')}`
    ).toEqual([]);
  });
});
