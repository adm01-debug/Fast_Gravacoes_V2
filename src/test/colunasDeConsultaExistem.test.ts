import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import path from 'path';
import { TABLE_COLUMNS } from '@/lib/reportBuilder';

/**
 * PostgREST recusa o `select` inteiro quando uma coluna pedida não existe
 * (42703 `column ... does not exist`). O relatório de "Operadores e Equipe"
 * pedia `profiles.display_name` — coluna que a tabela não tem (o nome fica em
 * `full_name`) — e por isso a prévia voltava vazia sem erro visível. O mesmo
 * erro derrubava o histórico de auditoria das fichas técnicas, que embutia
 * `profiles:user_id (display_name, avatar_url)`.
 *
 * Este teste lê o schema real (`src/integrations/supabase/types.ts`) e exige
 * que toda coluna oferecida em `TABLE_COLUMNS` exista na tabela. Coluna nova
 * inventada quebra o teste em vez de quebrar a tela.
 */
const raiz = path.resolve(__dirname, '../..');
const types = readFileSync(path.join(raiz, 'src/integrations/supabase/types.ts'), 'utf8');

/** Colunas de uma tabela, lidas do bloco `Row:` correspondente em types.ts. */
function colunasDaTabela(tabela: string): string[] {
  const inicio = types.indexOf(`      ${tabela}: {`);
  if (inicio < 0) return [];
  const bloco = types.slice(inicio);
  const row = bloco.slice(bloco.indexOf('Row: {'), bloco.indexOf('Insert: {'));
  return [...row.matchAll(/^\s{10}(\w+):/gm)].map((m) => m[1]);
}

describe('colunas de consulta existem no schema', () => {
  it.each(Object.keys(TABLE_COLUMNS))('%s: toda coluna do relatório existe na tabela', (tabela) => {
    const reais = colunasDaTabela(tabela);
    expect(reais.length, `tabela ${tabela} não encontrada em types.ts`).toBeGreaterThan(0);
    const inventadas = TABLE_COLUMNS[tabela].filter((c) => !reais.includes(c));
    expect(inventadas, `${tabela} pede coluna inexistente`).toEqual([]);
  });

  it('profiles não tem display_name (o nome fica em full_name)', () => {
    expect(colunasDaTabela('profiles')).not.toContain('display_name');
    expect(colunasDaTabela('profiles')).toContain('full_name');
  });

  it('nenhuma consulta embutida pede profiles(display_name)', () => {
    const consumidores = [
      'src/hooks/technical-sheets/useTechnicalSheetsQueries.ts',
      'src/lib/reportBuilder.ts',
    ];
    // Sem os comentarios: eles citam a coluna removida para explicar o porque.
    const semComentario = (t: string) => t.replace(/\/\/.*$/gm, '');
    for (const arq of consumidores) {
      const fonte = semComentario(readFileSync(path.join(raiz, arq), 'utf8'));
      expect(fonte, `${arq} voltou a pedir profiles.display_name`).not.toMatch(/profiles[^\n]{0,60}display_name/);
    }
  });
});
