/**
 * Regras de decisao do alerta de cron, isoladas do handler HTTP para poderem
 * ser testadas com Deno (A.22.11 / A.22.64).
 */

export const FAILURE_THRESHOLD = 3;

export interface HealthRow {
  jobid: number;
  jobname: string | null;
  schedule: string | null;
  last_status: string | null;
  last_run: string | null;
  last_error: string | null;
  consecutive_failures: number | null;
  is_stale: boolean | null;
  expected_interval_minutes: number | null;
  captured_at: string;
}

/** Mantem apenas a coleta mais recente de cada rotina. */
export function latestPerJob(rows: HealthRow[]): HealthRow[] {
  const map = new Map<number, HealthRow>();
  for (const row of rows) {
    const current = map.get(row.jobid);
    if (!current || row.captured_at > current.captured_at) map.set(row.jobid, row);
  }
  return Array.from(map.values());
}

export function isProblem(row: HealthRow): "failure" | "stale" | null {
  if ((row.consecutive_failures ?? 0) >= FAILURE_THRESHOLD) return "failure";
  if (row.is_stale === true) return "stale";
  return null;
}