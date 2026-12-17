import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { format, subDays } from 'date-fns';
import { ChartLine, Download, Loader2 } from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ReportsService } from '@/features/admin/services/reportsService';
import { downloadWorkbook, objectsToRows } from '@/lib/excel';
import { supabase } from '@/integrations/supabase/client';
import { showErrorToast } from '@/lib/errorHandling';

type TipoRelatorio = 'oee' | 'abc' | 'diario';

const ROTULOS: Record<TipoRelatorio, { titulo: string; descricao: string; arquivo: string }> = {
  oee: {
    titulo: 'OEE por máquina',
    descricao: 'Indicadores de disponibilidade, perdas e produção por período.',
    arquivo: 'oee-por-maquina',
  },
  abc: {
    titulo: 'Custos ABC',
    descricao: 'Custos por atividade e direcionador, do cálculo mais recente.',
    arquivo: 'custos-abc',
  },
  diario: {
    titulo: 'Resumos diários',
    descricao: 'Fechamentos diários gerados pelo sistema nos últimos 30 dias.',
    arquivo: 'resumos-diarios',
  },
};

/**
 * A.14.33: `ReportsService` existia sem nenhum importador — três consultas de
 * análise prontas que ninguém chamava. Aqui elas ganham tela: prévia e
 * exportação em Excel, no mesmo Report Builder que já exporta as tabelas
 * operacionais.
 */
export function ReadyReportsPanel() {
  const [tipo, setTipo] = useState<TipoRelatorio>('oee');
  const [maquinaId, setMaquinaId] = useState('');
  const [exportando, setExportando] = useState(false);

  const inicioPeriodo = format(subDays(new Date(), 30), 'yyyy-MM-dd');
  const fimPeriodo = format(new Date(), 'yyyy-MM-dd');

  const { data: maquinas } = useQuery({
    queryKey: ['relatorios-prontos-maquinas'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('machines')
        .select('id, code, name')
        .eq('is_active', true)
        .order('name');
      if (error) throw error;
      return data;
    },
  });

  const maquinaEscolhida = maquinaId || maquinas?.[0]?.id || '';

  const { data, isLoading, error } = useQuery({
    queryKey: ['relatorios-prontos', tipo, maquinaEscolhida, inicioPeriodo, fimPeriodo],
    queryFn: async () => {
      if (tipo === 'oee') {
        return await ReportsService.getOEEMetrics(maquinaEscolhida, inicioPeriodo, fimPeriodo);
      }
      if (tipo === 'abc') return await ReportsService.getABCCosts();
      return await ReportsService.getDailySummaries(inicioPeriodo, fimPeriodo);
    },
    enabled: tipo !== 'oee' || Boolean(maquinaEscolhida),
  });

  const colunas = useMemo(
    () => (data && data.length > 0 ? Object.keys(data[0]).slice(0, 6) : []),
    [data],
  );
  const linhas = useMemo(() => (data ?? []).slice(0, 5), [data]);

  const valorCelula = (valor: unknown) => {
    if (valor === null || valor === undefined || valor === '') return '—';
    if (typeof valor === 'object') return JSON.stringify(valor);
    return String(valor);
  };

  const exportar = async () => {
    if (!data || data.length === 0) {
      toast.info('Nenhum dado encontrado para exportação');
      return;
    }
    setExportando(true);
    try {
      await downloadWorkbook(
        [{ name: ROTULOS[tipo].titulo, rows: objectsToRows(data as unknown as Array<Record<string, unknown>>) }],
        `${ROTULOS[tipo].arquivo}_${format(new Date(), 'yyyy-MM-dd')}.xlsx`,
      );
      toast.success(`${data.length} registros exportados!`);
    } catch (erro) {
      showErrorToast(erro, 'Erro ao gerar relatório');
    } finally {
      setExportando(false);
    }
  };

  return (
    <Card className="print-hidden">
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <CardTitle className="text-base flex items-center gap-2">
            <ChartLine className="h-4 w-4 text-primary" />
            Relatórios prontos
          </CardTitle>
          <CardDescription>{ROTULOS[tipo].descricao}</CardDescription>
        </div>
        <div className="flex flex-col sm:flex-row gap-2">
          <Select value={tipo} onValueChange={(valor) => setTipo(valor as TipoRelatorio)}>
            <SelectTrigger className="w-full sm:w-52" aria-label="Tipo de relatório pronto">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="oee">{ROTULOS.oee.titulo}</SelectItem>
              <SelectItem value="abc">{ROTULOS.abc.titulo}</SelectItem>
              <SelectItem value="diario">{ROTULOS.diario.titulo}</SelectItem>
            </SelectContent>
          </Select>
          {tipo === 'oee' && (
            <Select value={maquinaEscolhida} onValueChange={setMaquinaId}>
              <SelectTrigger className="w-full sm:w-52" aria-label="Máquina do relatório de OEE">
                <SelectValue placeholder="Máquina" />
              </SelectTrigger>
              <SelectContent>
                {(maquinas ?? []).map((maquina) => (
                  <SelectItem key={maquina.id} value={maquina.id}>
                    {maquina.code ? `${maquina.code} — ${maquina.name}` : maquina.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          <Button onClick={exportar} disabled={exportando || isLoading || !data || data.length === 0} className="gap-2">
            {exportando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
            Excel
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        {isLoading && (
          <p className="text-sm text-muted-foreground flex items-center gap-2">
            <Loader2 className="h-4 w-4 animate-spin" /> Carregando dados…
          </p>
        )}
        {!isLoading && error != null && (
          <p className="text-sm text-destructive">Não foi possível carregar este relatório agora.</p>
        )}
        {!isLoading && error == null && data && data.length === 0 && (
          <p className="text-sm text-muted-foreground">Nenhum registro no período.</p>
        )}
        {!isLoading && error == null && linhas.length > 0 && (
          <div className="space-y-2">
            <p className="text-xs text-muted-foreground">
              {data?.length} registros — prévia das 5 primeiras linhas
            </p>
            <div className="overflow-x-auto rounded-md border">
              <table className="w-full text-xs">
                <caption className="sr-only">Relatorios prontos</caption>
                <thead className="bg-muted/50">
                  <tr>
                    {colunas.map((coluna) => (
                      <th key={coluna} className="px-2 py-1 text-left font-semibold uppercase tracking-wide">
                        {coluna.replace(/_/g, ' ')}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {linhas.map((linha, indice) => (
                    <tr key={indice} className="border-t">
                      {colunas.map((coluna) => (
                        <td key={coluna} className="px-2 py-1 whitespace-nowrap">
                          {valorCelula((linha as Record<string, unknown>)[coluna])}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}