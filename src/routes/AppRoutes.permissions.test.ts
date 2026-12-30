import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it, expect } from 'vitest';
import { ROLE_PERMISSIONS } from '@/features/auth/permissions';

const fonte = readFileSync(resolve(__dirname, 'AppRoutes.tsx'), 'utf8');

function permissaoDaRota(rota: string): string | undefined {
  const inicio = fonte.indexOf(`path="${rota}"`);
  if (inicio < 0) return undefined;
  const fim = fonte.indexOf('\n', inicio);
  const linha = fonte.slice(inicio, fim);
  const achado = /requiredPermission="([^"]+)"/.exec(linha);
  return achado?.[1];
}

// F-007: antes disso a tela de permissoes nao mudava autorizacao de quase nada,
// porque so /energy passava requiredPermission ao ProtectedRoute.
const GATES: Array<[string, string]> = [
  ['/energy', 'energy:read'],
  ['/inventory', 'inventory:read'],
  ['/alerts', 'alerts:read'],
  ['/spc', 'spc:read'],
  ['/shift-handover', 'shifts:read'],
  ['/gamification', 'gamification:read'],
  ['/audit', 'audit:read'],
  ['/integrations/bitrix24', 'bitrix:read'],
  ['/security', 'security:read'],
];

describe('AppRoutes — permissao exigida por rota', () => {
  it.each(GATES)('%s exige %s', (rota, permissao) => {
    expect(permissaoDaRota(rota)).toBe(permissao);
  });

  it('toda permissao exigida no roteamento existe no catalogo de papeis', () => {
    const catalogo = new Set(
      Object.values(ROLE_PERMISSIONS).flat() as string[],
    );
    for (const [, permissao] of GATES) {
      expect(catalogo.has(permissao)).toBe(true);
    }
  });

  it('coordenador mantem acesso a todas as rotas com gate', () => {
    const doCoordenador = new Set(ROLE_PERMISSIONS.coordinator as string[]);
    for (const [, permissao] of GATES) {
      expect(doCoordenador.has(permissao)).toBe(true);
    }
  });
});
// A.17.33 (Etapa 109): o menu lateral e o roteamento precisam concordar. Uma
// rota com `allowedRoles` que nao inclui o perfil do item de menu aparecia
// para o usuario e terminava em "Acesso negado" ao clicar — pior que esconder.
const NAV = readFileSync(
  resolve(__dirname, '../components/layout/sidebar/sidebarNavConfig.ts'),
  'utf8',
);
const ROUTE_PATHS = readFileSync(resolve(__dirname, 'routePaths.ts'), 'utf8');

const CAMINHOS: Record<string, string> = Object.fromEntries(
  [...ROUTE_PATHS.matchAll(/(\w+):\s*'([^']+)'/g)].map((m) => [m[1], m[2]]),
);

const CONJUNTOS_ROLE: Record<string, string[]> = Object.fromEntries(
  [...NAV.matchAll(/const (\w+): AppRole\[\] = \[([^\]]*)\]/g)].map((m) => [
    m[1],
    m[2].split(',').map((r) => r.trim().replace(/'/g, '')).filter(Boolean),
  ]),
);

function rolesDaRota(rota: string): string[] | null {
  const inicio = fonte.indexOf(`path="${rota}"`);
  if (inicio < 0) return null;
  const fim = fonte.indexOf('\n', inicio);
  const linha = fonte.slice(inicio, fim);
  if (/requiredPermission="/.test(linha)) return null; // RBAC do banco decide
  const achado = /allowedRoles=\{\[([^\]]*)\]\}/.exec(linha);
  return achado ? achado[1].split(',').map((r) => r.trim().replace(/'/g, '')).filter(Boolean) : null;
}

// Telas que se abrem a partir de outra tela, nao do menu lateral.
const SUBROTAS_INTERNAS = [
  '/operator-productivity', // botao "Ver produtividade" em /operators
  '/packaging/kiosk', // botao do modo kiosk em /packaging
];

const ITENS_DE_MENU = [...NAV.matchAll(/href: (?:'([^']+)'|ROUTE_PATHS\.(\w+)), allowedRoles: (\w+)/g)]
  .map((m) => ({
    href: m[1] ?? CAMINHOS[m[2] ?? ''],
    roles: CONJUNTOS_ROLE[m[3]] ?? [],
  }))
  .filter((item): item is { href: string; roles: string[] } => Boolean(item.href));

describe('AppRoutes — menu lateral concorda com o gate da rota', () => {
  it('o menu expõe a mesma regra de perfil da rota', () => {
    const divergentes = ITENS_DE_MENU.filter((item) => {
      const daRota = rolesDaRota(item.href);
      return daRota !== null && daRota.some((papel) => !item.roles.includes(papel));
    }).map((item) => item.href);
    expect(divergentes).toEqual([]);
  });

  it('toda rota que exige perfil tem um jeito de chegar nela pelo menu', () => {
    const noMenu = new Set(ITENS_DE_MENU.map((item) => item.href));
    const semMenu = [...new Set(
      [...fonte.matchAll(/path="([^"]+)" element=\{<ProtectedPage[^\n]*allowedRoles/g)].map((m) => m[1]),
    )].filter((rota) => !noMenu.has(rota) && !SUBROTAS_INTERNAS.includes(rota));
    expect(semMenu).toEqual([]);
  });
});
