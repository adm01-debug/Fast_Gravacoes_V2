/**
 * A.17.51 — escritor de `query_telemetry`.
 *
 * Depois da BD-12 (trilhas só com escrita de servidor) a tabela ficou sem
 * caminho de escrita do app e o painel lia o vazio. Estes testes cobrem a
 * decisão de registrar (o que entra e o que fica de fora) e a validação que
 * roda na edge function.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import {
  descreverRequisicaoRest,
  deveRegistrarConsulta,
  resetarEstadoDeTelemetria,
} from '@/lib/queryTelemetry';
import {
  classificarSeveridade,
  validarCorpoDeTelemetria,
} from '../../supabase/functions/_shared/queryTelemetryRules';

const URL_BASE = 'https://projeto.supabase.co';

beforeEach(() => resetarEstadoDeTelemetria());

describe('descreverRequisicaoRest', () => {
  it('extrai tabela e método de uma consulta REST', () => {
    expect(
      descreverRequisicaoRest(`${URL_BASE}/rest/v1/jobs?select=id&limit=10`, 'GET'),
    ).toEqual({ operation: 'GET', table_name: 'jobs', rpc_name: null });
  });

  it('reconhece chamada de RPC', () => {
    expect(
      descreverRequisicaoRest(`${URL_BASE}/rest/v1/rpc/calcular_kpis`, 'POST'),
    ).toEqual({ operation: 'RPC', table_name: null, rpc_name: 'calcular_kpis' });
  });

  it('ignora URLs que não são do PostgREST', () => {
    expect(descreverRequisicaoRest(`${URL_BASE}/auth/v1/token?grant_type=password`, 'POST')).toBeNull();
    expect(descreverRequisicaoRest(`${URL_BASE}/rest/v1/`, 'GET')).toBeNull();
  });
});

describe('deveRegistrarConsulta', () => {
  const consulta = (extra: Partial<Parameters<typeof deveRegistrarConsulta>[0]>) =>
    deveRegistrarConsulta({
      url: `${URL_BASE}/rest/v1/jobs?select=*`,
      method: 'GET',
      durationMs: 50,
      ok: true,
      agora: 1_000_000,
      ...extra,
    });

  it('consulta rápida e saudável não vira linha na trilha', () => {
    expect(consulta({ durationMs: 120 })).toBeNull();
  });

  it('consulta lenta vira linha com a severidade calculada', () => {
    const linha = consulta({ durationMs: 4200 });
    expect(linha?.severity).toBe('slow');
    expect(linha?.table_name).toBe('jobs');
  });

  it('falha vira severidade "error" mesmo sendo rápida', () => {
    const linha = consulta({ ok: false, errorMessage: 'HTTP 500' });
    expect(linha?.severity).toBe('error');
    expect(linha?.error_message).toBe('HTTP 500');
  });

  it('não instrumenta a própria trilha (evita cascata)', () => {
    const linha = deveRegistrarConsulta({
      url: `${URL_BASE}/rest/v1/query_telemetry?select=*`,
      method: 'GET',
      durationMs: 9000,
      ok: true,
      agora: 1_000_000,
    });
    expect(linha).toBeNull();
  });

  it('não repete a mesma assinatura em menos de 1 minuto', () => {
    expect(consulta({ durationMs: 5000, agora: 1_000_000 })).not.toBeNull();
    expect(consulta({ durationMs: 5000, agora: 1_030_000 })).toBeNull();
    expect(consulta({ durationMs: 5000, agora: 1_070_000 })).not.toBeNull();
  });
});

describe('validarCorpoDeTelemetria', () => {
  it('aceita consulta de tabela e recalcula a severidade no servidor', () => {
    const r = validarCorpoDeTelemetria({
      operation: 'get',
      table_name: 'jobs',
      duration_ms: 9000,
      severity: 'normal', // cliente não manda a severidade: ignorada
    });
    expect(r.ok).toBe(true);
    expect(r.valor?.severity).toBe('very_slow');
    expect(r.valor?.operation).toBe('GET');
  });

  it('exige rpc_name quando a operação é RPC', () => {
    expect(validarCorpoDeTelemetria({ operation: 'RPC', duration_ms: 100 }).ok).toBe(false);
  });

  it('recusa nome de tabela fora do padrão e duração absurda', () => {
    expect(
      validarCorpoDeTelemetria({ operation: 'GET', table_name: 'jobs;drop', duration_ms: 100 }).ok,
    ).toBe(false);
    expect(
      validarCorpoDeTelemetria({ operation: 'GET', table_name: 'jobs', duration_ms: 9_999_999 }).ok,
    ).toBe(false);
  });

  it('trunca mensagem de erro em 500 caracteres', () => {
    const r = validarCorpoDeTelemetria({
      operation: 'POST',
      table_name: 'jobs',
      duration_ms: 10,
      error_message: 'x'.repeat(900),
    });
    expect(r.valor?.error_message?.length).toBe(500);
  });

  it('classificarSeveridade mantém as faixas do bridge', () => {
    expect(classificarSeveridade(10, null)).toBe('normal');
    expect(classificarSeveridade(3000, null)).toBe('slow');
    expect(classificarSeveridade(8000, null)).toBe('very_slow');
    expect(classificarSeveridade(10, 'falhou')).toBe('error');
  });
});
