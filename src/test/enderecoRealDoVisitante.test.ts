import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * Tarefa 173 ? o endereco contado e o do visitante.
 *
 * Premissa MEDIDA em producao (23/12/2026, DP e Gifts), nao suposta:
 *   - `x-forwarded-for` chega como "IP real, ..., proxy interno": o ULTIMO item e
 *     um intermediario que muda a cada chamada. Usado como chave, o rate limit
 *     por IP nunca acumula e o bloqueio de IP deixa de reconhecer a pessoa.
 *   - `cf-connecting-ip` traz o IP real (a Cloudflare barra quem tenta forja-lo).
 *   - Um `x-forwarded-for` escrito pelo cliente NAO altera o primeiro item.
 *
 * O comportamento de `getClientIp` e provado em
 * supabase/functions/_shared/ipForjado.test.ts, que EXECUTA a funcao. Aqui fica
 * so o que o Deno nao alcanca: nenhuma funcao pode voltar a manter copia propria
 * da leitura de IP.
 */
function fonte(rel: string): string {
  return readFileSync(resolve(process.cwd(), rel), 'utf8');
}

describe('173 - uma unica leitura de IP para quem decide bloqueio', () => {
  const funcoesQueDecidemBloqueio = [
    'check-login-lockout',
    'validate-login-ip',
    'apply-signed-lot-status',
  ] as const;

  it.each(funcoesQueDecidemBloqueio)('%s usa o getClientIp compartilhado', (nome) => {
    const codigo = fonte(`supabase/functions/${nome}/index.ts`);
    expect(codigo).toContain('import { getClientIp } from "../_shared/publicRateGuard.ts";');
    expect(codigo).not.toContain('function getClientIp');
  });

  it('a guarda publica continua lendo o IP pelo getClientIp', () => {
    const guarda = fonte('supabase/functions/_shared/publicRateGuard.ts');
    expect(guarda).toContain('sanitizeIp(getClientIp(req))');
  });

  it('o csp-report tambem usa o getClientIp compartilhado', () => {
    const codigo = fonte('supabase/functions/csp-report/index.ts');
    expect(codigo).toContain('import { getClientIp } from "../_shared/publicRateGuard.ts";');
    expect(codigo).not.toContain('function getClientIp');
  });
});
