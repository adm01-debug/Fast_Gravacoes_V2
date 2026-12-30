import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

// E523: a conta de saldo mora em resgatar_recompensa(); gravar direto na tabela passava por fora.
const PASTA = resolve(process.cwd(), 'supabase/migrations');
const FECHA = '20261231235700_resgate_so_com_saldo.sql';
const ler = (nome: string) => readFileSync(resolve(PASTA, nome), 'utf8').replace(/--.*$/gm, '');

describe('resgate de premio', () => {
  it('a tabela so e lida pelo app, e as duas funcoes sao o unico caminho', () => {
    const sql = ler(FECHA);
    expect(sql).toMatch(/REVOKE ALL ON public\.reward_redemptions FROM PUBLIC, anon, authenticated/);
    expect(sql).toMatch(/GRANT SELECT ON public\.reward_redemptions TO authenticated/);
    expect(sql).toMatch(/r\.user_id = v_uid/); // quem pediu nao decide
    expect(sql).toMatch(/v_estoque = 0 then/); // -1 e sem limite, nao esgotado
  });

  it('nenhuma migration posterior reabre a gravacao direta', () => {
    const reabre =
      /(CREATE POLICY[^;]*ON\s+(public\.)?reward_redemptions\b[^;]*FOR\s+(ALL|INSERT|UPDATE|DELETE))|(GRANT[^;]*(ALL|INSERT|UPDATE|DELETE)[^;]*ON\s+(TABLE\s+)?(public\.)?reward_redemptions\b[^;]*authenticated)/i;
    expect(readdirSync(PASTA).filter((f) => f.endsWith('.sql') && f > FECHA && reabre.test(ler(f)))).toEqual([]);
  });

  it('a tela pede e decide pelas funcoes', () => {
    const hook = readFileSync(resolve(process.cwd(), 'src/hooks/useGamification.ts'), 'utf8');
    expect(hook).toContain("rpc('resgatar_recompensa'");
    expect(hook).toContain("rpc('decidir_resgate'");
    expect(hook).not.toMatch(/from\('reward_redemptions'\)\s*\.(insert|update|delete|upsert)/);
  });
});
