import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import path from 'path';

// A infraestrutura de permissao por rota ja existia (`ProtectedRoute` aceita
// `requiredPermission` e `role_permissions` tem as chaves), mas so uma rota
// usava. As oito areas administrativas ficavam abertas a qualquer usuario
// autenticado. Este teste guarda o vinculo entre a rota e a permissao.
const routesFile = path.resolve(__dirname, '../routes/AppRoutes.tsx');

const ESPERADO: Record<string, string> = {
  '/alerts': 'alerts:read',
  '/spc': 'spc:read',
  '/inventory': 'inventory:read',
  '/shift-handover': 'shifts:read',
  '/gamification': 'gamification:read',
  '/integrations/bitrix24': 'bitrix:read',
  '/security': 'security:read',
  '/audit': 'audit:read',
};

function blocoDaRota(source: string, rota: string): string {
  const line = source
    .split('\n')
    .find((l) => l.includes(`path="${rota}"`) && l.includes('<ProtectedPage'));
  if (!line) throw new Error(`rota ${rota} nao encontrada em AppRoutes.tsx`);
  return line;
}

describe('rotas administrativas exigem permissao', () => {
  const source = readFileSync(routesFile, 'utf8');

  for (const [rota, permissao] of Object.entries(ESPERADO)) {
    it(`${rota} exige ${permissao}`, () => {
      const linha = blocoDaRota(source, rota);
      expect(linha).toContain(`requiredPermission="${permissao}"`);
    });
  }

  it('nenhuma das rotas administrativas ficou sem requiredPermission', () => {
    const semPermissao = Object.keys(ESPERADO).filter(
      (rota) => !blocoDaRota(source, rota).includes('requiredPermission')
    );
    expect(semPermissao).toEqual([]);
  });
});
