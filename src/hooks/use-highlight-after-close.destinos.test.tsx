import { describe, expect, it } from 'vitest';
import { readFileSync } from 'fs';
import path from 'path';

// A.18.137 / A.18.138: o detalhe da OS precisa ter anterior/proxima em toda tela
// que o abre e devolver foco/destaque ao item de origem. Antes so o Kanban
// navegava entre OS e so duas listas devolviam o foco.
const raiz = path.resolve(__dirname, '../..');
const ler = (rel: string) => readFileSync(path.join(raiz, rel), 'utf8');

const telasComDetalhe = {
  'src/pages/KanbanBoard.tsx': /useHighlightAfterClose\(isJobModalOpen/,
  'src/pages/PendingQueue.tsx': /useHighlightAfterClose\(isJobModalOpen/,
  'src/pages/DailyCalendar.tsx': /useHighlightAfterClose\(isModalOpen/,
  'src/pages/WeeklyCalendar.tsx': /useHighlightAfterClose\(isModalOpen/,
  'src/pages/OperatorView.tsx': /useHighlightAfterClose\(/,
  'src/pages/AlertsDashboard.tsx': /useHighlightAfterClose\(isJobModalOpen/,
};

const origemComIdentidade = {
  'src/components/calendar/AgendaView.tsx': /data-focus-id=\{job\.id\}/,
  'src/components/calendar/JobBlock.tsx': /data-focus-id=\{job\.id\}/,
  'src/components/operator/OperatorProductionCard.tsx': /data-focus-id=\{job\.id\}/,
  'src/components/operator/OperatorReadyJobCard.tsx': /data-focus-id=\{job\.id\}/,
};

describe('A.18.138: foco e destaque de volta ao item de origem', () => {
  for (const [arquivo, padrao] of Object.entries(telasComDetalhe)) {
    it(`${path.basename(arquivo)} fecha o detalhe destacando a origem`, () => {
      expect(ler(arquivo)).toMatch(padrao);
    });
  }

  for (const [arquivo, padrao] of Object.entries(origemComIdentidade)) {
    it(`${path.basename(arquivo)} marca o item com data-focus-id`, () => {
      expect(ler(arquivo)).toMatch(padrao);
    });
  }
});

describe('A.18.137: anterior/proxima em toda tela que abre o detalhe', () => {
  const telas = ['src/pages/DailyCalendar.tsx', 'src/pages/WeeklyCalendar.tsx', 'src/pages/OperatorView.tsx'];
  for (const arquivo of telas) {
    it(`${path.basename(arquivo)} passa a navegacao entre OS ao modal`, () => {
      const fonte = ler(arquivo);
      expect(fonte).toMatch(/useJobNavigation\(/);
      // As props do modal em OperatorView quebram linha: basta estar no mesmo elemento.
      const modal = fonte.slice(fonte.indexOf('<JobDetailsModal'));
      expect(modal.slice(0, modal.indexOf('/>'))).toContain('{...jobNavigation}');
    });
  }
});
