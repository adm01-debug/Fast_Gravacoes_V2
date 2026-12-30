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
