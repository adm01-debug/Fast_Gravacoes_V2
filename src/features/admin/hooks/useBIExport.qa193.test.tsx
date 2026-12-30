import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { subDays } from 'date-fns';

// QA.193: o botao do drill-down exportava o periodo inteiro e o PDF dizia sempre "Ultimos 30 dias".
const { exportProductionReport, exportLossesReport, exportDelaysReport } = vi.hoisted(() => ({
  exportProductionReport: vi.fn(),
  exportLossesReport: vi.fn(),
  exportDelaysReport: vi.fn(),
}));
vi.mock('@/lib/pdfExport', () => ({ exportProductionReport, exportLossesReport, exportDelaysReport }));
vi.mock('@/hooks/useABCCosts', () => ({ useABCCosts: () => ({ averageUnitCost: 1 }) }));
vi.mock('sonner', () => ({ toast: { info: vi.fn(), success: vi.fn(), warning: vi.fn(), error: vi.fn() } }));

import { useBIExport, periodDateRange } from './useBIExport';

const jobDoPeriodo = { id: 'p1', order_number: 'OS-PERIODO', client: 'Cliente A', product: 'Caneca', status: 'finished', quantity: 10 };
const jobDoDrill = { id: 'd1', order_number: 'OS-DRILL', client: 'Cliente B', product: 'Chinelo', status: 'finished', quantity: 5 };

describe('useBIExport - recorte do drill-down e periodo do PDF (QA.193)', () => {
  beforeEach(() => {
    exportProductionReport.mockReset();
    exportLossesReport.mockReset();
    exportDelaysReport.mockReset();
  });

  it('PDF do drill-down leva as OS do dialogo, nao o periodo inteiro', async () => {
    const { result } = renderHook(() => useBIExport({ periodJobsList: [jobDoPeriodo] }));
    await act(async () => {
      await result.current.handleExport('pdf', 'Atrasados', { drillDownJobs: [jobDoDrill] });
    });
    const jobs = exportProductionReport.mock.calls[0][0] as Array<{ order_number: string }>;
    expect(jobs.map((j) => j.order_number)).toEqual(['OS-DRILL']);
  });

  it('PDF do drill-down usa as datas do periodo escolhido no painel', async () => {
    const recorte = periodDateRange('week');
    expect(recorte?.label).toBe('Últimos 7 dias');
    const { result } = renderHook(() => useBIExport({ periodJobsList: [jobDoPeriodo] }));
    await act(async () => {
      await result.current.handleExport('pdf', 'Segmento', {
        drillDownJobs: [jobDoDrill],
        periodStart: recorte!.start,
        periodEnd: recorte!.end,
        periodLabel: recorte!.label,
      });
    });
    const dateRange = exportProductionReport.mock.calls[0][1] as { start: Date; end: Date; label: string };
    expect(dateRange.label).toBe('Últimos 7 dias');
    // startOfDay do inicio do periodo: nunca um instante no meio do dia
    expect(dateRange.start.getHours()).toBe(0);
    expect(dateRange.start.getMinutes()).toBe(0);
  });

  it('sem periodo informado o PDF mantem o padrao de 30 dias', async () => {
    const { result } = renderHook(() => useBIExport({ periodJobsList: [jobDoPeriodo] }));
    await act(async () => {
      await result.current.handleExport('pdf', 'Segmento');
    });
    const dateRange = exportProductionReport.mock.calls[0][1] as { start: Date; label: string };
    expect(dateRange.label).toBe('Últimos 30 dias');
    const dias = (Date.now() - dateRange.start.getTime()) / 86_400_000;
    expect(Math.round(dias)).toBe(30);
  });

  it('periodDateRange nao inventa janela para "todo o periodo"', () => {
    expect(periodDateRange('all')).toBeNull();
    const mes = periodDateRange('month');
    expect(mes?.label).toBe('Últimos 30 dias');
    expect(subDays(new Date(), 30).getDate()).toBe(mes!.start.getDate());
  });
});
