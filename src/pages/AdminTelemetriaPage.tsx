import { useState } from "react";
import { intervaloAuto } from '@/lib/queryConfig';
import { format } from "date-fns";
import { MainLayout } from "@/components/layout/MainLayout";
import { logger } from "@/lib/logger";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
  Activity, Database, RefreshCw, Zap, Trash2, CalendarIcon, Monitor, Bug
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { QueriesTab, type SeverityFilter } from "@/components/admin-telemetria/QueriesTab";
import { PerformanceTab } from "@/components/admin-telemetria/PerformanceTab";
import { ErrorsTab } from "@/components/admin-telemetria/ErrorsTab";
import type { ErrorLog, PerformanceTrace, TelemetryRow } from "@/lib/telemetrySummary";

type TimeFilter = "1h" | "6h" | "24h" | "7d" | "custom";

// Tabelas query_telemetry e telemetry_traces são acessadas diretamente via supabase tipado

export default function AdminTelemetriaPage() {
  const queryClient = useQueryClient();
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
    refetchInterval: realtimeEnabled ? () => intervaloAuto(10_000) : false, // Auto-refresh every 10s if realtime is enabled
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
      return data ?? [];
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
      return data ?? [];
    },
    enabled: activeTab === "errors",
    refetchInterval: realtimeEnabled ? () => intervaloAuto(15_000) : false,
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
              className={cn(realtimeEnabled && "bg-green-500 hover:bg-green-600")} 
              onClick={() => setRealtimeEnabled(!realtimeEnabled)}
              title={realtimeEnabled ? "Desativar Realtime" : "Ativar Realtime"}
            >
              <Zap className={cn("h-4 w-4", realtimeEnabled && "fill-current")} />
            </Button>

            <Button variant="outline" size="icon" onClick={() => {
              refetchQueries();
              refetchPerf();
              void queryClient.invalidateQueries({ queryKey: ["web-vitals-average"] });
              refetchErrors();
            }} aria-label="Atualizar">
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

          <QueriesTab
            queryRows={queryRows}
            severityFilter={severityFilter}
            onSeverityFilterChange={setSeverityFilter}
            timeFilter={timeFilter}
          />
          <PerformanceTab
            performanceRows={performanceRows}
            errorRows={errorRows}
            period={{
              ...getTimeThreshold(),
              periodKey: [timeFilter, customDateFrom?.toISOString(), customDateTo?.toISOString()].join("|"),
            }}
          />
          <ErrorsTab errorRows={errorRows} />
        </Tabs>
      </div>
    </MainLayout>
  );
}
