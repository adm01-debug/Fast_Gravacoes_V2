import { describe, it, expect, vi } from 'vitest';
import { buildJobNavigation } from './useJobNavigation';
import type { Job as DbJob } from '../services/jobsService';

const job = (id: string) => ({ id }) as DbJob;
const jobs = [job('a'), job('b'), job('c')];

describe('buildJobNavigation (A.18.137)', () => {
  it('no primeiro item só oferece a próxima e mostra a posição', () => {
    const onSelect = vi.fn();
    const nav = buildJobNavigation(jobs, jobs[0], onSelect);
    expect(nav.onPrevious).toBeUndefined();
    expect(nav.positionLabel).toBe('1 de 3');
    nav.onNext?.();
    expect(onSelect).toHaveBeenCalledWith(jobs[1]);
  });

  it('no último item só oferece a anterior', () => {
    const onSelect = vi.fn();
    const nav = buildJobNavigation(jobs, jobs[2], onSelect);
    expect(nav.onNext).toBeUndefined();
    expect(nav.positionLabel).toBe('3 de 3');
    nav.onPrevious?.();
    expect(onSelect).toHaveBeenCalledWith(jobs[1]);
  });

  it('no meio oferece as duas direções', () => {
    const onSelect = vi.fn();
    const nav = buildJobNavigation(jobs, jobs[1], onSelect);
    expect(nav.positionLabel).toBe('2 de 3');
    nav.onPrevious?.();
    nav.onNext?.();
    expect(onSelect.mock.calls).toEqual([[jobs[0]], [jobs[2]]]);
  });

  it('OS fora da lista (ou lista vazia) não habilita navegação', () => {
    expect(buildJobNavigation(jobs, job('zzz'), vi.fn())).toEqual({});
    expect(buildJobNavigation([], jobs[0], vi.fn())).toEqual({});
    expect(buildJobNavigation(undefined, jobs[0], vi.fn())).toEqual({});
    expect(buildJobNavigation(jobs, null, vi.fn())).toEqual({});
  });
});
