// A.8.72: os limites das três jornadas estavam espalhados e fixos (06/14/22
// em `shiftHandoverTypes.ts` e de novo em `useOEE.ts`). Agora há uma fonte
// única em `business_config.shift_schedule`, editável pelo gestor; o valor
// embutido abaixo só vale como fallback quando a configuração não carregou.
export interface ShiftSchedule {
  morning: { start: number; end: number; label: string };
  afternoon: { start: number; end: number; label: string };
  night: { start: number; end: number; label: string };
}

export type ShiftKey = keyof ShiftSchedule;

export const DEFAULT_SHIFT_SCHEDULE: ShiftSchedule = {
  morning: { start: 6, end: 14, label: 'Manhã' },
  afternoon: { start: 14, end: 22, label: 'Tarde' },
  night: { start: 22, end: 6, label: 'Noite' },
};

const SHIFT_ORDER: ShiftKey[] = ['morning', 'afternoon', 'night'];

function horaValida(valor: unknown): valor is number {
  return typeof valor === 'number' && Number.isInteger(valor) && valor >= 0 && valor <= 23;
}

/**
 * Normaliza o valor vindo de `business_config`. Qualquer turno inválido ou
 * sobreposto cai no default — turno com sobreposição faria um job contar em
 * dois turnos do OEE.
 */
export function normalizeShiftSchedule(raw: unknown): ShiftSchedule {
  const configuracao = (raw ?? {}) as Partial<Record<ShiftKey, unknown>>;

  const lido = { ...DEFAULT_SHIFT_SCHEDULE };
  for (const chave of SHIFT_ORDER) {
    const turno = configuracao[chave] as Record<string, unknown> | undefined;
    if (!turno) continue;
    if (horaValida(turno.start) && horaValida(turno.end) && turno.start !== turno.end) {
      lido[chave] = {
        start: turno.start,
        end: turno.end,
        label: typeof turno.label === 'string' && turno.label.trim() ? turno.label : lido[chave].label,
      };
    }
  }

  const inicios = SHIFT_ORDER.map((c) => lido[c].start);
  if (new Set(inicios).size !== inicios.length) return DEFAULT_SHIFT_SCHEDULE;
  for (const chave of SHIFT_ORDER) {
    const turno = lido[chave];
    // Cada turno tem de terminar exatamente onde o próximo começa.
    const proximo = lido[SHIFT_ORDER[(SHIFT_ORDER.indexOf(chave) + 1) % SHIFT_ORDER.length]];
    if (turno.end !== proximo.start) return DEFAULT_SHIFT_SCHEDULE;
  }

  return lido;
}

function horaEmTurno(hora: number, turno: { start: number; end: number }): boolean {
  // Turno que cruza a meia-noite (ex.: 22 → 6).
  if (turno.start > turno.end) return hora >= turno.start || hora < turno.end;
  return hora >= turno.start && hora < turno.end;
}

export function shiftOfHour(hour: number, schedule: ShiftSchedule = DEFAULT_SHIFT_SCHEDULE): ShiftKey {
  return SHIFT_ORDER.find((chave) => horaEmTurno(hour, schedule[chave])) ?? 'night';
}

/** Rótulo no mesmo formato da lista do handover: "Manhã (06:00 - 14:00)". */
export function shiftLabelWithHours(chave: ShiftKey, schedule: ShiftSchedule = DEFAULT_SHIFT_SCHEDULE): string {
  const turno = schedule[chave];
  const duas = (h: number) => `${String(h).padStart(2, '0')}:00`;
  return `${turno.label} (${duas(turno.start)} - ${duas(turno.end)})`;
}

export function shiftLabels(schedule: ShiftSchedule = DEFAULT_SHIFT_SCHEDULE): Record<ShiftKey, string> {
  return {
    morning: shiftLabelWithHours('morning', schedule),
    afternoon: shiftLabelWithHours('afternoon', schedule),
    night: shiftLabelWithHours('night', schedule),
  };
}

export function currentShift(schedule: ShiftSchedule = DEFAULT_SHIFT_SCHEDULE, agora: Date = new Date()): ShiftKey {
  return shiftOfHour(agora.getHours(), schedule);
}
