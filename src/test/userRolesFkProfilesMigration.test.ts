import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import path from 'path';

// Em banco reconstruído, o nome user_roles_user_id_fkey já existe apontando para
// auth.users: a guarda precisa olhar o destino da constraint, não só o nome.
const sql = readFileSync(
  path.resolve(
    __dirname,
    '../../supabase/migrations/20261231249000_fk_user_roles_aponta_para_profiles_em_banco_reconstruido.sql',
  ),
  'utf-8',
).replace(/--.*$/gm, '');

describe('FK user_roles -> profiles', () => {
  it('só mexe quando a constraint não aponta para profiles', () => {
    expect(sql).toMatch(/confrelid = 'public\.profiles'::regclass\s*\)\s*THEN\s*RETURN;/);
    expect(sql).toMatch(
      /DROP CONSTRAINT IF EXISTS user_roles_user_id_fkey,\s*ADD CONSTRAINT user_roles_user_id_fkey\s+FOREIGN KEY \(user_id\) REFERENCES public\.profiles\(id\) ON DELETE CASCADE/,
    );
  });

  it('cria o perfil que faltar antes de criar a constraint, sem apagar papel', () => {
    expect(sql.indexOf('INSERT INTO public.profiles')).toBeGreaterThan(-1);
    expect(sql.indexOf('INSERT INTO public.profiles')).toBeLessThan(sql.indexOf('ADD CONSTRAINT'));
    expect(sql).not.toMatch(/DELETE FROM|TRUNCATE|DROP TABLE/i);
  });
});
