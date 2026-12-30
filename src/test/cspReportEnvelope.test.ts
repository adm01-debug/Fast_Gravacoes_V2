/**
 * A.16.63 — csp-report responde erro no envelope canonico do repo.
 *
 * O audit cobrava a regra `csp-report-envelope-canonico`
 * (scripts/audit/regras.json): a function tinha de usar `jsonError(` e nao
 * podia mais responder `JSON.stringify({ error: ... })`. Antes, os 400/405/413/
 * 500 saiam como `{"error":"Invalid JSON"}` — sem codigo para o cliente tratar
 * e sem requestId para cruzar com o log da function.
 *
 * Por que teste de texto e nao do handler: `csp-report/index.ts` chama
 * `Deno.serve` no topo do modulo, entao importar aqui subiria um servidor, e
 * `_shared/auth.ts` resolve `npm:@supabase/supabase-js` por import dinamico,
 * que o vitest nao tem alias para (so `npm:zod`). O envelope em si — ok:false,
 * error{code,message}, meta.requestId — ja tem teste de comportamento no job
 * Deno da CI: `supabase/functions/_shared/auth.test.ts:39`
 * ("jsonError: envelope {ok:false,error{code,message},meta}"). O que falta, e
 * o que este arquivo trava, e a function nao voltar a responder erro por fora
 * do helper.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import path from 'path';

const raiz = path.resolve(__dirname, '../..');
const FONTE = readFileSync(path.join(raiz, 'supabase/functions/csp-report/index.ts'), 'utf8');

describe('csp-report/index.ts — nenhuma resposta de erro fora do envelope', () => {
  it('importa e usa o helper jsonError de _shared/auth.ts', () => {
    expect(FONTE).toContain('from "../_shared/auth.ts"');
    expect(FONTE).toContain('jsonError(');
  });

  it('nao sobrou nenhum JSON.stringify({ error: ... }) na function', () => {
    expect(FONTE).not.toMatch(/JSON\.stringify\(\{\s*error:/);
  });

  it('nenhuma resposta de erro e montada a mao (new Response com status >= 400)', () => {
    const respostasCruas = [...FONTE.matchAll(/new Response\([\s\S]{0,400}?status:\s*(\d{3})/g)]
      .map((m) => Number(m[1]))
      .filter((s) => s >= 400);
    expect(respostasCruas).toEqual([]);
  });

  it('cada erro tem codigo proprio, e os 5 status continuam cobertos', () => {
    for (const [codigo, status] of [
      ['METHOD_NOT_ALLOWED', 405],
      ['PAYLOAD_TOO_LARGE', 413],
      ['INVALID_JSON', 400],
      ['INVALID_CSP_REPORT', 400],
      ['STORE_FAILED', 500],
    ] as Array<[string, number]>) {
      expect(FONTE, `falta jsonError("${codigo}")`).toContain(`jsonError("${codigo}"`);
      expect(FONTE, `falta status ${status}`).toContain(`status: ${status}`);
    }
  });

  it('todo jsonError leva o requestId, senao o envelope sai sem meta util', () => {
    const chamadas = [...FONTE.matchAll(/jsonError\([\s\S]*?\);/g)].map((m) => m[0]);
    expect(chamadas.length).toBe(5);
    for (const chamada of chamadas) {
      expect(chamada, `jsonError sem requestId: ${chamada.slice(0, 60)}`).toMatch(/requestId/);
    }
  });

  it('o descarte do relatorio segue sem corpo (204), como a regra manda', () => {
    expect(FONTE).toContain('new Response(null, { status: 204, headers: corsHeaders })');
  });

  it('a mensagem crua do banco nao vai para a resposta deste endpoint publico', () => {
    // O detalhe do erro do insert fica no console.error, nao no corpo.
    expect(FONTE).toContain('console.error("[csp-report] insert failed", requestId, error.message)');
    expect(FONTE).not.toMatch(/jsonError\([^)]*error\.message/);
  });
});
