import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import path from 'path';

// G20: admin puro (sem coordinator/manager) via o painel de erros vazio porque
// a policy de leitura total citava so coordinator e manager.
const sql = readFileSync(
  path.resolve(__dirname, '../../supabase/migrations/20261209165000_g20_error_logs_admin_le_tudo.sql'),
  'utf8',
);

describe('G20 — leitura de error_logs pelo admin', () => {
  it('a policy de leitura total inclui admin, coordinator e manager', () => {
    for (const papel of ['admin', 'coordinator', 'manager']) {
      expect(sql).toContain(`'${papel}'::public.app_role`);
    }
    expect(sql).toMatch(/FOR SELECT\s+TO authenticated/);
  });

  it('só reescreve a policy de SELECT (nada de INSERT/DELETE/UPDATE)', () => {
    expect(sql).not.toMatch(/FOR (INSERT|UPDATE|DELETE|ALL)/);
  });
});
