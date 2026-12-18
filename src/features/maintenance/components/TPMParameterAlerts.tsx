 
import { Zap, AlertTriangle, CheckCircle } from 'lucide-react';
import { useState, useEffect, useRef } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/features/auth';
import { supabase } from '@/integrations/supabase/client';
import { useRealtimeChannel } from '@/lib/realtimeChannel';
import { logger } from '@/lib/logger';
import { formatDistanceToNow } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { toast } from 'sonner';

interface TPMParameterAlert {
  id: string;
  parameter_name: string | null;
  recorded_value: string | number | null;
  recommended_range: string | null;
  risk_level: string | null;
  created_at: string | null;
  execution?: {
    machine?: {
      name?: string | null;
      code?: string | null;
    } | null;
  } | null;
}

// risk_level e preenchido no banco (default 'medium'); sem rotulo o painel
// mostrava todos os desvios iguais, sem dizer quais sao de risco alto.
const RISK_BADGES: Record<string, { label: string; className: string }> = {
  critical: { label: 'Risco crítico', className: 'bg-rose-500/15 border-rose-500/40 text-rose-600' },
  high: { label: 'Risco alto', className: 'bg-rose-500/15 border-rose-500/40 text-rose-600' },
  medium: { label: 'Risco médio', className: 'bg-warning/10 border-warning/30 text-warning' },
  low: { label: 'Risco baixo', className: 'bg-muted border-border text-muted-foreground' },
};

const riskBadge = (risk: string | null) =>
  RISK_BADGES[(risk ?? '').toLowerCase()] ?? {
    label: 'Risco não classificado',
    className: 'bg-muted border-border text-muted-foreground',
  };

