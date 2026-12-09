import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { AlertTriangle, CheckCircle } from 'lucide-react';
import { format } from 'date-fns';
import { toast } from 'sonner';
import { useEnergy } from '@/features/analytics/hooks/useEnergy';

/**
 * Alertas de consumo ativos com a acao de resolver, mais o historico dos
 * resolvidos com o responsavel. E o unico lugar da tela de energia onde
 * `resolveAlert` e disparado - sem este painel a mutation (e o registro de
 * `resolved_by`) nunca sai do codigo.
 */
export function EnergyAlertsPanel() {
  const {
    alerts,
    isLoading,
    hasAlertsError,
    resolveAlert,
    resolvedAlerts,
    hasResolvedAlertsError,
    isResolvedAlertsLoading,
  } = useEnergy();

  // O onError do hook ja mostra o motivo (sessao expirada, permissao, 0 linhas);
  // aqui so o sucesso precisa de confirmacao.
  const handleResolve = async (alertId: string) => {
    try {
      await resolveAlert.mutateAsync(alertId);
      toast.success('Alerta resolvido');
    } catch {
      /* erro ja reportado pelo onError da mutation */
    }
  };

  return (
    <Card className="glass-card">
      <CardHeader className="pb-2">
        <CardTitle className="text-lg font-bold flex items-center gap-2">
          <AlertTriangle className="h-5 w-5 text-warning" />
          Alertas de Energia {!isLoading && !hasAlertsError && `(${alerts.length})`}
        </CardTitle>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="space-y-2">
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-16 w-full" />
          </div>
        ) : hasAlertsError ? (
          <div className="text-center py-8 text-muted-foreground">
            <AlertTriangle className="h-10 w-10 mx-auto mb-3 text-destructive opacity-60" />
            <p className="text-sm">Não foi possível carregar os alertas de energia.</p>
          </div>
        ) : alerts.length === 0 ? (
          <div className="text-center py-8 text-muted-foreground">
            <CheckCircle className="h-10 w-10 mx-auto mb-3 text-success opacity-50" />
            <p className="text-sm">Nenhum alerta ativo</p>
          </div>
        ) : (
          <div className="space-y-3">
            {alerts.map((alert) => (
              <div
                key={alert.id}
                className="flex items-center justify-between gap-3 p-3 rounded-lg border border-border bg-muted/30"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-9 h-9 shrink-0 rounded-lg flex items-center justify-center ${alert.severity === 'critical' ? 'bg-destructive/10' : 'bg-warning/10'}`}
                  >
                    <AlertTriangle
                      className={`h-4 w-4 ${alert.severity === 'critical' ? 'text-destructive' : 'text-warning'}`}
                    />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-medium truncate">{alert.message}</p>
                    <p className="text-xs text-muted-foreground">
                      {alert.machine?.name || 'Sem máquina'} • {format(new Date(alert.created_at), 'dd/MM HH:mm')}
                    </p>
                  </div>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handleResolve(alert.id)}
                  disabled={resolveAlert.isPending}
                >
                  <CheckCircle className="h-3 w-3 mr-1" />
                  Resolver
                </Button>
              </div>
            ))}
          </div>
        )}

        {/* Historico: sem o responsavel na tela, resolved_by ficaria so no banco
            e o dono continuaria sem saber quem resolveu o alerta. */}
        <div className="mt-6 pt-4 border-t border-border">
          <h4 className="text-sm font-semibold mb-3">Resolvidos recentemente</h4>
          {isResolvedAlertsLoading ? (
            <Skeleton className="h-12 w-full" />
          ) : hasResolvedAlertsError ? (
            <p className="text-xs text-muted-foreground">
              Não foi possível carregar o histórico de alertas resolvidos.
            </p>
          ) : resolvedAlerts.length === 0 ? (
            <p className="text-xs text-muted-foreground">Nenhum alerta resolvido ainda</p>
          ) : (
            <ul className="space-y-2">
              {resolvedAlerts.map((alert) => (
                <li key={alert.id} className="flex items-start gap-2">
                  <CheckCircle className="h-3.5 w-3.5 mt-0.5 shrink-0 text-success" />
                  <div className="min-w-0">
                    <p className="text-xs font-medium truncate">{alert.message}</p>
                    <p className="text-xs text-muted-foreground">
                      Resolvido por {alert.resolved_by_name || 'responsável não identificado'}
                      {alert.resolved_at && ` em ${format(new Date(alert.resolved_at), 'dd/MM HH:mm')}`}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
