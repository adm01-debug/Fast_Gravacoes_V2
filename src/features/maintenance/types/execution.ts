/**
 * Tipos compartilhados entre o modal de execucao, a view do registro e as
 * secoes de detalhe. Ficam aqui para que nenhum deles importe o arquivo do
 * outro (etapa 120 do plano de QA: ciclos de importacao).
 */

// The execution record aggregates deeply-nested joins from many tables
// (checklist items, parts, alerts, technical sheets, quality responses).
// A precise schema would need ~40 interlocking types; here we intentionally
// use a permissive alias so consumers can access dynamic keys safely.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type ExecutionRecord = Record<string, any>;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type ExecutionRow = Record<string, any>;

export interface ExecutionAlert {
  alert_type: string;
  parameter_name?: string;
  expected_range?: string;
  actual_value?: string;
  severity: 'info' | 'warning' | 'critical';
  description: string;
  evidence_urls: string[];
  is_critical_risk: boolean;
}
