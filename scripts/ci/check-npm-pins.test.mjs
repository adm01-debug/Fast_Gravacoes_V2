import { test } from 'node:test';
import assert from 'node:assert/strict';
import { conferir, extrairVersoesCravadas, versoesDoLock, versoesInstalaveis } from './check-npm-pins.mjs';

const lock = JSON.stringify({
  specifiers: {
    'npm:@supabase/supabase-js@^2.120.0': '2.120.0',
    'npm:@supabase/supabase-js@2.119.0': '2.119.0',
    'npm:zod@4.6.7': '4.6.7',
  },
  npm: {
    '@supabase/supabase-js@2.120.0': { integrity: 'sha512-x' },
    '@supabase/supabase-js@2.119.0': { integrity: 'sha512-old' },
    'zod@4.6.7': { integrity: 'sha512-y' },
  },
});
const pkg = JSON.stringify({ dependencies: { '@supabase/supabase-js': '^2.120.0', zod: '4.6.7' } });

test('extrai versao cravada e ignora range', () => {
  const achados = extrairVersoesCravadas(
    'import { a } from "npm:@supabase/supabase-js@2.119.0";\nimport { b } from "npm:zod@^4.6.7";',
  );
  assert.deepEqual(achados, [{ pacote: '@supabase/supabase-js', versao: '2.119.0' }]);
});

test('extrai pacote com escopo e versao pre-release', () => {
  const achados = extrairVersoesCravadas('"npm:@scope/pkg@1.2.3-beta.1"');
  assert.deepEqual(achados, [{ pacote: '@scope/pkg', versao: '1.2.3-beta.1' }]);
});

test('lock e secao npm sao lidos por versao, nao por specifier', () => {
  const noLock = versoesDoLock(JSON.parse(lock));
  assert.ok(noLock.has('@supabase/supabase-js@2.120.0'));
  assert.ok(noLock.has('@supabase/supabase-js@2.119.0'));
  assert.ok(!noLock.has('@supabase/supabase-js@9.9.9'));
  const instalaveis = versoesInstalaveis(JSON.parse(lock));
  assert.ok(instalaveis.has('zod@4.6.7'));
  assert.ok(instalaveis.has('@supabase/supabase-js@2.120.0'));
});

test('versao cravada fora da faixa do package.json vira problema (defeito da CI de 05/12)', () => {
  const problemas = conferir({
    lock,
    pkg,
    fontes: [{ caminho: 'supabase/functions/x/index.ts', texto: 'import "npm:@supabase/supabase-js@2.119.0";' }],
  });
  assert.equal(problemas.length, 1);
  assert.match(problemas[0], /2\.119\.0/);
  assert.match(problemas[0], /supabase\/functions\/x\/index\.ts/);
  assert.match(problemas[0], /package\.json declara "@supabase\/supabase-js": "\^2\.120\.0"/);
});

test('versao alinhada com o lockfile nao gera problema', () => {
  const problemas = conferir({
    lock,
    pkg,
    fontes: [{ caminho: 'supabase/functions/x/index.ts', texto: 'import "npm:@supabase/supabase-js@2.120.0";' }],
  });
  assert.deepEqual(problemas, []);
});

test('range nao e cobrado porque o lockfile decide', () => {
  const problemas = conferir({
    lock,
    pkg,
    fontes: [{ caminho: 'supabase/functions/x/index.ts', texto: 'import "npm:@supabase/supabase-js@^2.120.0";' }],
  });
  assert.deepEqual(problemas, []);
});

test('versao nos specifiers mas sem tarball na secao npm tambem falha', () => {
  const lockSemPacote = JSON.stringify({
    specifiers: { 'npm:zod@4.6.7': '4.6.7' },
    npm: {},
  });
  const problemas = conferir({
    lock: lockSemPacote,
    pkg,
    fontes: [{ caminho: 'supabase/functions/y/index.ts', texto: 'import "npm:zod@4.6.7";' }],
  });
  assert.equal(problemas.length, 1);
  assert.match(problemas[0], /secao "npm"/);
});