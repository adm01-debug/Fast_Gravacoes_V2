import { useState, useCallback } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { showErrorToast } from '@/lib/errorHandling';
import { formatDateOnly } from '@/lib/dateUtils';
import type { Database } from '@/integrations/supabase/types';

type TableName = keyof Database['public']['Tables'];

export interface ImportColumn {
  header: string;
  index: number;
  mappedTo: string | null;
}

/** Tipo da coluna de destino no Postgres — decide a conversão da célula. */
export type ImportColumnType = 'text' | 'numeric' | 'integer' | 'uuid' | 'date' | 'timestamp';

export interface ImportColumnSpec {
  name: string;
  type: ImportColumnType;
  /** NOT NULL sem default aproveitável: célula vazia recusa a linha. */
  notNull?: boolean;
}

export type ImportCellValue = string | number;

export interface ImportPreview {
  headers: string[];
  rows: string[][];
  totalRows: number;
  columns: ImportColumn[];
}

export interface ImportResult {
  totalRows: number;
  imported: number;
  failed: number;
  errors: Array<{ row: number; error: string }>;
}

function parseCSV(text: string): { headers: string[]; rows: string[][] } {
  const lines = text.split(/\r?\n/).filter(line => line.trim() !== '');
  if (lines.length === 0) return { headers: [], rows: [] };

  const delimiter = lines[0].includes(';') ? ';' : ',';
  const headers = lines[0].split(delimiter).map(h => h.trim().replace(/^"|"$/g, ''));
  const rows = lines.slice(1).map(line =>
    line.split(delimiter).map(cell => cell.trim().replace(/^"|"$/g, ''))
  );

  return { headers, rows };
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const BR_DATE_RE = /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?$/;
const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Aceita "1234.56" e o decimal com vírgula do CSV pt-BR ("1.234,56"). */
function parseDecimal(raw: string): number | null {
  const normalizado = raw.includes(',') ? raw.replace(/\./g, '').replace(',', '.') : raw;
  if (!/^[+-]?\d+(\.\d+)?$/.test(normalizado)) return null;
  return Number(normalizado);
}

/** Aceita ISO, 'yyyy-MM-dd' e 'dd/MM/yyyy [HH:mm[:ss]]' (hora local). */
function parseDateCell(raw: string): Date | null {
  const br = BR_DATE_RE.exec(raw);
  if (br) {
    const [dia, mes, ano] = [Number(br[1]), Number(br[2]), Number(br[3])];
    const dt = new Date(ano, mes - 1, dia, Number(br[4] ?? 0), Number(br[5] ?? 0), Number(br[6] ?? 0));
    // new Date(2026, 1, 31) rola para março: só aceita a data que voltou igual.
    if (dt.getFullYear() !== ano || dt.getMonth() !== mes - 1 || dt.getDate() !== dia) return null;
    return dt;
  }

  const iso = ISO_DATE_RE.exec(raw);
  if (iso) {
    const [ano, mes, dia] = [Number(iso[1]), Number(iso[2]), Number(iso[3])];
    const dt = new Date(ano, mes - 1, dia);
    if (dt.getFullYear() !== ano || dt.getMonth() !== mes - 1 || dt.getDate() !== dia) return null;
    return dt;
  }

  const dt = new Date(raw);
  return isNaN(dt.getTime()) ? null : dt;
}

function convertCell(raw: string, type: ImportColumnType): { value: ImportCellValue } | { error: string } {
  switch (type) {
    case 'numeric': {
      const n = parseDecimal(raw);
      return n === null ? { error: `"${raw}" não é um número` } : { value: n };
    }
    case 'integer': {
      const n = parseDecimal(raw);
      if (n === null) return { error: `"${raw}" não é um número` };
      if (!Number.isInteger(n)) return { error: `"${raw}" não é um número inteiro` };
      return { value: n };
    }
    case 'uuid':
      return UUID_RE.test(raw) ? { value: raw } : { error: `"${raw}" não é um UUID` };
    case 'date': {
      const dt = parseDateCell(raw);
      return dt === null ? { error: `"${raw}" não é uma data` } : { value: formatDateOnly(dt) };
    }
    case 'timestamp': {
      const dt = parseDateCell(raw);
      return dt === null ? { error: `"${raw}" não é uma data/hora` } : { value: dt.toISOString() };
    }
    case 'text':
      return { value: raw };
  }
}

/**
 * Converte uma linha do CSV no registro a inserir, pelo TIPO de cada coluna de
 * destino. Célula vazia nunca vira `''`: ou recusa a linha (coluna NOT NULL) ou
 * fica fora do registro, para o banco aplicar o default — `''` em coluna
 * numeric, integer, uuid ou date é erro do banco no melhor caso e dado errado
 * no pior.
 */
export function buildImportRecord(
  row: string[],
  mappedColumns: ImportColumn[],
  specs: ImportColumnSpec[],
): { record: Record<string, ImportCellValue> } | { error: string } {
  const record: Record<string, ImportCellValue> = {};

  for (const col of mappedColumns) {
    if (!col.mappedTo) continue;
    const destino = col.mappedTo;
    const spec = specs.find(s => s.name === destino);
    const raw = (row[col.index] ?? '').trim();

    if (raw === '') {
      if (spec?.notNull) return { error: `coluna "${destino}" é obrigatória e veio vazia` };
      continue;
    }

    const convertido = convertCell(raw, spec?.type ?? 'text');
    if ('error' in convertido) return { error: `coluna "${destino}": ${convertido.error}` };
    record[destino] = convertido.value;
  }

  if (Object.keys(record).length === 0) return { error: 'linha sem nenhum valor nas colunas mapeadas' };
  return { record };
}

export function useDataImport(tableName: TableName, columnSpecs: ImportColumnSpec[] = []) {
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const queryClient = useQueryClient();

  const parseFile = useCallback(async (inputFile: File): Promise<ImportPreview> => {
    setFile(inputFile);
    const text = await inputFile.text();
    const { headers, rows } = parseCSV(text);

    const columns: ImportColumn[] = headers.map((header, index) => ({
      header,
      index,
      mappedTo: null,
    }));

    const previewData: ImportPreview = {
      headers,
      rows: rows.slice(0, 10),
      totalRows: rows.length,
      columns,
    };

    setPreview(previewData);
    return previewData;
  }, []);

  const updateColumnMapping = useCallback((columnIndex: number, mappedTo: string | null) => {
    setPreview(prev => {
      if (!prev) return null;
      const columns = [...prev.columns];
      columns[columnIndex] = { ...columns[columnIndex], mappedTo };
      return { ...prev, columns };
    });
  }, []);

  const importMutation = useMutation({
    mutationFn: async (columnMappings: ImportColumn[]): Promise<ImportResult> => {
      if (!file) throw new Error('Nenhum arquivo selecionado');

      const text = await file.text();
      const { rows } = parseCSV(text);

      const mappedColumns = columnMappings.filter(c => c.mappedTo !== null);
      if (mappedColumns.length === 0) throw new Error('Nenhuma coluna mapeada');

      let imported = 0;
      let failed = 0;
      const errors: Array<{ row: number; error: string }> = [];

      // Converte e valida antes de falar com o banco: a linha que não converte
      // é recusada aqui, com a coluna e o valor na mensagem.
      const validos: Array<{ row: number; record: Record<string, ImportCellValue> }> = [];
      rows.forEach((row, rowIndex) => {
        const resultado = buildImportRecord(row, mappedColumns, columnSpecs);
        if ('error' in resultado) {
          failed += 1;
          errors.push({ row: rowIndex, error: resultado.error });
          return;
        }
        validos.push({ row: rowIndex, record: resultado.record });
      });

      const batchSize = 100;
      for (let i = 0; i < validos.length; i += batchSize) {
        const batch = validos.slice(i, i + batchSize);
        const { error } = await supabase
          .from(tableName)
          .insert(batch.map(v => v.record) as never);
        if (error) {
          failed += batch.length;
          errors.push({
            row: batch[0].row,
            error: `lote de ${batch.length} linha(s) recusado pelo banco: ${error.message}`,
          });
        } else {
          imported += batch.length;
        }
      }

      return { totalRows: rows.length, imported, failed, errors };
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: [tableName] });
      queryClient.invalidateQueries({ queryKey: ['jobs'] });
      // Descarta o preview depois de gravar: sem isso o botão continua
      // habilitado e reclicar insere o mesmo CSV outra vez (essas tabelas não
      // têm chave única para o banco barrar a duplicata).
      setPreview(null);
      setFile(null);
      if (result.failed > 0) {
        toast.warning(`${result.imported} importados, ${result.failed} falharam`);
      } else {
        toast.success(`${result.imported} registros importados com sucesso`);
      }
    },
    onError: (error) => {
      showErrorToast(error, 'Erro na importação');
    },
  });

  const executeImport = useCallback(() => {
    if (!preview) {
      toast.error('Nenhum arquivo carregado');
      return;
    }
    if (importMutation.isPending) return;
    importMutation.mutate(preview.columns);
  }, [preview, importMutation]);

  const reset = useCallback(() => {
    setPreview(null);
    setFile(null);
  }, []);

  return {
    preview,
    file,
    parseFile,
    updateColumnMapping,
    executeImport,
    reset,
    isImporting: importMutation.isPending,
    importResult: importMutation.data ?? null,
  };
}
