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