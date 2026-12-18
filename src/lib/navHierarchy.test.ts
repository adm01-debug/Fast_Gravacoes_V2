import { describe, it, expect } from 'vitest';
import { paiDaRota } from './navHierarchy';

describe('paiDaRota', () => {
  it('devolve o grupo da rota filha em vez do painel inicial (G24)', () => {
    expect(paiDaRota('/operators/productivity')).toBe('/operators');
    expect(paiDaRota('/machines/compare')).toBe('/machines');
    expect(paiDaRota('/packaging/kiosk')).toBe('/packaging');
    expect(paiDaRota('/admin/telemetria')).toBe('/admin/monitoring');
  });

  it('aplica a regra mais especifica primeiro', () => {
    // /operators/productivity casa em duas regras; a filha vence.
    expect(paiDaRota('/operators/productivity')).toBe('/operators');
    // Já /operators casa na regra dela.
    expect(paiDaRota('/operators')).toBe('/');
  });

  it('nao devolve o proprio caminho (viraria voltar inerte)', () => {
    expect(paiDaRota('/abc-costing')).not.toBe('/abc-costing');
  });

  it('cai no painel inicial quando nao ha pai declarado', () => {
    expect(paiDaRota('/rota-que-nao-existe')).toBe('/');
    expect(paiDaRota('')).toBe('/');
    expect(paiDaRota('/')).toBe('/');
  });

  it('ignora query string e hash', () => {
    expect(paiDaRota('/operators/productivity?tab=abc')).toBe('/operators');
    expect(paiDaRota('/machines/compare#grafico')).toBe('/machines');
  });
});