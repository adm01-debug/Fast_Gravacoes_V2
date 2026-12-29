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
export type ImportColumnType = 'text' | 'numeric' | 'integer' | 'uuid' | 'date' | 'timestamp' | 'boolean';

export interface ImportColumnSpec {
  name: string;
  type: ImportColumnType;
  /** NOT NULL sem default aproveitável: célula vazia recusa a linha. */
  notNull?: boolean;
  /**
   * Regra de conversão que vale só para esta tabela (ex.: a planilha traz o
   * nome da técnica e a coluna guarda o id). Roda no lugar do tipo quando o
   * valor não está vazio.
   */
  converter?: (raw: string) => { value: ImportCellValue } | { error: string };
}

export type ImportCellValue = string | number | boolean;

export interface ImportPreview {
  headers: string[];
  rows: string[][];
  totalRows: number;
  columns: ImportColumn[];
}

export interface ImportRowError {
  /** Índice da linha de dados (0 = primeira linha depois do cabeçalho). */
  row: number;
  error: string;
  /** Células originais da linha, para reenviar só o que falhou. */
  cells: string[];
}

export interface ImportResult {
  totalRows: number;
  imported: number;
  failed: number;
  /** Uma entrada por linha que não entrou, então `errors.length === failed`. */
  errors: ImportRowError[];
  /** Cabeçalho e delimitador do CSV original, para montar o arquivo de reenvio. */
  headers: string[];
  delimiter: string;
}

/** Coluna extra do CSV de reenvio: diz por que cada linha ficou fora. */
export const COLUNA_ERRO_REENVIO = 'erro_importacao';

/**
 * Monta um CSV só com as linhas que falharam, no mesmo formato do arquivo
 * original mais uma coluna com o motivo. Sem isso a única saída do usuário é
 * subir o arquivo inteiro outra vez, duplicando o que já entrou (estas tabelas
 * não têm chave única para o banco barrar a duplicata).
 */
export function buildFailedRowsCsv(result: ImportResult): string | null {
  if (result.errors.length === 0) return null;
  const d = result.delimiter;
  // O parser agora respeita aspas, entao a celula com o delimitador, quebra de
  // linha ou aspas volta entre aspas (com a aspa interna duplicada) em vez de
  // ter o delimitador trocado por espaco: o CSV de reenvio fica igual ao original.
  const celula = (valor: string) => {
    // Aspas no meio do texto ja' sao literais na leitura, entao nao obrigam a
    // citar; so' o delimitador e a quebra de linha deslocariam as colunas.
    const precisaAspas = valor.includes(d) || /[\r\n]/.test(valor);
    return precisaAspas ? `"${valor.split('"').join('""')}"` : valor;
  };
  // Linha mais curta que o cabecalho ganha celulas vazias, para o motivo cair
  // sempre na ultima coluna.
  const completa = (cells: string[]) =>
    cells.length >= result.headers.length
      ? cells
      : [...cells, ...Array(result.headers.length - cells.length).fill('')];
  const linhas = [
    [...result.headers, COLUNA_ERRO_REENVIO].map(celula).join(d),
    ...result.errors.map(e => [...completa(e.cells), e.error].map(celula).join(d)),
  ];
  return `${linhas.join('\n')}\n`;
}

/**
 * CSV de verdade: aspas protegem o delimitador, a quebra de linha e as aspas
 * escapadas (""). A vers?o anterior dividia a linha no delimitador, ent?o
 * "Tinta, azul" virava duas colunas e deslocava todo o resto da linha.
 */
function parseCSV(text: string): { headers: string[]; rows: string[][]; delimiter: string } {
  const primeiraLinha = text.split(/\r?\n/)[0] ?? '';
  const delimiter = primeiraLinha.includes(';') ? ';' : ',';

  const registros: string[][] = [];
  let celulas: string[] = [];
  let celula = '';
  let entreAspas = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (entreAspas) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          celula += '"';
          i++;
        } else {
          entreAspas = false;
        }
      } else {
        celula += ch;
      }
      continue;
    }
    if (ch === '"') {
      // Aspa so ABRE campo citado quando a celula ainda esta vazia. Aspa solta
      // no meio do texto (polegada: `Tubo 1/2"`) e' literal e nao engole a
      // quebra de linha das linhas seguintes.
      if (celula === '') entreAspas = true;
      else celula += ch;
    } else if (ch === delimiter) {
      celulas.push(celula);
      celula = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      celulas.push(celula);
      registros.push(celulas);
      celulas = [];
      celula = '';
    } else {
      celula += ch;
    }
  }
  if (celula !== '' || celulas.length > 0) {
    celulas.push(celula);
    registros.push(celulas);
  }

  const linhas = registros.filter(r => r.some(c => c.trim() !== ''));
  if (linhas.length === 0) return { headers: [], rows: [], delimiter };
  const [cabecalho, ...corpo] = linhas;
  return {
    headers: cabecalho.map(h => h.trim()),
    rows: corpo.map(r => r.map(c => c.trim())),
    delimiter,
  };
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const BR_DATE_RE = /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?$/;
const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
/** 'yyyy-MM-ddTHH:mm[:ss][.sss]' com ou sem fuso (Z ou ±hh:mm); espaço no lugar do T. */
const ISO_DATETIME_RE =
  /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?(?:\.\d{1,6})?(Z|[+-]\d{2}:\d{2})?$/;

