import { useNavFeedback } from '@/hooks/useNavFeedback';
import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Json } from '@/integrations/supabase/types';

import { ReportSourcePanel, type SavedTemplateWithOwner } from '@/components/reports/ReportSourcePanel';
import { ReportConfigPanel } from '@/components/reports/ReportConfigPanel';
import { ReadyReportsPanel } from '@/components/reports/ReadyReportsPanel';
import { TABLE_FILTER_FIELDS, STATUS_OPTIONS, TABLE_COLUMNS, type PublicTables } from '@/lib/reportBuilder';
import { MainLayout } from '@/components/layout/MainLayout';
import { Button } from '@/components/ui/button';
import { Download, FileDown, Clock, ArrowLeft } from 'lucide-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/features/auth';
import { toast } from 'sonner';
import { showErrorToast } from '@/lib/errorHandling';

// A.14.7: nomes das telas que abrem o Report Builder com `?from=`.
const ROTULO_ORIGEM: Record<string, string> = {
  '/': 'Início',
  '/kanban': 'Kanban',
  '/oee': 'OEE',
  '/bi': 'BI',
  '/executive': 'Executivo',
  '/machines': 'Máquinas',
  '/operator-productivity': 'Produtividade',
  '/packaging': 'Embalagem',
  '/energy': 'Energia',
  '/abc-costing': 'Custos ABC',
  '/traceability': 'Rastreabilidade',
  '/inventory': 'Estoque',
};
import { format, subDays, startOfDay, endOfDay, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { Breadcrumbs } from '@/components/navigation/Breadcrumbs';
import { DateRange } from 'react-day-picker';
import { useMutation } from '@tanstack/react-query';
import { downloadWorkbook, objectsToRows } from '@/lib/excel';


export default function ReportBuilderPage() {
  const [selectedTable, setSelectedTable] = useState<PublicTables>('jobs');
  const [selectedColumns, setSelectedColumns] = useState<string[]>(TABLE_COLUMNS.jobs);
  const [formatType, setFormatType] = useState<'csv' | 'pdf' | 'excel'>('csv');
  const [isGenerating, setIsGenerating] = useState(false);
  const { user } = useAuth();
  const [dateRange, setDateRange] = useState<DateRange | undefined>({
    from: subDays(new Date(), 30),
    to: new Date()
  });
  const [selectedStatus, setSelectedStatus] = useState<string>('all');
  const [templateName, setTemplateName] = useState('');
  // A.14.7: rota de onde o usuario abriu o Report Builder (link "Gerar
  // relatorio" das outras telas). So aceita rota interna.
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  // A.18.73: o toque que troca de tela responde antes da rota montar.
  const { avancar: avancarImediato } = useNavFeedback();
  const origemBruta = searchParams.get('from') ?? '';
  const origem = origemBruta.startsWith('/') && !origemBruta.startsWith('//') ? origemBruta : '';
  const originLabel = ROTULO_ORIGEM[origem.split('?')[0]] ?? 'a tela anterior';
  const queryClient = useQueryClient();

  const { data: reportData, isLoading, isError, refetch } = useQuery({
    queryKey: ['report-preview', selectedTable, selectedColumns, dateRange, selectedStatus],
    queryFn: async () => {
      let query = supabase
        .from(selectedTable)
        .select(selectedColumns.join(','))
        .limit(10);

      const filterField = TABLE_FILTER_FIELDS[selectedTable];
      if (dateRange?.from && filterField) {
        query = query.gte(filterField, startOfDay(dateRange.from).toISOString());
      }
      if (dateRange?.to && filterField) {
        query = query.lte(filterField, endOfDay(dateRange.to).toISOString());
      }

      if (selectedStatus !== 'all' && STATUS_OPTIONS[selectedTable]) {
        // `selectedTable` is a union of tables; not all share a `status` column, so the
        // typed builder narrows the key to `never`. Runtime is guarded by STATUS_OPTIONS above.
        query = (query as unknown as { eq: (column: string, value: string) => typeof query }).eq('status', selectedStatus);
      }

      const { data, error } = await query;
      if (error) throw error;
      return data;
    }
  });

  const {
    data: savedTemplates,
    isLoading: isLoadingTemplates,
    isError: isErrorTemplates,
    refetch: refetchTemplates,
  } = useQuery({
    queryKey: ['saved-report-templates', user?.id],
    queryFn: async (): Promise<SavedTemplateWithOwner[]> => {
      const { data, error } = await supabase
        .from('report_templates')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) throw error;

      // A policy de SELECT ja devolve o template compartilhado de outra pessoa
      // (`is_public = true`); busca o nome do autor para a lista dizer de quem
      // e. Perfil de terceiro so e visivel para a coordenacao, entao o nome
      // pode vir vazio.
      const linhas = data ?? [];
      const idsDeOutros = [...new Set(linhas.map((l) => l.user_id).filter((id) => id !== user?.id))];
      const nomes = new Map<string, string | null>();
      if (idsDeOutros.length > 0) {
        const { data: perfis } = await supabase.from('profiles').select('id, full_name').in('id', idsDeOutros);
        (perfis ?? []).forEach((perfil) => nomes.set(perfil.id, perfil.full_name));
      }

      return linhas.map((linha) => ({ ...linha, owner_name: nomes.get(linha.user_id) ?? null }));
    }
  });

  const saveTemplateMutation = useMutation({
    mutationFn: async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('User not authenticated');

      const { data, error } = await supabase
        .from('report_templates')
        .insert({
          name: templateName,
          table_name: selectedTable as string,
          columns: selectedColumns,
          format_type: formatType,
          user_id: user.id,
          filters: { status: selectedStatus, dateRange } as unknown as Json
        })
        .select()
        .single();

      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      toast.success('Template salvo com sucesso!');
      setTemplateName('');
      queryClient.invalidateQueries({ queryKey: ['saved-report-templates'] });
    },
    onError: (error) => {
      showErrorToast(error, 'Erro ao salvar template');
    }
  });

  // A.14.5: template salvo agora pode ser renomeado e excluido direto na lista.
  const renameTemplateMutation = useMutation({
    mutationFn: async ({ id, name }: { id: string; name: string }) => {
      const { error } = await supabase
        .from('report_templates')
        .update({ name })
        .eq('id', id);

      if (error) throw error;
    },
    onSuccess: () => {
      toast.success('Template renomeado');
      queryClient.invalidateQueries({ queryKey: ['saved-report-templates'] });
    },
    onError: (error) => {
      showErrorToast(error, 'Erro ao renomear template');
    }
  });

  // Template salvo nunca podia ser liberado para a equipe, mesmo com
  // `is_public` e policy prontos no banco. So o dono altera (policy de UPDATE
  // exige `auth.uid() = user_id`).
  const toggleShareTemplateMutation = useMutation({
    mutationFn: async ({ id, isPublic }: { id: string; isPublic: boolean }) => {
      const { error } = await supabase
        .from('report_templates')
        .update({ is_public: isPublic })
        .eq('id', id);

      if (error) throw error;
      return isPublic;
    },
    onSuccess: (isPublic) => {
      toast.success(isPublic ? 'Template compartilhado com a equipe' : 'Template voltou a ser privado');
      queryClient.invalidateQueries({ queryKey: ['saved-report-templates'] });
    },
    onError: (error) => {
      showErrorToast(error, 'Erro ao alterar o compartilhamento');
    }
  });

  const deleteTemplateMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from('report_templates')
        .delete()
        .eq('id', id);

      if (error) throw error;
    },
    onSuccess: () => {
      toast.success('Template excluído');
      queryClient.invalidateQueries({ queryKey: ['saved-report-templates'] });
    },
    onError: (error) => {
      showErrorToast(error, 'Erro ao excluir template');
    }
  });

  const toggleColumn = (col: string) => {
    setSelectedColumns(prev =>
      prev.includes(col) ? prev.filter(c => c !== col) : [...prev, col]
    );
  };

  const handleExport = async () => {
    setIsGenerating(true);
    try {
      let query = supabase
        .from(selectedTable)
        .select(selectedColumns.join(','));

      const filterField = TABLE_FILTER_FIELDS[selectedTable];
      if (dateRange?.from && filterField) {
        query = query.gte(filterField, startOfDay(dateRange.from).toISOString());
      }
      if (dateRange?.to && filterField) {
        query = query.lte(filterField, endOfDay(dateRange.to).toISOString());
      }

      if (selectedStatus !== 'all' && STATUS_OPTIONS[selectedTable]) {
        // `selectedTable` is a union of tables; not all share a `status` column, so the
        // typed builder narrows the key to `never`. Runtime is guarded by STATUS_OPTIONS above.
        query = (query as unknown as { eq: (column: string, value: string) => typeof query }).eq('status', selectedStatus);
      }

      const { data, error } = await query;

      if (error) throw error;
      if (!data || data.length === 0) {
        toast.info('Nenhum dado encontrado para exportação');
        return;
      }

      if (formatType === 'csv') {
        const header = selectedColumns.join(',');
        const rows = data.map(row =>
          selectedColumns.map(col => {
            const val = row[col as keyof typeof row];
            return val === null ? '' : `"${String(val).replace(/"/g, '""')}"`;
          }).join(',')
        );
        const csv = [header, ...rows].join('\n');
        const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `relatorio_${selectedTable}_${format(new Date(), 'yyyy-MM-dd')}.csv`;
        link.click();
      } else if (formatType === 'pdf') {
        const { default: jsPDF } = await import('jspdf');
        const { default: autoTable } = await import('jspdf-autotable');
        const doc = new jsPDF();

        // Custom Header
        doc.setFillColor(14, 165, 233);
        doc.rect(0, 0, 210, 40, 'F');
        doc.setFontSize(22);
        doc.setTextColor(255, 255, 255);
        doc.text('FAST GRAVAÇÕES - GESTÃO DE GRAVAÇÃO', 105, 20, { align: 'center' });
        doc.setFontSize(10);
        doc.text(`QUALIDADE + VELOCIDADE | MÓDULO: ${selectedTable.replace(/_/g, ' ').toUpperCase()}`, 105, 30, { align: 'center' });

        doc.setFontSize(18);
        doc.setTextColor(14, 165, 233); // Primary color
        doc.setFontSize(10);
        doc.setTextColor(100);
        doc.text(`Gerado em: ${format(new Date(), 'dd/MM/yyyy HH:mm', { locale: ptBR })}`, 14, 48);

        if (dateRange?.from) {
          doc.text(`Período: ${format(dateRange.from, 'dd/MM/yyyy')} a ${dateRange.to ? format(dateRange.to, 'dd/MM/yyyy') : '---'}`, 14, 53);
        }

        const tableBody = data.map(row => selectedColumns.map(col => {
           const val = row[col as keyof typeof row];
           if (col.includes('created_at') || col.includes('time')) {
             try { return format(parseISO(String(val)), 'dd/MM/yy HH:mm'); } catch { return String(val || '-'); }
           }
           return String(val || '-');
        }));

        autoTable(doc, {
          startY: 60,
          head: [selectedColumns.map(c => c.replace(/_/g, ' ').toUpperCase())],
          body: tableBody,
          styles: { fontSize: 7, cellPadding: 2 },
          headStyles: { fillColor: [14, 165, 233] },
          alternateRowStyles: { fillColor: [245, 245, 245] },
          margin: { bottom: 20 },
          didDrawPage: (data) => {
            // Footer
            const pageCount = doc.getNumberOfPages();
            doc.setFontSize(8);
            doc.setTextColor(150);
            doc.text(`Página ${data.pageNumber} de ${pageCount} - FAST GRAVAÇÕES Industrial Intelligence`, 105, 285, { align: 'center' });
          }
        });

        doc.save(`relatorio_${selectedTable}_${format(new Date(), 'yyyy-MM-dd')}.pdf`);
      } else if (formatType === 'excel') {
        await downloadWorkbook(
          [{ name: 'Relatório', rows: objectsToRows(data as unknown as Array<Record<string, unknown>>) }],
          `relatorio_${selectedTable}_${format(new Date(), 'yyyy-MM-dd')}.xlsx`,
        );
      }

      toast.success(`${data.length} registros exportados!`);
    } catch {

      toast.error('Erro ao gerar relatório');
    } finally {
      setIsGenerating(false);
    }
  };


  return (
    <MainLayout>
      <div className="p-4 sm:p-6 lg:p-8 space-y-6 animate-fade-in print-area">
        <Breadcrumbs />
        {/* A.14.7: o relatorio gerado aqui nao tinha caminho de volta ao recorte
            de origem. `?from=<rota>` guarda de onde o usuario veio e o botao
            reabre essa tela com os mesmos filtros. */}
        {origem && (
          <Button variant="outline" size="sm" className="gap-2 print-hidden" onPointerDown={avancarImediato} onClick={() => navigate(origem)}>
            <ArrowLeft className="h-4 w-4" />Voltar para {originLabel}
          </Button>
        )}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 print-hidden">
          <div>
            <h1 className="text-2xl sm:text-3xl text-title font-black flex items-center gap-3 tracking-tighter uppercase">
              <FileDown className="h-8 w-8 text-primary" />
              FAST GRAVAÇÕES - GESTÃO DE GRAVAÇÃO
            </h1>
            <p className="text-muted-foreground mt-1 font-black uppercase tracking-widest text-xs opacity-70">QUALIDADE + VELOCIDADE</p>
          </div>
          <Button
            className="gap-2 bg-primary hover:bg-primary/90 shadow-lg shadow-primary/20 print-hidden"
            onClick={handleExport}
            disabled={isGenerating || selectedColumns.length === 0}
          >
            {isGenerating ? <Clock className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
            Exportar Relatório
          </Button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
          <div className="print-hidden">
          <ReportSourcePanel
            selectedTable={selectedTable}
            onTableChange={setSelectedTable}
            onColumnsChange={setSelectedColumns}
            selectedStatus={selectedStatus}
            onStatusChange={setSelectedStatus}
            dateRange={dateRange}
            onDateRangeChange={setDateRange}
            formatType={formatType}
            onFormatChange={setFormatType}
            templateName={templateName}
            onTemplateNameChange={setTemplateName}
            savedTemplates={savedTemplates}
            onSaveTemplate={() => saveTemplateMutation.mutate()}
            isSavingTemplate={saveTemplateMutation.isPending}
            onRenameTemplate={(id, name) => renameTemplateMutation.mutate({ id, name })}
            onDeleteTemplate={(id) => deleteTemplateMutation.mutate(id)}
            onToggleShareTemplate={(id, isPublic) => toggleShareTemplateMutation.mutate({ id, isPublic })}
            isLoadingTemplates={isLoadingTemplates}
            isErrorTemplates={isErrorTemplates}
            onRetryTemplates={() => void refetchTemplates()}
            currentUserId={user?.id}
            userEmail={user?.email ?? undefined}
          />
          </div>

          <ReportConfigPanel
            selectedTable={selectedTable}
            selectedColumns={selectedColumns}
            onToggleColumn={toggleColumn}
            reportData={reportData as Record<string, unknown>[] | undefined}
            isLoading={isLoading}
            isError={isError}
            onRetry={() => void refetch()}
          />
        </div>

        {/* A.14.33: as três consultas de `ReportsService` (OEE por máquina,
            custos ABC e resumos diários) não tinham tela. */}
        <ReadyReportsPanel />
      </div>
    </MainLayout>
  );
}
