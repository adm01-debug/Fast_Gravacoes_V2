import { Link } from 'react-router-dom';
import { ArrowRight, Clock, History, X } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useAuth } from '@/features/auth';
import { useOperatorDashboardData } from '@/features/production';
import { useLastVisitedRoute } from '@/hooks/useLastVisitedRoute';
import { jobDeepLinkUrl } from '@/hooks/useJobDeepLink';
import type { Job } from '@/types/job';

/** Status em que a OS ainda pede a mão do operador. */
const STATUS_EM_ANDAMENTO: Job['status'][] = ['production', 'paused', 'ready'];

/**
 * A.18.130: card "Continuar de onde parei" — mostra a última tela visitada e
 * as ordens em andamento, para o operador não recomeçar a navegação do zero.
 */
export function ResumeCard({ maxJobs = 3 }: { maxJobs?: number }) {
  const { user, isLoading } = useAuth();
  const { lastVisited, clearLastVisited } = useLastVisitedRoute(user?.id);
  const { jobs } = useOperatorDashboardData();

  if (isLoading) return null;

  const emAndamento = (jobs ?? [])
    .filter((job) => STATUS_EM_ANDAMENTO.includes(job.status))
    .slice(0, maxJobs);

  if (!lastVisited && emAndamento.length === 0) return null;

  return (
    <Card className="glass-card card-interactive animate-fade-in-up opacity-0 [animation-fill-mode:forwards]">
      <CardHeader className="pb-2">
        <CardTitle className="text-title gradient-text flex items-center gap-2">
          <History className="h-4 w-4" aria-hidden="true" />
          Continuar de onde parei
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {lastVisited ? (
          <div className="flex items-center justify-between gap-2 rounded-lg border border-border/60 bg-muted/40 px-3 py-2">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{lastVisited.label}</p>
              <p className="text-xs text-muted-foreground flex items-center gap-1">
                <Clock className="h-3 w-3" aria-hidden="true" />
                {formatDistanceToNow(new Date(lastVisited.at), { addSuffix: true, locale: ptBR })}
              </p>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <Button asChild size="sm">
                <Link to={lastVisited.path} aria-label={`Voltar para ${lastVisited.label}`}>
                  Retomar
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </Button>
              <Button
                size="icon"
                variant="ghost"
                aria-label="Descartar última tela"
                onClick={clearLastVisited}
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </Button>
            </div>
          </div>
        ) : null}

        {emAndamento.length > 0 ? (
          <div className="space-y-2">
            <p className="text-xs uppercase tracking-wide text-muted-foreground">
              Ordens em andamento
            </p>
            <ul className="space-y-2">
              {emAndamento.map((job) => (
                <li key={job.id}>
                  <Link
                    to={jobDeepLinkUrl('/kanban', job.id)}
                    className="flex items-center justify-between gap-2 rounded-lg border border-border/60 px-3 py-2 hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">
                        {job.order_number ? `OS ${job.order_number}` : job.id.slice(0, 8)}
                        {job.client ? ` · ${job.client}` : ''}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        {job.product ?? 'Produto não informado'}
                      </p>
                    </div>
                    <Badge variant="secondary" className="shrink-0 text-[10px]">
                      {job.status === 'production' ? 'Em produção' : job.status === 'paused' ? 'Pausada' : 'Pronta'}
                    </Badge>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
