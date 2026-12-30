import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * A.21.44: o fetch para `security-alert` dentro do bloqueio geográfico não
 * tinha timeout nem tratamento de erro; uma função lenta prendia a resposta
 * de login e um timeout virava 500 em vez do bloqueio geográfico.
 */
const raiz = resolve(__dirname, '../..');
const funcao = readFileSync(
  resolve(raiz, 'supabase/functions/check-login-lockout/index.ts'),
  'utf8'
);

describe('check-login-lockout — timeout no security-alert (A.21.44)', () => {
  it('envia signal com timeout no fetch para security-alert', () => {
    const trecho = funcao.slice(
      funcao.indexOf('/functions/v1/security-alert'),
      funcao.indexOf('/functions/v1/security-alert') + 900
    );
    expect(trecho).toContain('signal: AbortSignal.timeout(');
  });

  it('falha do security-alert é registrada sem derrubar o bloqueio geográfico', () => {
    expect(funcao).toContain('catch (erroAlerta)');
    expect(funcao).toContain('security-alert nao respondeu a tempo');
  });
});