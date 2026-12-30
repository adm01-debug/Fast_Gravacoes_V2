import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import path from 'path';

// F-002: admin puro abria a aba Usuários e via a fila de reset de senha vazia,
// porque as policies de SELECT/UPDATE citavam só coordinator e manager.
const sql = readFileSync(
  path.resolve(
    __dirname,
    '../../supabase/migrations/20261214130000_f002_admin_fila_reset_senha.sql'
  ),
  'utf8'
);

describe('F-002 — admin na fila de redefinição de senha', () => {
  it('as duas policies citam admin, coordinator e manager', () => {
    for (const papel of ['admin', 'coordinator', 'manager']) {
      expect(sql).toContain(`'${papel}'::app_role`);
    }
  });

  it('cobre leitura e aprovação da fila', () => {
    expect(sql).toMatch(/FOR SELECT TO authenticated/);
    expect(sql).toMatch(/FOR UPDATE TO authenticated/);
    expect(sql).toMatch(/WITH CHECK/);
  });

  it('não abre INSERT nem DELETE para ninguém', () => {
    expect(sql).not.toMatch(/FOR (INSERT|DELETE|ALL)/);
  });
});
