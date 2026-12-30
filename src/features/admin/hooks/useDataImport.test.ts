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

import {
  useDataImport, buildImportRecord, buildFailedRowsCsv, COLUNA_ERRO_REENVIO,
  type ImportColumn, type ImportColumnSpec,
} from './useDataImport';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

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

// Furo P1: a conversão engolia o separador de milhar e gravava valor 1000x
// errado EM SILÊNCIO. Medido antes do conserto: sample_size "1.000" -> 1,
// quantity_used "1.000" -> 1 e quantity_used "1,234.56" -> 1.23456.
describe('buildImportRecord — separador de milhar ambíguo é recusado, não adivinhado', () => {
  function num(raw: string, destino: 'quantity_used' | 'sample_size') {
    return buildImportRecord([LOT, 'Tinta', raw], cols('lot_id', 'component_name', destino), SPECS);
  }

  it('integer: "1.000" (mil em pt-BR, um em en-US) é recusado com o que escrever', () => {
    const msg = erro(num('1.000', 'sample_size'));
    expect(msg).toContain('ambíguo');
    expect(msg).toContain('"1000"');
    expect(msg).toContain('"1"');
  });

  it('numeric: "1.000" é recusado em vez de virar 1', () => {
    expect(erro(num('1.000', 'quantity_used'))).toContain('ambíguo');
    expect(erro(num('1,000', 'quantity_used'))).toContain('ambíguo');
    expect(erro(num('12,500', 'quantity_used'))).toContain('ambíguo');
  });

  it('numeric: parte inteira começando em zero só pode ser decimal', () => {
    expect(ok(num('0,125', 'quantity_used')).quantity_used).toBe(0.125);
    expect(ok(num('0.045', 'quantity_used')).quantity_used).toBe(0.045);
  });

  it('numeric: o decimal sugerido é aceito quando reescrito', () => {
    expect(erro(num('1,125', 'quantity_used'))).toContain('"1.1250"');
    expect(ok(num('1.1250', 'quantity_used')).quantity_used).toBe(1.125);
  });

  it('numeric: "1,234.56" (Excel en-US) vira 1234.56, não 1.23456', () => {
    expect(ok(num('1,234.56', 'quantity_used')).quantity_used).toBe(1234.56);
    expect(ok(num('1.234,56', 'quantity_used')).quantity_used).toBe(1234.56);
  });

  it('mantém o que tem uma leitura só: sem separador, decimal e milhar repetido', () => {
    expect(ok(num('1000', 'sample_size')).sample_size).toBe(1000);
    expect(ok(num('1.000.000', 'quantity_used')).quantity_used).toBe(1000000);
    expect(ok(num('1,000,000', 'quantity_used')).quantity_used).toBe(1000000);
    expect(ok(num('3.5', 'quantity_used')).quantity_used).toBe(3.5);
    expect(ok(num('1234,567', 'quantity_used')).quantity_used).toBe(1234.567);
    expect(ok(num('-1.5', 'quantity_used')).quantity_used).toBe(-1.5);
    expect(erro(num('-1.000', 'quantity_used'))).toContain('"-1000"');
    expect(erro(num('1.00.0', 'quantity_used'))).toContain('não é um número');
  });
});

