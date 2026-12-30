// Testes do guarda do perimetro do GitHub. Roda com: node --test 'scripts/ci/*.unit.mjs'
// Nao faz rede: cobre o baseline (contrato com o script), a assinatura de causa (dedupe) e a
// trava de banco, esta com o guard executado de verdade e o `fetch` trocado por um simulador.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const RAIZ = path.resolve(import.meta.dirname, '..', '..');
const CAMINHO_BASELINE = path.join(RAIZ, 'scripts/ci/github-settings-baseline.json');
const CAMINHO_GUARD = path.join(RAIZ, 'scripts/ci/github-settings-guard.mjs');
const baseline = JSON.parse(fs.readFileSync(CAMINHO_BASELINE, 'utf8'));
const fonte = fs.readFileSync(CAMINHO_GUARD, 'utf8');

// O guard le o token do ambiente no topo do modulo; com GITHUB_TOKEN ausente ele so
// nao roda main() (que fica atras do guard de process.argv[1]). Importar e seguro.
const { assinaturaDe } = await import('./github-settings-guard.mjs');

test('baseline tem todas as secoes que o guard le', () => {
  for (const chave of [
    'medido_em', 'branch_protection_main', 'merge', 'actions', 'workflow_permissions',
    'security_and_analysis', 'rulesets', 'environments',
  ]) {
    assert.ok(chave in baseline, `baseline sem a secao ${chave}`);
  }
  assert.match(baseline.medido_em, /^\d{4}-\d{2}-\d{2}$/);
});

test('branch_protection_main declara os campos comparados pelo guard', () => {
  const bp = baseline.branch_protection_main;
  for (const campo of ['strict', 'enforce_admins', 'required_linear_history', 'allow_force_pushes']) {
    assert.equal(typeof bp[campo], 'boolean', `${campo} tem de ser booleano`);
  }
  assert.ok(Array.isArray(bp.required_status_checks));
  assert.ok(bp.required_status_checks.length > 0, 'main sem nenhum check obrigatorio e regressao, nao baseline');
  // strict=false desde 2026-12-25: com 113 PRs abertas, cada merge invalidava as
  // outras e obrigava a refazer a bateria inteira. O check obrigatorio continua
  // exigindo a bateria do proprio commit; so a exigencia de "branch atualizada"
  // saiu. O guard compara valor-a-valor, entao mudar aqui exige mudar tambem no GitHub. Revisar em 15/01/2027.
  if (bp.strict !== baseline.branch_protection_main.strict) {
    assert.fail('strict do baseline nao bate com o esperado');
  }
});

test('merge e workflow_permissions nao tem valor nulo (nulo viraria divergencia eterna)', () => {
  for (const [campo, valor] of Object.entries(baseline.merge)) {
    if (campo.startsWith('_')) continue;
    assert.notEqual(valor, null, `merge.${campo} nulo`);
  }
  for (const [campo, valor] of Object.entries(baseline.workflow_permissions)) {
    if (campo.startsWith('_')) continue;
    assert.notEqual(valor, null, `workflow_permissions.${campo} nulo`);
  }
  assert.equal(baseline.merge.allow_auto_merge, true, 'auto-merge e o que faz os PRs de automacao fecharem sozinhos');
  assert.equal(baseline.merge.delete_branch_on_merge, true);
});

test('campos de comentario (_*) ficam fora da comparacao do guard', () => {
  // O guard pula chaves que comecam com "_" em workflow_permissions e security_and_analysis.
  assert.match(fonte, /campo\.startsWith\('_'\)/, 'o guard tem de pular as chaves de comentario');
  assert.match(fonte, /chave\.startsWith\('_'\)/);
  // E as secoes que de fato usam comentario sao justamente essas.
  assert.ok('_comentario' in baseline.workflow_permissions);
  assert.ok('_comentario' in baseline.security_and_analysis);
});

test('selected-actions so e conferido quando allowed_actions === selected', () => {
  assert.match(fonte, /allowed_actions \?\? null\) !== 'selected'\) return \[\]/,
    'com allowed_actions=all o endpoint nao existe e contaria ponto cego falso');
  if (baseline.actions.allowed_actions !== 'selected') {
    assert.deepEqual(baseline.selected_actions_patterns, [],
      'sem lista restrita, a lista de padroes do baseline tem de estar vazia');
  }
});

