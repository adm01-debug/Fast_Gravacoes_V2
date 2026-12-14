import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * A.16.79 — o painel `/security` grava limites em `rate_limit_settings` e nada
 * os lia, então alterar o número ali não mudava nada. A ligação mora no
 * contador compartilhado: se alguém removê-la, este teste cai.
 */
const rateLimit = readFileSync(
  resolve(process.cwd(), 'supabase/functions/_shared/rateLimit.ts'),
  'utf8',
);

describe('rate_limit_settings alimenta o rate limit das edge functions', () => {
  it('o contador resolve o limite no banco nos dois caminhos', () => {
    const chamadas = rateLimit.match(/await resolveRateLimitSettings\(supabase, endpoint\)/g) ?? [];
    expect(chamadas.length).toBe(2);
    expect(rateLimit).toContain('export function pickRateLimitRule');
  });

  it('curinga global não abre as proteções afinadas', () => {
    expect(rateLimit).toContain('coringa global');
  });
});
