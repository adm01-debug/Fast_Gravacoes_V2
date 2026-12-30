// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import ts from 'typescript';

/**
 * A.25.9 — ciclos de import em `src/` não podem aumentar. Só conta o que existe em
 * runtime: `import type`, `export type` e `import()` ficam de fora (não travam a carga).
 * Os tetos são a situação atual; quando um ciclo sair, baixe o número.
 */
const TETO_DE_CICLOS = 3;
const TETO_DE_ARQUIVOS_EM_CICLO = 32;

const SRC = resolve(__dirname, '..');

function listar(pasta: string): string[] {
  return readdirSync(pasta, { withFileTypes: true }).flatMap((item) => {
    const caminho = join(pasta, item.name);
    if (item.isDirectory()) return item.name === 'test' || item.name === '__tests__' ? [] : listar(caminho);
    return /\.tsx?$/.test(item.name) && !/\.(test|spec)\.tsx?$|\.d\.ts$/.test(item.name) ? [caminho] : [];
  });
}

function resolver(de: string, modulo: string): string | undefined {
  let base: string;
  if (modulo.startsWith('@/')) base = join(SRC, modulo.slice(2));
  else if (modulo.startsWith('.')) base = resolve(dirname(de), modulo);
  else return undefined;
  return [base, `${base}.ts`, `${base}.tsx`, join(base, 'index.ts'), join(base, 'index.tsx')].find(
    (candidato) => existsSync(candidato) && statSync(candidato).isFile(),
  );
}

function ehSoDeTipo(no: ts.ImportDeclaration | ts.ExportDeclaration): boolean {
  if (ts.isExportDeclaration(no)) {
    if (no.isTypeOnly) return true;
    const lista = no.exportClause;
    return !!lista && ts.isNamedExports(lista) && lista.elements.length > 0 && lista.elements.every((e) => e.isTypeOnly);
  }
  const clausula = no.importClause;
  if (!clausula) return false; // import './estilo' tem efeito em runtime
  if (clausula.isTypeOnly) return true;
  const nomes = clausula.namedBindings;
  return !clausula.name && !!nomes && ts.isNamedImports(nomes) && nomes.elements.length > 0
    && nomes.elements.every((e) => e.isTypeOnly);
}

function dependencias(arquivo: string): string[] {
  const fonte = ts.createSourceFile(arquivo, readFileSync(arquivo, 'utf8'), ts.ScriptTarget.Latest, false);
  return fonte.statements.flatMap((no) => {
    if (!ts.isImportDeclaration(no) && !ts.isExportDeclaration(no)) return [];
    if (!no.moduleSpecifier || !ts.isStringLiteral(no.moduleSpecifier) || ehSoDeTipo(no)) return [];
    return resolver(arquivo, no.moduleSpecifier.text) ?? [];
  });
}

/** Componentes fortemente conexos com mais de um arquivo (Tarjan). */
function ciclos(grafo: Map<string, string[]>): string[][] {
  const ordem = new Map<string, number>();
  const menor = new Map<string, number>();
  const pilha: string[] = [];
  const naPilha = new Set<string>();
  const achados: string[][] = [];
  const visitar = (v: string) => {
    ordem.set(v, ordem.size);
    menor.set(v, ordem.get(v)!);
    pilha.push(v);
    naPilha.add(v);
    for (const w of grafo.get(v) ?? []) {
      if (!grafo.has(w)) continue;
      if (!ordem.has(w)) {
        visitar(w);
        menor.set(v, Math.min(menor.get(v)!, menor.get(w)!));
      } else if (naPilha.has(w)) {
        menor.set(v, Math.min(menor.get(v)!, ordem.get(w)!));
      }
    }
    if (menor.get(v) !== ordem.get(v)) return;
    const componente: string[] = [];
    let w: string;
    do {
      w = pilha.pop()!;
      naPilha.delete(w);
      componente.push(w);
    } while (w !== v);
    if (componente.length > 1) achados.push(componente.sort());
  };
  for (const v of grafo.keys()) if (!ordem.has(v)) visitar(v);
  return achados.sort((a, b) => b.length - a.length || a[0].localeCompare(b[0]));
}

describe('ciclos de import em src/', () => {
  it('a detecção encontra um ciclo e ignora cadeia sem volta', () => {
    const grafo = new Map([['a', ['b']], ['b', ['a', 'c']], ['c', []]]);
    expect(ciclos(grafo)).toEqual([['a', 'b']]);
  });

  it('não há ciclo novo nem arquivo novo dentro de ciclo', () => {
    const grafo = new Map(listar(SRC).map((arquivo) => [arquivo, dependencias(arquivo)]));
    expect(grafo.size).toBeGreaterThan(300);
    const achados = ciclos(grafo);
    const descricao = achados.map((c) => c.map((a) => relative(SRC, a)).join(', ')).join('\n');
    expect(achados.length, descricao).toBeLessThanOrEqual(TETO_DE_CICLOS);
    expect(achados.flat().length, descricao).toBeLessThanOrEqual(TETO_DE_ARQUIVOS_EM_CICLO);
  });
});
