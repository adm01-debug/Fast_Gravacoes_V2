import { useNavFeedback } from '@/hooks/useNavFeedback';
import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { AlertTriangle, ArrowRight, Wrench } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useTPMData } from '@/features/maintenance/hooks/useTPMData';
import type { MaintenanceAlert } from '@/features/maintenance/hooks/types';

// Etapa 171 (UI-21): o bloco "Alertas de Espelhamento" desta tela era texto
// escrito no codigo, sem origem no banco, e foi retirado. O painel volta agora
// lendo `maintenance_alerts` de verdade (mesma origem do TPM): alerta que
// aparece aqui existe, tem maquina e tem data.
const ROTULO_TIPO: Record<MaintenanceAlert['alert_type'], string> = {
  upcoming: 'Próxima',
  due: 'Vencida hoje',
  overdue: 'Atrasada',
  critical: 'Crítica',
  predictive: 'Preditiva',
};

const VARIANTE_TIPO: Record<MaintenanceAlert['alert_type'], 'default' | 'secondary' | 'destructive' | 'outline'> = {
  upcoming: 'secondary',
  due: 'outline',
  overdue: 'destructive',
  critical: 'destructive',
  predictive: 'default',
};

const LIMITE = 4;

export function MaintenanceAlertsPanel() {
  const navigate = useNavigate();
  // A.18.73: o toque que troca de tela responde antes da rota montar.
  const { avancar: avancarImediato } = useNavFeedback();
  const { alerts, isLoading, error, refetchAll } = useTPMData();

  const abertos = useMemo(
    () => alerts.filter((alerta) => !alerta.is_resolved).slice(0, LIMITE),
    [alerts],
  );

  return (
    <Card className="glass-card">
      <CardHeader className="pb-2">
        <CardTitle className="text-xs font-black uppercase tracking-widest text-muted-foreground flex items-center gap-2">
          <Wrench className="h-4 w-4 text-warning" />
          Alertas de Manutenção
        </CardTitle>
        <CardDescription className="text-[10px] font-bold">
          Plano de manutenção preventiva com alerta em aberto
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-2">
        {isLoading && (
          <p className="text-[11px] text-muted-foreground">Lendo os alertas de manutenção...</p>
        )}

        {!isLoading && error && (
          <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 space-y-2">
            <p className="text-[11px] font-bold text-destructive">
              Não foi possível ler os alertas de manutenção.
            </p>
            <Button variant="outline" size="sm" className="h-7 text-[10px] font-bold uppercase" onClick={() => void refetchAll()}>
              Tentar novamente
            </Button>
          </div>
        )}

        {!isLoading && !error && abertos.length === 0 && (
          <div className="rounded-lg border border-border/50 bg-muted/30 p-3">
            <p className="text-xs font-bold uppercase mb-1">Sem alerta em aberto</p>
            <p className="text-[11px] text-muted-foreground">
              Nenhum plano preventivo está vencido, atrasado ou crítico nesta data.
            </p>
          </div>
        )}

        {!isLoading && !error && abertos.map((alerta) => (
          <div key={alerta.id} className="rounded-lg border border-border/50 bg-background/40 p-3 space-y-1">
            <div className="flex items-start justify-between gap-2">
              <p className="text-[11px] font-bold text-foreground">
                {alerta.machine?.name ?? 'Máquina não identificada'}
                {alerta.machine?.code ? <span className="font-mono text-muted-foreground"> · {alerta.machine.code}</span> : null}
              </p>
              <Badge variant={VARIANTE_TIPO[alerta.alert_type]} className="text-[11px] uppercase shrink-0">
                {ROTULO_TIPO[alerta.alert_type] ?? alerta.alert_type}
              </Badge>
            </div>
            <p className="text-[11px] text-muted-foreground">{alerta.message}</p>
            <p className="text-[10px] text-muted-foreground">
              Aberto em {format(new Date(alerta.created_at), "dd/MM 'às' HH:mm", { locale: ptBR })}
            </p>
          </div>
        ))}

        {!isLoading && !error && alerts.length > 0 && (
          <Button
            variant="outline"
            size="sm"
            className="w-full h-8 text-[10px] font-black uppercase tracking-widest gap-2"
            onPointerDown={avancarImediato} onClick={() => navigate('/tpm')}
          >
            <AlertTriangle className="h-3 w-3" />
            Ver {alerts.length} alerta(s) no TPM
            <ArrowRight className="h-3 w-3" />
          </Button>
        )}
      </CardContent>
    </Card>
  );
}