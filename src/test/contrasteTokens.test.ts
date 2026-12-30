import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
// @ts-expect-error -- script JS puro, sem tipos declarados
import { MINIMO, PARES, pioresPares, tokensDoBloco } from '../../scripts/check-contrast.mjs';

/**
 * A.22.32 — contraste dos tokens de cor verificado de verdade.
 *
 * O script `scripts/check-contrast.mjs` mede os pares texto/fundo dos temas
 * claro e escuro; aqui ele roda dentro da suite, então qualquer token abaixo
 * de AA quebra o CI (sem depender de mudança em workflow).
 */
const css = readFileSync(path.resolve(__dirname, '../../src/index.css'), 'utf8');

describe('contraste dos tokens (A.22.32)', () => {
  it.each([
    ['claro', ':root'],
    ['escuro', '.dark'],
  ])('tema %s mantém todos os pares de texto acima de %s:1', (_tema, seletor) => {
    const tokens = tokensDoBloco(css, seletor);
    expect(Object.keys(tokens).length).toBeGreaterThan(10);
    const falhas = pioresPares(tokens).map(
      (f: { texto: string; fundo: string; razao: number }) =>
        `--${f.texto} sobre --${f.fundo} = ${f.razao.toFixed(2)}:1`,
    );
    expect(falhas).toEqual([]);
  });

  it('o minimo acordado e AA para texto normal', () => {
    expect(MINIMO).toBe(4.5);
    expect(PARES.length).toBeGreaterThanOrEqual(9);
  });
});
