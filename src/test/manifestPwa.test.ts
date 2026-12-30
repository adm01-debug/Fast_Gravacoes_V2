import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const manifesto = JSON.parse(
  fs.readFileSync(path.join(process.cwd(), 'public/manifest.json'), 'utf8')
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
/**
 * A.10.61: o clique na notificacao de seguranca caia em `/seguranca`, rota que
 * nao existe (a tela e `/security`) — o usuario via o 404 do app. O default do
 * service worker precisa apontar para uma rota declarada.
 */
describe('service worker', () => {
  it('abre uma rota existente ao clicar na notificacao', () => {
    const sw = fs.readFileSync(
      path.join(process.cwd(), 'public/sw.js'),
      'utf8'
    );
    const destino = /event\.notification\.data\?\.url \|\| '([^']+)'/.exec(
      sw
    )?.[1];
    expect(destino).toBeDefined();

    const rotas = fs.readFileSync(
      path.join(process.cwd(), 'src/routes/AppRoutes.tsx'),
      'utf8'
    );
    expect(rotas).toContain(`path="${destino}"`);
  });

  it('o push de novo dispositivo aponta para uma rota existente', () => {
    // A.10.61: o payload da edge function ainda mandava '/seguranca'; o
    // service worker abria essa URL e o usuario via o 404 do app.
    const fn = fs.readFileSync(
      path.join(process.cwd(), 'supabase/functions/new-device-alert/index.ts'),
      'utf8'
    );
    const destino = /data: \{[^}]*url: '([^']+)'/.exec(fn)?.[1];
    expect(destino).toBeDefined();
    expect(destino).not.toBe('/seguranca');

    const rotas = fs.readFileSync(
      path.join(process.cwd(), 'src/routes/AppRoutes.tsx'),
      'utf8'
    );
    expect(rotas).toContain(`path="${destino}"`);
  });
});

describe('service worker — sem log de depuracao no console do usuario', () => {
  /**
   * A.19.34: `console.log` no service worker aparece no console do
   * aparelho do operador, misturado com erro de app e de extensao. Log de
   * depuracao nao fica ligado em producao; o que importa e o evento, nao a
   * frase.
   */
  it('public/sw.js nao escreve no console', () => {
    const sw = fs.readFileSync(path.join(process.cwd(), 'public/sw.js'), 'utf8');
    expect(sw).not.toMatch(/console\.(log|debug|info)\(/);
  });
});
