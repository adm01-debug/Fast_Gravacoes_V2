import { describe, expect, it } from 'vitest';
import { ROUTE_META, ROUTE_PATHS, type RouteRole } from './routePaths';

const ROLES_VALIDOS: RouteRole[] = ['coordinator', 'manager', 'operator', 'admin'];

describe('ROUTE_PATHS — registro unico de enderecos (A.18b.4)', () => {
  it('todo endereco e absoluto e normalizado', () => {
    for (const path of Object.values(ROUTE_PATHS)) {
      expect(path.startsWith('/')).toBe(true);
      expect(path).toBe(path.toLowerCase());
      expect(path).not.toContain('//');
      if (path !== '/') expect(path.endsWith('/')).toBe(false);
    }
  });

  it('nao existem dois nomes apontando para o mesmo endereco', () => {
    const caminhos = Object.values(ROUTE_PATHS);
    expect(new Set(caminhos).size).toBe(caminhos.length);
  });

  it('todo endereco tem metadados e papeis conhecidos', () => {
    expect(Object.keys(ROUTE_META).sort()).toEqual(Object.keys(ROUTE_PATHS).sort());
    for (const meta of Object.values(ROUTE_META)) {
      expect(meta.label.trim().length).toBeGreaterThan(0);
      for (const role of meta.allowedRoles ?? []) {
        expect(ROLES_VALIDOS).toContain(role);
      }
    }
  });

  it('as telas usadas em atalho e sidebar continuam marcadas para prefetch', () => {
    expect(ROUTE_META.newJob.prefetch).toBe(true);
    expect(ROUTE_META.kanban.prefetch).toBe(true);
    expect(ROUTE_META.pending.prefetch).toBe(true);
  });
});
