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

const comServidor = funcoes.filter(
  (nome) => !SEM_CORS_POR_DESENHO.has(nome) && /serve\(/.test(fonte(nome)),
);

describe('preflight CORS das edge functions (A.21.53)', () => {
  it('cobre as funcoes esperadas (guarda contra pasta renomeada)', () => {
    expect(comServidor.length).toBeGreaterThan(30);
  });

  it.each(comServidor)('%s responde OPTIONS por handleCorsPreflight', (nome) => {
    const s = fonte(nome);
    expect(s, `${nome} nao importa handleCorsPreflight`).toMatch(/handleCorsPreflight/);
    expect(s, `${nome} nao devolve a resposta do preflight`).toMatch(
      /const preflight = handleCorsPreflight\(req\);?[ \t]*\n\s*if \(preflight\) return preflight;?/,
    );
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
