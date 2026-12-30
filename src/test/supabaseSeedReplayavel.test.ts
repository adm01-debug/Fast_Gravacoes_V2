import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * O Supabase Preview aplica supabase/seed.sql em lote; cada instrucao pode
 * rodar numa conexao diferente. Tabela TEMP desaparece no meio do lote e o
 * seed morre com "relation ... does not exist" (SQLSTATE 42P01), derrubando o
 * check em toda PR. O seed so roda em banco local/preview, entao tabela de
 * apoio comum (criada e derrubada no proprio arquivo) e o caminho seguro.
 */
const seed = resolve(process.cwd(), 'supabase/seed.sql');

describe('supabase/seed.sql reaplicavel em lote', () => {
  it('nao usa tabela TEMP/TEMPORARY', () => {
    const linhas = readFileSync(seed, 'utf8')
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => !l.startsWith('--'));
    const temp = linhas.filter((l) => /^(CREATE|DROP)\s+(TEMP|TEMPORARY)\b/i.test(l));
    expect(temp).toEqual([]);
  });

  it('nao cria tabela de apoio (cada instrucao e autocontida)', () => {
    const linhas = readFileSync(seed, 'utf8')
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => !l.startsWith('--'));
    const ddl = linhas.filter((l) => /^(CREATE|DROP)\s+TABLE\b/i.test(l));
    expect(ddl).toEqual([]);
  });

  it('nao referencia a antiga tabela de apoio', () => {
    expect(readFileSync(seed, 'utf8')).not.toContain('_seed_machines_stage');
  });
});
