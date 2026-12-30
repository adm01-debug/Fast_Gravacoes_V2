import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  dadosRelatorioOs,
  dadosRelatorioQualidade,
  baixarRelatorio,
  type JobParaRelatorio,
} from './relatorioPdf';
import { supabase } from '@/integrations/supabase/client';

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { functions: { invoke: vi.fn() } },
}));

const job: JobParaRelatorio = {
  id: 'job-1',
  order_number: 'OS-123',
  client: 'Cliente Teste',
  product: 'Caneca',
  status: 'in_progress',
  quantity: 100,
  produced_quantity: 90,
  lost_pieces: 10,
  created_at: '2026-12-14T10:00:00.000Z',
};

const checklist = {
  id: 'check-1',
  job_id: 'job-1',
  checked_by_name: 'Operador',
  material_verified: true,
  color_verified: true,
  machine_clean: false,
  tools_ready: true,
  notes: 'Tinta conferida',
  completed_at: null,
  created_at: '2026-12-14T10:05:00.000Z',
};

describe('dadosRelatorioOs', () => {
  it('entrega os campos que a edge de relatório consome', () => {
    const dados = dadosRelatorioOs(job);
    expect(dados.order_number).toBe('OS-123');
    expect(dados.quantity).toBe(100);
    expect(dados.lost_pieces).toBe(10);
    expect(dados.client).toBe('Cliente Teste');
  });
});

describe('dadosRelatorioQualidade', () => {
  it('calcula a taxa de qualidade e traduz o checklist', () => {
    const dados = dadosRelatorioQualidade(job, checklist);
    expect(dados.quality_rate).toBe(90);
    expect(dados.total_produced).toBe(90);
    expect(dados.total_lost).toBe(10);
    expect(dados.checklist).toHaveLength(4);
    expect(
      dados.checklist.find((c) => c.description.includes('Cor'))?.approved
    ).toBe(true);
    expect(dados.notes).toBe('Tinta conferida');
  });

  it('sem checklist registrado o relatório ainda sai, sem inventar aprovação', () => {
    const dados = dadosRelatorioQualidade(job, null);
    expect(dados.checklist).toEqual([]);
    expect(dados.notes).toBe('');
    expect(dados.quality_rate).toBe(90);
  });

  it('sem peças contadas não inventa taxa de qualidade', () => {
    const dados = dadosRelatorioQualidade(
      { ...job, produced_quantity: null, lost_pieces: null },
      null
    );
    expect(dados.quality_rate).toBeNull();
    expect(dados.total_produced).toBe(0);
    expect(dados.total_lost).toBe(0);
  });
});

describe('baixarRelatorio', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal(
      'URL',
      Object.assign(URL, {
        createObjectURL: vi.fn(() => 'blob:x'),
        revokeObjectURL: vi.fn(),
      })
    );
  });

  it('invoca a edge com o tipo e baixa o texto devolvido', async () => {
    vi.mocked(supabase.functions.invoke).mockResolvedValue({
      data: 'RELATORIO',
      error: null,
    } as never);
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => {});

    await baixarRelatorio(
      'quality-report',
      { order_number: 'OS-123' },
      'qualidade_os_OS-123'
    );

    expect(supabase.functions.invoke).toHaveBeenCalledWith('pdf-generator', {
      body: { type: 'quality-report', data: { order_number: 'OS-123' } },
    });
    expect(click).toHaveBeenCalled();
    click.mockRestore();
  });

  it('propaga o erro da edge em vez de baixar arquivo vazio', async () => {
    vi.mocked(supabase.functions.invoke).mockResolvedValue({
      data: null,
      error: new Error('edge fora'),
    } as never);
    await expect(baixarRelatorio('job-report', {}, 'x')).rejects.toThrow(
      'edge fora'
    );
  });
});
