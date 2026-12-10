import { describe, it, expect } from 'vitest';
import {
  KANBAN_WIP_LIMITS,
  WIP_ENFORCED_STATUSES,
  checkWipCapacity,
  getWipLimit,
} from './kanbanWipLimits';

const jobsIn = (status: string, quantidade: number) =>
  Array.from({ length: quantidade }, (_, i) => ({ id: `j${i}`, status }));

describe('kanbanWipLimits', () => {
  it('aceita a entrada enquanto a coluna esta abaixo do limite', () => {
    const jobs = jobsIn('production', 9);

    const resultado = checkWipCapacity('production', jobs);

    expect(resultado).toEqual({ allowed: true, limit: 10, current: 9 });
  });

  it('barra a entrada quando a coluna ja esta no limite', () => {
    const jobs = jobsIn('production', 10);

    const resultado = checkWipCapacity('production', jobs);

    expect(resultado.allowed).toBe(false);
    expect(resultado.limit).toBe(10);
  });

  it('nao conta a propria OS que esta sendo movida', () => {
    const jobs = [...jobsIn('production', 9), { id: 'alvo', status: 'ready' }];

    const resultado = checkWipCapacity('production', jobs, 'alvo');

    expect(resultado.current).toBe(9);
    expect(resultado.allowed).toBe(true);
  });

  it('nao barra estados de excecao mesmo acima do limite', () => {
    for (const status of ['paused', 'delayed', 'rework', 'finished'] as const) {
      expect(WIP_ENFORCED_STATUSES).not.toContain(status);
      expect(checkWipCapacity(status, jobsIn(status, 99)).allowed).toBe(true);
    }
  });

  it('coluna sem limite configurado nunca barra', () => {
    expect(getWipLimit('cancelled')).toBe(Number.POSITIVE_INFINITY);
    expect(checkWipCapacity('cancelled', jobsIn('cancelled', 500)).allowed).toBe(true);
  });

  it('mantem os limites que a tela ja desenhava', () => {
    expect(KANBAN_WIP_LIMITS.queue).toBe(25);
    expect(KANBAN_WIP_LIMITS.ready).toBe(12);
    expect(KANBAN_WIP_LIMITS.scheduled).toBe(15);
    expect(KANBAN_WIP_LIMITS.production).toBe(10);
  });
});