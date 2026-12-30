import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'fs';
import path from 'path';

// E152: a trilha da ficha tecnica so aceita registro novo. A politica FOR ALL para a
// equipe nasceu em lote (20261206190000) e podia voltar do mesmo jeito: este teste
// olha todas as migrations a partir da que fechou a tabela.
const PASTA = path.resolve(__dirname, '../../supabase/migrations');
const FECHA = '20261231233000_trilha_da_ficha_tecnica_so_acrescenta.sql';
const TABELA = 'technical_sheet_audit_logs';

const semComentarios = (sql: string) => sql.replace(/--.*$/gm, '');
const ler = (arquivo: string) => semComentarios(readFileSync(path.join(PASTA, arquivo), 'utf-8'));

describe('trilha da ficha tecnica', () => {
  it('tira a politica de alteracao, trava por gatilho e mantem a insercao', () => {
    const sql = ler(FECHA);
    expect(sql).toMatch(/DROP POLICY IF EXISTS "Staff grava technical_sheet_audit_logs"/);
    expect(sql).toMatch(/FOR INSERT TO authenticated\s+WITH CHECK \(public\.is_staff\(\) AND user_id = \(SELECT auth\.uid\(\)\)\)/);
    expect(sql).toMatch(/BEFORE UPDATE OR DELETE ON public\.technical_sheet_audit_logs/);
  });

  it('nenhuma migration posterior reabre alteracao ou exclusao', () => {
    const reabre = new RegExp(
      `CREATE POLICY[^;]*ON\\s+(public\\.)?${TABELA}\\b[^;]*FOR\\s+(ALL|UPDATE|DELETE)` +
        `|GRANT[^;]*(ALL|UPDATE|DELETE)[^;]*ON\\s+(TABLE\\s+)?(public\\.)?${TABELA}\\b` +
        `|(DROP|DISABLE) TRIGGER[^;]*so_acrescenta(?![^;]*;\\s*CREATE TRIGGER)`,
      'i',
    );
    const achados = readdirSync(PASTA)
      .filter((f) => f.endsWith('.sql') && f >= FECHA)
      .filter((f) => reabre.test(ler(f)));
    expect(achados).toEqual([]);
  });
});
