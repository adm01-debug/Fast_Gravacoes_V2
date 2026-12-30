import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// A.21.53: cada funcao respondia ao preflight CORS do seu jeito (`'ok'`,
// `null`, sem `status`) e 15 nem respondiam -- o navegador bloqueava a
// chamada antes de ela existir. Agora todas passam por
// `handleCorsPreflight` de `_shared/cors.ts`, que devolve 204 com os
// cabecalhos da origem.
const RAIZ = join(process.cwd(), 'supabase', 'functions');

/** Funcao de webhook do Auth do Supabase: chamada servidor-a-servidor, sem CORS. */
const SEM_CORS_POR_DESENHO = new Set(['auth-hooks-password-verification']);

const funcoes = readdirSync(RAIZ, { withFileTypes: true })
  .filter((d) => d.isDirectory() && !d.name.startsWith('_'))
  .map((d) => d.name)
  .filter((nome) => existsSync(join(RAIZ, nome, 'index.ts')));

const fonte = (nome: string) => readFileSync(join(RAIZ, nome, 'index.ts'), 'utf8');

/** Disparada por cron/segredo do servidor: nao vem do navegador, nao tem preflight. */
const SEM_PREFLIGHT_POR_DESENHO = new Set([
  'backup-scheduler',
  'metrics-collector',
  // Barramento do kit promo-tarefas: cron (x-cron-secret) e webhook assinado entre sistemas.
  'eventos-despachante',
  'eventos-inbox',
]);

const comServidor = funcoes.filter(
  (nome) => !SEM_CORS_POR_DESENHO.has(nome) && /serve\(/.test(fonte(nome)),
);
const comPreflight = comServidor.filter((nome) => !SEM_PREFLIGHT_POR_DESENHO.has(nome));

describe('preflight CORS das edge functions (A.21.53)', () => {
  it('cobre as funcoes esperadas (guarda contra pasta renomeada)', () => {
    expect(comPreflight.length).toBeGreaterThan(30);
  });

  it.each(comPreflight)('%s responde OPTIONS por handleCorsPreflight', (nome) => {
    const s = fonte(nome);
    expect(s, `${nome} nao importa handleCorsPreflight`).toMatch(/handleCorsPreflight/);
    const padrao = /const preflight = handleCorsPreflight\(req\);?[ \t]*\n\s*if \(preflight\) return preflight;?/;
    const emLinha = /if \(req\.method === ["']OPTIONS["']\)\s*\{?\s*\n?\s*return handleCorsPreflight\(req\)/;
    expect(
      padrao.test(s) || emLinha.test(s),
      `${nome} nao devolve a resposta do preflight`,
    ).toBe(true);
    // Chamada servidor a servidor (cron/secret) nao sofre preflight CORS; so
    // nao pode sobrar a resposta antiga montada na mao.
    expect(s, `${nome} ainda monta a resposta OPTIONS na mao`).not.toMatch(
      /req\.method === ['"]OPTIONS['"]\s*\)?\s*\{?\s*\n?\s*return new Response/,
    );
  });

  it('o auxiliar compartilhado devolve 204 (nao 200 com corpo)', () => {
    const s = readFileSync(join(RAIZ, '_shared', 'cors.ts'), 'utf8');
    expect(s).toMatch(/export function handleCorsPreflight\(req: Request\): Response \| null \{[\s\S]*?status: 204/);
  });
});
