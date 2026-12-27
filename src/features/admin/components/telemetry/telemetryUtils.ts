export interface TelemetryRow {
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

export interface PerformanceTrace {
  id: string;
  name: string;
  duration_ms: number;
  service_name: string;
  attributes: Record<string, unknown> | null;
  created_at: string;
}

export interface ErrorLog {
  id: string;
  message: string;
  stack: string | null;
  component_name: string | null;
  url: string | null;
  metadata: Record<string, unknown> | null;
  created_at: string;
}

export type SeverityFilter = "all" | "slow" | "very_slow" | "error";
export type TimeFilter = "1h" | "6h" | "24h" | "7d" | "custom";

export const attrStr = (attrs: Record<string, unknown> | null | undefined, key: string, fallback = ''): string => {
  const v = attrs?.[key];
  return v == null ? fallback : String(v);
};
export const attrNum = (attrs: Record<string, unknown> | null | undefined, key: string): number => {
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
export const summarizePerformanceTraces = (rows: SummarizableTrace[]): PerformanceSummary => {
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