// Furo P2: o fallback `new Date(raw)` inventava data a partir de número solto.
// Medido antes do conserto: inspected_at "5" -> 2001-05-01T03:00:00.000Z e
// "2026" -> 2026-01-01T00:00:00.000Z.
describe('buildImportRecord — data só de formato reconhecido', () => {
  function dt(raw: string, destino: 'inspected_at' | 'vencimento') {
    return buildImportRecord([LOT, 'Tinta', raw], cols('lot_id', 'component_name', destino), SPECS);
  }

  it('timestamp: número solto é recusado em vez de virar data inventada', () => {
    expect(erro(dt('5', 'inspected_at'))).toContain('não é uma data/hora');
    expect(erro(dt('2026', 'inspected_at'))).toContain('não é uma data/hora');
    expect(erro(dt('5', 'inspected_at'))).toContain('dd/MM/yyyy');
  });

  it('date: número solto e mês escrito também são recusados', () => {
    expect(erro(dt('2026', 'vencimento'))).toContain('não é uma data');
    expect(erro(dt('Feb 6 2026', 'vencimento'))).toContain('não é uma data');
  });

  it('timestamp: segue aceitando ISO com e sem fuso, e recusa dia inexistente', () => {
    expect(ok(dt('2026-02-06T08:00:00Z', 'inspected_at')).inspected_at).toBe('2026-02-06T08:00:00.000Z');
    // TZ dos testes = America/Sao_Paulo (UTC-3): 09:30 local = 12:30Z.
    expect(ok(dt('2026-02-06T09:30', 'inspected_at')).inspected_at).toBe('2026-02-06T12:30:00.000Z');
    expect(ok(dt('2026-02-06 09:30:15', 'inspected_at')).inspected_at).toBe('2026-02-06T12:30:15.000Z');
    expect(erro(dt('2026-02-31T08:00:00Z', 'inspected_at'))).toContain('não é uma data/hora');
    expect(erro(dt('2026-02-06T25:00', 'inspected_at'))).toContain('não é uma data/hora');
  });

  it('timestamp: hora fora de faixa no formato pt-BR é recusada, não deslocada', () => {
    // Antes do conserto "01:99" virava 02:39 calado.
    expect(erro(dt('06/02/2026 01:99', 'inspected_at'))).toContain('não é uma data/hora');
    expect(ok(dt('06/02/2026 23:59:59', 'inspected_at')).inspected_at).toBe('2026-02-07T02:59:59.000Z');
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
    expect(insert).toHaveBeenCalledWith(
      [{ lot_id: LOT, component_name: 'Tinta', quantity_used: 3.5 }],
      { defaultToNull: false },
    );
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

  // Furo P4: com o preview descartado, sem chave única e sem "reimportar as
  // linhas que falharam", a única saída do usuário era subir o CSV inteiro de
  // novo — duplicando o que já tinha entrado.
  it('devolve as linhas que falharam em CSV reenviável, com cabeçalho e motivo', async () => {
    const insert = vi.fn().mockResolvedValue({ error: null });
    (supabase.from as unknown as Mock).mockReturnValue({ insert });

    const { result } = renderHook(() => useDataImport('lot_components', SPECS), { wrapper: createWrapper() });

    await act(async () => {
      await result.current.parseFile(csv(
        `lote;componente;qtd\n${LOT};Tinta;3,5\n${LOT};Verniz;1.000\n${LOT};Cola;abc\n`
      ));
    });
    act(() => {
      result.current.updateColumnMapping(0, 'lot_id');
      result.current.updateColumnMapping(1, 'component_name');
      result.current.updateColumnMapping(2, 'quantity_used');
    });

    act(() => result.current.executeImport());
    await waitFor(() => expect(result.current.importResult).not.toBeNull());

    const resultado = result.current.importResult!;
    expect(resultado).toMatchObject({ totalRows: 3, imported: 1, failed: 2 });
    expect(resultado.errors).toHaveLength(resultado.failed);
    expect(resultado.headers).toEqual(['lote', 'componente', 'qtd']);

    const reenvio = buildFailedRowsCsv(resultado)!.split('\n');
    expect(reenvio[0]).toBe(`lote;componente;qtd;${COLUNA_ERRO_REENVIO}`);
    expect(reenvio[1]).toContain(`${LOT};Verniz;1.000;`);
    expect(reenvio[1]).toContain('ambíguo');
    expect(reenvio[2]).toContain(`${LOT};Cola;abc;`);
    // Só o que falhou: a linha que entrou não volta no arquivo de reenvio.
    expect(buildFailedRowsCsv(resultado)).not.toContain('Tinta');
  });

  it('lote recusado pelo banco entra no CSV de reenvio linha por linha', async () => {
    const insert = vi.fn().mockResolvedValue({ error: { message: 'violates foreign key' } });
    (supabase.from as unknown as Mock).mockReturnValue({ insert });

    const { result } = renderHook(() => useDataImport('lot_components', SPECS), { wrapper: createWrapper() });

    await act(async () => {
      await result.current.parseFile(csv(`lote;componente\n${LOT};Tinta\n${LOT};Verniz\n`));
    });
    act(() => {
      result.current.updateColumnMapping(0, 'lot_id');
      result.current.updateColumnMapping(1, 'component_name');
    });

    act(() => result.current.executeImport());
    await waitFor(() => expect(result.current.importResult).not.toBeNull());

    const resultado = result.current.importResult!;
    expect(resultado).toMatchObject({ imported: 0, failed: 2 });
    expect(resultado.errors.map(e => e.row)).toEqual([0, 1]);
    const reenvio = buildFailedRowsCsv(resultado)!;
    expect(reenvio).toContain(`${LOT};Tinta;lote de 2 linha(s) recusado pelo banco: violates foreign key`);
    expect(reenvio).toContain(`${LOT};Verniz;lote de 2 linha(s)`);
  });

  it('importação sem falha não gera CSV de reenvio', async () => {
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

    expect(buildFailedRowsCsv(result.current.importResult!)).toBeNull();
  });
});

describe('useDataImport — leitura do arquivo', () => {
  beforeEach(() => vi.clearAllMocks());

  async function importar(conteudo: BlobPart, destinos: string[]) {
    const insert = vi.fn().mockResolvedValue({ error: null });
    (supabase.from as unknown as Mock).mockReturnValue({ insert });
    const hook = renderHook(() => useDataImport('lot_components', SPECS), { wrapper: createWrapper() });

    await act(async () => {
      await hook.result.current.parseFile(new File([conteudo], 'componentes.csv', { type: 'text/csv' }));
    });
    act(() => destinos.forEach((destino, i) => hook.result.current.updateColumnMapping(i, destino)));
    act(() => hook.result.current.executeImport());

    return { insert, result: hook.result };
  }

  it('delimitador e quebra de linha entre aspas não deslocam as colunas', async () => {
    const { insert } = await importar(
      `lote,componente,fornecedor\n${LOT},"Tinta, azul ""fosca""","Rua 1\nSala 2"\n${LOT},Tubo 1/2",ACME\n`,
      ['lot_id', 'component_name', 'supplier'],
    );

    await waitFor(() => expect(insert).toHaveBeenCalled());
    expect(insert.mock.calls[0][0]).toEqual([
      { lot_id: LOT, component_name: 'Tinta, azul "fosca"', supplier: 'Rua 1\nSala 2' },
      { lot_id: LOT, component_name: 'Tubo 1/2"', supplier: 'ACME' },
    ]);
  });

  it('o CSV de reenvio relê igual, mesmo com o delimitador dentro da célula', async () => {
    const insert = vi.fn().mockResolvedValue({ error: { message: 'recusado' } });
    (supabase.from as unknown as Mock).mockReturnValue({ insert });
    const hook = renderHook(() => useDataImport('lot_components', SPECS), { wrapper: createWrapper() });

    await act(async () => {
      await hook.result.current.parseFile(csv(`lote,componente\n${LOT},"Tinta, azul"\n`));
    });
    act(() => {
      hook.result.current.updateColumnMapping(0, 'lot_id');
      hook.result.current.updateColumnMapping(1, 'component_name');
    });
    act(() => hook.result.current.executeImport());
    await waitFor(() => expect(hook.result.current.importResult).not.toBeNull());

    const reenvio = buildFailedRowsCsv(hook.result.current.importResult!)!;
    expect(reenvio).toContain(`${LOT},"Tinta, azul",`);
  });

  it('CSV em Latin-1 mantém os acentos e avisa', async () => {
    const latin1 = Uint8Array.from(
      `lote;componente\n${LOT};Alumínio e Acrílico\n`,
      (c) => c.charCodeAt(0),
    );
    const { insert } = await importar(latin1, ['lot_id', 'component_name']);

    await waitFor(() => expect(insert).toHaveBeenCalled());
    expect(insert.mock.calls[0][0]).toEqual([{ lot_id: LOT, component_name: 'Alumínio e Acrílico' }]);
    expect(toast.warning).toHaveBeenCalledWith(expect.stringContaining('Latin-1'));
  });

  it('arquivo só com cabeçalho não informa sucesso', async () => {
    const { insert } = await importar('lote;componente\n', ['lot_id', 'component_name']);

    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(toast.success).not.toHaveBeenCalled();
    expect(insert).not.toHaveBeenCalled();
  });

  it('célula vazia ao lado de linha preenchida usa o padrão do banco, não NULL', async () => {
    const { insert } = await importar(
      `lote;componente;qtd\n${LOT};Tinta;3\n${LOT};Verniz;\n`,
      ['lot_id', 'component_name', 'quantity_used'],
    );

    await waitFor(() => expect(insert).toHaveBeenCalled());
    expect(insert.mock.calls[0][1]).toEqual({ defaultToNull: false });
  });

  it('reset tira o resultado anterior', async () => {
    const { result } = await importar(`lote;componente\n${LOT};Tinta\n`, ['lot_id', 'component_name']);
    await waitFor(() => expect(result.current.importResult).not.toBeNull());

    act(() => result.current.reset());

    await waitFor(() => expect(result.current.importResult).toBeNull());
  });
});
