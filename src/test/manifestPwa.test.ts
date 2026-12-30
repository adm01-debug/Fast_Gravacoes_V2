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
});

// A.10.10: o alerta de novo dispositivo tambem abria `/seguranca` (rota
// inexistente); o push precisa apontar para a tela real de seguranca.
describe('notificacao de novo dispositivo', () => {
  it('aponta para a rota real de seguranca', () => {
    const edge = fs.readFileSync(
      path.join(process.cwd(), 'supabase/functions/new-device-alert/index.ts'),
      'utf8'
    );
    const destinos = [...edge.matchAll(/url:\s*'([^']+)'/g)].map((m) => m[1]);
    expect(destinos.length).toBeGreaterThan(0);
    for (const destino of destinos) {
      expect(destino.startsWith('/seguranca')).toBe(false);
    }
    expect(destinos).toContain('/security');
  });
});
