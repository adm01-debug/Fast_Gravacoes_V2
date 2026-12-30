import { useMemo } from 'react';
import { useBusinessConfig } from '@/features/admin';
import {
  DEFAULT_SHIFT_SCHEDULE,
  normalizeShiftSchedule,
  shiftLabels,
  type ShiftSchedule,
} from './shiftSchedule';

/**
 * A.8.72: turnos lidos de `business_config.shift_schedule`. Enquanto a
 * configuração carrega (ou se o usuário não está autenticado), devolve os
 * horários de fábrica — nenhuma tela fica vazia esperando.
 */
export function useShiftSchedule(): { schedule: ShiftSchedule; labels: Record<'morning' | 'afternoon' | 'night', string>; isLoading: boolean } {
  const { getConfig, isLoading } = useBusinessConfig();

  const schedule = useMemo(
    () => normalizeShiftSchedule(getConfig<unknown>('shift_schedule', DEFAULT_SHIFT_SCHEDULE)),
    [getConfig],
  );

  const labels = useMemo(() => shiftLabels(schedule), [schedule]);

  return { schedule, labels, isLoading };
}
