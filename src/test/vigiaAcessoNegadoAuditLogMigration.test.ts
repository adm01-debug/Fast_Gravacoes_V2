import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'fs';
import path from 'path';

// Trava a G15b (20261217043000_g15b_vigia_de_acesso_negado_sai_do_audit_log.sql).
//
// A G15 (20261207140000_g15_liga_vigia_de_acesso_negado.sql:44-60) ligou
// `trg_log_security_violation` em `user_roles` E em `audit_log`, AFTER INSERT OR
// UPDATE OR DELETE FOR EACH STATEMENT, sem WHEN. Como `audit_trigger_func()`
// esta ligada FOR EACH ROW em 7 tabelas de producao, cada operacao auditada
// (mudar status de OS, registrar defeito, marcar checklist) gravava em
// `audit_log` e disparava um evento `RLS_VIOLATION` severidade `high` em
// `security_events` — que vira toast vermelho em
// src/features/admin/hooks/useSecurityEvents.ts:21-26 e entra no contador de
// src/features/admin/hooks/useMonitoringData.ts:39.
//
// Esses eventos sao falsos por construcao: gatilho AFTER so dispara em escrita
// JA autorizada pelo RLS; tentativa negada nao grava e nunca aciona o gatilho.
//
// A trava e sobre TODAS as migrations, nao sobre "a ultima por nome de arquivo":
// o deploy usa `supabase db push --include-all` (.github/workflows/deploy.yml)
// porque este repo ja teve migration mergeada fora de ordem cronologica, entao
// um arquivo com timestamp anterior pode ser aplicado depois. Por isso o teste
// conta as criacoes do gatilho em `audit_log` em vez de confiar na ordem.
const migrationsDir = path.resolve(__dirname, '../../supabase/migrations');
const files = readdirSync(migrationsDir)
  .filter((f) => f.endsWith('.sql'))
  .sort();

const G15B = '20261217043000_g15b_vigia_de_acesso_negado_sai_do_audit_log.sql';
const ler = (f: string) => readFileSync(path.join(migrationsDir, f), 'utf8');

/** Trecho de DDL do arquivo, sem o cabecalho de comentario. */
const ddlDe = (sql: string) => {
  const i = sql.indexOf('BEGIN;');
  return i === -1 ? sql : sql.slice(i);
};


describe('G15b — o vigia de acesso negado sai de audit_log', () => {
  it('a migration existe e derruba o gatilho em public.audit_log', () => {
    expect(files).toContain(G15B);
    const ddl = ddlDe(ler(G15B));
    expect(ddl).toMatch(/drop\s+trigger\s+if\s+exists\s+trg_log_security_violation\s+on\s+public\.audit_log/i);
  });

  it('o drop e idempotente e guardado por to_regclass', () => {
    const ddl = ddlDe(ler(G15B));
    expect(ddl).toMatch(/to_regclass\('public\.audit_log'\)\s+is\s+not\s+null/i);
    expect(ddl).toMatch(/drop\s+trigger\s+if\s+exists/i);
  });

  it('nao mexe no gatilho de user_roles, que continua valendo', () => {
    const ddl = ddlDe(ler(G15B));
    expect(ddl).not.toMatch(/user_roles/i);
  });

  it('nao redefine nem apaga a funcao public.log_security_violation()', () => {
    const ddl = ddlDe(ler(G15B));
    expect(ddl).not.toMatch(/create\s+or\s+replace\s+function\s+public\.log_security_violation/i);
    expect(ddl).not.toMatch(/drop\s+function[^;]*log_security_violation/i);
  });

  it('nenhuma migration volta a criar o gatilho do vigia em audit_log depois da G15', () => {
    // So a G15 pode ter criado: ela e historica e ja esta aplicada em producao.
    const criadoras = files.filter((f) => {
      const ddl = ddlDe(ler(f));
      if (!/create trigger trg_log_security_violation/i.test(ddl)) return false;
      // A G15 cria via format() sobre ARRAY['user_roles','audit_log'].
      return /audit_log/i.test(ddl);
    });
    expect(criadoras).toEqual(['20261207140000_g15_liga_vigia_de_acesso_negado.sql']);
  });

  it('sem CONCURRENTLY, que nao roda dentro de transacao', () => {
    expect(ddlDe(ler(G15B)).toLowerCase()).not.toContain('concurrently');
  });
});
