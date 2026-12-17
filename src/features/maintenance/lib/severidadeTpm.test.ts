import { describe, it, expect } from 'vitest';
import {
  ROTULOS_SEVERIDADE_TPM,
  SEVERIDADES_TPM,
  rotuloSeveridade,
} from './severidadeTpm';

describe('rotuloSeveridade', () => {
  it('traduz as quatro severidades configuraveis para PT-BR', () => {
    expect(SEVERIDADES_TPM.map(rotuloSeveridade)).toEqual([
      'Próximas',
      'Vence Hoje',
      'Atrasadas',
      'Críticas',
    ]);
  });

  it('traduz as severidades que so aparecem no historico de envios', () => {
    expect(rotuloSeveridade('correction')).toBe('Correção');
    expect(rotuloSeveridade('critical_approved')).toBe('Crítico Aprovado');
  });

  it('nao devolve texto cru para severidade desconhecida ou vazia', () => {
    expect(rotuloSeveridade('warning')).toBe('Desconhecida');
    expect(rotuloSeveridade('')).toBe('Desconhecida');
    expect(rotuloSeveridade(null)).toBe('Desconhecida');
    expect(rotuloSeveridade(undefined)).toBe('Desconhecida');
  });

  it('mantem um unico mapa com as chaves do CHECK do banco', () => {
    for (const severidade of SEVERIDADES_TPM) {
      expect(ROTULOS_SEVERIDADE_TPM[severidade]).toBeTruthy();
    }
  });
});
