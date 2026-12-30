/**
 * Etapa 209 — o teste do túnel de banco passa a testar o código de verdade.
 *
 * `supabase/functions/external-db-bridge/index.test.ts` tinha 628 linhas e 95
 * casos, mas a linha 21 dizia o que ele realmente fazia: "Re-implement the
 * pure logic functions here to test them in isolation". Ele validava uma
 * **cópia** da lógica escrita dentro do próprio arquivo de teste, não o código
 * que roda — e, além disso, nunca rodava na CI, porque o job Deno só executa
 * `supabase/functions/_shared/*.test.ts` (`.github/workflows/ci.yml`).
 *
 * Resultado: o teste mais longo do repositório passava verde sem proteger
 * nada. Não pegou o SEG-04 (escalada de papel pelo túnel) nem pegaria uma
 * divergência entre a cópia e o original.
 *
 * Agora a lógica pura mora em `telemetry.ts`, importável fora do Deno, e estes
 * casos exercitam as funções REAIS — as mesmas que `index.ts` chama.
 */
import { describe, it, expect } from 'vitest';
import {
  buildTelemetryPayload,
  classifySeverity,
  validateColumns,
} from '../../supabase/functions/external-db-bridge/telemetry';

describe('classifySeverity — faixas de severidade da consulta', () => {
  it('erro vence a duração, em qualquer faixa', () => {
    expect(classifySeverity(0, true)).toBe('error');
    expect(classifySeverity(2999, true)).toBe('error');
    expect(classifySeverity(3000, true)).toBe('error');
    expect(classifySeverity(8000, true)).toBe('error');
    expect(classifySeverity(120_000, true)).toBe('error');
  });

  it.each([
    [0, 'normal'],
    [1, 'normal'],
    [2999, 'normal'],
    [3000, 'slow'],
    [3001, 'slow'],
    [7999, 'slow'],
    [8000, 'very_slow'],
    [8001, 'very_slow'],
    [120_000, 'very_slow'],
  ])('%ims sem erro = %s', (ms, esperado) => {
    expect(classifySeverity(ms as number, false)).toBe(esperado);
  });

  it('duração negativa não vira faixa alta', () => {
    expect(classifySeverity(-1, false)).toBe('normal');
    expect(classifySeverity(-50_000, false)).toBe('normal');
  });
});

describe('buildTelemetryPayload — registro gravado em query_telemetry', () => {
  it('arredonda a duração e nunca grava valor negativo', () => {
    expect(buildTelemetryPayload('select', 'jobs', null, 1500.4).duration_ms).toBe(1500);
    expect(buildTelemetryPayload('select', 'jobs', null, 1500.5).duration_ms).toBe(1501);
    expect(buildTelemetryPayload('select', 'jobs', null, -42).duration_ms).toBe(0);
  });

  it('campos opcionais ficam nulos, não ausentes nem zero', () => {
    const p = buildTelemetryPayload('select', 'jobs', null, 10);
    expect(p).toMatchObject({
      operation: 'select',
      table_name: 'jobs',
      rpc_name: null,
      record_count: null,
      query_limit: null,
      query_offset: null,
      count_mode: null,
      error_message: null,
      user_id: null,
      severity: 'normal',
    });
  });

  it('mensagem de erro marca o registro como error mesmo numa consulta rápida', () => {
    const p = buildTelemetryPayload('select', 'jobs', null, 5, { errorMessage: 'boom' });
    expect(p.severity).toBe('error');
    expect(p.error_message).toBe('boom');
  });

  it('record_count zero é preservado, não trocado por nulo', () => {
    expect(buildTelemetryPayload('select', 'jobs', null, 10, { recordCount: 0 }).record_count).toBe(0);
  });

  it('carrega rpc, limite, deslocamento, modo de contagem e usuário', () => {
    const p = buildTelemetryPayload('rpc', null, 'get_user_role', 9000, {
      recordCount: 3, queryLimit: 50, queryOffset: 100, countMode: 'exact', userId: 'u1',
    });
    expect(p).toMatchObject({
      operation: 'rpc', table_name: null, rpc_name: 'get_user_role',
      record_count: 3, query_limit: 50, query_offset: 100, count_mode: 'exact',
      user_id: 'u1', severity: 'very_slow',
    });
  });
});

describe('validateColumns — impede travessia por chave estrangeira', () => {
  it('aceita identificadores simples e o curinga', () => {
    expect(validateColumns('*')).toBe('*');
    expect(validateColumns(undefined)).toBe('*');
    expect(validateColumns('id')).toBe('id');
    expect(validateColumns('id,order_number,client')).toBe('id,order_number,client');
    expect(validateColumns('  id,client  ')).toBe('id,client');
  });

  it.each([
    ['*, user_roles(*)', 'expansão de relação — era o caminho de leitura de tabela fora da allowlist'],
    ['id, client', 'espaço depois da vírgula não é identificador válido'],
    ['id;drop table jobs', 'ponto e vírgula'],
    ['profiles(email)', 'select aninhado'],
    ['1id', 'identificador começando com dígito'],
    ['', 'vazio cai no curinga, não em coluna inventada'],
  ])('recusa %j (%s)', (entrada) => {
    const r = validateColumns(entrada);
    expect(r === null || r === '*').toBe(true);
  });

  it('recusa o que não é texto', () => {
    expect(validateColumns(42)).toBeNull();
    expect(validateColumns({ id: 1 })).toBeNull();
    expect(validateColumns(['id'])).toBeNull();
  });
});