/** Milhar agrupado de 3 em 3: "1.234", "12.345.678" (grupo inicial de 1 a 3). */
function agrupamentoDeMilhar(corpo: string, sep: '.' | ','): boolean {
  const escapado = sep === '.' ? '\\.' : ',';
  return new RegExp(`^\\d{1,3}(?:${escapado}\\d{3})+$`).test(corpo);
}

function naoEhNumero(raw: string) {
  return { error: `"${raw}" não é um número` };
}

/**
 * Explica a célula que tem DUAS leituras possíveis e diz como escrever. Os dois
 * exemplos sugeridos são formas que este parser aceita.
 */
function erroAmbiguo(
  raw: string,
  sep: '.' | ',',
  corpo: string,
  sinal: string,
  tipo?: ImportColumnType,
): { error: string } {
  const comoMilhar = `${sinal}${corpo.split(sep).join('')}`;
  // Coluna inteira n?o tem casas decimais: a leitura decimal de "1.000" ? 1.
  // Nas demais o decimal mant?m as casas escritas e completa o formato da
  // coluna, para os dois exemplos sugeridos serem aceitos como est?o.
  const [inteiro, casas] = corpo.split(sep === '.' ? /[.]/ : /,/);
  const casasDaColuna = casas.length < 4 ? 4 : casas.length;
  const comoDecimal =
    tipo === 'integer' ? `${sinal}${inteiro}` : `${sinal}${inteiro}.${casas.padEnd(casasDaColuna, '0')}`;
  return {
    error:
      `"${raw}" é ambíguo: "${sep}" pode ser separador de milhar (${comoMilhar}) ou decimal ` +
      `(${comoDecimal}). Escreva sem separador de milhar — "${comoMilhar}" ou "${comoDecimal}".`,
  };
}

/**
 * Converte o número da célula aceitando SÓ o que tem uma leitura possível:
 * "1.000" é mil no CSV pt-BR e um no CSV en-US, então é recusado em vez de
 * adivinhado — gravar 1 no lugar de 1000, calado, é o pior desfecho.
 * Aceita "1234.56", "1234,56", "1.234,56", "1,234.56" e "1.000.000".
 */
function parseDecimal(raw: string, tipo?: ImportColumnType): { value: number } | { error: string } {
  const sinal = /^[+-]/.test(raw) ? raw[0] : '';
  const corpo = sinal ? raw.slice(1) : raw;
  if (!/^\d[\d.,]*$/.test(corpo)) return naoEhNumero(raw);

  const pontos = (corpo.match(/\./g) ?? []).length;
  const virgulas = (corpo.match(/,/g) ?? []).length;

  let normalizado: string;
  if (pontos === 0 && virgulas === 0) {
    normalizado = corpo;
  } else if (pontos > 0 && virgulas > 0) {
    // Com os dois separadores o último é o decimal e o outro tem de ser milhar
    // bem formado — aí não há dúvida.
    if (/^\d{1,3}(?:\.\d{3})+,\d+$/.test(corpo)) normalizado = corpo.replace(/\./g, '').replace(',', '.');
    else if (/^\d{1,3}(?:,\d{3})+\.\d+$/.test(corpo)) normalizado = corpo.replace(/,/g, '');
    else return naoEhNumero(raw);
  } else {
    const sep: '.' | ',' = pontos > 0 ? '.' : ',';
    const unico = new RegExp(`^\\d+${sep === '.' ? '\\.' : ','}\\d+$`).test(corpo);
    if (unico) {
      const [inteiro, decimal] = corpo.split(sep);
      // "1.000"/"1,000": grupo de 3 depois de 1 a 3 dígitos lê como milhar OU
      // como decimal. Recusa.
      // Partir de zero resolve a duvida: "0,125" nao e' milhar (nao se escreve
      // 0125 assim), entao so' pode ser decimal.
      const inteiroSoZeros = /^0+$/.test(inteiro);
      if (decimal.length === 3 && inteiro.length <= 3 && !inteiroSoZeros) return erroAmbiguo(raw, sep, corpo, sinal, tipo);
      normalizado = `${inteiro}.${decimal}`;
    } else if (agrupamentoDeMilhar(corpo, sep)) {
      // Dois ou mais separadores iguais só pode ser milhar: decimal é um só.
      normalizado = corpo.split(sep).join('');
    } else {
      return naoEhNumero(raw);
    }
  }

  const n = Number(`${sinal}${normalizado}`);
  return Number.isFinite(n) ? { value: n } : naoEhNumero(raw);
}

