/**
 * A assinatura de lote roda como service_role: a regra de quem pode mexer em
 * lote (coordenacao para cima, como no RLS) precisa ser cobrada na function.
 */
import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'fs';
import path from 'path';

const raiz = process.cwd();
const EDGE = readFileSync(
  path.join(raiz, 'supabase/functions/apply-signed-lot-status/index.ts'),
  'utf8',
);

describe('assinatura de lote - permissao e publicacao', () => {
  it('confere o papel antes de chamar a RPC', () => {
    const papel = EDGE.indexOf('requireRole(auth.ctx, ELEVATED_ROLES');
    expect(papel).toBeGreaterThan(-1);
    expect(papel).toBeLessThan(EDGE.indexOf('rpc("apply_signed_lot_status_bulk"'));
  });

  it('todo modulo _shared importado existe no disco', () => {
    const imports = [...EDGE.matchAll(/from "\.\.\/_shared\/([^"]+)"/g)].map((m) => m[1]);
    expect(imports.length).toBeGreaterThan(0);
    for (const arquivo of imports) {
      expect(existsSync(path.join(raiz, 'supabase/functions/_shared', arquivo)), arquivo).toBe(true);
    }
  });
});
