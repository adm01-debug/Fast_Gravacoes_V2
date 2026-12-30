// Testes do baseline de código morto — `node --test scripts/check-unused-baseline.test.mjs`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { contarOcorrencias, decidir } from './check-unused-baseline.mjs';

const REGRA = '@typescript-eslint/no-unused-vars';

function arquivo(filePath, mensagens) {
  return { filePath, messages: mensagens };
}

test('conta só mensagens da regra de variável sem uso', () => {
  const resultados = [
    arquivo('/repo/src/a.ts', [
      { ruleId: REGRA },
      { ruleId: 'prefer-const' },
      { ruleId: REGRA },
    ]),
    arquivo('/repo/src/b.tsx', [{ ruleId: REGRA }]),
    arquivo('/repo/src/c.ts', []),
  ];
  const { total, porArquivo } = contarOcorrencias(resultados);
  assert.equal(total, 3);
  assert.equal(Object.keys(porArquivo).length, 2);
});

test('mensagem sem ruleId (erro de parser) não entra na contagem', () => {
  const { total } = contarOcorrencias([arquivo('/repo/src/a.ts', [{ ruleId: null }])]);
  assert.equal(total, 0);
});

test('reprova aumento em relação ao baseline', () => {
  const r = decidir({ total: 281, baseline: 280, ci: false });
  assert.equal(r.ok, false);
  assert.match(r.motivo, /281/);
});

test('aceita redução fora do CI (o número cai quando alguém limpa)', () => {
  assert.equal(decidir({ total: 270, baseline: 280, ci: false }).ok, true);
});

test('no CI exige baseline igual à contagem (número não fica velho)', () => {
  assert.equal(decidir({ total: 270, baseline: 280, ci: true }).ok, false);
  assert.equal(decidir({ total: 280, baseline: 280, ci: true }).ok, true);
});

test('baseline ausente reprova com instrução de atualização', () => {
  const r = decidir({ total: 0, baseline: null, ci: false });
  assert.equal(r.ok, false);
  assert.match(r.motivo, /--update/);
});