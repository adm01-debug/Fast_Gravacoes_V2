import { History } from 'lucide-react';
import { useJobStatusAuditLegacy } from '@/features/jobs/hooks/useJobStatusAuditLegacy';

const FORMATO_DATA = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

function mudou(antes: number | null, depois: number | null): boolean {
  return antes !== null && depois !== null && antes !== depois;
}

/**
 * Histórico antigo de status e de produção/perdas da OS (`job_status_audit`).
 * Só aparece quando a consulta devolve linhas: a tabela está congelada e a RLS
 * limita a leitura a coordenador e gerente.
 */
export function JobStatusAuditLegacy({ jobId }: { jobId: string }) {
  const { data, isLoading, error } = useJobStatusAuditLegacy(jobId);

  if (isLoading) return null;
  if (error) {
    return (
      <p role="alert" className="mt-4 text-xs text-destructive">
        Não foi possível ler o histórico antigo de produção da OS.
      </p>
    );
  }
  if (!data || data.length === 0) return null;

  return (
    <section aria-label="Histórico antigo de status e produção" className="mt-6 rounded-xl border border-dashed p-4">
      <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-muted-foreground">
        <History className="h-3.5 w-3.5" />
        Histórico antigo de status e produção
      </h3>
      <ul className="mt-3 space-y-2 text-xs">
        {data.map((e) => (
          <li key={e.id} className="rounded-md bg-muted/40 p-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold">
                {e.old_status ?? '—'} → {e.new_status ?? '—'}
              </span>
              <span className="text-muted-foreground">
                {e.changed_at ? FORMATO_DATA.format(new Date(e.changed_at)) : 'sem data'}
                {e.changed_by_name ? ` · ${e.changed_by_name}` : ''}
              </span>
            </div>
            {mudou(e.old_produced_quantity, e.new_produced_quantity) && (
              <p>
                Produzido: {e.old_produced_quantity} → {e.new_produced_quantity}
              </p>
            )}
            {mudou(e.old_lost_pieces, e.new_lost_pieces) && (
              <p>
                Perdas: {e.old_lost_pieces} → {e.new_lost_pieces}
              </p>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
