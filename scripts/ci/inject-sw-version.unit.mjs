import assert from 'node:assert/strict';
import test from 'node:test';
import { injectBuildId, resolveBuildId } from './inject-sw-version.mjs';

const SW = "const BUILD_ID = '__BUILD_ID__';\nconst CACHE_NAME = `fast-grava-${BUILD_ID}`;\n";

test('troca o marcador pelo id do build', () => {
  const { content, injected } = injectBuildId(SW, 'abc123');
  assert.equal(injected, true);
  assert.ok(!content.includes('__BUILD_ID__'));
  assert.ok(content.includes("const BUILD_ID = 'abc123';"));
});

test('sem marcador, reporta que nao injetou e nao altera o conteudo', () => {
  const already = 'const CACHE_NAME = "x";';
  const { content, injected } = injectBuildId(already, 'abc123');
  assert.equal(injected, false);
  assert.equal(content, already);
});

test('prefere o commit; sem commit, cai num id unico', () => {
  assert.equal(resolveBuildId({ VERCEL_GIT_COMMIT_SHA: 'deadbeefcafe1234' }), 'deadbeefcafe');
  assert.equal(resolveBuildId({ GITHUB_SHA: '0123456789abcdef' }), '0123456789ab');
  assert.match(resolveBuildId({}), /^\d+$/);
});
