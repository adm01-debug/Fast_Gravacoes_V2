import { AlertCircle } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { JOBS_LIST_LIMIT, type JobListFilters } from '../services/jobsService';
import { useJobsTruncated } from '../hooks/useJobsTruncation';

/**
 * Etapa 180 — aviso de que a lista de OS exibida nesta tela está cortada.
 *
 * A listagem em conjunto lê no máximo `JOBS_LIST_LIMIT` linhas. Antes, o corte
 * acontecia em silêncio e a pessoa achava que estava vendo todas as OS do
 * período. O aviso só aparece quando o corte realmente ocorreu, para não virar
 * ruído em telas normais.
 */
export function JobsTruncationAlert({ className, filters }: { className?: string; filters?: JobListFilters }) {
  const { data } = useJobsTruncated(filters);
  if (!data?.truncated) return null;

  return (
    <Alert variant="destructive" className={className} role="status">
      <AlertCircle className="h-4 w-4" />
      <AlertTitle>Lista parcial</AlertTitle>
      <AlertDescription>
        Esta tela mostra as {JOBS_LIST_LIMIT} ordens de serviço mais recentes. Existem mais OS no
        período — refine o filtro para ver as demais.
      </AlertDescription>
    </Alert>
  );
}
