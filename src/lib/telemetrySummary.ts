/** Tipos e resumos do painel de telemetria (AdminTelemetriaPage). */
import type { Json, Tables } from '@/integrations/supabase/types';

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

export type PerformanceTrace = Pick<
  Tables<'telemetry_traces'>,
  'id' | 'name' | 'duration_ms' | 'service_name' | 'attributes' | 'created_at'
>;

export type ErrorLog = Pick<
  Tables<'error_logs'>,
  'id' | 'message' | 'stack' | 'component_name' | 'url' | 'metadata' | 'created_at'
>;

/** `attributes` e `metadata` são JSON livre: só objeto tem campo para ler. */
const campo = (json: Json | undefined, key: string): Json | undefined =>
  json && typeof json === 'object' && !Array.isArray(json) ? json[key] : undefined;

export const attrStr = (attrs: Json | undefined, key: string, fallback = ''): string => {
  const v = campo(attrs, key);
  return v == null ? fallback : String(v);
};
export const attrNum = (attrs: Json | undefined, key: string): number => {
  const v = campo(attrs, key);
  return typeof v === 'number' ? v : Number(v) || 0;
};

export interface PerformanceSummary {
  total: number;
  renderCount: number;
  renderAvgMs: number;
  fetchCount: number;
  fetchAvgMs: number;
  slowestMs: number;
}

export type SummarizableTrace = Pick<PerformanceTrace, 'duration_ms'> &
  Partial<Pick<PerformanceTrace, 'name' | 'attributes'>>;

const traceKind = (row: SummarizableTrace): string => {
  const type = attrStr(row.attributes, 'type');
  if (type) return type;
  const name = row.name ?? '';
  const sep = name.indexOf(':');
  return sep > 0 ? name.slice(0, sep) : '';
};

/** Resume os tracos reais de telemetry_traces. */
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

export const WEB_VITALS = ['LCP', 'INP', 'CLS'] as const;
export type WebVitalName = (typeof WEB_VITALS)[number];

export interface WebVitalsSummary {
  averages: Record<WebVitalName, number | null>;
  samples: number;
}

/** Media de cada Web Vital gravado como `web-vital:<METRICA>`; null = sem amostra. */
export const summarizeWebVitals = (
  rows: Pick<PerformanceTrace, 'name' | 'duration_ms'>[],
): WebVitalsSummary => {
  const valores = (v: WebVitalName) =>
    rows
      .filter((r) => r.name === `web-vital:${v}` && r.duration_ms !== null)
      .map((r) => Number(r.duration_ms));
  const averages = {} as WebVitalsSummary['averages'];
  let samples = 0;
  for (const v of WEB_VITALS) {
    const lista = valores(v);
    samples += lista.length;
    averages[v] = lista.length > 0 ? lista.reduce((acc, n) => acc + n, 0) / lista.length : null;
  }
  return { averages, samples };
};
