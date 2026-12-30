import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * A.18b.102 — tela registrada em AppRoutes e sem nenhum caminho de entrada
 * (menu, atalho, botao ou link) existe no codigo mas ninguem alcanca: e o
 * mesmo efeito de funcionalidade perdida. Este teste prova, arquivo a arquivo,
 * que toda rota tem pelo menos um consumidor de navegacao.
 *
 * A conferencia e estatica: rota literal em qualquer fonte, ou uso de
 * `ROUTE_PATHS.<chave>` cujo valor e a rota.
 */
const root = path.resolve(__dirname, '../..');
const srcDir = path.join(root, 'src');

function fontes(dir: string): string[] {
  return readdirSync(dir).flatMap((entrada) => {
    const completo = path.join(dir, entrada);
    if (statSync(completo).isDirectory()) return fontes(completo);
    if (!/\.tsx?$/.test(entrada) || /\.test\.tsx?$/.test(entrada)) return [];
    return [completo];
  });
}

const arquivos = fontes(srcDir);
const conteudo = new Map(arquivos.map((f) => [f, readFileSync(f, 'utf8')]));

function rotas(): string[] {
  const appRoutes = conteudo.get(path.join(srcDir, 'routes/AppRoutes.tsx')) ?? '';
  const mapa = mapaRoutePaths();
  const literais = [...appRoutes.matchAll(/path="([^"]*)"/g)].map((m) => m[1]);
  // Rotas declaradas por constante: `path={ROUTE_PATHS.newJob}`. Sem resolver
  // essas, a lista de rotas registradas ficaria incompleta e o guard do menu
  // acusaria falso positivo.
  const porConstante = [...appRoutes.matchAll(/path=\{ROUTE_PATHS\.(\w+)\}/g)]
    .map((m) => mapa.get(m[1]))
    .filter((valor): valor is string => Boolean(valor));
  return [...new Set([...literais, ...porConstante])].sort();
}

function mapaRoutePaths(): Map<string, string> {
  const fonte = conteudo.get(path.join(srcDir, 'routes/routePaths.ts')) ?? '';
  const mapa = new Map<string, string>();
  for (const m of fonte.matchAll(/(\w+)\s*:\s*['"]([^'"]+)['"]/g)) mapa.set(m[1], m[2]);
  return mapa;
}

function temEntrada(rota: string, mapa: Map<string, string>): boolean {
  const chaves = [...mapa.entries()].filter(([, valor]) => valor === rota).map(([chave]) => chave);
  for (const [arquivo, fonte] of conteudo) {
    if (arquivo.endsWith('AppRoutes.tsx')) continue;
    // routePaths.ts sozinho nao navega: e o catalogo de caminhos.
    if (arquivo.endsWith('routePaths.ts')) continue;
    if (rota !== '*' && fonte.includes(rota)) return true;
    if (chaves.some((chave) => new RegExp(`ROUTE_PATHS\\.${chave}\\b`).test(fonte))) return true;
  }
  return false;
}

describe('toda rota registrada tem caminho de entrada (A.18b.102)', () => {
  const lista = rotas();

  it('encontra as rotas do AppRoutes', () => {
    expect(lista.length).toBeGreaterThan(30);
    expect(lista).toContain('/kiosk');
  });

  it.each(lista)('a rota %s aparece em menu, atalho, link ou navigate', (rota) => {
    // `*` e o fallback de 404: nao precisa de entrada.
    if (rota === '*') return;
    expect(temEntrada(rota, mapaRoutePaths()), `${rota} nao tem nenhuma entrada de navegacao`).toBe(true);
  });
});

/**
 * A.22b.35 — o sentido inverso: item de menu que aponta para rota que nao
 * existe. O menu so monta `<Link to>`; sem essa checagem um href digitado
 * errado no `sidebarNavConfig` leva o usuario ao 404 e o CI fica verde.
 */
describe('todo item de menu aponta para rota existente (A.22b.35)', () => {
  const registradas = rotas().filter((r) => r !== '*');
  const mapa = mapaRoutePaths();

  const hrefsDoMenu = (): string[] => {
    const fonte = conteudo.get(path.join(srcDir, 'components/layout/sidebar/sidebarNavConfig.ts')) ?? '';
    const literais = [...fonte.matchAll(/href:\s*['"]([^'"]+)['"]/g)].map((m) => m[1]);
    const chaves = [...fonte.matchAll(/href:\s*ROUTE_PATHS\.(\w+)/g)].map((m) => m[1]);
    return [...literais, ...chaves.map((chave) => mapa.get(chave) ?? `ROUTE_PATHS.${chave}`)];
  };

  it('encontra os hrefs declarados no menu', () => {
    expect(hrefsDoMenu().length).toBeGreaterThan(0);
  });

  it.each(hrefsDoMenu())('o menu aponta para %s, que esta registrado', (href) => {
    expect(registradas, `${href} nao existe em AppRoutes`).toContain(href);
  });
});
