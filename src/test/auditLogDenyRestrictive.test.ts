import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'fs';
import path from 'path';

// Trava o item A.20.41 (BD-13): o bloqueio de escrita em public.audit_log precisa
// ser RESTRICTIVE. Como PERMISSIVE ele era unido por OR com a policy
// "Staff grava audit_log" e nao bloqueava nada — qualquer usuario com papel ativo
// gravava direto em audit_log, falseando a trilha. Uma migration futura (mergeada
// com timestamp anterior, aplicada depois por db push --include-all) pode redefinir
// a policy como PERMISSIVE sem ninguem notar, por isso a trava olha TODAS as
// definicoes e exige que a ultima por nome de arquivo seja RESTRICTIVE.
const migrationsDir = path.resolve(__dirname, '../../supabase/migrations');
const files = readdirSync(migrationsDir).filter((f) => f.endsWith('.sql')).sort();

const POLICY = /CREATE\s+POLICY\s+"Deny all changes to audit logs"([\s\S]*?);/gi;

describe('audit_log — bloqueio de escrita RESTRICTIVE (A.20.41)', () => {
  it('a ultima definicao da policy de bloqueio e AS RESTRICTIVE', () => {
    let ultima: { file: string; body: string } | undefined;
    for (const file of files) {
      const sql = readFileSync(path.join(migrationsDir, file), 'utf8').replace(/--[^\n]*/g, '');
      for (const m of sql.matchAll(POLICY)) {
        ultima = { file, body: m[1] };
      }
    }
    expect(ultima, 'nenhuma migration cria a policy de bloqueio de audit_log').toBeDefined();
    expect(
      ultima!.body,
      `${ultima!.file}: policy de bloqueio de audit_log precisa de AS RESTRICTIVE (PERMISSIVE e anulada por OR)`,
    ).toMatch(/AS\s+RESTRICTIVE/i);
    expect(ultima!.body).toMatch(/USING\s*\(\s*false\s*\)/i);
    expect(ultima!.body).toMatch(/WITH\s+CHECK\s*\(\s*false\s*\)/i);
  });
});