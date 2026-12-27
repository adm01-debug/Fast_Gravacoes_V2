import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { exportShiftReportPDF, type ShiftReportData } from './shiftReportPdf';

const { pdf } = vi.hoisted(() => ({
  pdf: {
    textos: [] as string[],
    tabela: null as null | { head: string[][]; body: string[][] },
    arquivo: '',
  },
}));

vi.mock('jspdf', () => ({
  default: class {
    internal = { pageSize: { getWidth: () => 210, getHeight: () => 297 } };
    text(texto: string) { pdf.textos.push(texto); }
    getTextWidth(texto: string) { return texto.length; }
    save(nome: string) { pdf.arquivo = nome; }
    setFillColor() {}
    rect() {}
    roundedRect() {}
    setTextColor() {}
    setFontSize() {}
    setFont() {}
  },
}));
vi.mock('jspdf-autotable', () => ({
  default: (_doc: unknown, opcoes: { head: string[][]; body: string[][] }) => {
    pdf.tabela = opcoes;
  },
}));

const os = (over: Record<string, unknown>) =>
  ({
    order_number: 'OS-1',
    client: 'ACME',
    product: 'Caneta',
    technique_id: 't1',
    machine_id: 'm1',
    status: 'finished',
    quantity: 1500,
    produced_quantity: 1200,
    lost_pieces: 60,
    ...over,
  }) as unknown as ShiftReportData['jobs'][number];

const dados = (jobs: ShiftReportData['jobs']): ShiftReportData => ({
  shiftName: 'Manhã',
  shiftStart: new Date('2026-03-12T07:00:00'),
  shiftEnd: new Date('2026-03-12T15:00:00'),
  jobs,
  machines: [{ id: 'm1', code: 'LAS-01' }] as unknown as ShiftReportData['machines'],
  techniques: [{ id: 't1', short_name: 'Laser' }] as unknown as ShiftReportData['techniques'],
});

/** Valor impresso imediatamente antes do rótulo de cada caixa de indicador. */
const indicador = (rotulo: string) => pdf.textos[pdf.textos.indexOf(rotulo) - 1];

describe('exportShiftReportPDF', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-03-12T15:05:00'));
    pdf.textos = [];
    pdf.tabela = null;
    pdf.arquivo = '';
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('imprime o cabeçalho do turno e os indicadores sem contar peça não registrada', async () => {
    await exportShiftReportPDF(
      dados([
        os({}),
        // Finalizada sem quantidade registrada: não entra como produzida.
        os({ order_number: 'OS-2', produced_quantity: null, lost_pieces: null }),
        os({ order_number: 'OS-3', status: 'production', produced_quantity: 10 }),
        os({ order_number: 'OS-4', status: 'delayed' }),
      ]),
    );

    expect(pdf.textos).toContain('Relatório de Turno — Manhã');
    expect(pdf.textos).toContain('12/03/2026 07:00 - 15:00');
    expect(pdf.textos).toContain('Gerado em 12/03/2026 15:05');
    expect(indicador('Jobs Concluídos')).toBe('2');
    expect(indicador('Em Produção')).toBe('1');
    expect(indicador('Atrasados')).toBe('1');
    expect(indicador('Peças Produzidas')).toBe('1.200');
    expect(indicador('Perdas')).toBe('60 (5.0%)');
    expect(pdf.arquivo).toBe('relatorio-turno-2026-03-12-0700.pdf');
  });

  it('traduz status, máquina e técnica na tabela e usa traço no que falta', async () => {
    await exportShiftReportPDF(
      dados([
        os({}),
        os({ order_number: 'OS-9', status: 'rework', technique_id: 'x', machine_id: null, produced_quantity: null, lost_pieces: null }),
      ]),
    );

    expect(pdf.tabela?.head[0]).toHaveLength(9);
    expect(pdf.tabela?.body).toEqual([
      ['OS-1', 'ACME', 'Caneta', 'Laser', 'LAS-01', 'Finalizado', '1500', '1200', '60'],
      ['OS-9', 'ACME', 'Caneta', '-', '-', 'Retrabalho', '1500', '-', '0'],
    ]);
  });

  it('turno sem OS sai zerado, sem dividir por zero', async () => {
    await exportShiftReportPDF(dados([]));

    expect(indicador('Jobs Concluídos')).toBe('0');
    expect(indicador('Perdas')).toBe('0 (0%)');
    expect(pdf.tabela?.body).toEqual([]);
  });
});
