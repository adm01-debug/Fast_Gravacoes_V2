import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'fs';
import path from 'path';

// A troca de status assinada roda como service_role (auth.uid() nulo): a RPC informa o
// autor ao gatilho e não toca em lote excluído. Vale a última definição de cada função.
const PASTA = path.resolve(__dirname, '../../supabase/migrations');

function ultimaDefinicao(funcao: string): string {
  const re = new RegExp(`CREATE OR REPLACE FUNCTION public\\.${funcao}\\s*\\([\\s\\S]*?\\$\\$[\\s\\S]*?\\$\\$;`, 'gi');
  const todas = readdirSync(PASTA)
    .filter((f) => f.endsWith('.sql'))
    .sort()
    .flatMap((f) => readFileSync(path.join(PASTA, f), 'utf-8').replace(/--.*$/gm, '').match(re) ?? []);
  return todas[todas.length - 1] ?? '';
}

describe('assinatura de lote: autor e lote excluído', () => {
  it('a RPC informa o autor ao gatilho e ignora lote excluído', () => {
    const sql = ultimaDefinicao('apply_signed_lot_status_bulk');
    expect(sql).toMatch(/set_config\('app\.lote_autor', p_actor::text, true\)/);
    expect(sql).toMatch(/WHERE id = ANY\(p_lot_ids\)\s+AND deleted_at IS NULL[\s\S]*?FOR UPDATE/);
  });

  it('o gatilho usa o autor informado só quando não há usuário na sessão', () => {
    expect(ultimaDefinicao('trg_production_lots_audit')).toMatch(
      /NEW\.updated_by := COALESCE\(auth\.uid\(\), NULLIF\(current_setting\('app\.lote_autor', true\), ''\)::uuid\)/,
    );
  });
});
