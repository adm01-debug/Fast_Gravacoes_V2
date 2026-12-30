import { describe, it, expect } from 'vitest';
import { toSpoken, rotuloFaladoDoJob } from '@/lib/a11y';

describe('leitura falada (A.18.115)', () => {
  it('le horario em palavras', () => {
    expect(toSpoken('14:30')).toBe('14 e meia');
    expect(toSpoken('08:00')).toBe('08 horas');
    expect(toSpoken('7:45')).toBe('7 horas e 45 minutos');
  });

  it('le numero de OS com digitos um a um', () => {
    expect(toSpoken('2048')).toBe('2 0 4 8');
  });

  it('mantem texto sem numero intacto e devolve vazio para nulo', () => {
    expect(toSpoken('Cliente Alfa')).toBe('Cliente Alfa');
    expect(toSpoken(null)).toBe('');
    expect(toSpoken(undefined)).toBe('');
  });

  it('monta o rotulo do cartao de job', () => {
    expect(rotuloFaladoDoJob({ order_number: '2048', client: 'Alfa' })).toBe('Abrir job OS 2 0 4 8 de Alfa');
    expect(rotuloFaladoDoJob({ order_number: null, client: 'Alfa' })).toBe('Abrir job de Alfa');
    expect(rotuloFaladoDoJob({})).toBe('Abrir job');
  });
});