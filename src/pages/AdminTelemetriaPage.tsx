import { useState } from "react";
import { StackTrace } from "@/components/error/StackTrace";
import { format } from "date-fns";
import { MainLayout } from "@/components/layout/MainLayout";
import { logger } from "@/lib/logger";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
  Activity, AlertTriangle, Clock, Database, RefreshCw, Zap,
  Trash2, CalendarIcon, Layout, Monitor, Bug
} from "lucide-react";
import { TelemetryCharts } from "@/features/admin/components/telemetry/TelemetryCharts";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { TableScroll } from "@/components/ui/table-scroll";
import { useVirtualRows } from "@/hooks/useVirtualRows";

interface TelemetryRow {
  id: string;
  operation: string;
  table_name: string | null;
  rpc_name: string | null;
  duration_ms: number;
  record_count: number | null;
  query_limit: number | null;
  query_offset: number | null;
  count_mode: string | null;
  severity: string;
  error_message: string | null;
  user_id: string | null;
  created_at: string;
}

interface PerformanceTrace {
  id: string;
  name: string;
  duration_ms: number;
  service_name: string;
  attributes: Record<string, unknown> | null;
  created_at: string;
}

interface ErrorLog {
  id: string;
  message: string;
  stack: string | null;
  component_name: string | null;
  url: string | null;
  metadata: Record<string, unknown> | null;
  created_at: string;
}

type SeverityFilter = "all" | "slow" | "very_slow" | "error";
type TimeFilter = "1h" | "6h" | "24h" | "7d" | "custom";

// Tabelas query_telemetry e telemetry_traces são acessadas diretamente via supabase tipado

const attrStr = (attrs: Record<string, unknown> | null | undefined, key: string, fallback = ''): string => {
  const v = attrs?.[key];
  return v == null ? fallback : String(v);
};
const attrNum = (attrs: Record<string, unknown> | null | undefined, key: string): number => {
  const v = attrs?.[key];
  return typeof v === 'number' ? v : Number(v) || 0;
};

interface PerformanceSummary {
  total: number;
  renderCount: number;
  renderAvgMs: number;
  fetchCount: number;
  fetchAvgMs: number;
  slowestMs: number;
}

type SummarizableTrace = Pick<PerformanceTrace, 'duration_ms'> &
  Partial<Pick<PerformanceTrace, 'name' | 'attributes'>>;

const traceKind = (row: SummarizableTrace): string => {
  const type = attrStr(row.attributes, 'type');
  if (type) return type;
  const name = row.name ?? '';
  const sep = name.indexOf(':');
  return sep > 0 ? name.slice(0, sep) : '';
};

/** Resume os tracos reais de telemetry_traces; nao ha fonte de Web Vitals no banco. */
const summarizePerformanceTraces = (rows: SummarizableTrace[]): PerformanceSummary => {
  const durationOf = (row: SummarizableTrace) => Number(row.duration_ms) || 0;
  const average = (values: number[]) =>
    values.length > 0 ? values.reduce((acc, v) => acc + v, 0) / values.length : 0;

  const renders = rows.filter((r) => traceKind(r) === 'render').map(durationOf);
  const fetches = rows.filter((r) => traceKind(r) === 'fetch').map(durationOf);
  const all = rows.map(durationOf);

  return {
    total: rows.length,
    renderCount: renders.length,
    renderAvgMs: average(renders),
    fetchCount: fetches.length,
    fetchAvgMs: average(fetches),
    slowestMs: all.length > 0 ? Math.max(...all) : 0,
  };
};

