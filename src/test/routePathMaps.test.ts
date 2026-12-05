import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'fs';
import path from 'path';

// Mapas com chave de rota ('/alerts': ...) espalhados pelo src so valem se a
// chave existir no registro de rotas. Ja falhou uma vez: ROUTE_PERMISSIONS em
// useRBAC.tsx tinha sete chaves inexistentes ('/jobs', '/reports',
// '/maintenance', '/quality', '/technical-sheets', '/shifts', '/bitrix'), de
// uma autorizacao por rota abandonada. Este teste automatiza a regra para os
// mapas que de fato governam titulo de pagina e prefetch.
const root = path.resolve(__dirname, '../..');
const srcDir = path.join(root, 'src');
const routesFile = path.join(srcDir, 'routes/AppRoutes.tsx');

function registeredRoutes(): Set<string> {
  const source = readFileSync(routesFile, 'utf8');
  const paths = [...source.matchAll(/path="([^"]+)"/g)]
    .map((m) => m[1])
    .filter((p) => p !== '*');
  if (paths.length === 0) throw new Error('nenhuma rota encontrada em AppRoutes.tsx');
  return new Set(paths);
}

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) return sourceFiles(full);
    if (!/\.tsx?$/.test(entry) || /\.test\.tsx?$/.test(entry)) return [];
    if (full === routesFile) return [];
    return [full];
  });
}

function routeKeys(source: string): string[] {
  return [...source.matchAll(/^\s*'(\/[^']*)'\s*:/gm)].map((m) => m[1]);
}

describe('mapas com chave de rota', () => {
  const routes = registeredRoutes();

  it('so usam caminhos registrados em AppRoutes.tsx', () => {
    const invalidas = sourceFiles(srcDir).flatMap((file) =>
      routeKeys(readFileSync(file, 'utf8'))
        .filter((key) => !routes.has(key))
        .map((key) => `${path.relative(root, file)} -> ${key}`),
    );

    expect(invalidas).toEqual([]);
  });

  it('a checagem reprova um mapa com rota inexistente', () => {
    const keys = routeKeys("const M = {\n  '/alerts': 1,\n  '/rota-que-nao-existe': 2,\n};");
    expect(keys.filter((key) => !routes.has(key))).toEqual(['/rota-que-nao-existe']);
  });
});

/**
 * Etapa 299 — rota sem nenhuma porta de entrada (NAV-01/NAV-03).
 *
 * Já houve rota publicada que o usuário não conseguia alcançar por lugar
 * nenhum da interface, e link de menu apontando para rota que não existe.
 * Este teste fecha os dois lados: todo `href` do menu tem rota, e toda rota
 * tem uma porta de entrada (menu, tecla de atalho, paleta de comandos,
 * redirecionamento ou link interno).
 */
const navConfigFile = path.join(srcDir, 'components/layout/sidebar/sidebarNavConfig.ts');

// Portas de entrada que legitimamente não são menu. Cada uma com o motivo —
// exceção sem motivo escrito vira exceção esquecida.
const SEM_MENU: Record<string, string> = {
  '/': 'a raiz é o próprio redirecionamento para o painel do papel',
  '/auth': 'tela de login — só aparece quando não há sessão',
  '/reset-password': 'chega por link de e-mail, não por clique no sistema',
  '/mfa-enrollment': 'forced pela ProtectedRoute quando o papel exige MFA',
  '/track': 'página pública de rastreamento, compartilhada por link',
  '/abc': 'atalho legado que redireciona para /abc-costing (rota com menu)',
  '/install': 'convite do PWA — aberta pelo navegador, não pelo menu',
  '/kiosk': 'entrada pelo botão de quiosque do painel do operador',
  '/packaging/kiosk': 'entrada pelo painel de embalagem',
  '*': 'rota de erro 404',
};

function menuTargets(): string[] {
  const source = readFileSync(navConfigFile, 'utf8');
  return [...source.matchAll(/href:\s*'\/([^']*)'/g)].map((m) => `/${m[1]}`);
}

function temPortaDeEntrada(rota: string, routes: Set<string>): boolean {
  // Escapa todo metacaractere: a rota vem do config e entra na RegExp, entao
  // escapar so a barra deixava `.`, `(` e `+` interpretados como padrao.
  const escapada = rota.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const padrao = new RegExp(`['"\`]${escapada}['"\`]`);
  return sourceFiles(srcDir).some((file) => padrao.test(readFileSync(file, 'utf8')));
}

describe('menus e rotas apontam para o que existe (etapa 299)', () => {
  const routes = registeredRoutes();

  it('todo destino do menu tem rota registrada', () => {
    const quebrados = menuTargets().filter((href) => !routes.has(href));
    expect(quebrados).toEqual([]);
  });

  it('toda rota tem porta de entrada ou exceção com motivo', () => {
    const semEntrada = [...routes]
      .filter((rota) => !(rota in SEM_MENU))
      .filter((rota) => !menuTargets().includes(rota))
      .filter((rota) => !temPortaDeEntrada(rota, routes));

    expect(semEntrada).toEqual([]);
  });

  it('a checagem reprova uma rota sem porta de entrada', () => {
    const routesFake = new Set([...routes, '/rota-inventada-etapa-299']);
    const semEntrada = ['/rota-inventada-etapa-299']
      .filter((rota) => !(rota in SEM_MENU))
      .filter((rota) => !menuTargets().includes(rota))
      .filter((rota) => !temPortaDeEntrada(rota, routesFake));
    expect(semEntrada).toEqual(['/rota-inventada-etapa-299']);
  });

  it('as exceções sem menu continuam sendo rotas de verdade', () => {
    const fantasmas = Object.keys(SEM_MENU).filter((rota) => rota !== '*' && !routes.has(rota));
    expect(fantasmas).toEqual([]);
  });
});
