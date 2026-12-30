import { describe, expect, it } from 'vitest';
import { numeroOuNulo, ultimaLeituraPorMaquina, type LinhaLeituraTelemetria } from './useTelemetriaMaquinas';

const linha = (over: Partial<LinhaLeituraTelemetria>): LinhaLeituraTelemetria => ({
  machine_id: 'maq-1',
  vibration: null,
  temperature: null,
  power_w: null,
  speed_rpm: null,
  source: 'sensor',
  recorded_at: '2026-12-01T10:00:00Z',
  ...over,
});

describe('numeroOuNulo', () => {
  it('aceita número e texto numérico vindo do numeric do Postgres', () => {
    expect(numeroOuNulo(58.5)).toBe(58.5);
    expect(numeroOuNulo('58.500')).toBe(58.5);
  });

  it('devolve null para ausência e para valor inválido', () => {
    expect(numeroOuNulo(null)).toBeNull();
    expect(numeroOuNulo(undefined)).toBeNull();
    expect(numeroOuNulo('')).toBeNull();
    expect(numeroOuNulo('abc')).toBeNull();
  });
});

describe('ultimaLeituraPorMaquina', () => {
  it('guarda apenas a leitura mais recente de cada máquina', () => {
    const mapa = ultimaLeituraPorMaquina([
      linha({ machine_id: 'maq-1', temperature: 40, recorded_at: '2026-12-01T10:00:00Z' }),
      linha({ machine_id: 'maq-1', temperature: 72, recorded_at: '2026-12-01T12:00:00Z' }),
      linha({ machine_id: 'maq-2', vibration: 1.2, recorded_at: '2026-12-01T09:00:00Z' }),
    ]);

    expect(mapa['maq-1'].temperature).toBe(72);
    expect(mapa['maq-2'].vibration).toBe(1.2);
    expect(Object.keys(mapa)).toHaveLength(2);
  });

  it('preserva a fonte da leitura e nunca promove simulado a sensor', () => {
    const mapa = ultimaLeituraPorMaquina([
      linha({ machine_id: 'maq-1', source: 'simulado' }),
      linha({ machine_id: 'maq-2', source: 'manual' }),
      linha({ machine_id: 'maq-3', source: 'qualquer-coisa' }),
    ]);

    expect(mapa['maq-1'].fonte).toBe('simulado');
    expect(mapa['maq-2'].fonte).toBe('manual');
    expect(mapa['maq-3'].fonte).toBe('manual');
  });

  it('ignora linha sem máquina ou sem data de registro', () => {
    const mapa = ultimaLeituraPorMaquina([
      { ...linha({}), machine_id: '' },
      { ...linha({}), recorded_at: '' },
    ]);

    expect(mapa).toEqual({});
  });
});