export default function AdminTelemetriaPage() {
  const [severityFilter, setSeverityFilter] = useState<SeverityFilter>("all");
  const [timeFilter, setTimeFilter] = useState<TimeFilter>("24h");
  const [customDateFrom, setCustomDateFrom] = useState<Date | undefined>();
  const [customDateTo, setCustomDateTo] = useState<Date | undefined>();
  const [activeTab, setActiveTab] = useState("queries");
  const [realtimeEnabled, setRealtimeEnabled] = useState(true);

  // Etapa 042: sem assinatura de tempo real nestas tabelas, que ficaram fora da
  // republicacao (etapa 041) por serem log puro. A atualizacao vem do refetchInterval
  // das consultas abaixo (10 s e 15 s), que ja existia. Nao "consertar" de volta.

  const getTimeThreshold = (): { from: string; to: string } => {
    const now = new Date();
    const to = now.toISOString();
    if (timeFilter === "custom" && customDateFrom && customDateTo) {
      const endOfDay = new Date(customDateTo);
      endOfDay.setHours(23, 59, 59, 999);
      return { from: customDateFrom.toISOString(), to: endOfDay.toISOString() };
    }
    const offsets: Record<string, number> = {
      "1h": 3600000, "6h": 21600000, "24h": 86400000, "7d": 604800000,
    };
    const offset = offsets[timeFilter] || 86400000;
    return { from: new Date(now.getTime() - offset).toISOString(), to };
  };

  const { data: queryRows = [], refetch: refetchQueries } = useQuery<TelemetryRow[]>({
    queryKey: ["query-telemetry", severityFilter, timeFilter, customDateFrom?.toISOString(), customDateTo?.toISOString()],
    queryFn: async () => {
      const { from, to } = getTimeThreshold();
      let query = supabase
        .from("query_telemetry")
        .select("*")
        .gte("created_at", from)
        .lte("created_at", to)
        .order("created_at", { ascending: false })
        .limit(500);

      if (severityFilter !== "all") {
        query = query.eq("severity", severityFilter);
      }

      const { data, error } = await query;
      if (error) {
        logger.error('Falha ao buscar telemetria de queries', error, 'AdminTelemetria');
        throw error;
      }
      return data ?? [];
    },
    refetchInterval: realtimeEnabled ? 10000 : false, // Auto-refresh every 10s if realtime is enabled
  });

  const { data: performanceRows = [], refetch: refetchPerf } = useQuery<PerformanceTrace[]>({
    queryKey: ["performance-telemetry", timeFilter, customDateFrom?.toISOString(), customDateTo?.toISOString()],
    queryFn: async () => {
      const { from, to } = getTimeThreshold();
      const { data, error } = await supabase
        .from("telemetry_traces")
        .select("*")
        .gte("created_at", from)
        .lte("created_at", to)
        .order("created_at", { ascending: false })
        .limit(500);

      if (error) {
        logger.error('Falha ao buscar traços de performance', error, 'AdminTelemetria');
        throw error;
      }
      return (data as unknown as PerformanceTrace[]) || [];
    },
    enabled: activeTab === "performance",
  });

  // Etapa 075 (UI-17): média real dos Web Vitals gravados por
  // `src/lib/webVitals.ts` em `telemetry_traces` (name 'web-vital:<METRICA>').
  const { data: vitalAverages } = useQuery({
    queryKey: ["web-vitals-averages", timeFilter, customDateFrom?.toISOString(), customDateTo?.toISOString()],
    queryFn: async () => {
      const { from, to } = getTimeThreshold();
      const { data, error } = await supabase
        .from("telemetry_traces")
        .select("name, duration_ms")
        .like("name", "web-vital:%")
        .gte("created_at", from)
        .lte("created_at", to)
        .limit(1000);

      if (error) {
        logger.error('Falha ao buscar Web Vitals', error, 'AdminTelemetria');
        throw error;
      }

      const acc = new Map<string, { sum: number; count: number }>();
      for (const row of (data ?? []) as { name: string; duration_ms: number }[]) {
        const vital = row.name.replace('web-vital:', '');
        const prev = acc.get(vital) ?? { sum: 0, count: 0 };
        acc.set(vital, { sum: prev.sum + Number(row.duration_ms), count: prev.count + 1 });
      }

      const average = (vital: string): number | null => {
        const entry = acc.get(vital);
        return entry && entry.count > 0 ? entry.sum / entry.count : null;
      };

      return {
        LCP: average('LCP'),
        FID: average('FID'),
        CLS: average('CLS'),
        samples: [...acc.values()].reduce((total, entry) => total + entry.count, 0),
      };
    },
    enabled: activeTab === "performance",
  });

  const { data: errorRows = [], refetch: refetchErrors } = useQuery<ErrorLog[]>({
    queryKey: ["error-logs", timeFilter, customDateFrom?.toISOString(), customDateTo?.toISOString()],
    queryFn: async () => {
      const { from, to } = getTimeThreshold();
      const { data, error } = await supabase
        .from("error_logs")
        .select("*")
        .gte("created_at", from)
        .lte("created_at", to)
        .order("created_at", { ascending: false })
        .limit(200);

      if (error) {
        logger.error('Falha ao buscar logs de erro', error, 'AdminTelemetria');
        throw error;
      }
      return (data as unknown as ErrorLog[]) || [];
    },
    enabled: activeTab === "errors",
    refetchInterval: realtimeEnabled ? 15000 : false,
  });

  const handleCleanup = async () => {
    const threshold = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
    const { error } = await supabase
      .from("query_telemetry")
      .delete()
      .lt("created_at", threshold);
    
    if (error) toast.error("Erro ao limpar telemetria");
    else {
      toast.success("Telemetria antiga limpa com sucesso");
      refetchQueries();
    }
  };

  const verySlow = queryRows.filter(r => r.severity === "very_slow").length;
  const slow = queryRows.filter(r => r.severity === "slow").length;
  const errorsCount = queryRows.filter(r => r.severity === "error").length;
  const perfSummary = summarizePerformanceTraces(performanceRows);

  // Etapa 154 (A.19.41): as consultas trazem ate 500 linhas cada; so as visiveis
  // viram DOM.
  const queryVirtual = useVirtualRows(queryRows, 41);
  const performanceVirtual = useVirtualRows(performanceRows, 96);
  const errorVirtual = useVirtualRows(errorRows, 320);
  // Extraido antes do JSX: o lint so reconhece o uso do ref quando a propriedade
  // e lida fora da arvore de elementos.
  const { scrollRef: queryScrollRef, bodyStyle: queryBodyStyle, rowStyle: queryRowStyle, rows: queryVirtuais } = queryVirtual;
  const { scrollRef: perfScrollRef, bodyStyle: perfBodyStyle, rowStyle: perfRowStyle, rows: perfVirtuais } = performanceVirtual;
  const { scrollRef: errorScrollRef, bodyStyle: errorBodyStyle, rowStyle: errorRowStyle, rows: errorVirtuais } = errorVirtual;

  return (
    <MainLayout>
      <div className="space-y-6 max-w-7xl mx-auto py-6">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-card p-6 rounded-2xl border shadow-sm">
          <div className="flex items-center gap-4">
            <div className="p-3 bg-primary/10 rounded-xl">
              <Activity className="h-8 w-8 text-primary" />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight">Infraestrutura & Qualidade</h1>
              <p className="text-sm text-muted-foreground font-medium">Observabilidade técnica em tempo real (Full Stack)</p>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <Select value={timeFilter} onValueChange={(v) => setTimeFilter(v as TimeFilter)}>
              <SelectTrigger className="w-[140px] h-9 bg-background">
                <CalendarIcon className="h-3.5 w-3.5 mr-2 opacity-50" />
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="1h">Última hora</SelectItem>
                <SelectItem value="6h">Últimas 6h</SelectItem>
                <SelectItem value="24h">Últimas 24h</SelectItem>
                <SelectItem value="7d">Últimos 7 dias</SelectItem>
                <SelectItem value="custom">Personalizado</SelectItem>
              </SelectContent>
            </Select>

            {timeFilter === "custom" && (
              <div className="flex items-center gap-2">
                <Popover>
                  <PopoverTrigger asChild>
                    <Button variant="outline" size="sm" className="h-9">
                      {customDateFrom ? format(customDateFrom, "dd/MM/yy") : "Início"}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="start">
                    <Calendar mode="single" selected={customDateFrom} onSelect={setCustomDateFrom} />
                  </PopoverContent>
                </Popover>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button variant="outline" size="sm" className="h-9">
                      {customDateTo ? format(customDateTo, "dd/MM/yy") : "Fim"}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="start">
                    <Calendar mode="single" selected={customDateTo} onSelect={setCustomDateTo} />
                  </PopoverContent>
                </Popover>
              </div>
            )}

            <Button 
              variant={realtimeEnabled ? "default" : "outline"} 
              size="icon" 
              className={cn("h-9 w-9", realtimeEnabled && "bg-green-500 hover:bg-green-600")} 
              onClick={() => setRealtimeEnabled(!realtimeEnabled)}
              title={realtimeEnabled ? "Desativar Realtime" : "Ativar Realtime"}
            >
              <Zap className={cn("h-4 w-4", realtimeEnabled && "fill-current")} />
            </Button>

            <Button variant="outline" size="icon" className="h-9 w-9" onClick={() => {
              refetchQueries();
              refetchPerf();
              refetchErrors();
            }}>
              <RefreshCw className="h-4 w-4" />
            </Button>
            
            <Button variant="destructive" size="sm" onClick={handleCleanup} className="h-9">
              <Trash2 className="h-3.5 w-3.5 mr-1.5" />
              Limpar +7d
            </Button>
          </div>
        </div>

        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
          <TabsList className="bg-muted/50 p-1 rounded-xl h-auto gap-1">
            <TabsTrigger value="queries" className="gap-2 px-4 py-2 rounded-lg data-[state=active]:shadow-sm">
              <Database className="h-4 w-4" />
              Banco de Dados
            </TabsTrigger>
            <TabsTrigger value="performance" className="gap-2 px-4 py-2 rounded-lg data-[state=active]:shadow-sm">
              <Monitor className="h-4 w-4" />
              Frontend Perf
            </TabsTrigger>
            <TabsTrigger value="errors" className="gap-2 px-4 py-2 rounded-lg data-[state=active]:shadow-sm">
              <Bug className="h-4 w-4" />
              Logs de Erro
            </TabsTrigger>
          </TabsList>

          <TabsContent value="queries" className="space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-300">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <Card className="overflow-hidden border-destructive/20 bg-destructive/5">
                <CardContent className="p-5 flex items-center gap-4">
                  <div className="p-3 rounded-xl bg-destructive/10 text-destructive">
                    <AlertTriangle className="h-6 w-6" />
                  </div>
                  <div>
                    <p className="text-3xl font-bold tracking-tight text-destructive">{verySlow}</p>
                    <p className="text-[11px] font-bold uppercase tracking-wider opacity-70">Críticas (&gt;8s)</p>
                  </div>
                </CardContent>
              </Card>
              <Card className="overflow-hidden border-warning/20 bg-warning/5">
                <CardContent className="p-5 flex items-center gap-4">
                  <div className="p-3 rounded-xl bg-warning/10 text-warning">
                    <Clock className="h-6 w-6" />
                  </div>
                  <div>
                    <p className="text-3xl font-bold tracking-tight text-warning-foreground">{slow}</p>
                    <p className="text-[11px] font-bold uppercase tracking-wider opacity-70">Lentas (&gt;3s)</p>
                  </div>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-5 flex items-center gap-4">
                  <div className="p-3 rounded-xl bg-primary/10 text-primary">
                    <Zap className="h-6 w-6" />
                  </div>
                  <div>
                    <p className="text-3xl font-bold tracking-tight">{errorsCount}</p>
                    <p className="text-[11px] font-bold uppercase tracking-wider opacity-70">Erros SQL</p>
                  </div>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-5 flex items-center gap-4">
                  <div className="p-3 rounded-xl bg-indigo-500/10 text-indigo-500">
                    <Database className="h-6 w-6" />
                  </div>
                  <div>
                    <p className="text-3xl font-bold tracking-tight">{queryRows.length}</p>
                    <p className="text-[11px] font-bold uppercase tracking-wider opacity-70">Total Queries</p>
                  </div>
                </CardContent>
              </Card>
            </div>

            <TelemetryCharts rows={queryRows} timeFilter={timeFilter} />

            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-bold flex items-center gap-2">
                  <Layout className="h-4 w-4" />
                  Histórico de Execução (SQL)
                </CardTitle>
                <Select value={severityFilter} onValueChange={(v) => setSeverityFilter(v as SeverityFilter)}>
                  <SelectTrigger className="w-[120px] h-8 text-xs">
                    <SelectValue placeholder="Severidade" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Todas</SelectItem>
                    <SelectItem value="slow">Lentas</SelectItem>
                    <SelectItem value="very_slow">Muito Lentas</SelectItem>
                    <SelectItem value="error">Erros</SelectItem>
                  </SelectContent>
                </Select>
              </CardHeader>
              <CardContent>
                <TableScroll>
                  <div ref={queryScrollRef} className="h-[400px] overflow-auto">
                  <table className="w-full text-xs">
                    <thead className="bg-muted sticky top-0 z-10">
                      <tr>
                        <th className="p-3 text-left">Hora</th>
                        <th className="p-3 text-left">Operação</th>
                        <th className="p-3 text-left">Objeto</th>
                        <th className="p-3 text-right">Duração</th>
                        <th className="p-3 text-center">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y" style={queryBodyStyle}>
                      {/* Etapa 110 (UI-23): sem trace no filtro a tabela mostrava
                          so o cabecalho, sem distinguir de falha de leitura. */}
                      {queryRows.length === 0 && (
                        <tr>
                          <td colSpan={5} className="py-8 px-3 text-center text-muted-foreground">
                            Nenhum registro de telemetria neste período e filtro.
                          </td>
                        </tr>
                      )}
                      {queryVirtuais.map(({ item: r, key, ...row }) => (
                        <tr key={r.id} style={queryRowStyle(row)} className="hover:bg-muted/30 transition-colors">
                          <td className="p-3 text-muted-foreground whitespace-nowrap">{format(new Date(r.created_at), 'HH:mm:ss')}</td>
                          <td className="p-3 font-mono font-bold">{r.operation}</td>
                          <td className="p-3 text-muted-foreground truncate max-w-[150px]">{r.rpc_name || r.table_name || '-'}</td>
                          <td className="p-3 text-right font-mono font-bold">
                            <span className={cn(
                              r.duration_ms > 3000 ? "text-warning" : 
                              r.duration_ms > 8000 ? "text-destructive" : 
                              "text-muted-foreground"
                            )}>
                              {r.duration_ms.toFixed(0)}ms
                            </span>
                          </td>
                          <td className="p-3 text-center">
                            {r.severity === "very_slow" && <Badge className="bg-destructive/10 text-destructive border-destructive/20">Crítico</Badge>}
                            {r.severity === "slow" && <Badge className="bg-warning/10 text-warning border-warning/20">Lento</Badge>}
                            {r.severity === "error" && <Badge className="bg-destructive/10 text-destructive border-destructive/20">Erro</Badge>}
                            {r.severity === "normal" && <Badge variant="outline" className="opacity-50">OK</Badge>}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  </div>
                  </TableScroll>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="performance" className="space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-300">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <Card className="md:col-span-2">
                <CardHeader>
                  <CardTitle className="text-sm font-bold flex items-center gap-2">
                    <Monitor className="h-4 w-4" />
                    Métricas de Browser & Silent Errors
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-6">
                    <div className="grid grid-cols-2 gap-4">
                      <div className="p-4 bg-muted/50 rounded-xl border">
                        <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-1">Avisos de Console (Silent)</p>
                        <p className="text-2xl font-black text-warning">
                          {errorRows.filter(e => e.metadata?.level === 'warn').length}
                        </p>
                      </div>
                      <div className="p-4 bg-muted/50 rounded-xl border">
                        <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-1">Falhas Críticas UI</p>
                        <p className="text-2xl font-black text-destructive">
                          {errorRows.filter(e => e.metadata?.level === 'critical').length}
                        </p>
                      </div>
                    </div>

                    <div className="pt-2">
                      <p className="text-xs font-bold uppercase tracking-wider mb-4">Tempos de Renderização & Fetch (Frontend)</p>
                      <div ref={perfScrollRef} className="h-[400px] overflow-auto">
                        <div className="space-y-4" style={perfBodyStyle}>
                          {performanceRows.length > 0 ? (
                            performanceVirtual.rows.map(({ item: p, key, ...row }) => (
                              <div key={p.id} style={perfRowStyle(row)} className="p-4 border rounded-xl flex items-center justify-between hover:border-primary/30 transition-colors bg-card/50 bg-background">
                                <div className="space-y-1">
                                  <div className="flex items-center gap-2">
                                    <span className="font-bold text-sm">{p.name}</span>
                                    <Badge variant="outline" className="text-[11px] uppercase tracking-tighter">
                                      {attrStr(p.attributes, 'type', 'trace')}
                                    </Badge>
                                  </div>
                                  <p className="text-[10px] text-muted-foreground flex items-center gap-2">
                                    <CalendarIcon className="h-3 w-3" />
                                    {format(new Date(p.created_at), 'dd/MM/yyyy HH:mm:ss')}
                                    <span className="text-primary/40">•</span>
                                    {attrStr(p.attributes, 'url', '/')}
                                  </p>
                                </div>
                                <div className="text-right">
                                  <p className={cn(
                                    "text-xl font-bold font-mono tracking-tighter",
                                    p.duration_ms > 100 ? "text-destructive" : p.duration_ms > 32 ? "text-warning" : "text-green-500"
                                  )}>
                                    {p.duration_ms.toFixed(1)}ms
                                  </p>
                                  {attrNum(p.attributes, 'reFetchCount') > 0 && (
                                    <p className="text-[10px] font-bold text-primary">
                                      {attrNum(p.attributes, 'reFetchCount')} Re-fetches
                                    </p>
                                  )}
                                </div>
                              </div>
                            ))
                          ) : (
                            <div className="h-[300px] flex flex-col items-center justify-center text-muted-foreground gap-3">
                              <Activity className="h-10 w-10 opacity-20" />
                              <p className="text-sm">Nenhum dado de performance capturado ainda.</p>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>

              <div className="space-y-4">
                <Card className="bg-primary/5 border-primary/20">
                  <CardHeader className="pb-2">
                    <CardTitle className="text-xs font-black uppercase tracking-widest text-primary">Tempos Capturados (Frontend)</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    {perfSummary.total > 0 ? (
                      <>
                        <div className="flex justify-between items-center border-b border-primary/10 pb-2">
                          <span className="text-sm">Traços no período</span>
                          <span className="font-bold font-mono">{perfSummary.total}</span>
                        </div>
                        <div className="flex justify-between items-center border-b border-primary/10 pb-2">
                          <span className="text-sm">Render médio ({perfSummary.renderCount})</span>
                          <span className="font-bold font-mono">
                            {perfSummary.renderCount > 0 ? `${perfSummary.renderAvgMs.toFixed(1)}ms` : '—'}
                          </span>
                        </div>
                        <div className="flex justify-between items-center border-b border-primary/10 pb-2">
                          <span className="text-sm">Fetch médio ({perfSummary.fetchCount})</span>
                          <span className="font-bold font-mono">
                            {perfSummary.fetchCount > 0 ? `${perfSummary.fetchAvgMs.toFixed(1)}ms` : '—'}
                          </span>
                        </div>
                        <div className="flex justify-between items-center border-b border-primary/10 pb-2">
                          <span className="text-sm">Traço mais lento</span>
                          <span className="font-bold font-mono">{perfSummary.slowestMs.toFixed(1)}ms</span>
                        </div>
                        <p className="text-[10px] text-muted-foreground leading-tight pt-2">
                          Calculado sobre os traços de telemetry_traces no período selecionado.
                        </p>
                      </>
                    ) : (
                      <p className="text-sm text-muted-foreground">
                        Nenhum traço de performance no período selecionado.
                      </p>
                    )}
                    <div className="border-t border-primary/10 my-2" />
                    <div className="flex justify-between items-center border-b border-primary/10 pb-2">
                      <span className="text-sm">LCP (Largest Contentful Paint)</span>
                      <span className="font-bold font-mono">
                        {vitalAverages?.LCP != null ? `${(vitalAverages.LCP / 1000).toFixed(1)}s` : "-"}
                      </span>
                    </div>
                    <div className="flex justify-between items-center border-b border-primary/10 pb-2">
                      <span className="text-sm">FID (First Input Delay)</span>
                      <span className="font-bold font-mono">
                        {vitalAverages?.FID != null ? `${vitalAverages.FID.toFixed(0)}ms` : "-"}
                      </span>
                    </div>
                    <div className="flex justify-between items-center border-b border-primary/10 pb-2">
                      <span className="text-sm">CLS (Cumulative Layout Shift)</span>
                      <span className="font-bold font-mono">
                        {vitalAverages?.CLS != null ? vitalAverages.CLS.toFixed(2) : "-"}
                      </span>
                    </div>
                    <p className="text-[10px] text-muted-foreground leading-tight pt-2">
                      {vitalAverages && vitalAverages.samples > 0
                        ? `Média de ${vitalAverages.samples} amostra(s) real(is) coletada(s) neste período.`
                        : "Nenhuma amostra real coletada neste período."}
                    </p>
                  </CardContent>
                </Card>
              </div>
            </div>
          </TabsContent>

          <TabsContent value="errors" className="space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-300">
            <Card>
              <CardHeader>
                <CardTitle className="text-sm font-bold flex items-center gap-2">
                  <Bug className="h-4 w-4" />
                  Log Detalhado de Erros & Exceções
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div ref={errorScrollRef} className="h-[600px] overflow-auto">
                  <div className="space-y-4" style={errorBodyStyle}>
                    {errorRows.length > 0 ? (
                      errorVirtual.rows.map(({ item: err, key, ...row }) => (
                        <div key={err.id} style={errorRowStyle(row)} className="border rounded-xl overflow-hidden bg-card/50 bg-background">
                          <div className="p-4 bg-muted/30 border-b flex items-start justify-between gap-4">
                            <div className="flex items-start gap-3">
                              <div className={cn(
                                "p-2 rounded-lg",
                                err.metadata?.level === 'critical' ? "bg-destructive/10 text-destructive" : "bg-warning/10 text-warning"
                              )}>
                                <AlertTriangle className="h-4 w-4" />
                              </div>
                              <div className="space-y-1">
                                <h3 className="text-sm font-bold tracking-tight">{err.message}</h3>
                                <p className="text-[10px] text-muted-foreground flex items-center gap-2">
                                  <Monitor className="h-3 w-3" />
                                  {err.component_name || 'Componente Global'} 
                                  <span className="text-muted-foreground/30">|</span>
                                  {format(new Date(err.created_at), 'dd/MM/yy HH:mm:ss')}
                                </p>
                              </div>
                            </div>
                            <Badge variant="outline" className="text-[11px] bg-background">
                              {attrStr(err.metadata, 'level', 'error')}
                            </Badge>
                          </div>
                          <div className="p-4 space-y-3">
                            {err.stack && (
                              <div className="bg-muted/30 p-3 rounded-lg border">
                                <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-2">Stack Trace</p>
                                <StackTrace text={err.stack} />
                              </div>
                            )}
                            <div className="flex items-center justify-between text-[10px]">
                              <span className="font-mono text-muted-foreground truncate max-w-[300px]">{err.url}</span>
                              <Button variant="link" size="sm" className="h-auto p-0 text-[10px] font-bold" onClick={() => {
                                logger.info('Error log metadata inspected', err.metadata, 'AdminTelemetriaPage');
                                toast.info('Metadata registrado nos logs para depuração');
                              }}>
                                Ver Metadata
                              </Button>
                            </div>
                          </div>
                        </div>
                      ))
                    ) : (
                      <div className="h-[300px] flex flex-col items-center justify-center text-muted-foreground gap-3">
                        <Bug className="h-10 w-10 opacity-20" />
                        <p className="text-sm">Nenhum erro crítico registrado no período.</p>
                      </div>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </MainLayout>
  );
}
