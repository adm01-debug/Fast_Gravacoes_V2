// Testes do audit gate — `node --test scripts/audit-gate.test.mjs`.
// O gate roda `npm audit --json`; aqui um `npm` falso no PATH devolve o JSON do cenário.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, chmodSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const GATE = join(dirname(fileURLToPath(import.meta.url)), 'audit-gate.mjs');
// PICO = advisory isento de picomatch; ZOD = advisory que deixou de ser isento
// (corrigido no zod 4) e por isso serve de contraexemplo.
const PICO = 'https://github.com/advisories/GHSA-fc5q-39xc-vjpf';
const ZOD = 'https://github.com/advisories/GHSA-mrhx-c7xc-m3w5';
const BRACES = 'https://github.com/advisories/GHSA-vfj7-8cjw-p6xm';

function runGate(stdout, { exit = 1 } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'audit-gate-'));
  try {
    writeFileSync(join(dir, 'out.json'), stdout);
    const fake = join(dir, 'npm');
    writeFileSync(fake, `#!/bin/sh\ncat "${join(dir, 'out.json')}"\nexit ${exit}\n`);
    chmodSync(fake, 0o755);
    const res = spawnSync(process.execPath, [GATE], {
      encoding: 'utf8',
      env: { ...process.env, PATH: `${dir}:${process.env.PATH}` },
    });
    return { code: res.status, out: `${res.stdout}${res.stderr}` };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const audit = (vulnerabilities) => JSON.stringify({ vulnerabilities, metadata: { vulnerabilities: {} } });
const vuln = (severity, via) => ({ severity, via });
const adv = (url, source = 1) => ({ source, url, title: 't', severity: 'high' });

test('advisory isento passa', () => {
  const r = runGate(audit({ picomatch: vuln('high', [adv(PICO, 1243066)]) }));
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /↷ picomatch/);
});

test('source renumerado pelo npm com a mesma GHSA continua isento', () => {
  const r = runGate(audit({ picomatch: vuln('high', [adv(PICO, 9999999)]) }));
  assert.equal(r.code, 0, r.out);
});

test('GHSA em caixa diferente na URL continua isenta', () => {
  const r = runGate(audit({ picomatch: vuln('high', [adv(PICO.toUpperCase().replace('HTTPS://GITHUB.COM/ADVISORIES/', 'https://github.com/advisories/'))]) }));
  assert.equal(r.code, 0, r.out);
});

test('GHSA nova em pacote isento reprova', () => {
  const r = runGate(audit({ picomatch: vuln('high', [adv(PICO), adv('https://github.com/advisories/GHSA-aaaa-bbbb-cccc')]) }));
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /✗ picomatch \[high\]/);
});

test('zod vulnerável não é mais isento (corrigido no zod 4)', () => {
  const r = runGate(audit({ zod: vuln('high', [adv(ZOD, 1243066)]) }));
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /✗ zod \[high\]/);
});

test('mesmo source antigo com outra GHSA reprova (source não é mais a chave)', () => {
  const r = runGate(audit({ picomatch: vuln('high', [adv('https://github.com/advisories/GHSA-aaaa-bbbb-cccc', 1243066)]) }));
  assert.equal(r.code, 1, r.out);
});

test('via sem URL ou com URL que não é GHSA reprova (falha fechada)', () => {
  for (const via of [{ source: 1243066 }, { source: 1, url: '' }, { source: 1, url: 'https://example.com/picomatch' }, null]) {
    const r = runGate(audit({ picomatch: vuln('high', [via]) }));
    assert.equal(r.code, 1, JSON.stringify(via) + r.out);
  }
});

test('GHSA de outro pacote não isenta este', () => {
  const r = runGate(audit({ picomatch: vuln('high', [adv(BRACES)]) }));
  assert.equal(r.code, 1, r.out);
});

test('cadeia transitiva: via string só passa se o pacote citado também é isento', () => {
  const ok = runGate(audit({ braces: vuln('high', [adv(BRACES)]), micromatch: vuln('high', ['braces']) }));
  assert.equal(ok.code, 0, ok.out);
  const bad = runGate(audit({ micromatch: vuln('high', ['pacote-desconhecido']) }));
  assert.equal(bad.code, 1, bad.out);
});

test('pacote fora da allowlist reprova em high e critical; moderate só informa', () => {
  assert.equal(runGate(audit({ lodash: vuln('high', [adv(ZOD)]) })).code, 1);
  assert.equal(runGate(audit({ lodash: vuln('critical', [adv(ZOD)]) })).code, 1);
  const r = runGate(audit({ lodash: vuln('moderate', [adv(ZOD)]) }));
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /• lodash \(moderate\)/);
});

test('via vazio ou ausente em pacote isento reprova', () => {
  assert.equal(runGate(audit({ picomatch: vuln('high', []) })).code, 1);
  assert.equal(runGate(audit({ picomatch: { severity: 'high' } })).code, 1);
});

test('auditoria que não rodou não é "zero vulnerabilidades"', () => {
  assert.equal(runGate('').code, 1);
  assert.equal(runGate('{ nao é json').code, 1);
  assert.equal(runGate(JSON.stringify({ error: { code: 'ENOAUDIT' } })).code, 1);
  assert.equal(runGate(JSON.stringify({ metadata: {} })).code, 1);
});

test('sem vulnerabilidades passa e lista exceções sem uso', () => {
  const r = runGate(audit({}), { exit: 0 });
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /exceção\(ões\) sem uso neste run .*picomatch/);
});

// Exceção sem dono/prazo ou vencida é dívida escondida: o gate falha antes do
// npm audit rodar, senão a exceção vira permanente sem ninguém revisitar.
function runGateComTexto(fonte, { exit = 1 } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'audit-gate-src-'));
  try {
    const fonteMod = join(dir, 'gate.mjs');
    writeFileSync(fonteMod, fonte);
    writeFileSync(join(dir, 'out.json'), audit({}));
    const fake = join(dir, 'npm');
    writeFileSync(fake, `#!/bin/sh\ncat "${join(dir, 'out.json')}"\nexit ${exit}\n`);
    chmodSync(fake, 0o755);
    const res = spawnSync(process.execPath, [fonteMod], {
      encoding: 'utf8',
      env: { ...process.env, PATH: `${dir}:${process.env.PATH}` },
    });
    return { code: res.status, out: `${res.stdout}${res.stderr}` };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('exceção sem owner/reviewBy reprova o gate', () => {
  const fonte = readFileSync(GATE, 'utf8').replace(/reviewBy: '[^']*'/g, 'reviewBy: null');
  const r = runGateComTexto(fonte);
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /sem `owner`\/`reviewBy`/);
});

test('exceção vencida reprova e nomeia o pacote e o dono', () => {
  const fonte = readFileSync(GATE, 'utf8').replace(/reviewBy: '20\d\d-/, "reviewBy: '2000-");
  const r = runGateComTexto(fonte);
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /passaram do prazo de revisão/);
  assert.match(r.out, /dono claude/);
});

test('o arquivo real tem todas as exceções com prazo futuro', () => {
  const hoje = new Date().toISOString().slice(0, 10);
  for (const m of readFileSync(GATE, 'utf8').matchAll(/reviewBy: '([^']+)'/g)) {
    assert.ok(m[1] > hoje, `reviewBy ${m[1]} precisa ser futura`);
  }
  assert.doesNotMatch(readFileSync(GATE, 'utf8'), /reviewBy: null/);
});
