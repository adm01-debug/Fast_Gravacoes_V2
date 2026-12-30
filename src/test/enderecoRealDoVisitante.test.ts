import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * Tarefa 173 — o endereco contado e o do visitante, nao o que ele escreve.
 * O ingress anexa o IP real ao FIM do X-Forwarded-For; tudo antes foi enviado
 * pelo cliente. As copias locais de getClientIp liam o PRIMEIRO item, entao
 * bastava variar o cabecalho para cada requisicao cair num balde novo de rate
 * limit (e para o bloqueio de IP nunca casar com o IP real).
 *
 * Este teste fixa o comportamento esperado de `getClientIp` em
 * _shared/publicRateGuard.ts e garante que ninguem volta a ler o primeiro item
 * nem a manter uma copia propria nas funcoes que decidem bloqueio.
 */
function fonte(rel: string): string {
  return readFileSync(resolve(process.cwd(), rel), 'utf8');
}

function corpoDaFuncao(codigo: string): string {
  const inicio = codigo.indexOf('export function getClientIp');
  expect(inicio).toBeGreaterThan(-1);
  const fim = codigo.indexOf('\n}', inicio);
  return codigo.slice(inicio, fim);
}

describe('173 - endereco real de quem acessa', () => {
  const guarda = fonte('supabase/functions/_shared/publicRateGuard.ts');
  const corpo = corpoDaFuncao(guarda);

  it('le o ULTIMO item do X-Forwarded-For', () => {
    expect(corpo).toContain('pop()');
  });

  it('nao le o primeiro item do X-Forwarded-For', () => {
    expect(corpo).not.toContain('split(",")[0]');
    expect(corpo).not.toContain("split(',')[0]");
  });

  it('cai no x-real-ip quando nao ha X-Forwarded-For', () => {
    expect(corpo).toContain('x-real-ip');
  });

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
    expect(guarda).toContain('sanitizeIp(getClientIp(req))');
  });
});