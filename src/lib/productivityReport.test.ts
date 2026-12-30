import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { generateProductivityReport } from './productivityReport';

interface Celula {
  section: string;
  column: { index: number };
  cell: { text: string[]; styles: { textColor?: number[]; fontStyle?: string } };
}
interface Tabela {
  head: string[][];
  body: string[][];
  didParseCell?: (celula: Celula) => void;
}

const { pdf } = vi.hoisted(() => ({
  pdf: {
    textos: [] as string[],
    tabelas: [] as unknown[],
    paginas: 1,
    arquivo: '',
    fimDaTabela: 80,
  },
}));

vi.mock('jspdf', () => ({
  default: class {
    lastAutoTable = { finalY: 0 };
    internal = { pageSize: { getWidth: () => 210, getHeight: () => 297 } };
    text(texto: string) { pdf.textos.push(texto); }
    addPage() { pdf.paginas += 1; }
    getNumberOfPages() { return pdf.paginas; }
    save(nome: string) { pdf.arquivo = nome; }
    setFillColor() {}
    rect() {}
    setTextColor() {}
    setFontSize() {}
    setFont() {}
    setPage() {}
  },
}));
vi.mock('jspdf-autotable', () => ({
  default: (doc: { lastAutoTable: { finalY: number } }, opcoes: unknown) => {
    pdf.tabelas.push(opcoes);
    doc.lastAutoTable.finalY = pdf.fimDaTabela;
  },
}));
vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));

type Dados = Parameters<typeof generateProductivityReport>[0];

const operador = (over: Record<string, unknown>) =>
  ({
    operatorId: 'op-1',
    operatorName: 'Ana',
    isActive: true,
    efficiencyScore: 90,
    totalJobsCompleted: 8,
    totalPiecesProduced: 400,
    lossRate: 2,
    productionVelocity: 12.34,
    ...over,
  }) as unknown as Dados['operators'][number];

const meta = (over: Record<string, unknown>) =>
  ({
    operator_id: 'op-1',
    goal_type: 'efficiency',
    target_value: 80,
    period_start: '2026-03-01',
    period_end: '2026-03-31',
    ...over,
  }) as unknown as Dados['goals'][number];

const dados = (over: Partial<Dados> = {}): Dados => ({
  operators: [
    operador({ operatorId: 'op-2', operatorName: 'Bia', efficiencyScore: 55 }),
    operador({}),
    operador({ operatorId: 'op-3', operatorName: 'Inativo', isActive: false }),
  ],
  goals: [],
  period: 'Últimos 30 dias',
  overallStats: { averageEfficiency: 72.5, totalJobsCompleted: 16, totalPiecesProduced: 800, averageLossRate: 2 },
  ...over,
});

const tabela = (indice: number) => pdf.tabelas[indice] as Tabela;

const pintar = (indiceDaTabela: number, coluna: number, texto: string) => {
  const celula: Celula = { section: 'body', column: { index: coluna }, cell: { text: [texto], styles: {} } };
  tabela(indiceDaTabela).didParseCell?.(celula);
  return celula.cell.styles.textColor;
};

const VERDE = [22, 163, 74];
const AMARELO = [234, 179, 8];
const VERMELHO = [220, 38, 38];

describe('generateProductivityReport', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-03-12T14:30:00'));
    pdf.textos = [];
    pdf.tabelas = [];
    pdf.paginas = 1;
    pdf.arquivo = '';
    pdf.fimDaTabela = 80;
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('monta resumo e ranking só com os ativos, do mais eficiente ao menos', () => {
    generateProductivityReport(dados());

    expect(pdf.textos).toContain('Período: Últimos 30 dias');
    expect(pdf.textos).toContain('Gerado em: 12 de março de 2026 às 14:30');
    expect(tabela(0).body[0]).toEqual(['Operadores Ativos', '2', 'Total cadastrados:', '3']);
    expect(tabela(0).body[1]?.[1]).toBe('72.5%');
    expect(tabela(1).body).toEqual([
      ['1º', 'Ana', '90.0%', '8', '400', '2.0%', '12.3/h'],
      ['2º', 'Bia', '55.0%', '8', '400', '2.0%', '12.3/h'],
    ]);
    expect(pdf.tabelas).toHaveLength(2);
    expect(pdf.arquivo).toBe('relatorio-produtividade-2026-03-12-1430.pdf');
  });

  it('pinta a eficiência por faixa', () => {
    generateProductivityReport(dados());
    expect(pintar(1, 2, '80.0%')).toEqual(VERDE);
    expect(pintar(1, 2, '60.0%')).toEqual(AMARELO);
    expect(pintar(1, 2, '59.9%')).toEqual(VERMELHO);
    expect(pintar(1, 1, 'Ana')).toBeUndefined();
  });

  it('agrupa metas por período, calcula o progresso e resume o atingimento', () => {
    generateProductivityReport(
      dados({
        goals: [
          meta({}),
          meta({ operator_id: 'op-2', goal_type: 'jobs_completed', target_value: 16 }),
          meta({ operator_id: 'sem-cadastro', goal_type: 'loss_rate', target_value: 5, period_start: '2026-04-01', period_end: '2026-04-30' }),
        ],
      }),
    );

    expect(pdf.textos).toContain('Período: 01/03/2026 - 31/03/2026');
    expect(pdf.textos).toContain('Período: 01/04/2026 - 30/04/2026');
    expect(tabela(2).body[0]?.slice(0, 4)).toEqual(['Ana', expect.any(String), '80.0%', '90.0%']);
    expect(tabela(2).body[0]?.[5]).toBe('✓ Atingida');
    expect(tabela(2).body[1]?.slice(2)).toEqual(['16', '8', '50%', 'Em andamento']);
    expect(tabela(3).body[0]?.[0]).toBe('N/A');
    expect(pdf.textos).toContain('Resumo de Metas: 1/3 atingidas (33% taxa de sucesso)');

    expect(pintar(2, 4, '100%')).toEqual(VERDE);
    expect(pintar(2, 4, '75%')).toEqual(AMARELO);
    expect(pintar(2, 4, '40%')).toEqual(VERMELHO);
    expect(pintar(2, 5, '✓ Atingida')).toEqual(VERDE);
  });

  it('quebra a página quando a tabela termina no rodapé e numera todas', () => {
    pdf.fimDaTabela = 270;
    generateProductivityReport(dados({ goals: [meta({})] }));

    expect(pdf.paginas).toBeGreaterThan(1);
    expect(pdf.textos).toContain(`Página 1 de ${pdf.paginas}`);
    expect(pdf.textos).toContain(`Página ${pdf.paginas} de ${pdf.paginas}`);
  });
});
