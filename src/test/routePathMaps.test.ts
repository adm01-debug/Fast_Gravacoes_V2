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

// O menu esconde a pagina pelo papel, mas a rota continuava aberta: `/documents`
// ficava em STAFF_ONLY no menu (`sidebarNavConfig.ts:93`) e sem `allowedRoles`
// em AppRoutes.tsx, entao um operador que digitasse a URL entrava na tela de
// documentos tecnicos. Este teste amarra o menu e a rota para cada item.
const PAPEIS_DO_MENU: Record<string, string[]> = {
  STAFF_ONLY: ['coordinator', 'manager', 'admin'],
  COORD_ONLY: ['coordinator', 'admin'],
  ALL_ROLES: ['coordinator', 'manager', 'operator', 'admin'],
};

function papeisDoMenu(): Map<string, string[] | null> {
  const source = readFileSync(path.join(srcDir, 'components/layout/sidebar/sidebarNavConfig.ts'), 'utf8');
  const mapa = new Map<string, string[] | null>();
  for (const line of source.split('\n')) {
    const href = line.match(/href: ['"]([^'"]+)['"]/);
    if (!href) continue;
    const papel = line.match(/allowedRoles: (\w+)/);
    mapa.set(href[1], papel ? PAPEIS_DO_MENU[papel[1]] ?? [papel[1]] : null);
  }
  return mapa;
}

type RotaInfo = { papeis: string[] | null; redirecionaPara: string | null };

function papeisDaRota(): Map<string, RotaInfo> {
  const source = readFileSync(routesFile, 'utf8');
  const mapa = new Map<string, RotaInfo>();
  for (const line of source.split('\n')) {
    const rota = line.match(/<Route path="([^"]+)"/);
    if (!rota) continue;
    const redireciona = line.match(/<Navigate to="([^"]+)"/);
    const papeis = line.match(/allowedRoles=\{\[([^\]]+)\]\}/);
    mapa.set(rota[1], {
      papeis: papeis ? papeis[1].split(',').map((p) => p.trim().replace(/['"]/g, '')) : null,
      redirecionaPara: redireciona ? redireciona[1] : null,
    });
  }
  return mapa;
}

describe('menu e rota pedem os mesmos papeis', () => {
  // `admin` tem bypass no ProtectedRoute (ProtectedRoute.tsx:168), entao a
  // rota nao precisa listar admin para o admin entrar. Rota sem `allowedRoles`
  // libera todos os papeis, o que serve para item de menu ALL_ROLES.
  const TODOS_OS_PAPEIS = PAPEIS_DO_MENU.ALL_ROLES;

  // Varios itens de menu apontam para rota que so redireciona (`/abc` ->
  // `/abc-costing`); a guarda que vale e a do destino.
  function papeisLiberados(href: string, rotas: Map<string, RotaInfo>): string[] {
    let atual = href;
    for (let salto = 0; salto < 5; salto++) {
      const info = rotas.get(atual);
      if (!info) return TODOS_OS_PAPEIS;
      if (!info.redirecionaPara) return info.papeis ?? TODOS_OS_PAPEIS;
      atual = info.redirecionaPara;
    }
    return TODOS_OS_PAPEIS;
  }

  it('todo item de menu tem rota', () => {
    const rotas = papeisDaRota();
    const semRota = [...papeisDoMenu().keys()].filter((href) => !rotas.has(href));

    expect(semRota).toEqual([]);
  });

  it('nenhum item de menu abre rota mais larga do que ele', () => {
    const rotas = papeisDaRota();
    const largas = [...papeisDoMenu().entries()].flatMap(([href, papeisDoItem]) => {
      if (!papeisDoItem || !rotas.has(href)) return [];
      const liberados = papeisLiberados(href, rotas);
      const sobrando = liberados.filter((p) => p !== 'admin' && !papeisDoItem.includes(p));
      return sobrando.length > 0 ? [`${href} -> ${sobrando.join(', ')}`] : [];
    });

    expect(largas).toEqual([]);
  });

  it('a rota nao e mais estreita que o menu', () => {
    const rotas = papeisDaRota();
    const estreitas = [...papeisDoMenu().entries()].flatMap(([href, papeisDoItem]) => {
      if (!papeisDoItem || !rotas.has(href)) return [];
      const liberados = papeisLiberados(href, rotas);
      const faltando = papeisDoItem.filter((p) => p !== 'admin' && !liberados.includes(p));
      return faltando.length > 0 ? [`${href} -> ${faltando.join(', ')}`] : [];
    });

    expect(estreitas).toEqual([]);
  });

  it('a checagem reprova rota sem guarda para item restrito', () => {
    const rotas = new Map<string, RotaInfo>([['/documents', { papeis: null, redirecionaPara: null }]]);
    const liberados = papeisLiberados('/documents', rotas);
    const sobrando = liberados.filter((p) => p !== 'admin' && !PAPEIS_DO_MENU.STAFF_ONLY.includes(p));
    expect(sobrando).toEqual(['operator']);
  });
});
