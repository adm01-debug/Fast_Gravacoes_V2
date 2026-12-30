/**
 * Etapa 138 (INF-01) - comportamento do `ignoreCommand` do Vercel.
 *
 * O risco de errar aqui e travar o deploy do site, entao as duas decisoes
 * (esperar ou nao, publicar ou nao) sao testadas em separado.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { decidir, interpretar } from './aguardar-backend.mjs';

test('preview de PR nunca espera o backend', () => {
  const r = decidir({ branch: 'claude/fix-coisa', sha: 'abc1234', temRepo: true, temToken: true });
  assert.equal(r.esperar, false);
  assert.match(r.motivo, /branch/);
});

test('producao na main espera o backend', () => {
  const r = decidir({ branch: 'main', sha: 'abc1234567', temRepo: true, temToken: true });
  assert.equal(r.esperar, true);
  assert.match(r.motivo, /main@abc1234/);
});

test('sem token ou sem repositorio nao espera (nao cega o site)', () => {
  assert.equal(decidir({ branch: 'main', sha: 'abc', temRepo: true, temToken: false }).esperar, false);
  assert.equal(decidir({ branch: 'main', sha: 'abc', temRepo: false, temToken: true }).esperar, false);
});

test('a espera pode ser desligada sem mexer no codigo', () => {
  const r = decidir({ branch: 'main', sha: 'abc', temRepo: true, temToken: true, habilitado: false });
  assert.equal(r.esperar, false);
});

test('execucao em andamento segura o build', () => {
  const r = interpretar({ status: 'in_progress', conclusion: null });
  assert.equal(r.liberar, false);
});

test('deploy.yml com sucesso libera o build', () => {
  const r = interpretar({ status: 'completed', conclusion: 'success' });
  assert.equal(r.liberar, true);
  assert.match(r.motivo, /sucesso/);
});

test('deploy.yml que falhou nao travca o site; falha vira aviso no repositorio', () => {
  const r = interpretar({ status: 'completed', conclusion: 'failure' });
  assert.equal(r.liberar, true);
  assert.match(r.motivo, /failure/);
});

test('sem execucao do deploy.yml espera (encadeado na CI, ela nasce depois)', () => {
  const r = interpretar(null);
  assert.equal(r.liberar, false);
  assert.match(r.motivo, /ainda nao comecou/);
});