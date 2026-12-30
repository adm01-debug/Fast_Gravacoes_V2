// A.8.72: janela do turno em exibicao. Sai de `business_config.shift_schedule`
// (via `normalizeShiftSchedule`); antes o resumo repetia 06/14/22 fixos e
// divergia do turno editado em Configuracoes.
import { currentShift, type ShiftKey, type ShiftSchedule } from '@/hooks/shift-handover/shiftSchedule';

export interface JanelaDoTurno {
  tipo: ShiftKey;
  label: string;
  start: Date;
  end: Date;
}

export function janelaDoTurno(now: Date, schedule: ShiftSchedule): JanelaDoTurno {
  const tipo = currentShift(schedule, now);
  const { start: startHour, end: endHour, label } = schedule[tipo];
  const start = new Date(now);
  const end = new Date(now);
  start.setHours(startHour, 0, 0, 0);
  end.setHours(endHour, 0, 0, 0);
  // Turno noite comeca antes da meia-noite e termina no dia seguinte.
  if (endHour < startHour) {
    if (now.getHours() < endHour) start.setDate(start.getDate() - 1);
    else end.setDate(end.getDate() + 1);
  }
  return { tipo, label: `Turno ${label}`, start, end };
}
