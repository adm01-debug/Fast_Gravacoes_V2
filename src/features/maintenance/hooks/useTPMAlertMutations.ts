import { useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { differenceInCalendarDays } from 'date-fns';
import { showErrorToast } from '@/lib/errorHandling';
import { mlPredictionPayloadSchema } from '@/contracts/edgeFunctions';
import { logger } from '@/lib/logger';
import { TPM_ERROR_CONTEXT } from './types';
import type {
  MaintenanceSchedule,
  MaintenanceAlert
} from './types';

interface UseTPMMutationsProps {
  schedules: MaintenanceSchedule[];
  alerts: MaintenanceAlert[];
}

export function useTPMAlertMutations({ schedules, alerts }: UseTPMMutationsProps) {
  const queryClient = useQueryClient();
  const checkAndGenerateAlerts = useMutation({
    mutationFn: async () => {
      const now = new Date();

      const alertSeverity: Record<MaintenanceAlert['alert_type'], number> = {
        upcoming: 1,
        due: 2,
        overdue: 3,
        critical: 4,
        predictive: 0,
      };


      // Estado fresco dos alertas pendentes: a lista recebida pelo hook pode
      // estar desatualizada (retry após falha parcial), o que duplicaria
      // alertas ou deixaria contradições. O banco é a fonte de verdade.
      const [{ data: freshAlerts, error: freshError }, { data: freshSchedules, error: freshSchedError }] = await Promise.all([
        supabase
          .from('maintenance_alerts')
          .select('id, schedule_id, machine_id, alert_type, message, is_resolved, resolved_at, created_at')
          .eq('is_resolved', false).limit(10000),
        supabase
          .from('maintenance_schedules')
          .select('id, machine_id, name, is_active, next_due_at')
          .eq('is_active', true).order('next_due_at').limit(10000),
      ]);
      if (freshError) throw freshError;
      if (freshSchedError) throw freshSchedError;
      const sourceAlerts = (freshAlerts ?? alerts) as MaintenanceAlert[];
      const sourceSchedules = (freshSchedules ?? schedules) as MaintenanceSchedule[];

      // 1. Static checks (due dates)
      const alertsToCreate: Array<{
        schedule_id: string;
        machine_id: string;
        alert_type: MaintenanceAlert['alert_type'];
        message: string;
      }> = sourceSchedules
        .map(schedule => {
          const dueDate = new Date(schedule.next_due_at);
          const daysUntilDue = differenceInCalendarDays(dueDate, now);

          let alertType: MaintenanceAlert['alert_type'] | null = null;
          let message = '';

          if (daysUntilDue < -7) {
            alertType = 'critical';
            message = `Manutenção CRÍTICA atrasada há ${Math.abs(daysUntilDue)} dias: ${schedule.name}`;
          } else if (daysUntilDue < 0) {
            alertType = 'overdue';
            message = `Manutenção atrasada há ${Math.abs(daysUntilDue)} dias: ${schedule.name}`;
          } else if (daysUntilDue === 0) {
            alertType = 'due';
            message = `Manutenção vence HOJE: ${schedule.name}`;
          } else if (daysUntilDue <= 3) {
            alertType = 'upcoming';
            message = `Manutenção próxima (${daysUntilDue} dias): ${schedule.name}`;
          }

          if (!alertType) return null;

          return {
            schedule_id: schedule.id,
            machine_id: schedule.machine_id,
            alert_type: alertType,
            message,
          };
        })
        .filter((alert): alert is NonNullable<typeof alert> => alert !== null)
        .filter(alert => {
          const existingAlert = sourceAlerts.find(
            a =>
              a.schedule_id === alert.schedule_id &&
              a.alert_type === alert.alert_type &&
              !a.is_resolved
          );
          if (existingAlert) return false;
          // Não insere alerta de menor gravidade quando o schedule já tem um
          // pendente mais grave (evita contradição após falha parcial / retry).
          const blockedByHigher = sourceAlerts.some(
            a =>
              a.schedule_id === alert.schedule_id &&
              a.alert_type !== 'predictive' &&
              alertSeverity[a.alert_type] >= alertSeverity[alert.alert_type] &&
              !a.is_resolved
          );
          return !blockedByHigher;
        });

      // 2. Predictive AI Check (Edge Function)
      // A.4.102: quando a edge falhava o diagnóstico terminava com
      // "Nenhum novo risco detectado" — o gestor lia sucesso absoluto com a
      // análise preditiva fora do ar. O estado sobe até o onSuccess.
      let previsaoStatus: 'ok' | 'parcial' | 'indisponivel' = 'ok';
      try {

        // A.4.64: a edge analisa no máximo 10 máquinas por chamada
        // (MAX_BATCH_SIZE em ml-predictions). Com chamada única, as demais
        // máquinas nunca eram avaliadas e o painel dizia "nenhum risco".
        // Pagina por lotes de 10, com um teto de segurança de lotes.
        const LOTE_ML = 10;
        const MAX_LOTES_ML = 10;
        const maquinasParaAnalise = Array.from(
          new Set(sourceSchedules.map(s => s.machine_id).filter((id): id is string => Boolean(id))),
        );
        const mlPredictions: Array<{ machine: { id: string }, prediction: { risk_score: number, recommendations?: string[] } }> = [];
        let mlTruncated = false;
        let mlError: unknown = null;
        let mlSemPredicoes = false;

        for (let i = 0; i < maquinasParaAnalise.length && i / LOTE_ML < MAX_LOTES_ML; i += LOTE_ML) {
          const lote = maquinasParaAnalise.slice(i, i + LOTE_ML);
          const body = { action: 'batch_analyze', machine_ids: lote };
          const contrato = mlPredictionPayloadSchema.safeParse(body);
          if (!contrato.success) {
            mlError = contrato.error;
            logger.warn(
              `ml-predictions nao chamada (TPM): ${contrato.error.issues[0].message}`,
              contrato.error,
              'useTPMAlertMutations',
            );
            break;
          }
          const { data: loteResult, error: loteError } = await supabase.functions.invoke('ml-predictions', { body });
          // `functions.invoke` DEVOLVE o erro em vez de lancar; resposta sem
          // `predictions` tambem nao significa "sem risco" — e lote nao avaliado.
          if (loteError) {
            mlError = loteError;
            logger.warn('ml-predictions nao respondeu (TPM)', loteError, 'useTPMAlertMutations');
            break;
          }
          if (loteResult?.batchTruncated) mlTruncated = true;
          if (Array.isArray(loteResult?.predictions)) {
            mlPredictions.push(...loteResult.predictions);
          } else {
            mlSemPredicoes = true;
            logger.warn('ml-predictions respondeu sem predicoes (TPM)', loteResult, 'useTPMAlertMutations');
          }
        }
        if (maquinasParaAnalise.length > LOTE_ML * MAX_LOTES_ML) mlTruncated = true;
        if (mlError || mlSemPredicoes) {
          previsaoStatus = mlPredictions.length > 0 ? 'parcial' : 'indisponivel';
        } else if (mlTruncated) {
          previsaoStatus = 'parcial';
        }
        if (mlTruncated) {
          logger.warn(
            `Análise preditiva cobriu ${mlPredictions.length} de ${maquinasParaAnalise.length} máquinas (lote máximo da edge).`,
            undefined,
            'useTPMAlertMutations',
          );
        }

        if (!mlError && mlPredictions.length > 0) {
          mlPredictions.forEach((p: { machine: { id: string }, prediction: { risk_score: number, recommendations?: string[] } }) => {
            if (p.prediction?.risk_score > 75) {
              // High risk detected by AI, find the primary schedule for this machine
              const machineSchedule = sourceSchedules.find(s => s.machine_id === p.machine.id && s.is_active);
              if (machineSchedule) {
                const existingAlert = sourceAlerts.find(a => a.schedule_id === machineSchedule.id && a.alert_type === 'predictive' && !a.is_resolved);
                if (!existingAlert) {
                  alertsToCreate.push({
                    schedule_id: machineSchedule.id,
                    machine_id: p.machine.id,
                    alert_type: 'predictive',
                    message: `IA PREDIZ FALHA (Risco: ${p.prediction.risk_score}%): ${p.prediction.recommendations?.[0] || 'Inspeção urgente necessária'}`,
                  });
                }
              }
            }
          });
        }
      } catch (err) {
        // Verificação preditiva por IA é best-effort; não bloqueia o fluxo principal.
        previsaoStatus = 'indisponivel';
        logger.warn('Falha na análise preditiva de IA (TPM)', err, 'useTPMMutations');
      }

      // Resolve lower-severity pending alerts for schedules that are about
      // to receive a higher-severity alert (e.g. an 'overdue' supersedes a
      // pending 'due') so the panel never shows contradictory states for
      // the same maintenance at once. The decision is per-schedule and
      // based on the alert state that will actually hold afterwards: the union
      // of the alerts persisted in this run plus the ones already pending in
      // the database (fresh read), so a partial failure or a retry never
      // leaves contradictions behind.
      // Insert first.
      // Etapa 68: o erro do insert era descartado e o painel terminava dizendo
      // "nenhum risco detectado" mesmo quando nada foi gravado. Agora a falha
      // acumula e sobe para o onError — e so faz o supersede quando todas as
      // gravacoes pretendidas deram certo, senao um alerta sumiria de cena sem
      // substituto.
      const falhasGravacao: string[] = [];
      const results = await Promise.all(
        alertsToCreate.map(async (alertData) => {
          const { error } = await supabase.from('maintenance_alerts').insert(alertData);
          if (error) {
            falhasGravacao.push(`${alertData.schedule_id}/${alertData.alert_type}: ${error.message}`);
            return null;
          }
          return alertData;
        })
      );
      const gravacaoCompleta = falhasGravacao.length === 0;

      const supersedeMark = new Date().toISOString();
      const pendingAlerts = sourceAlerts.filter(a => !a.is_resolved);

      // Highest severity reached per schedule after this run: union of the
      // alerts persisted now and the alerts already pending in the database.
      const effectiveBySchedule = new Map<string, number>();
      const mergeSeverity = (scheduleId: string, severity: number) => {
        const current = effectiveBySchedule.get(scheduleId) ?? 0;
        if (severity > current) effectiveBySchedule.set(scheduleId, severity);
      };
      for (const saved of results) {
        if (saved !== null) mergeSeverity(saved.schedule_id, alertSeverity[saved.alert_type]);
      }
      for (const pending of pendingAlerts) {
        if (pending.alert_type !== 'predictive') {
          mergeSeverity(pending.schedule_id, alertSeverity[pending.alert_type]);
        }
      }

      // Supersede only the alerts that are strictly below their schedule's
      // effective severity; predictive risk is independent and preserved.
      for (const pending of (gravacaoCompleta ? pendingAlerts : [])) {
        if (pending.alert_type === 'predictive') continue;
        const effective = effectiveBySchedule.get(pending.schedule_id) ?? 0;
        if (alertSeverity[pending.alert_type] >= effective) continue;
        const { error } = await supabase
          .from('maintenance_alerts')
          .update({ is_resolved: true, resolved_at: supersedeMark })
          .eq('id', pending.id)
          // Guard: missing records mean a user dismissed (or resolved)
          // this alert concurrently ? do not overwrite their stamp.
          .eq('is_resolved', false);
        if (error) throw error;
      }

      if (!gravacaoCompleta) {
        throw new Error(
          `Falha ao gravar ${falhasGravacao.length} alerta(s) de manutenção: ${falhasGravacao.slice(0, 3).join(' | ')}`,
        );
      }

      return { gravados: results.filter(r => r !== null).length, previsaoStatus };
    },
    onSuccess: ({ gravados, previsaoStatus }) => {
      queryClient.invalidateQueries({ queryKey: ['maintenance-alerts'] });
      queryClient.invalidateQueries({ queryKey: ['machine-predictions'] });
      if (previsaoStatus === 'indisponivel') {
        // A.4.102: sem a IA o diagnóstico está incompleto — avisar, não dizer
        // que não há risco.
        toast.warning(
          gravados > 0
            ? `${gravados} alerta(s) gerados, mas a análise preditiva por IA não respondeu: as máquinas ainda não foram avaliadas.`
            : 'Análise preditiva por IA indisponível — as máquinas não foram avaliadas. Tente novamente em alguns minutos.',
        );
        return;
      }
      if (gravados > 0) {
        toast.info(`${gravados} alertas de manutenção (Estáticos + IA) gerados`);
      } else if (previsaoStatus === 'parcial') {
        toast.warning('Sem alertas estáticos; a análise preditiva cobriu só parte das máquinas (limite por chamada).');
      } else {
        toast.success('Diagnóstico concluído: Nenhum novo risco detectado.');
      }
    },
    onError: (error) => {
      showErrorToast(error, 'Erro ao gerar alertas de manutenção', TPM_ERROR_CONTEXT.alerts);
    },
  });

  // Resolve alert
  const resolveAlert = useMutation({
    mutationFn: async (alertId: string) => {
      const { error } = await supabase
        .from('maintenance_alerts')
        .update({
          is_resolved: true,
          resolved_at: new Date().toISOString(),
        })
        .eq('id', alertId);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['maintenance-alerts'] });
    },
    onError: (error) => {
      showErrorToast(error, 'Erro ao resolver alerta', TPM_ERROR_CONTEXT.alerts);
    },
  });

  // Approve batch mutation. Must enforce the same minimum-evidence
  // requirements as single approveMaintenance (signature + photo when
  // required) — the batch path previously skipped that validation entirely,
  // letting records without required evidence get approved when done via
  // the batch UI but not the single-record UI. Every write's error is also
  // checked; a mid-batch RLS/constraint failure previously went unnoticed
  // and was still reported to the user as a full success.
  return {
    checkAndGenerateAlerts,
    resolveAlert
  };
}
