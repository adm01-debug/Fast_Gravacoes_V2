import { Link } from 'react-router-dom';
import { formatDistanceToNow } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { ScanEye } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { useAuth } from '@/features/auth';
import { useFilaPrimeiraPeca } from '@/features/jobs/hooks/useFirstPieceApproval';
import { jobDeepLinkUrl } from '@/hooks/useJobDeepLink';
import { ROUTE_PATHS } from '@/routes/routePaths';

const ENCERRADAS = ['finished', 'cancelled'];

function Fila() {
  const { data = [], error } = useFilaPrimeiraPeca();
  const fila = data.filter((p) => !ENCERRADAS.includes(p.jobs?.status ?? ''));

  if (error) {
    return <p className="text-sm text-destructive">Não foi possível carregar as primeiras peças que aguardam aprovação.</p>;
  }
  if (fila.length === 0) return null;

  return (
    <Card className="border-warning/30 bg-warning/5">
      <CardContent className="space-y-2 p-4">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <ScanEye className="h-4 w-4 text-warning" />
          Primeiras peças aguardando sua aprovação ({fila.length})
        </h2>
        <ul className="-mx-2 flex max-h-40 flex-wrap gap-2 overflow-y-auto p-2">
          {fila.map((p) => (
            <li key={p.id}>
              <Link
                replace
                to={`${jobDeepLinkUrl(ROUTE_PATHS.kanban, p.job_id)}&jobTab=first-piece`}
                className="flex min-h-11 flex-col justify-center rounded-md border bg-card px-3 py-1 text-xs hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span className="font-medium">
                  {[p.jobs?.order_number, p.jobs?.product].filter(Boolean).join(' · ') || 'OS sem número'}
                </span>
                <span className="text-muted-foreground">
                  {p.jobs?.client ? `${p.jobs.client} · ` : ''}
                  há {formatDistanceToNow(new Date(p.registrado_em), { locale: ptBR })}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

/** A decisão é da coordenação: o banco só aceita coordinator e manager. */
export function FirstPieceQueue() {
  const { role } = useAuth();
  return role === 'coordinator' || role === 'manager' ? <Fila /> : null;
}
