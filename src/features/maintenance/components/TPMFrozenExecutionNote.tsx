import { Lock } from 'lucide-react';
import { useTPMFrozenExecution } from '@/features/maintenance/hooks/useTPMFrozenExecution';

const FORMATO = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

const normaliza = (v: string | null | undefined) => (v ?? '').trim();

/**
 * Mostra, em execução aprovada, que existe cópia congelada na aprovação e avisa
 * quando a observação do registro vivo foi alterada depois disso.
 */
export function TPMFrozenExecutionNote({
  recordId,
  currentNotes,
}: {
  recordId: string | null | undefined;
  currentNotes?: string | null;
}) {
  const { data, error } = useTPMFrozenExecution(recordId);

  if (error) {
    return (
      <p role="alert" className="text-xs text-destructive">
        Não foi possível ler a cópia congelada da aprovação.
      </p>
    );
  }
  if (!data) return null;

  const alterada = normaliza(data.notes) !== normaliza(currentNotes);

  return (
    <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
      <Lock className="h-3 w-3" aria-hidden="true" />
      <span>
        Congelada na aprovação{data.created_at ? ` em ${FORMATO.format(new Date(data.created_at))}` : ''}
      </span>
      {alterada && (
        <span className="font-semibold text-warning">
          · a observação foi alterada depois da aprovação
        </span>
      )}
    </div>
  );
}
