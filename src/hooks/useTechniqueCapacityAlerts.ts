import { useMemo, useEffect, useRef } from 'react';
import { useSchedulingData } from '@/features/jobs';
import { useNotificationsContext } from '@/contexts/NotificationsContext';
import { useAuth } from '@/features/auth';
import { formatDateOnly } from '@/lib/dateUtils';
import { useBusinessConfig } from '@/features/admin';
import { operatingWindowMinutes } from '@/lib/businessHours';

export interface CapacityMetric {
  techniqueId: string;
  techniqueName: string;
  occupancyPercent: number;
  activeJobs: number;
  scheduledJobs: number;
  totalMachines: number;
  status: 'normal' | 'warning' | 'critical';
  /** Percentual de ocupacao a partir do qual a tecnica entra em alerta. */
  warningLimit: number;
  /** Percentual de ocupacao a partir do qual a tecnica entra em sobrecarga. */
  criticalLimit: number;
}

const LIMITE_ALERTA_PADRAO = 90;
const FOLGA_SOBRECARGA = 15;

function limitesDeOcupacao(highThreshold: number | null | undefined) {
  const warningLimit =
    typeof highThreshold === 'number' && Number.isFinite(highThreshold) && highThreshold > 0
      ? highThreshold
      : LIMITE_ALERTA_PADRAO;
  return { warningLimit, criticalLimit: warningLimit + FOLGA_SOBRECARGA };
}

/**
 * Hook that monitors technique capacity and alerts when a technique is reaching 
 * or exceeding its daily production capacity.
 */
export function useTechniqueCapacityAlerts() {
  const { user } = useAuth();
  const { jobs, techniques, machines } = useSchedulingData();
  const { add } = useNotificationsContext();
  const alertedRef = useRef<Set<string>>(new Set());
  const { getConfig, isLoading: configLoading } = useBusinessConfig();

  // Capacidade diaria = jornada real de `business_config.operating_hours`.
  // Era 480 minutos cravados no codigo (8h), o que acusava ocupacao errada
  // sempre que a empresa trabalhava fora desse horario.
  const dailyCapacityMinutes = useMemo(() => {
    const hours = getConfig<{ start?: string; end?: string }>('operating_hours', {});
    return operatingWindowMinutes(hours);
  }, [getConfig]);

  const capacities = useMemo(() => {
    if (!jobs.length || !techniques.length) return [] as CapacityMetric[];

    const today = formatDateOnly(new Date());
    
    return techniques.map(technique => {
      const techniqueJobs = jobs.filter(j => j.technique_id === technique.id && j.scheduled_date === today);
      const techniqueMachines = machines.filter(m => m.technique_id === technique.id);
      
      const activeJobs = techniqueJobs.filter(j => ['production', 'paused'].includes(j.status)).length;
      const scheduledJobs = techniqueJobs.filter(j => ['scheduled', 'ready', 'queue'].includes(j.status)).length;
      
      const totalLoad = techniqueJobs
        .filter(j => !['finished', 'cancelled'].includes(j.status))
        .reduce((sum, j) => sum + (j.estimated_duration || 0), 0);
      
      // Capacity depends on number of machines
      const capacity = dailyCapacityMinutes * (techniqueMachines.length || 1);
      const utilization = capacity > 0 ? (totalLoad / capacity) * 100 : 0;

      // A.4.20: o limite de alerta e o cadastrado na tecnica (`high_threshold`,
      // o "Excelente (>%) de aproveitamento" da tela de Tecnicas). Antes eram
      // 90%/105% cravados e o limite configurado nao tinha efeito nenhum.
      const { warningLimit, criticalLimit } = limitesDeOcupacao(technique.high_threshold);

      return {
        techniqueId: technique.id,
        techniqueName: technique.name,
        occupancyPercent: Math.round(utilization),
        activeJobs,
        scheduledJobs,
        totalMachines: techniqueMachines.length,
        warningLimit,
        criticalLimit,
        status: utilization >= criticalLimit ? 'critical' : utilization >= warningLimit ? 'warning' : 'normal'
      } as CapacityMetric;
    });
  }, [jobs, techniques, machines, dailyCapacityMinutes]);

  useEffect(() => {
    if (!user || !capacities.length) return;

    const today = formatDateOnly(new Date());

    capacities.forEach(cap => {
      if (cap.status === 'critical') {
        const key = `capacity-critical-${cap.techniqueId}-${today}`;
        if (!alertedRef.current.has(key)) {
          alertedRef.current.add(key);
          add({
            title: '⚠️ Capacidade Excedida',
            message: `Técnica ${cap.techniqueName} está com ${cap.occupancyPercent}% de ocupação para hoje.`,
            type: 'error',
            href: '/kanban',
          });
        }
      } else if (cap.status === 'warning') {
        const key = `capacity-warn-${cap.techniqueId}-${today}`;
        if (!alertedRef.current.has(key)) {
          alertedRef.current.add(key);
          add({
            title: '📊 Técnica Próxima ao Limite',
            message: `Técnica ${cap.techniqueName} atingiu ${cap.occupancyPercent}% da capacidade diária.`,
            type: 'warning',
            href: '/kanban',
          });
        }
      }
    });

    if (alertedRef.current.size > 100) {
      alertedRef.current.clear();
    }
  }, [user, capacities, add]);

  return { capacities, isLoading: configLoading };
}
