/**
 * Simula o passo "Estado real do backend" do deploy.yml com as respostas
 * possiveis do health-check, inclusive a falha forcada (nome de funcao
 * invalido fazendo a publicacao das funcoes quebrar).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const script = path.join(path.dirname(fileURLToPath(import.meta.url)), 'verificar-backend.mjs');

// `spawn` assincrono: com spawnSync o servidor de teste, que roda no mesmo
// processo, nao atende o pedido do filho e o passo morre no timeout.
function rodar(env) {
  return new Promise((resolve) => {
    const filho = spawn(process.execPath, [script], { env: { ...process.env, ...env } });
    let saida = '';
    filho.stdout.on('data', (d) => (saida += d));
    filho.stderr.on('data', (d) => (saida += d));
    const relogio = setTimeout(() => filho.kill(), 20_000);
    filho.on('close', (codigo) => {
      clearTimeout(relogio);
      resolve({ codigo, saida });
    });
  });
}

async function comServidor(body, fn) {
  const srv = createServer((req, res) => {
    if (!req.url.startsWith('/functions/v1/health-check')) {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, { 'Content-Type': 'application/health+json' });
    res.end(JSON.stringify(body));
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  try {
    return await fn(`http://127.0.0.1:${srv.address().port}`);
  } finally {
    await new Promise((r) => srv.close(r));
  }
}

test('deploy normal: linha estado=ok, sem erro anotado', async () => {
  const r = await comServidor({ status: 'healthy', checks: { 'database:read': { status: 'pass' } } }, (url) =>
    rodar({ SUPABASE_URL: url, SUPABASE_ANON_KEY: 'x' }),
  );
  assert.equal(r.codigo, 0);
  assert.match(r.saida, /estado=ok/);
  assert.doesNotMatch(r.saida, /::error/);
});

test('falha forcada: funcoes na versao anterior vira erro nomeado e nao derruba o deploy', async () => {
  const r = await comServidor(
    { status: 'degraded', checks: { 'database:read': { status: 'pass' }, 'config:secrets': { status: 'warn' } } },
    (url) => rodar({ SUPABASE_URL: url, SUPABASE_ANON_KEY: 'x' }),
  );
  assert.equal(r.codigo, 0);
  assert.match(r.saida, /estado=parcial/);
  assert.match(r.saida, /::error title=Backend em estado parcial::.*versao anterior/);
  assert.match(r.saida, /config:secrets=warn/);
});

test('health-check fora do ar nao vira sucesso silencioso', async () => {
  const r = await rodar({ SUPABASE_URL: 'http://127.0.0.1:1', SUPABASE_ANON_KEY: 'x' });
  assert.equal(r.codigo, 0);
  assert.match(r.saida, /estado=sem-resposta/);
  assert.match(r.saida, /::error title=Backend em estado sem-resposta/);
});