export function TPMParameterAlerts() {
  const [alerts, setAlerts] = useState<TPMParameterAlert[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  // `loadError` vem da #523 (falha de leitura na tela); o resto, da #561
  // (motivo/evidência da baixa). Conflito aditivo: os dois lados ficam.
  const [loadError, setLoadError] = useState<string | null>(null);
  const [resolvingId, setResolvingId] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [evidenceUrl, setEvidenceUrl] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const isMountedRef = useRef(true);
  // A policy de UPDATE exige admin ou coordinator; isCoordinator ja cobre os
  // dois (AuthProvider), entao quem nao tem o papel nao ve a acao em vez de
  // clicar e receber erro.
  const { isCoordinator } = useAuth();

  const fetchAlerts = async () => {
    try {
      setIsLoading(true);
      const { data, error } = await supabase
        .from('tpm_parameter_alerts')
        // execution_id referencia maintenance_records (o fluxo de conclusão
        // grava record.id, nunca tpm_executions.id — ver migration
        // 20261001143400_realign_tpm_execution_fks).
        .select('*, execution:maintenance_records(id, machine:machines(name, code))')
        .eq('is_resolved', false)
        .order('created_at', { ascending: false });

      if (error) throw error;
      setAlerts((data ?? []) as unknown as TPMParameterAlert[]);
      setLoadError(null);
    } catch (err) {
      logger.warn('Falha ao carregar alertas de parâmetros TPM', err, 'TPMParameterAlerts');
      // Falha de leitura nao pode se passar por "nenhum desvio": o painel
      // precisa aparecer com o aviso para ninguem assumir maquina regulada.
      setLoadError('Não foi possível carregar os desvios de regulagem.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    isMountedRef.current = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch-on-mount de fonte externa (Supabase); o fetch alem disso e retriggerado pelo channel, nao por props/state.
    fetchAlerts();
    return () => { isMountedRef.current = false; };
  }, []);

  // Subscription for new alerts
  useRealtimeChannel('parameter-alerts', [{ table: 'tpm_parameter_alerts' }], () => {
    fetchAlerts();
  });

  const closeResolveForm = () => {
    setResolvingId(null);
    setReason('');
    setEvidenceUrl('');
  };

  const resolveAlert = async (id: string) => {
    const motivo = reason.trim();
    if (motivo.length < 10) {
      toast.error('Descreva o motivo da baixa (mínimo 10 caracteres).');
      return;
    }
    const evidencia = evidenceUrl.trim();
    if (evidencia && !/^https?:\/\//i.test(evidencia)) {
      toast.error('A evidência deve ser um link http(s) da foto ou documento.');
      return;
    }

    try {
      setIsSaving(true);
      // A policy de UPDATE e restrita a admin/coordenador: para os demais a RLS
      // filtra a linha e o update volta 204, sem erro e sem linha afetada, com o
      // desvio ainda aberto. So confirma quando a linha volta (#523 + #561).
      const { data, error } = await supabase
        .from('tpm_parameter_alerts')
        .update({ is_resolved: true, evidence_notes: motivo, evidence_url: evidencia || null })
        .eq('id', id)
        .select('id')
        .maybeSingle();

      if (error) throw error;
      if (!data) {
        toast.error('Nenhum desvio foi baixado. Verifique sua permissão (coordenação ou administração).');
        return;
      }
      toast.success('Desvio baixado com motivo registrado');
      closeResolveForm();
      fetchAlerts();
    } catch (err) {
      logger.warn('Falha ao baixar desvio de parâmetro TPM', err, 'TPMParameterAlerts');
      toast.error('Erro ao resolver alerta');
    } finally {
      setIsSaving(false);
    }
  };

  if (alerts.length === 0 && !isLoading && !loadError) return null;

  return (
    <Card className="card-glass border-warning/30">
      <CardHeader className="pb-4">
        <CardTitle className="flex items-center gap-2 text-lg text-title text-warning">
          <Zap className="h-5 w-5" />
          Desvios de Regulagem Técnica
          <Badge variant="outline" className="ml-2 bg-warning/10 border-warning/30 text-warning">
            {loadError ? '—' : alerts.length}
          </Badge>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 max-h-[400px] overflow-y-auto">
        {loadError ? (
          <div className="py-4 text-center space-y-2">
            <p className="text-sm text-destructive">{loadError}</p>
            <LoadingButton
              size="sm"
              variant="outline"
              className="h-8 text-xs"
              onClick={() => { setLoadError(null); void fetchAlerts(); }}
            >
              Tentar novamente
            </LoadingButton>
          </div>
        ) : isLoading ? (
          <div className="py-4 text-center text-muted-foreground">Carregando desvios...</div>
        ) : (
          alerts.map((alert) => (
            <div
              key={alert.id}
              className="p-4 rounded-lg border border-warning/20 bg-warning/5 space-y-3"
            >
              <div className="flex items-start gap-3">
                <div className="p-2 rounded-lg bg-warning/10 text-warning">
                  <AlertTriangle className="h-4 w-4" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-xs font-bold text-warning uppercase">{alert.parameter_name}</span>
                    <Badge variant="outline" className={`text-[10px] ${riskBadge(alert.risk_level).className}`}>
                      {riskBadge(alert.risk_level).label}
                    </Badge>
                    <span className="text-[10px] text-muted-foreground">
                      {alert.created_at ? formatDistanceToNow(new Date(alert.created_at), { addSuffix: true, locale: ptBR }) : '—'}
                    </span>
                  </div>
                  <p className="text-sm">
                    Valor <span className="font-bold text-rose-600">{alert.recorded_value}</span> diverge do recomendado (<span className="font-bold text-success">{alert.recommended_range}</span>)
                  </p>
                  <p className="text-xs text-muted-foreground mt-1">
                    Máquina: {alert.execution?.machine?.name} ({alert.execution?.machine?.code})
                  </p>
                </div>
              </div>
              {!isCoordinator ? (
                <p className="text-[10px] text-right text-muted-foreground">
                  Baixa restrita à coordenação ou administração.
                </p>
              ) : resolvingId === alert.id ? (
                <div className="space-y-2 border-t border-warning/20 pt-3">
                  <Textarea
                    rows={2}
                    className="text-sm"
                    aria-label={`Motivo da baixa de ${alert.parameter_name}`}
                    placeholder="Motivo da baixa: o que foi conferido ou corrigido"
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                  />
                  <Input
                    className="text-sm"
                    aria-label={`Link da evidência de ${alert.parameter_name}`}
                    placeholder="Link da foto/evidência (opcional)"
                    value={evidenceUrl}
                    onChange={(e) => setEvidenceUrl(e.target.value)}
                  />
                  <div className="flex justify-end gap-2">
                    <LoadingButton
                      size="sm"
                      variant="ghost"
                      className="h-8 text-xs"
                      isLoading={isSaving}
                      onClick={closeResolveForm}
                    >
                      Cancelar
                    </LoadingButton>
                    <LoadingButton
                      size="sm"
                      className="h-8 text-xs"
                      isLoading={isSaving}
                      onClick={() => resolveAlert(alert.id)}
                    >
                      <CheckCircle className="h-3 w-3 mr-1" />
                      {isSaving ? 'Registrando...' : 'Confirmar baixa'}
                    </LoadingButton>
                  </div>
                </div>
              ) : (
                <div className="flex justify-end">
                  <LoadingButton
                    size="sm"
                    variant="ghost"
                    className="h-8 text-xs hover:bg-warning/20 text-warning"
                    onClick={() => {
                      setResolvingId(alert.id);
                      setReason('');
                      setEvidenceUrl('');
                    }}
                  >
                    <CheckCircle className="h-3 w-3 mr-1" />
                    Dar baixa com motivo
                  </LoadingButton>
                </div>
              )}
            </div>
          ))
        )}
      </CardContent>
    </Card>
  );
}