import { describe, it, expect, vi, beforeEach, Mock } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() },
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: vi.fn() },
}));

import { useDataImport, buildImportRecord, type ImportColumn, type ImportColumnSpec } from './useDataImport';
import { supabase } from '@/integrations/supabase/client';

const LOT = '11111111-2222-3333-4444-555555555555';

const SPECS: ImportColumnSpec[] = [
  { name: 'lot_id', type: 'uuid', notNull: true },
  { name: 'component_name', type: 'text', notNull: true },
  { name: 'quantity_used', type: 'numeric' },
  { name: 'material_id', type: 'uuid' },
  { name: 'sample_size', type: 'integer' },
  { name: 'inspected_at', type: 'timestamp' },
  { name: 'vencimento', type: 'date' },
];

function cols(...destinos: string[]): ImportColumn[] {
  return destinos.map((mappedTo, index) => ({ header: `col${index}`, index, mappedTo }));
}

function ok(resultado: ReturnType<typeof buildImportRecord>) {
  if ('error' in resultado) throw new Error(`esperava sucesso, veio erro: ${resultado.error}`);
  return resultado.record;
}

function erro(resultado: ReturnType<typeof buildImportRecord>) {
  if (!('error' in resultado)) throw new Error('esperava erro, veio registro');
  return resultado.error;
}

describe('buildImportRecord — conversão por tipo da coluna de destino', () => {
  it('numeric: converte para número, aceitando decimal com vírgula do CSV pt-BR', () => {
    expect(ok(buildImportRecord([LOT, 'Tinta', '3.5'], cols('lot_id', 'component_name', 'quantity_used'), SPECS)))
      .toEqual({ lot_id: LOT, component_name: 'Tinta', quantity_used: 3.5 });

    expect(ok(buildImportRecord([LOT, 'Tinta', '1.234,56'], cols('lot_id', 'component_name', 'quantity_used'), SPECS)))
      .toEqual({ lot_id: LOT, component_name: 'Tinta', quantity_used: 1234.56 });
  });

  it('numeric: recusa a linha quando o valor não é número', () => {
    const msg = erro(buildImportRecord([LOT, 'Tinta', 'três'], cols('lot_id', 'component_name', 'quantity_used'), SPECS));
    expect(msg).toContain('quantity_used');
    expect(msg).toContain('não é um número');
  });

  it('numeric vazio: fica FORA do registro, nunca vira string vazia', () => {
    const record = ok(buildImportRecord([LOT, 'Tinta', ''], cols('lot_id', 'component_name', 'quantity_used'), SPECS));
    expect(record).toEqual({ lot_id: LOT, component_name: 'Tinta' });
    expect('quantity_used' in record).toBe(false);
  });

  it('integer: aceita inteiro e recusa fracionário', () => {
    expect(ok(buildImportRecord([LOT, 'Tinta', '12'], cols('lot_id', 'component_name', 'sample_size'), SPECS)).sample_size)
      .toBe(12);
    expect(erro(buildImportRecord([LOT, 'Tinta', '12.5'], cols('lot_id', 'component_name', 'sample_size'), SPECS)))
      .toContain('não é um número inteiro');
  });

  it('uuid: aceita UUID e recusa texto solto ou vazio em coluna NOT NULL', () => {
    expect(ok(buildImportRecord([LOT, 'Tinta', LOT], cols('lot_id', 'component_name', 'material_id'), SPECS)).material_id)
      .toBe(LOT);
    expect(erro(buildImportRecord([LOT, 'Tinta', 'lote-1'], cols('lot_id', 'component_name', 'material_id'), SPECS)))
      .toContain('não é um UUID');
    expect(erro(buildImportRecord(['', 'Tinta'], cols('lot_id', 'component_name'), SPECS)))
      .toContain('"lot_id" é obrigatória e veio vazia');
  });

  it('uuid opcional vazio: fica fora do registro em vez de ir como ""', () => {
    const record = ok(buildImportRecord([LOT, 'Tinta', ''], cols('lot_id', 'component_name', 'material_id'), SPECS));
    expect('material_id' in record).toBe(false);
  });

  it('timestamp: aceita ISO e dd/MM/yyyy HH:mm, recusa data impossível', () => {
    expect(ok(buildImportRecord([LOT, 'Tinta', '2026-02-06T08:00:00Z'], cols('lot_id', 'component_name', 'inspected_at'), SPECS)).inspected_at)
      .toBe('2026-02-06T08:00:00.000Z');
    // TZ dos testes = America/Sao_Paulo (UTC-3): 06/02/2026 09:30 local = 12:30Z.
    expect(ok(buildImportRecord([LOT, 'Tinta', '06/02/2026 09:30'], cols('lot_id', 'component_name', 'inspected_at'), SPECS)).inspected_at)
      .toBe('2026-02-06T12:30:00.000Z');
    expect(erro(buildImportRecord([LOT, 'Tinta', '31/02/2026'], cols('lot_id', 'component_name', 'inspected_at'), SPECS)))
      .toContain('não é uma data/hora');
  });

  it('date: entrega yyyy-MM-dd do dia local, não o timestamp inteiro', () => {
    expect(ok(buildImportRecord([LOT, 'Tinta', '06/02/2026'], cols('lot_id', 'component_name', 'vencimento'), SPECS)).vencimento)
      .toBe('2026-02-06');
    expect(erro(buildImportRecord([LOT, 'Tinta', 'ontem'], cols('lot_id', 'component_name', 'vencimento'), SPECS)))
      .toContain('não é uma data');
  });

  it('text: passa o valor como está', () => {
    expect(ok(buildImportRecord([LOT, 'Tinta 3,5kg'], cols('lot_id', 'component_name'), SPECS)).component_name)
      .toBe('Tinta 3,5kg');
  });
});

function createWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } },
  });
  return ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client: queryClient }, children);
}

function csv(conteudo: string) {
  const file = new File([conteudo], 'componentes.csv', { type: 'text/csv' });
  // jsdom não implementa File.text() em todas as versões: garante o texto.
  Object.defineProperty(file, 'text', { value: () => Promise.resolve(conteudo) });
  return file;
}

describe('useDataImport — gravação', () => {
  beforeEach(() => vi.clearAllMocks());

  it('manda número para coluna numérica e recusa a linha inválida sem ir ao banco', async () => {
    const insert = vi.fn().mockResolvedValue({ error: null });
    (supabase.from as unknown as Mock).mockReturnValue({ insert });

    const { result } = renderHook(() => useDataImport('lot_components', SPECS), { wrapper: createWrapper() });

    await act(async () => {
      await result.current.parseFile(csv(
        `lote;componente;qtd\n${LOT};Tinta;3,5\n${LOT};Verniz;abc\n`
      ));
    });

    act(() => {
      result.current.updateColumnMapping(0, 'lot_id');
      result.current.updateColumnMapping(1, 'component_name');
      result.current.updateColumnMapping(2, 'quantity_used');
    });

    act(() => result.current.executeImport());

    await waitFor(() => expect(result.current.importResult).not.toBeNull());

    expect(insert).toHaveBeenCalledTimes(1);
    expect(insert).toHaveBeenCalledWith([
      { lot_id: LOT, component_name: 'Tinta', quantity_used: 3.5 },
    ]);
    expect(result.current.importResult).toMatchObject({ totalRows: 2, imported: 1, failed: 1 });
    expect(result.current.importResult?.errors[0]).toMatchObject({ row: 1 });
    expect(result.current.importResult?.errors[0].error).toContain('quantity_used');
  });

  // Furo 3: sem a guarda, o preview continuava carregado e um segundo clique
  // inseria o mesmo CSV outra vez.
  it('descarta o preview depois de gravar e um segundo clique não insere de novo', async () => {
    const insert = vi.fn().mockResolvedValue({ error: null });
    (supabase.from as unknown as Mock).mockReturnValue({ insert });

    const { result } = renderHook(() => useDataImport('lot_components', SPECS), { wrapper: createWrapper() });

    await act(async () => {
      await result.current.parseFile(csv(`lote;componente\n${LOT};Tinta\n`));
    });
    act(() => {
      result.current.updateColumnMapping(0, 'lot_id');
      result.current.updateColumnMapping(1, 'component_name');
    });

    act(() => result.current.executeImport());
    await waitFor(() => expect(result.current.importResult?.imported).toBe(1));

    expect(result.current.preview).toBeNull();
    expect(result.current.file).toBeNull();

    act(() => result.current.executeImport());
    await waitFor(() => expect(insert).toHaveBeenCalledTimes(1));
  });
});
