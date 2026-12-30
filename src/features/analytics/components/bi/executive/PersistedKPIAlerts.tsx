import { memo } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { BellRing, Check, AlertTriangle } from 'lucide-react';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { useKPIAlerts } from '@/features/analytics/hooks/useKPIAlerts';
import { useAuth } from '@/features/auth';

/**
 * Lista os alertas de limiar persistidos por `public.check_and_notify_kpi_alert`.
 * Sem esta superficie a tabela `kpi_alerts` acumulava alertas que ninguem via
 * nem conseguia encerrar.
 */
const PersistedKPIAlertsComponent = () => {
  const { alertas, total, isLoading, error, resolveAlert } = useKPIAlerts();
  // A.9.78: a policy de SELECT em kpi_alerts só libera admin/manager. Para o
  // coordinator a lista vem vazia por RLS, então avisamos em vez de mostrar
  // "nenhum alerta" e passar a impressão de que está tudo em ordem.
  const { role } = useAuth();
  const semPermissao = role === 'coordinator' || role === 'operator';

  return (
    <Card className="glass-card">
      <CardHeader>
        <CardTitle className="text-lg flex items-center gap-2">
          <BellRing className="h-5 w-5 text-primary" />
          Alertas do motor de KPI
          {total > 0 && (
            <Badge variant="destructive" className="ml-1">{total} aberto(s)</Badge>
          )}
        </CardTitle>
        <CardDescription>
          Limites de metrica cruzados pelo monitoramento automatico. Resolver um alerta o remove da fila.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {semPermissao && !isLoading && (
          <p className="rounded-lg border border-warning/30 bg-warning/10 p-3 text-xs text-warning">
            Os alertas do motor de KPI são visíveis para gestores e administradores. Peça a um gestor para
            acompanhar ou resolver estes alertas.
          </p>
        )}
        {isLoading && (
          <div className="space-y-2">
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-14 w-full" />
          </div>
        )}

        {!isLoading && error && (
          <p className="text-sm text-destructive">
            Não foi possível carregar os alertas: {error.message}
          </p>
        )}

        {!isLoading && !error && alertas.length === 0 && (
          <p className="text-sm text-muted-foreground flex items-center gap-2">
            <Check className="h-4 w-4 text-success" />
            Nenhum alerta aberto.
          </p>
        )}

        {alertas.map((alerta) => {
          // A constraint kpi_alerts_severity_check so aceita 'WARNING' e 'CRITICAL';
          // comparar sem normalizar a caixa pintava todo alerta critico como aviso leve.
          const critico = (alerta.severity ?? '').toUpperCase() === 'CRITICAL';
          return (
            <div
              key={alerta.id}
              className={cn(
                'p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3',
                critico ? 'bg-red-500/10 border-red-500/20' : 'bg-warning/10 border-warning/20',
              )}
            >
              <div className="min-w-0">
                <p className="font-bold text-sm flex items-center gap-2">
                  <AlertTriangle className={cn('h-4 w-4', critico ? 'text-red-500' : 'text-warning')} />
                  {alerta.metric_name}
                  <Badge variant='outline' className="text-[10px] uppercase">
                    {alerta.severity ?? 'aviso'}
                  </Badge>
                </p>
                <p className="text-xs text-muted-foreground">
                  Valor {alerta.metric_value} · limite {alerta.threshold}
                  {alerta.created_at
                    ? ' · ' + format(new Date(alerta.created_at), "dd/MM/yyyy HH:mm", { locale: ptBR })
                    : ''}
                </p>
              </div>
              <Button
                size="sm"
                variant="outline"
                disabled={resolveAlert.isPending}
                onClick={() => resolveAlert.mutate(alerta.id)}
              >
                Resolver
              </Button>
            </div>
          );
        })}

        {total > alertas.length && (
          <p className="text-xs text-muted-foreground">
            Mostrando os {alertas.length} mais recentes de {total} alertas abertos.
          </p>
        )}
      </CardContent>
    </Card>
  );
};

export const PersistedKPIAlerts = memo(PersistedKPIAlertsComponent);
