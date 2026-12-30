import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import path from 'path';
import { jobStatusSchema } from './job.schema';
import { KANBAN_COLUMN_STATUSES, hasKanbanColumn } from './kanbanColumns';

// A busca global filtra as OS por esta lista para nao mandar ninguem a um
// `/kanban?focus=<id>` sem cartao de destino. Se o quadro ganhar ou perder uma
// coluna e a lista nao acompanhar, o filtro volta a divergir — este teste
// quebra antes disso, lendo as colunas direto da fonte (como cspSync.test.ts
// faz com o CSP).
const root = path.resolve(__dirname, '../../../..');

function statusDoQuadro(): string[] {
  const fonte = readFileSync(path.join(root, 'src/pages/KanbanBoard.tsx'), 'utf8');
  const arrays = ['statusColumns', 'exceptionStatuses'].map((nome) => {
    const inicio = fonte.indexOf(`const ${nome}`);
    if (inicio === -1) throw new Error(`${nome} nao encontrado em KanbanBoard.tsx`);
    const fim = fonte.indexOf('];', inicio);
    if (fim === -1) throw new Error(`fim de ${nome} nao encontrado em KanbanBoard.tsx`);
    return fonte.slice(inicio, fim);
  });
  return arrays.flatMap((bloco) => [...bloco.matchAll(/status:\s*'([a-z_]+)'/g)].map((m) => m[1]));
}

describe('KANBAN_COLUMN_STATUSES — status com cartao no quadro', () => {
  it('bate exatamente com as colunas desenhadas no KanbanBoard', () => {
    expect([...statusDoQuadro()].sort()).toEqual([...KANBAN_COLUMN_STATUSES].sort());
  });

  it('deixa de fora os status sem coluna, que nao teriam cartao para o ?focus= achar', () => {
    const semColuna = jobStatusSchema.options.filter((s) => !hasKanbanColumn(s));
    expect(semColuna.sort()).toEqual(['buffer', 'cancelled', 'packaging']);
  });

  it('todo status da lista existe no schema de OS', () => {
    for (const status of KANBAN_COLUMN_STATUSES) {
      expect(jobStatusSchema.options).toContain(status);
    }
  });
});
