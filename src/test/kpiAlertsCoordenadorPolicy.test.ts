import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import path from 'path';

// A.9.78: /kpis libera coordinator (AppRoutes.tsx:223), mas a policy de SELECT de
// kpi_alerts só citava admin e manager — o coordenador via a lista vazia.
const sql = readFileSync(
  path.resolve(__dirname, '../../supabase/migrations/20261222131500_a9_78_kpi_alerts_coordenador.sql'),
  'utf8',
);

describe('A.9.78 — coordenador enxerga os alertas de KPI', () => {
  it('libera admin, coordinator e manager na leitura de kpi_alerts', () => {
    for (const papel of ['admin', 'coordinator', 'manager']) {
      expect(sql).toContain(`'${papel}'::public.app_role`);
    }
  });

  it('usa app_private.has_role, e não a função pública revogada', () => {
    const semComentarios = sql
      .split('\n')
      .filter((linha) => !linha.trimStart().startsWith('--'))
      .join('\n');
    expect(semComentarios).not.toMatch(/public\.has_role\(/);
    expect(semComentarios).toContain('app_private.has_role');
  });

  it('não abre INSERT, UPDATE ou DELETE direto na tabela', () => {
    expect(sql).not.toMatch(/FOR (INSERT|UPDATE|DELETE|ALL)/);
    expect(sql).not.toMatch(/(DELETE FROM|INSERT INTO|UPDATE public\.kpi_alerts\s+SET (?!is_resolved))/);
  });

  it('a RPC de resolução aceita o coordenador', () => {
    expect(sql).toMatch(/FUNCTION public\.resolve_kpi_alert/);
    expect(sql).toMatch(/GRANT EXECUTE ON FUNCTION public\.resolve_kpi_alert\(uuid\) TO authenticated/i);
    expect(sql).toMatch(/REVOKE EXECUTE ON FUNCTION public\.resolve_kpi_alert\(uuid\) FROM anon, PUBLIC/i);
  });
});
