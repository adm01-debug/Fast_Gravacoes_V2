/**
 * Etapa 140 (INF-03) - classificacao do estado do backend depois do deploy.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { classificar } from './verificar-backend.mjs';

test('deploy completo: banco e funcoes sao a mesma versao', () => {
  const r = classificar({ httpStatus: 200, body: { status: 'healthy', checks: { 'database:read': { status: 'pass' } } } });
  assert.equal(r.estado, 'ok');
  assert.equal(r.ok, true);
});

test('funcoes na versao anterior: esquema novo, health-check degradado', () => {
  const r = classificar({
    httpStatus: 200,
    body: { status: 'degraded', checks: { 'database:read': { status: 'pass' }, 'queue:tpm_notifications': { status: 'warn', output: 'backlog' } } },
  });
  assert.equal(r.estado, 'parcial');
  assert.equal(r.ok, false);
  assert.match(r.motivo, /versao anterior/);
  assert.deepEqual(r.detalhes, ['queue:tpm_notifications=warn (backlog)']);
});

test('banco fora do ar e distinguido de funcao fora do ar', () => {
  const r = classificar({ httpStatus: 200, body: { status: 'unhealthy', checks: { 'database:read': { status: 'fail' } } } });
  assert.equal(r.estado, 'banco');
});

test('funcao health-check nao respondeu', () => {
  assert.equal(classificar({ httpStatus: 0 }).estado, 'sem-resposta');
  assert.equal(classificar({ httpStatus: 502 }).estado, 'sem-resposta');
  assert.equal(classificar({}).estado, 'sem-resposta');
});