const FORMATOS_DE_DATA = 'escreva dd/MM/yyyy, dd/MM/yyyy HH:mm, yyyy-MM-dd ou yyyy-MM-ddTHH:mm';

/** A data existe no calendário? (31/02 rola para março em `new Date`.) */
function dataExiste(ano: number, mes: number, dia: number): boolean {
  const dt = new Date(Date.UTC(ano, mes - 1, dia));
  return dt.getUTCFullYear() === ano && dt.getUTCMonth() === mes - 1 && dt.getUTCDate() === dia;
}

/**
 * Aceita 'dd/MM/yyyy [HH:mm[:ss]]' (hora local), 'yyyy-MM-dd' e
 * 'yyyy-MM-ddTHH:mm[:ss]' com ou sem fuso. Formato não reconhecido é RECUSADO:
 * o fallback `new Date(raw)` inventava data a partir de número solto
 * ("5" virava 01/05/2001, "2026" virava 01/01/2026).
 */
function parseDateCell(raw: string): Date | null {
  const br = BR_DATE_RE.exec(raw);
  if (br) {
    const [dia, mes, ano] = [Number(br[1]), Number(br[2]), Number(br[3])];
    const [hora, min, seg] = [Number(br[4] ?? 0), Number(br[5] ?? 0), Number(br[6] ?? 0)];
    // "01:99" viraria 02:39 calado: hora fora de faixa é recusada.
    if (hora > 23 || min > 59 || seg > 59) return null;
    const dt = new Date(ano, mes - 1, dia, hora, min, seg);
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

  const isoDt = ISO_DATETIME_RE.exec(raw);
  if (isoDt) {
    const [ano, mes, dia, hora, min] =
      [Number(isoDt[1]), Number(isoDt[2]), Number(isoDt[3]), Number(isoDt[4]), Number(isoDt[5])];
    const seg = Number(isoDt[6] ?? 0);
    const fuso = isoDt[7];
    if (!dataExiste(ano, mes, dia) || hora > 23 || min > 59 || seg > 59) return null;
    // Sem fuso explícito, a hora é a local de quem preencheu o CSV.
    const dt = fuso ? new Date(raw.replace(' ', 'T')) : new Date(ano, mes - 1, dia, hora, min, seg);
    return isNaN(dt.getTime()) ? null : dt;
  }

  return null;
}

const semAcentoImport = (texto: string) =>
  texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

function convertCell(raw: string, type: ImportColumnType): { value: ImportCellValue } | { error: string } {
  switch (type) {
    case 'numeric':
      return parseDecimal(raw, type);
    case 'integer': {
      const n = parseDecimal(raw, type);
      if ('error' in n) return n;
      if (!Number.isInteger(n.value)) return { error: `"${raw}" não é um número inteiro` };
      return { value: n.value };
    }
    case 'uuid':
      return UUID_RE.test(raw) ? { value: raw } : { error: `"${raw}" não é um UUID` };
    case 'date': {
      const dt = parseDateCell(raw);
      return dt === null ? { error: `"${raw}" não é uma data — ${FORMATOS_DE_DATA}` } : { value: formatDateOnly(dt) };
    }
    case 'timestamp': {
      const dt = parseDateCell(raw);
      return dt === null
        ? { error: `"${raw}" não é uma data/hora — ${FORMATOS_DE_DATA}` }
        : { value: dt.toISOString() };
    }
    case 'boolean': {
      // Planilha preenchida por gente: o valor chega como sim/nao, s/n, true/false.
      const v = semAcentoImport(raw).trim();
      if (['sim', 's', 'true', '1', 'verdadeiro', 'ativo', 'yes', 'y'].includes(v)) return { value: true };
      if (['nao', 'n', 'false', '0', 'falso', 'inativo', 'no'].includes(v)) return { value: false };
      return { error: `"${raw}" nao e um valor sim/nao` };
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

    const convertido = spec?.converter ? spec.converter(raw) : convertCell(raw, spec?.type ?? 'text');
    if ('error' in convertido) return { error: `coluna "${destino}": ${convertido.error}` };
    record[destino] = convertido.value;
  }

  if (Object.keys(record).length === 0) return { error: 'linha sem nenhum valor nas colunas mapeadas' };
  return { record };
}

/**
 * Le o CSV respeitando a codificacao. `File.text()` assume UTF-8 sempre, entao
 * planilha exportada pelo Excel em pt-BR (Latin-1) chegava com "?" no lugar dos
 * acentos. Detecta pelo primeiro byte invalido de UTF-8 e, nesse caso, decodifica
 * como windows-1252, avisando o usuario uma vez.
 */
async function lerCsv(arquivo: File): Promise<{ texto: string; latin1: boolean }> {
  const bytes = new Uint8Array(await arquivo.arrayBuffer());
  try {
    return { texto: new TextDecoder('utf-8', { fatal: true }).decode(bytes), latin1: false };
  } catch {
    return { texto: new TextDecoder('windows-1252').decode(bytes), latin1: true };
  }
}

export function useDataImport(tableName: TableName, columnSpecs: ImportColumnSpec[] = []) {
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const queryClient = useQueryClient();

  const parseFile = useCallback(async (inputFile: File): Promise<ImportPreview> => {
    setFile(inputFile);
    const { texto: text, latin1 } = await lerCsv(inputFile);
    if (latin1) toast.warning('Arquivo em Latin-1 detectado. Os acentos foram convertidos automaticamente.');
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

      const { texto: text } = await lerCsv(file);
      const { headers, rows, delimiter } = parseCSV(text);

      // Arquivo so com cabecalho (ou vazio) nao pode terminar em "0 importados
      // com sucesso": e' engano, nao resultado.
      if (rows.length === 0) throw new Error('O arquivo nao tem linhas de dados alem do cabecalho');

      const mappedColumns = columnMappings.filter(c => c.mappedTo !== null);
      if (mappedColumns.length === 0) throw new Error('Nenhuma coluna mapeada');

      let imported = 0;
      let failed = 0;
      const errors: ImportRowError[] = [];

      // Converte e valida antes de falar com o banco: a linha que não converte
      // é recusada aqui, com a coluna e o valor na mensagem.
      const validos: Array<{ row: number; cells: string[]; record: Record<string, ImportCellValue> }> = [];
      rows.forEach((row, rowIndex) => {
        const resultado = buildImportRecord(row, mappedColumns, columnSpecs);
        if ('error' in resultado) {
          failed += 1;
          errors.push({ row: rowIndex, error: resultado.error, cells: row });
          return;
        }
        validos.push({ row: rowIndex, cells: row, record: resultado.record });
      });

      const batchSize = 100;
      for (let i = 0; i < validos.length; i += batchSize) {
        const batch = validos.slice(i, i + batchSize);
        const { error } = await supabase
          .from(tableName)
          // Sem defaultToNull o PostgREST grava NULL nas celulas vazias, apagando
          // o padrao da coluna; com false ele omite a chave e o banco aplica o padrao.
          .insert(batch.map(v => v.record) as never, { defaultToNull: false });
        if (error) {
          failed += batch.length;
          // Uma entrada por linha, não uma por lote: é o que permite devolver
          // ao usuário o CSV com exatamente as linhas que ficaram fora.
          const motivo = `lote de ${batch.length} linha(s) recusado pelo banco: ${error.message}`;
          for (const v of batch) errors.push({ row: v.row, error: motivo, cells: v.cells });
        } else {
          imported += batch.length;
        }
      }

      errors.sort((a, b) => a.row - b.row);
      return { totalRows: rows.length, imported, failed, errors, headers, delimiter };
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
        toast.warning(
          `${result.imported} importados, ${result.failed} falharam — baixe o CSV das linhas que ` +
          `falharam, corrija e reenvie só ele (subir o arquivo inteiro duplica o que já entrou)`,
        );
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
    // O resultado da importacao anterior ficava na tela ao trocar de tabela,
    // como se dissesse respeito ao arquivo novo.
    importMutation.reset();
  }, [importMutation]);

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
