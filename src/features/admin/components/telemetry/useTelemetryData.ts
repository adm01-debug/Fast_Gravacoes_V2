import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { intervaloAuto } from "@/lib/queryConfig";
import { logger } from "@/lib/logger";
import type { ErrorLog, PerformanceTrace, SeverityFilter, TelemetryRow, TimeFilter } from "./telemetryUtils";

interface TelemetryDataOptions {
  severityFilter: SeverityFilter;
  timeFilter: TimeFilter;
  customDateFrom?: Date;
  customDateTo?: Date;
  activeTab: string;
  realtimeEnabled: boolean;
}

/** Consultas e limpeza da tela de telemetria. */
export function useTelemetryData({
  severityFilter, timeFilter, customDateFrom, customDateTo, activeTab, realtimeEnabled,
}: TelemetryDataOptions) {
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
      return (data as unknown as PerformanceTrace[]) || [];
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

  return {
    queryRows,
    performanceRows,
    errorRows,
    refetchAll: () => {
      refetchQueries();
      refetchPerf();
      refetchErrors();
    },
    handleCleanup,
  };
}