test('o guard aponta para este repo e para um runbook que existe', () => {
  assert.match(fonte, /adm01-debug\/Fast_Gravacoes_V2/);
  assert.ok(!fonte.includes('Zapp_Web_V2'), 'sobrou referencia ao repo de origem');
  const runbook = fonte.match(/const RUNBOOK_SEGREDOS = '([^']+)'/)?.[1];
  assert.ok(runbook, 'RUNBOOK_SEGREDOS nao encontrado');
  assert.ok(fs.existsSync(path.join(RAIZ, runbook)), `${runbook} nao existe no repo`);
});

test('environments do baseline nao repetem e cobrem os gerenciados pela Vercel por prefixo', () => {
  const envs = baseline.environments;
  assert.equal(new Set(envs).size, envs.length, 'environment repetido no baseline');
  assert.ok(Array.isArray(baseline.environments_vercel_managed?.prefixos));
});

test('assinaturaDe e estavel e independente da ordem', () => {
  const a = [{ campo: 'merge.allow_auto_merge', encontrado: false }, { campo: 'actions.enabled', encontrado: false }];
  const b = [...a].reverse();
  assert.equal(assinaturaDe(a, []), assinaturaDe(b, []));
  assert.equal(assinaturaDe(a, []).length, 16);
});

test('assinaturaDe muda com o valor encontrado, com a causa e com o conjunto de campos cegos', () => {
  const base = [{ campo: 'merge.allow_auto_merge', encontrado: false }];
  assert.notEqual(
    assinaturaDe(base, []),
    assinaturaDe([{ campo: 'merge.allow_auto_merge', encontrado: 'outro' }], []),
    'valor diferente = causa diferente',
  );
  assert.notEqual(assinaturaDe(base, []), assinaturaDe([{ campo: 'actions.enabled', encontrado: false }], []));
  // Dois pontos cegos diferentes nao podem colidir: senao a mudanca de ponto cego ficaria
  // 7 dias suprimida pelo dedupe.
  assert.notEqual(
    assinaturaDe([], [{ nome: 'merge/repo (parcial)', campos: ['allow_auto_merge'] }]),
    assinaturaDe([], [{ nome: 'merge/repo (parcial)', campos: ['allow_squash_merge'] }]),
  );
  assert.notEqual(assinaturaDe(base, []), assinaturaDe(base, [{ nome: 'branch protection', campos: ['403'] }]));
});

test('assinaturaDe distingue valores que String() colapsaria (achado por auditoria adversarial)', () => {
  const de = (encontrado) => [{ campo: 'actions.enabled', encontrado }];
  // String(0) === String('0') === '0'; String(null) === String('null') === 'null';
  // String(undefined) === String('undefined') === 'undefined'. Com String() no lugar de
  // JSON.stringify(), um campo cujo `encontrado` mudasse de tipo entre duas execucoes (ex.: a
  // API passar a devolver '0' em vez de 0) nao mudaria a assinatura, e o dedupe suprimiria o
  // comentario da divergencia nova por engano.
  assert.notEqual(assinaturaDe(de(0), []), assinaturaDe(de('0'), []));
  assert.notEqual(assinaturaDe(de(null), []), assinaturaDe(de('null'), []));
  assert.notEqual(assinaturaDe(de(undefined), []), assinaturaDe(de('undefined'), []));
  // false nao e' um caso de colisao (String(false) !== String(0)), mas confirma que o fix nao
  // criou uma colisao nova entre booleano e os textos correspondentes.
  assert.notEqual(assinaturaDe(de(false), []), assinaturaDe(de('false'), []));
});

test('assinaturaDe nao depende de prosa de erro, run id nem timestamp', () => {
  const cego = (motivo) => [{ nome: 'branch protection', motivo, campos: ['403'] }];
  assert.equal(assinaturaDe([], cego('403 em /x: texto A')), assinaturaDe([], cego('403 em /x: texto B')));
});

