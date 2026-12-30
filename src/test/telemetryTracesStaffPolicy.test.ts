import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import path from 'path';

// G15N42: o painel /admin/telemetria (rota admite coordinator e manager; admin
// entra pelo bypass) lia telemetry_traces com uma policy que citava so manager,
// entao as medias de Web Vitals vinham vazias para os demais papeis.
const sql = readFileSync(
  path.resolve(__dirname, '../../supabase/migrations/20261209173500_g15n42_telemetry_traces_leitura_staff.sql'),
  'utf8',
);

describe('G15N42 — leitura de telemetry_traces pelo painel de telemetria', () => {
  it('a policy de leitura inclui admin, coordinator e manager', () => {
    for (const papel of ['admin', 'coordinator', 'manager']) {
      expect(sql).toContain(`'${papel}'::public.app_role`);
    }
    expect(sql).toMatch(/FOR SELECT\s+TO authenticated/);
  });

  it('só reescreve a policy de SELECT (nada de INSERT/DELETE/UPDATE)', () => {
    expect(sql).not.toMatch(/FOR (INSERT|UPDATE|DELETE|ALL)/);
  });
});
