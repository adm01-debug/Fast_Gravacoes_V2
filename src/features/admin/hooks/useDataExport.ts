import { useState, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { fetchAllRows, fetchAllRowsByCursor } from '@/lib/fetchAllRows';
import { toast } from 'sonner';
import { showErrorToast } from '@/lib/errorHandling';
import { format } from 'date-fns';
import type { Database } from '@/integrations/supabase/types';
import { sanitizeCsvCell } from '@/lib/csvSafety';

type TableName = keyof Database['public']['Tables'];
export type ExportFormat = 'csv' | 'json';

// Hard cap on exported rows — keeps a single export from ballooning browser
// memory. When exactly this many rows come back, the result was truncated.
const MAX_EXPORT_ROWS = 10000;

// Tabelas que a edge function `excel-export` aceita (mesma allowlist do
// servidor). Ela exporta até 20.000 linhas, só para coordenador/gerente/admin,
// e neutraliza fórmulas no CSV. Filtro: igualdade, ou lista de valores (`in`).
// Só gera CSV, sem ordenação própria.
const TABELAS_EXPORTAVEIS_NO_SERVIDOR: ReadonlySet<string> = new Set([
  'jobs', 'machines', 'techniques', 'maintenance_schedules', 'maintenance_records',
  'production_lots', 'energy_consumption', 'spc_measurements', 'operator_rankings',
  'shift_handovers',
]);

export function podeExportarNoServidor(tabela: string, formato: ExportFormat = 'csv'): boolean {
  return formato === 'csv' && TABELAS_EXPORTAVEIS_NO_SERVIDOR.has(tabela);
}

export interface ExportOptions {
  columns?: string[];
  filters?: Record<string, string | string[]>;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
  format?: ExportFormat;
  fileName?: string;
}

export interface AuditExportFilters {
  entityType?: string;
  entityId?: string;
  fromDate?: string;
  toDate?: string;
}

interface AuditLogEntry {
  created_at: string;
  action: string;
  actor_email?: string | null;
  actor_id?: string | null;
  entity_type: string;
  entity_id: string;
  changed_fields?: string[] | null;
}

function convertToCSV(data: Record<string, unknown>[], columns?: string[]): string {
  if (data.length === 0) return '';

  const keys = columns ?? Object.keys(data[0]);
  const header = keys.join(',');
  const rows = data.map(row =>
    keys.map(key => {
      const value = row[key];
      if (value === null || value === undefined) return '';
      const str = sanitizeCsvCell(String(value));
      if (str.includes(',') || str.includes('"') || str.includes('\n')) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    }).join(',')
  );

  return [header, ...rows].join('\n');
}

function downloadFile(content: string, fileName: string, mimeType: string) {
  const blob = new Blob(['\uFEFF' + content], { type: `${mimeType};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function useDataExport(tableName: TableName) {
  const [isExporting, setIsExporting] = useState(false);

  // Quando o limite do navegador corta a exportação, o servidor refaz o mesmo
  // pedido com limite maior (edge `excel-export`). Falha vira aviso: o arquivo
  // parcial já baixado continua valendo.
  const exportViaServidor = useCallback(async (options: ExportOptions = {}) => {
    const { columns, filters, fileName } = options;
    const aviso = toast.loading('Exportando no servidor...');
    try {
      const filtrosIgualdade = Object.fromEntries(
        Object.entries(filters ?? {}).filter(([, v]) => v && v.length > 0),
      );
      const { data, error, response } = await supabase.functions.invoke('excel-export', {
        body: { table: tableName, columns, filters: filtrosIgualdade },
      });
      if (error) throw error;
      const csv = typeof data === 'string' ? data : '';
      if (!csv) {
        toast.info('Nenhum dado para exportar', { id: aviso });
        return;
      }
      downloadFile(csv, `${fileName ?? `${tableName}_export_${new Date().toISOString().split('T')[0]}`}_servidor.csv`, 'text/csv');
      const cortadoEm = Number(response?.headers.get('X-Export-Truncated'));
      if (cortadoEm) {
        toast.warning(`Arquivo cortado em ${cortadoEm.toLocaleString('pt-BR')} registros`, {
          id: aviso,
          description: 'Use filtros para reduzir o volume e exportar o restante.',
        });
      } else {
        toast.success('Exportação completa baixada', { id: aviso });
      }
    } catch (error) {
      toast.dismiss(aviso);
      showErrorToast(error instanceof Error ? error : new Error(String(error)), 'Erro na exportação pelo servidor');
    }
  }, [tableName]);

  const exportData = useCallback(async (options: ExportOptions = {}) => {
    const {
      columns,
      filters,
      sortBy = 'created_at',
      sortOrder = 'desc',
      format = 'csv',
      fileName,
    } = options;

    setIsExporting(true);

    try {
      const selectColumns = columns ? columns.join(',') : '*';
      // Dynamic table name requires generic-erased cast; use a narrow builder shape.
      type QueryBuilder = {
        eq(col: string, val: unknown): QueryBuilder;
        in(col: string, val: unknown[]): QueryBuilder;
        gte(col: string, val: unknown): QueryBuilder;
        lte(col: string, val: unknown): QueryBuilder;
        order(col: string, opts?: { ascending?: boolean }): QueryBuilder;
        range(from: number, to: number): QueryBuilder;
        then: PromiseLike<{ data: Record<string, unknown>[] | null; error: Error | null }>['then'];
      };
      let query = supabase.from(tableName).select(selectColumns) as unknown as QueryBuilder;

      if (filters) {
        Object.entries(filters).forEach(([key, value]) => {
          if (value && value.length > 0) {
            if (Array.isArray(value)) {
              query = query.in(key, value);
            } else {
              query = query.eq(key, value);
            }
          }
        });
      }

      // `id` desempata a ordenação para as páginas não se sobreporem.
      const ascending = sortOrder === 'asc';
      query = query.order(sortBy, { ascending }).order('id', { ascending });

      // O servidor corta cada resposta em 1.000 linhas (max-rows) sem avisar:
      // pagina até uma linha além do teto. A presença dela prova o corte, então
      // uma tabela com exatamente MAX_EXPORT_ROWS linhas não gera aviso falso.
      // A linha sentinela nunca é exportada.
      const fetched = await fetchAllRows<Record<string, unknown>>(
        (offset, limit) => query.range(offset, offset + limit - 1),
        { maxRows: MAX_EXPORT_ROWS + 1 },
      );
      if (fetched.length === 0) {
        toast.info('Nenhum dado para exportar');
        return;
      }
      const truncated = fetched.length > MAX_EXPORT_ROWS;
      const data = truncated ? fetched.slice(0, MAX_EXPORT_ROWS) : fetched;
      if (truncated) {
        toast.warning(`Exportação limitada a ${MAX_EXPORT_ROWS.toLocaleString('pt-BR')} registros`, {
          description: 'Use filtros para reduzir o volume e exportar o restante.',
          ...(podeExportarNoServidor(tableName, format)
            ? { action: { label: 'Exportar mais no servidor', onClick: () => { void exportViaServidor(options); } } }
            : {}),
        });
      }

      const defaultFileName = `${tableName}_export_${new Date().toISOString().split('T')[0]}`;
      const exportFileName = fileName ?? defaultFileName;

      if (format === 'csv') {
        const csv = convertToCSV(data as Record<string, unknown>[], columns);
        downloadFile(csv, `${exportFileName}.csv`, 'text/csv');
      } else {
        const json = JSON.stringify(data, null, 2);
        downloadFile(json, `${exportFileName}.json`, 'application/json');
      }

      toast.success(`${data.length} registros exportados`);
    } catch (error) {
      showErrorToast(error instanceof Error ? error : new Error(String(error)), 'Erro na exportação');
    } finally {
      setIsExporting(false);
    }
  }, [tableName, exportViaServidor]);

  const exportAuditTrail = useCallback(async (filters: AuditExportFilters, fileName?: string, formatType: 'csv' | 'pdf' = 'csv') => {
    setIsExporting(true);
    try {
      // limit(10000) era inútil: o servidor trunca em max-rows (~1000) antes.
      // Paginação por cursor na tupla (created_at, id): audit_log recebe
      // INSERTs durante a exportação e offset puro duplicaria/omitir linhas.
      let query = supabase.from('audit_log').select('*')
        .order('created_at', { ascending: false })
        .order('id', { ascending: false });

      if (filters.entityType) query = query.eq('entity_type', filters.entityType);
      if (filters.entityId) query = query.eq('entity_id', filters.entityId);
      if (filters.fromDate) query = query.gte('created_at', filters.fromDate);
      if (filters.toDate) query = query.lte('created_at', filters.toDate);

      type AuditLogRow = Database['public']['Tables']['audit_log']['Row'];
      const data = await fetchAllRowsByCursor<AuditLogRow, Pick<AuditLogRow, 'created_at' | 'id'>>(
        (cursor, limit) => {
          let page = query;
          if (cursor) {
            page = page.or(
              `created_at.lt.${cursor.created_at},and(created_at.eq.${cursor.created_at},id.lt.${cursor.id})`,
            );
          }
          return page.limit(limit);
        },
        (row) => ({ created_at: row.created_at, id: row.id }),
        { pageSize: 1000, maxRows: 10000 },
      );
      if (!data || data.length === 0) {
        toast.info('Nenhum dado para exportar');
        return;
      }

      const formattedFileName = fileName ?? `audit_export_${format(new Date(), 'yyyy-MM-dd')}`;

      if (formatType === 'pdf') {
        const { default: jsPDF } = await import('jspdf');
        const { default: autoTable } = await import('jspdf-autotable');

        const doc = new jsPDF();
        doc.setFontSize(16);
        doc.text(`Relatório de Auditoria - ${filters.entityType || 'Geral'}`, 14, 15);
        doc.setFontSize(10);
        doc.text(`Data: ${format(new Date(), 'dd/MM/yyyy HH:mm')}`, 14, 22);

        const tableHeaders = ['Data', 'Ação', 'Usuário', 'Entidade', 'Campos Alterados'];
        const tableBody = (data as AuditLogEntry[]).map((entry) => [
          format(new Date(entry.created_at), 'dd/MM/yy HH:mm'),
          entry.action,
          entry.actor_email || entry.actor_id || 'Sistema',
          `${entry.entity_type} (#${entry.entity_id.slice(0, 8)})`,
          entry.changed_fields?.join(', ') || '-'
        ]);

        autoTable(doc, {
          startY: 28,
          head: [tableHeaders],
          body: tableBody,
          theme: 'striped',
          styles: { fontSize: 8 },
          headStyles: { fillColor: [59, 130, 246] }
        });

        doc.save(`${formattedFileName}.pdf`);
      } else {
        const csv = convertToCSV(data as Record<string, unknown>[]);
        downloadFile(csv, `${formattedFileName}.csv`, 'text/csv');
      }

      toast.success(`${data.length} registros de auditoria exportados`);
    } catch {
      toast.error('Erro na exportação de auditoria');
    } finally {
      setIsExporting(false);
    }
  }, []);

  return {
    exportData,
    exportAuditTrail,
    isExporting,
  };
}
