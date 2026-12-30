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

  // As severidades que os gatilhos do banco enfileiram sem template chegam ao
  // `tpm_notification_logs` (que nao tem CHECK em `severity`): `warning` vem do
  // `handle_parameter_alert_notification`, `info` do `notify_tpm_email` e `low`
  // do botao "Testar" do painel. Nenhuma pode virar "Desconhecida".
  it('traduz as severidades enfileiradas pelos gatilhos do banco', () => {
    expect(rotuloSeveridade('warning')).toBe('Aviso');
    expect(rotuloSeveridade('info')).toBe('Informativo');
    expect(rotuloSeveridade('low')).toBe('Baixa');
  });

  it('nao devolve texto cru para severidade desconhecida ou vazia', () => {
    expect(rotuloSeveridade('xpto')).toBe('Desconhecida');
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