/** A trava de banco como a API devolve no detalhe da regra, conforme o baseline. */
function travaOk(extra = {}) {
  const [exigida] = baseline.rulesets;
  return {
    id: 7,
    name: exigida.nome,
    target: 'branch',
    enforcement: 'active',
    bypass_actors: [],
    conditions: { ref_name: { include: exigida.ramos, exclude: [] } },
    rules: [
      {
        type: 'required_status_checks',
        parameters: { required_status_checks: exigida.verificacoes.map((context) => ({ context })) },
      },
    ],
    ...extra,
  };
}

/** Roda o guard com as regras dadas; todo o resto responde 403 (ponto cego), sem rede. */
function rodarComRegras(regras = [travaOk()]) {
  const simulador = `globalThis.fetch = async (url, opts = {}) => {
    const p = new URL(String(url)).pathname;
    const send = (corpo, status = 200) => new Response(JSON.stringify(corpo), { status, headers: { 'content-type': 'application/json' } });
    if ((opts.method ?? 'GET') !== 'GET') { console.log('ESCRITA ' + opts.method + ' ' + p); return send({ number: 1 }, 201); }
    if (p.endsWith('/rulesets')) return send(${JSON.stringify(regras)});
    if (p.includes('/rulesets/')) return send(${JSON.stringify(regras)}.find((r) => p.endsWith('/' + r.id)));
    if (p.includes('/issues')) return send([]);
    return send({ message: 'Resource not accessible by integration' }, 403);
  };`;
  const res = spawnSync(process.execPath, ['--import', `data:text/javascript,${encodeURIComponent(simulador)}`, CAMINHO_GUARD], {
    encoding: 'utf8',
    env: { PATH: process.env.PATH, GITHUB_TOKEN: 'x', GITHUB_REPOSITORY: 'o/r', GITHUB_RUN_ID: '1' },
  });
  return { code: res.status, out: `${res.stdout}${res.stderr}` };
}

test('trava de banco: conferida quando existe, ligada, no ramo e com a verificacao', () => {
  const r = rodarComRegras();
  assert.match(r.out, /rulesets: OK/, r.out);
});

test('trava de banco: acusa cada jeito de afrouxar a regra, e so escreve em issue', () => {
  const APP = [{ type: 'required_status_checks', parameters: { required_status_checks: [{ context: 'Liberacao de banco', integration_id: 15368 }] } }];
  const casos = {
    'desligada': { enforcement: 'disabled' },
    'outro ramo': { conditions: { ref_name: { include: ['refs/heads/x'] } } },
    'exclui a main': { conditions: { ref_name: { include: ['~DEFAULT_BRANCH'], exclude: ['refs/heads/main'] } } },
    'vale para etiqueta, nao para ramo': { target: 'tag' },
    'alguem pode pular': { bypass_actors: [{ actor_type: 'RepositoryRole', actor_id: 5 }] },
    'sem a verificacao': { rules: [] },
    'verificacao presa a um app': { rules: APP },
  };
  const acusa = (nome, regras) => {
    const r = rodarComRegras(regras);
    assert.equal(r.code, 1, `${nome}\n${r.out}`);
    assert.ok(r.out.includes(`divergencia: rulesets.${travaOk().name} `), `${nome}\n${r.out}`);
    const escritas = r.out.split('\n').filter((l) => l.startsWith('ESCRITA '));
    assert.ok(escritas.length > 0 && escritas.every((l) => /\/(issues|labels)(\/|$)/.test(l)), escritas.join(' ; '));
  };
  for (const [nome, extra] of Object.entries(casos)) acusa(nome, [travaOk(extra)]);
  acusa('apagada', []);
  acusa('duas regras com o mesmo nome', [travaOk(), travaOk({ id: 8, enforcement: 'disabled' })]);
});

test('trava de banco: sem ver quem pode pular, avisa ponto cego', () => {
  const { bypass_actors: _, ...semCampo } = travaOk();
  const r = rodarComRegras([semCampo]);
  assert.match(r.out, /rulesets: PARCIALMENTE VERIFICAVEL/);
  assert.doesNotMatch(r.out, /divergencia:/);
});

test('o guard nao tem como escrever em configuracao do repositorio', () => {
  const alvos = [...fonte.matchAll(/gh\('(?:PATCH|PUT|DELETE|POST)', `([^`]+)`/g)].map((m) => m[1]);
  assert.ok(alvos.length > 0);
  assert.deepEqual(alvos.filter((a) => !/\/(issues|labels)(\/|$)/.test(a)), []);
});
