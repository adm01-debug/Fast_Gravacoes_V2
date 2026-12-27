import { describe, expect, it } from 'vitest';
import { janelaDoTurno } from './autoShiftWindow';
import { DEFAULT_SHIFT_SCHEDULE, normalizeShiftSchedule } from '@/hooks/shift-handover/shiftSchedule';

// A.8.72: o resumo do turno precisa seguir o turno configurado pelo gestor.
const turnosDoGestor = normalizeShiftSchedule({
  morning: { start: 7, end: 15, label: 'A' },
  afternoon: { start: 15, end: 23, label: 'B' },
  night: { start: 23, end: 7, label: 'C' },
});

describe('janelaDoTurno', () => {
  it('usa os horarios de fabrica quando o gestor nao configurou nada', () => {
    const janela = janelaDoTurno(new Date('2026-12-05T10:00:00'), DEFAULT_SHIFT_SCHEDULE);
    expect(janela.tipo).toBe('morning');
    expect(janela.label).toBe('Turno Manhã');
    expect(janela.start.getHours()).toBe(6);
    expect(janela.end.getHours()).toBe(14);
  });

  it('segue o turno configurado, inclusive quando o resumo cairia no turno errado', () => {
    // 06:30 é manhã no padrão (06/14/22), mas ainda é o turno da noite para quem entra 07:00.
    const janela = janelaDoTurno(new Date('2026-12-05T06:30:00'), turnosDoGestor);
    expect(janela.tipo).toBe('night');
    expect(janela.label).toBe('Turno C');
    expect(janela.start.getHours()).toBe(23);
    expect(janela.start.getDate()).toBe(4);
    expect(janela.end.getHours()).toBe(7);
    expect(janela.end.getDate()).toBe(5);
  });

  it('turno da noite depois da meia-noite termina no mesmo dia', () => {
    const janela = janelaDoTurno(new Date('2026-12-05T02:00:00'), turnosDoGestor);
    expect(janela.tipo).toBe('night');
    expect(janela.start.getDate()).toBe(4);
    expect(janela.end.getDate()).toBe(5);
  });
});
