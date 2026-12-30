export interface JobRow {
  id: string;
  machine_id: string | null;
  [key: string]: unknown;
}

/** Avanço da OP em produção, de 0 a 100. `null` quando a meta de peças não foi informada. */
export function progressoDaOp(job?: JobRow | null): number | null {
  const meta = Number(job?.quantity ?? 0);
  if (!Number.isFinite(meta) || meta <= 0) return null;
  const produzido = Number(job?.produced_quantity ?? 0);
  const percentual = (Number.isFinite(produzido) ? produzido : 0) / meta * 100;
  return Math.max(0, Math.min(100, percentual));
}