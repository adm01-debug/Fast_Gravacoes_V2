import { describe, it, expect } from 'vitest';
import {
  DEFAULT_SHIFT_SCHEDULE,
  currentShift,
  normalizeShiftSchedule,
  shiftLabelWithHours,
  shiftOfHour,
} from './shiftSchedule';

describe('shiftSchedule (A.8.72)', () => {
  it('mantém o padrão de fábrica quando não há configuração', () => {
    expect(normalizeShiftSchedule(null)).toEqual(DEFAULT_SHIFT_SCHEDULE);
  });

  it('aceita horários configurados e classifica a hora', () => {
    const turnos = normalizeShiftSchedule({
      morning: { start: 7, end: 15, label: 'A' },
      afternoon: { start: 15, end: 23, label: 'B' },
      night: { start: 23, end: 7, label: 'C' },
    });
    expect(shiftOfHour(7, turnos)).toBe('morning');
    expect(shiftOfHour(14, turnos)).toBe('morning');
    expect(shiftOfHour(15, turnos)).toBe('afternoon');
    expect(shiftOfHour(23, turnos)).toBe('night');
    expect(shiftOfHour(3, turnos)).toBe('night');
  });

  it('rejeita turnos desencadeados e volta ao padrão (evita hora em dois turnos)', () => {
    const invalido = normalizeShiftSchedule({
      morning: { start: 6, end: 13, label: 'A' },
      afternoon: { start: 14, end: 22, label: 'B' },
      night: { start: 22, end: 6, label: 'C' },
    });
    expect(invalido).toEqual(DEFAULT_SHIFT_SCHEDULE);
  });

  it('ignora hora fora da faixa 0-23', () => {
    const turnos = normalizeShiftSchedule({ morning: { start: 30, end: 14 } });
    expect(turnos.morning).toEqual(DEFAULT_SHIFT_SCHEDULE.morning);
  });

  it('rotula com os horários configurados', () => {
    const turnos = normalizeShiftSchedule({
      morning: { start: 7, end: 15 },
      afternoon: { start: 15, end: 23 },
      night: { start: 23, end: 7 },
    });
    expect(shiftLabelWithHours('morning', turnos)).toBe('Manhã (07:00 - 15:00)');
  });

  it('descobre o turno atual a partir do relógio', () => {
    expect(currentShift(DEFAULT_SHIFT_SCHEDULE, new Date('2026-12-05T10:00:00'))).toBe('morning');
    expect(currentShift(DEFAULT_SHIFT_SCHEDULE, new Date('2026-12-05T23:00:00'))).toBe('night');
  });
});
