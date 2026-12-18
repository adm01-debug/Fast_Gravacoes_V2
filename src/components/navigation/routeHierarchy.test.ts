import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it, expect } from 'vitest';
import { navGroups, adminNavItems } from '@/components/layout/sidebar/sidebarNavConfig';
import { ROUTE_PATHS } from '@/routes/routePaths';
import { routeParent, routeWithParent, commandParentLabel, COMMAND_PATHS } from './routeHierarchy';

// A.22.42: a hierarquia é derivada do menu. Se o menu apontar para uma rota
// que o AppRoutes não registra, a migalha/busca continua exibindo o grupo —
// sem erro visível, mas o usuário cai em 404 ao clicar.
function rotasRegistradas(): string[] {
  const fonte = readFileSync(resolve(__dirname, '../../routes/AppRoutes.tsx'), 'utf8');
  const mapa = new Map(
    [...readFileSync(resolve(__dirname, '../../routes/routePaths.ts'), 'utf8').matchAll(/(\w+):\s*'([^']+)'/g)]
      .map((m) => [m[1], m[2]]),
  );
  const literais = [...fonte.matchAll(/<Route\s+path="([^"]+)"/g)].map((m) => m[1]);
  const constantes = [...fonte.matchAll(/<Route\s+path=\{ROUTE_PATHS\.(\w+)\}/g)]
    .map((m) => mapa.get(m[1]))
    .filter((v): v is string => Boolean(v));
  return [...new Set([...literais, ...constantes])];
}

describe('routeParent (A.18.143)', () => {
  it('encontra o grupo do menu lateral', () => {
    expect(routeParent('/oee')).toEqual({ label: 'Analytics' });
    expect(routeParent('/kanban')).toEqual({ label: 'Planejamento' });
  });

  it('ignora query string e hash', () => {
    expect(routeParent('/oee?aba=hoje#topo')).toEqual({ label: 'Analytics' });
  });

  it('rotas administrativas ficam sob Administração', () => {
    expect(routeParent('/admin/monitoring')).toEqual({ label: 'Administração' });
  });

  it('rota desconhecida nao tem pai', () => {
    expect(routeParent('/nao-existe')).toBeNull();
    expect(routeWithParent('Tela', '/nao-existe')).toBe('Tela');
  });

  it('monta o rotulo com o grupo', () => {
    expect(routeWithParent('OEE', '/oee')).toBe('Analytics · OEE');
  });
});

describe('commandParentLabel (A.18.143)', () => {
  it('rotula o comando com o grupo da tela', () => {
    expect(commandParentLabel('nav-oee')).toBe('Analytics');
    expect(commandParentLabel('action-new-job')).toBe('Planejamento');
  });

  it('comando sem navegacao nao tem pai', () => {
    expect(commandParentLabel('settings-theme')).toBeNull();
  });

  it('todo caminho mapeado existe na hierarquia', () => {
    for (const [id, path] of Object.entries(COMMAND_PATHS)) {
      expect(routeParent(path), id).not.toBeNull();
    }
  });
});

describe('hierarquia x AppRoutes (A.22.42)', () => {
  it('todo href do menu tem pai na hierarquia e rota registrada', () => {
    const registradas = rotasRegistradas();
    const hrefs = [...navGroups.flatMap((g) => g.items.map((i) => i.href)), ...adminNavItems.map((i) => i.href)];
    expect(hrefs.length).toBeGreaterThan(10);
    for (const href of hrefs) {
      expect(routeParent(href), `${href} sem pai`).not.toBeNull();
      expect(registradas, `${href} nao registrado em AppRoutes`).toContain(href);
    }
  });

  it('ROUTE_PATHS do menu são os mesmos caminhos que a hierarquia conhece', () => {
    expect(routeParent(ROUTE_PATHS.home)).not.toBeNull();
    expect(routeParent(ROUTE_PATHS.oee)).toEqual({ label: 'Analytics' });
  });
});
