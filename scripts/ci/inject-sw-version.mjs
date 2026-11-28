#!/usr/bin/env node
/**
 * Troca o marcador __BUILD_ID__ em `dist/sw.js` pelo identificador do build.
 *
 * Sem isso o nome do cache do service worker era constante
 * (`fast-grava-v2`), entao a limpeza do evento `activate` nunca apagava nada e
 * arquivos servidos com o mesmo nome (`/manifest.json`, icones,
 * `/offline.html`) podiam ficar desatualizados no dispositivo para sempre.
 *
 * Roda depois do `vite build` (ver o script `build` do package.json) porque o
 * `sw.js` e copiado de `public/` para `dist/` sem transformacao.
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const MARKER = '__BUILD_ID__';

export function resolveBuildId(env = process.env) {
  const sha = (env.VERCEL_GIT_COMMIT_SHA || env.GITHUB_SHA || '').trim();
  if (sha) return sha.slice(0, 12);
  return String(Date.now());
}

export function injectBuildId(swSource, buildId) {
  if (!swSource.includes(MARKER)) return { content: swSource, injected: false };
  return {
    content: swSource.split(MARKER).join(buildId),
    injected: true,
  };
}

function main() {
  const distSw = join(process.cwd(), 'dist', 'sw.js');
  if (!existsSync(distSw)) {
    console.error(`[sw-version] ${distSw} nao encontrado — rode depois do vite build.`);
    process.exit(1);
  }
  const original = readFileSync(distSw, 'utf8');
  const buildId = resolveBuildId();
  const { content, injected } = injectBuildId(original, buildId);
  if (!injected) {
    console.error(`[sw-version] marcador ${MARKER} ausente em dist/sw.js.`);
    process.exit(1);
  }
  writeFileSync(distSw, content, 'utf8');
  console.log(`[sw-version] dist/sw.js versionado com ${buildId}`);
}

if (import.meta.url === `file://${process.argv[1].replace(/\\/g, '/')}` || process.argv[1]?.endsWith('inject-sw-version.mjs')) {
  main();
}
