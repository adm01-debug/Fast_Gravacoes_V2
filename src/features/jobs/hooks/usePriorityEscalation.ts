import { useEffect, useRef } from 'react';
import { useNotificationsContext } from '@/contexts/NotificationsContext';
import { useAuth } from '@/features/auth';
import { supabase } from '@/integrations/supabase/client';
import { logger } from '@/lib/logger';

/** Linha devolvida por `escalate_job_priorities()` (migration 20261204060200). */
interface EscalatedJob {
  job_id: string;
  order_number: string;
  novo_prioridade: 'urgent' | 'high';
  de_prioridade: string | null;
}

/**
 * Automatically escalates job priority based on rules:
 * - Jobs scheduled for today that are still in 'queue' → escalate to 'high'
 * - Jobs past their scheduled date → escalate to 'urgent' and notify
 *
 * Runs every 5 minutes.
 *
 * Etapa 034 (RN-02): a regra e a gravacao ficam no banco
 * (`public.escalate_job_priorities`, SECURITY DEFINER). `priority` e campo
 * comercial e nao esta no GRANT de UPDATE por coluna de `authenticated`, entao
 * um UPDATE direto da sessao do operador seria recusado. A funcao devolve as OS
 * alteradas, que e a unica coisa de que a tela precisa para notificar.
 */
export function usePriorityEscalation() {
  const { user } = useAuth();
  const { add } = useNotificationsContext();
  // OS ja notificadas nesta sessao: o banco so devolve o que MUDOU, e uma OS
  // escalada nao volta a aparecer; o conjunto evita notificacao repetida quando
  // a chamada for refeita logo apos uma gravacao parcial.
  const notificadasRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!user) return;

    const checkEscalation = async () => {
      const { data, error } = await supabase.rpc('escalate_job_priorities');
      if (error) {
        logger.error('Failed to escalate job priorities', error, 'usePriorityEscalation');
        return;
      }

      for (const row of (data ?? []) as EscalatedJob[]) {
        if (notificadasRef.current.has(row.job_id)) continue;
        notificadasRef.current.add(row.job_id);

        if (row.novo_prioridade === 'urgent') {
          add({
            title: '🔺 Prioridade Escalada',
            message: `${row.order_number} passou da data agendada — prioridade alterada para URGENTE`,
            type: 'warning',
            href: '/',
          });
        } else {
          add({
            title: '📋 Prioridade Atualizada',
            message: `${row.order_number} agendado para hoje — prioridade elevada para ALTA`,
            type: 'info',
          });
        }
      }

      if (notificadasRef.current.size > 200) {
        const arr = Array.from(notificadasRef.current);
        notificadasRef.current = new Set(arr.slice(-100));
      }
    };

    void checkEscalation();
    const interval = setInterval(() => { void checkEscalation(); }, 5 * 60 * 1000);

    return () => clearInterval(interval);
  }, [user, add]);
}
