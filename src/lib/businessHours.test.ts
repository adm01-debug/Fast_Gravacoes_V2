import { describe, it, expect } from 'vitest';
import { operatingWindowMinutes, DEFAULT_OPERATING_HOURS } from './businessHours';

describe('operatingWindowMinutes', () => {
  it('converte a jornada configurada em minutos', () => {
    expect(operatingWindowMinutes({ start: '08:00', end: '17:30' })).toBe(570);
  });

  it('cai na jornada padrao quando a configuracao nao carregou', () => {
    const padrao =
      (Number(DEFAULT_OPERATING_HOURS.end.slice(0, 2)) - Number(DEFAULT_OPERATING_HOURS.start.slice(0, 2))) * 60;
    expect(operatingWindowMinutes(null)).toBe(padrao);
    expect(operatingWindowMinutes({})).toBe(padrao);
  });

  it('nao aceita janela invertida nem lixo', () => {
    const padrao = operatingWindowMinutes(DEFAULT_OPERATING_HOURS);
    expect(operatingWindowMinutes({ start: '18:00', end: '07:00' })).toBe(padrao);
    expect(operatingWindowMinutes({ start: 'abc', end: 'xyz' })).toBe(padrao);
  });
});
