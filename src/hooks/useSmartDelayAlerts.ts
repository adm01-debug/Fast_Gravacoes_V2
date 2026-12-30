import { useEffect, useMemo, useRef } from 'react';
import { useSchedulingData, jobsService } from '@/features/jobs';
import { useNotificationsContext } from '@/contexts/NotificationsContext';
import { useAuth } from '@/features/auth';
import { logger } from '@/lib/logger';
import { toast } from 'sonner';
import { createElement } from 'react';
import { Button } from '@/components/ui/button';

/**
 * Proactively detects jobs that are approaching or exceeding their estimated duration
 * and alerts coordinators BEFORE the job becomes officially delayed.
 *
 * Checks every 2 minutes for:
 * - Jobs in production exceeding 80% of estimated time (warning)
 * - Jobs in production exceeding 100% of estimated time (critical - auto-marks as delayed)
 */
export function useSmartDelayAlerts() {
  const { user } = useAuth();
  const { jobs } = useSchedulingData();
  const { add } = useNotificationsContext();
  const alertedRef = useRef<Set<string>>(new Set());

  // A.3.29: "Job Atrasado (minutos)" da tela de Configurações estava sem leitor.
  const delayedJobMinutes = useMemo(() => {
    try {
      const stored = localStorage.getItem('alert-thresholds');
      const value = stored
        ? Number((JSON.parse(stored) as Record<string, unknown>).delayedJobMinutes)
        : NaN;
      return Number.isFinite(value) && value >= 0 ? value : 60;
    } catch {
      return 60;
    }
  }, []);

  useEffect(() => {
    if (!user) return;

    const checkDelays = async () => {
      const now = new Date();

      for (const job of jobs) {
        if (job.status !== 'production' || !job.actual_start_time) continue;
        // A.2.41: duracao 0 ou ausente dividia por zero (ratio = Infinity) e a OS
        // era jogada em `delayed` no primeiro ciclo. Sem estimativa nao ha atraso.
        if (!job.estimated_duration || job.estimated_duration <= 0) continue;

        const startTime = new Date(job.actual_start_time);
        const elapsedMinutes = (now.getTime() - startTime.getTime()) / 60000;
        const ratio = elapsedMinutes / job.estimated_duration;
        // A.3.29: o aviso antecipado respeita o "Job Atrasado (minutos)" configurado.
        const warnAtMinutes = Math.max(0, job.estimated_duration - delayedJobMinutes);

        // Warning ahead of the configured margin
        if (elapsedMinutes >= warnAtMinutes && elapsedMinutes < job.estimated_duration) {
          const key = `warn-${job.id}`;
          if (alertedRef.current.has(key)) continue;
          alertedRef.current.add(key);

          const remaining = Math.round(job.estimated_duration - elapsedMinutes);
          add({
            title: '⏰ Atenção: Tempo se esgotando',
            message: `${job.order_number} - ${job.product} tem ~${remaining}min restantes`,
            type: 'warning',
            href: '/',
          });
        }

        // Critical at 100% — auto-mark as delayed
        if (ratio >= 1.0) {
          const key = `critical-${job.id}`;
          if (alertedRef.current.has(key)) continue;
          alertedRef.current.add(key);

          const overtime = Math.round(elapsedMinutes - job.estimated_duration);
          const aviso = {
            title: '🚨 Job Excedeu Tempo Estimado!',
            message: `${job.order_number} está ${overtime}min além do previsto`,
            type: 'error' as const,
            href: '/alerts',
          };
          add(aviso);
          // A.10.11: o alerta critico so entrava na lista de contexto, que a tela
          // nao exibe — na pratica ninguem era avisado. Agora vira toast sem
          // auto-fechar (`duration: Infinity`) com o botao que leva a OS.
          const jobId = job.id;
          toast.error(aviso.title, {
            description: aviso.message,
            duration: Infinity,
            closeButton: true,
            id: `job-atrasado-${jobId}`,
            action: createElement(
              Button,
              {
                size: 'sm',
                variant: 'outline',
                className: 'h-7 text-xs',
                onClick: () => { window.location.assign(`/kanban?os=${encodeURIComponent(job.order_number)}`); },
              },
              'Ver job',
            ),
          });

          // Etapa 283 — gravava o status direto, sem `assertTransition`. Se a OS
          // ja tinha saido de `production` (ex.: concluida no meio do intervalo),
          // o UPDATE cru a voltava para `delayed`. Agora passa pela maquina de estados.
          try {
            await jobsService.updateStatus(job.id, 'delayed');
          } catch (err) {
            logger.warn('Nao foi possivel marcar a OS como atrasada', { jobId: job.id, error: String(err) }, 'useSmartDelayAlerts');
          }
        }
      }

      // Cleanup old alerts
      if (alertedRef.current.size > 300) {
        const arr = Array.from(alertedRef.current);
        alertedRef.current = new Set(arr.slice(-150));
      }
    };

    checkDelays();
    const interval = setInterval(checkDelays, 2 * 60 * 1000); // every 2 min

    return () => clearInterval(interval);
  }, [user, jobs, add, delayedJobMinutes]);
}
