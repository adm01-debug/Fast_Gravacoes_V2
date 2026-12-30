import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const manifesto = JSON.parse(
  fs.readFileSync(path.join(process.cwd(), 'public/manifest.json'), 'utf8'),
) as {
  start_url: string;
  display: string;
  orientation?: string;
  icons: Array<{ sizes: string }>;
};

/**
 * A.18b.56: o quiosque roda em tablet, muitas vezes em paisagem, e o manifest
 * fixava `orientation: portrait-primary` — o app instalado girava a tela de
 * volta. Deixar o aparelho decidir e o comportamento correto.
 */
describe('manifest PWA', () => {
  it('nao trava a orientacao da tela', () => {
    expect(manifesto.orientation).toBeUndefined();
  });

  it('abre na raiz e instala como app', () => {
    expect(manifesto.start_url).toBe('/');
    expect(manifesto.display).toBe('standalone');
  });

  it('tem icone grande para o launcher do tablet', () => {
    const lados = manifesto.icons.map((i) => Number(i.sizes.split('x')[0]));
    expect(Math.max(...lados)).toBeGreaterThanOrEqual(192);
  });
});