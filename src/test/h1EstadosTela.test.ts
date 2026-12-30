import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * Etapa 17 do plano de UX (h1 nos estados de carregamento e de erro).
 *
 * Quando a pagina aborta o render normal para mostrar "carregando" ou "falhou",
 * o cabecalho com o <h1> nao chega a montar. O leitor de tela fica sem o nome
 * da tela (e o titulo da aba vira a unica pista visual). Nestas telas o estado
 * de erro promove o proprio titulo do EmptyState a <h1>, e o estado de
 * carregamento expoe um <h1 className="sr-only"> com o nome da tela.
 */
const raiz = resolve(__dirname, '../..');
const fonte = (p: string) => readFileSync(resolve(raiz, p), 'utf8');

const PAGINAS_COM_ERRO_DE_TELA_INTEIRA = [
  'ABCCostingDashboard.tsx',
  'AlertsDashboard.tsx',
  'DigitalTwin.tsx',
  'EfficiencyDashboard.tsx',
  'EnergyDashboard.tsx',
  'ExecutiveDashboard.tsx',
  'GamificationPage.tsx',
  'KPIDashboard.tsx',
  'KanbanBoard.tsx',
  'LogisticsPage.tsx',
  'MLPredictionsDashboard.tsx',
  'MachineComparisonPage.tsx',
  'MachinesPage.tsx',
  'OEEDashboard.tsx',
  'OperatorHistoryPage.tsx',
  'OperatorProductivityPage.tsx',
  'OperatorView.tsx',
  'OperatorsPage.tsx',
  'PackagingDashboard.tsx',
  'PendingQueue.tsx',
  'SPCDashboard.tsx',
  'TechnicalKnowledgeBase.tsx',
];

const PAGINAS_COM_CARREGANDO_SEM_CABECALHO = [
  'ABCCostingDashboard.tsx',
  'EnergyDashboard.tsx',
  'ExecutiveDashboard.tsx',
  'GamificationPage.tsx',
  'KPIDashboard.tsx',
  'KanbanBoard.tsx',
  'MLPredictionsDashboard.tsx',
  'MachinesPage.tsx',
  'OperatorView.tsx',
  'OperatorProductivityPage.tsx',
  'PendingQueue.tsx',
];

describe('estados de tela inteira exposem um h1 (etapa 17)', () => {
  it.each(PAGINAS_COM_ERRO_DE_TELA_INTEIRA)(
    '%s: o EmptyState de erro de tela inteira e h1',
    (arquivo) => {
      const s = fonte(`src/pages/${arquivo}`);
      const inicio = s.indexOf('variant="error"');
      expect(inicio).toBeGreaterThan(-1);
      const bloco = s.slice(inicio, inicio + 400);
      expect(bloco).toMatch(/titleAs="h1"/);
    },
  );

  it.each(PAGINAS_COM_CARREGANDO_SEM_CABECALHO)(
    '%s: o retorno antecipado de carregamento tem h1 sr-only',
    (arquivo) => {
      const s = fonte(`src/pages/${arquivo}`);
      const m = s.match(/if \(isLoading[^{]*\{[\s\S]{0,200}/);
      expect(m).not.toBeNull();
      const trecho = s.slice(m!.index!, m!.index! + 900);
      expect(trecho).toMatch(/<h1 className="sr-only">[^<]+<\/h1>/);
    },
  );

  it('OEEDashboard usa o KPIPageSkeleton com titulo', () => {
    expect(fonte('src/pages/OEEDashboard.tsx')).toContain('<KPIPageSkeleton title=');
  });

  it('HeaderSkeleton expoe o titulo opcional como h1 sr-only', () => {
    const s = fonte('src/components/loading/SkeletonLibrary.tsx');
    expect(s).toMatch(/HeaderSkeleton = memo\(\(\{ className, title \}/);
    expect(s).toContain('<h1 className="sr-only">{title}</h1>');
    expect(s).toMatch(/KPIPageSkeleton = memo\(\(\{ title \}/);
  });
});
