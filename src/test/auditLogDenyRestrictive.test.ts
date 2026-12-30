import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'fs';
import path from 'path';

// Trava o item A.20.41 (BD-13): o bloqueio de escrita em public.audit_log precisa
// ser RESTRICTIVE (como PERMISSIVE ele era unido por OR com "Staff grava
// audit_log" e nao bloqueava nada) e nao pode alcancar SELECT (FOR ALL deixava a
// trilha invisivel para todo mundo). Uma migration futura, mergeada com timestamp
// anterior e aplicada depois por db push --include-all, pode redefinir isso sem
// ninguem notar, por isso a trava reaplica os CREATE/DROP POLICY em ordem.
const migrationsDir = path.resolve(__dirname, '../../supabase/migrations');
const files = readdirSync(migrationsDir).filter((f) => f.endsWith('.sql')).sort();

const STATEMENT =
  /(CREATE|DROP)\s+POLICY\s+(?:IF\s+EXISTS\s+)?"([^"]+)"\s+ON\s+(?:public\.)?audit_log\b([^;]*);/gi;

const policies = new Map<string, string>();
for (const file of files) {
  const sql = readFileSync(path.join(migrationsDir, file), 'utf8').replace(/--[^\n]*/g, '');
  for (const [, verbo, nome, corpo] of sql.matchAll(STATEMENT)) {
    if (verbo.toUpperCase() === 'DROP') policies.delete(nome);
    else policies.set(nome, corpo);
  }
}
const restritivas = [...policies.values()].filter((corpo) => /AS\s+RESTRICTIVE/i.test(corpo));
const comando = (corpo: string) => /\bFOR\s+(\w+)/i.exec(corpo)?.[1].toUpperCase() ?? 'ALL';

describe('audit_log — bloqueio de escrita RESTRICTIVE (A.20.41)', () => {
  it.each(['INSERT', 'UPDATE', 'DELETE'])('%s segue barrado por policy AS RESTRICTIVE', (cmd) => {
    const corpo = restritivas.find((c) => comando(c) === cmd);
    expect(corpo, `nenhuma policy RESTRICTIVE FOR ${cmd} em audit_log`).toBeDefined();
    if (cmd !== 'INSERT') expect(corpo).toMatch(/USING\s*\(\s*false\s*\)/i);
    if (cmd !== 'DELETE') expect(corpo).toMatch(/WITH\s+CHECK\s*\(\s*false\s*\)/i);
  });

  it('nenhuma policy RESTRICTIVE alcança a leitura', () => {
    expect(restritivas.map(comando).filter((c) => c === 'ALL' || c === 'SELECT')).toEqual([]);
  });
});
