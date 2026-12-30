/**
 * Etapa 254 — trava a lista de tabelas do tunel de banco
 * (`supabase/functions/external-db-bridge`).
 *
 * O bridge roda com service-role, portanto sem RLS: quem entra na allowlist
 * fica acessivel sem passar por nenhuma policy. Este teste importa a politica
 * REAL (`policy.ts`, usada pelo handler em `index.ts`) e reprova se:
 *   1. `user_roles`, `audit_log`, `job_status_audit` ou `security_events`
 *      voltarem a allowlist (era o caminho de escalada do SEG-04: um manager
 *      inserindo a si mesmo como admin, e a adulteracao da trilha);
 *   2. alguma acao de escrita for liberada a papel diferente de `admin`;
 *   3. qualquer tabela fora de `ALLOWED_TABLES`, acao fora das seis validas ou
 *      RPC fora de `ALLOWED_RPCS` deixar de ser recusada — os casos abaixo
 *      exercitam a politica pedindo autorizacao, em vez de reafirmar o
 *      conteudo das listas.
 */
import { describe, it, expect } from 'vitest';
import {
  ALLOWED_RPCS,
  ALLOWED_TABLES,
  WRITE_ACTIONS,
  isWriteAllowedForRoles,
  validateBridgeRequest,
} from '../../supabase/functions/external-db-bridge/policy';

/** Tabelas que definem quem e quem e o que aconteceu: nunca na allowlist. */
const TABELAS_PROIBIDAS = ['user_roles', 'audit_log', 'job_status_audit', 'security_events'];

/** Tabelas que simplesmente nao estao na allowlist: tambem precisam ser recusadas. */
const TABELAS_FORA_DA_LISTA = ['pg_shadow', 'faturas', 'tabela_nova_qualquer', 'storage_objects'];

const ACOES_SOBRE_TABELA = ['select', 'insert', 'update', 'upsert', 'delete'];

/** Acoes que o bridge nao conhece: entram pelo mesmo campo `action`. */
const ACOES_INVALIDAS = ['truncate', 'drop', 'grant', 'copy', 'exec', 'SELECT'];

/**
 * RPCs fora da allowlist, incluindo as que escalariam privilegio.
 * `refresh_operator_rankings` saiu da allowlist junto com a propria funcao:
 * era um stub de corpo vazio, apagado por
 * supabase/migrations/20261206110100_remover_funcoes_sql_mortas.sql.
 */
const RPCS_FORA_DA_LISTA = [
  'exec_sql',
  'pg_sleep',
  'promote_to_admin',
  'delete_audit_log',
  'refresh_operator_rankings',
];

/**
 * Mesma ordem de portoes do handler (`index.ts:133-153`): primeiro
 * `validateBridgeRequest` (acao, tabela e RPC), depois `isWriteAllowedForRoles`
 * (papel). Exercita a politica como ela roda; a exigencia de `match` em
 * update/delete fica no handler, fora deste modulo.
 */
function autoriza(body: unknown, roles: readonly string[]): { ok: boolean; error?: string } {
  const validation = validateBridgeRequest(body);
  if (!validation.valid) return { ok: false, error: validation.error };
  const { action } = validation.data!;
  if (!isWriteAllowedForRoles(action, roles)) {
    return { ok: false, error: `Action '${action}' requires the 'admin' role` };
  }
  return { ok: true };
}

describe('external-db-bridge: allowlist de tabelas', () => {
  it.each(TABELAS_PROIBIDAS)('nao traz %s de volta para ALLOWED_TABLES', (tabela) => {
    expect(ALLOWED_TABLES.has(tabela)).toBe(false);
  });

  it.each(TABELAS_PROIBIDAS)('recusa qualquer acao sobre %s', (tabela) => {
    for (const action of ACOES_SOBRE_TABELA) {
      const resultado = validateBridgeRequest({ action, table: tabela, params: { data: {} } });
      expect(resultado.valid, `${action} em ${tabela} deveria ser recusado`).toBe(false);
      expect(resultado.error).toBe('Tabela não permitida');
    }
  });

  it.each(TABELAS_FORA_DA_LISTA)(
    'recusa %s, que nao esta na allowlist, mesmo para admin',
    (tabela) => {
      for (const action of ACOES_SOBRE_TABELA) {
        const resultado = autoriza({ action, table: tabela, params: { data: {} } }, ['admin']);
        expect(resultado.ok, `${action} em ${tabela} deveria ser recusado`).toBe(false);
        expect(resultado.error).toBe('Tabela não permitida');
      }
    },
  );

  it('continua aceitando uma tabela operacional da allowlist', () => {
    const resultado = validateBridgeRequest({ action: 'select', table: 'jobs', params: { limit: 1 } });
    expect(resultado.valid).toBe(true);
    expect(resultado.data?.table).toBe('jobs');
  });

  it('recusa acao sobre tabela quando o campo table nao vem', () => {
    const resultado = validateBridgeRequest({ action: 'select', params: {} });
    expect(resultado.valid).toBe(false);
    expect(resultado.error).toBe("Non-RPC actions require a 'table' field");
  });
});

describe('external-db-bridge: acoes fora das permitidas', () => {
  it.each(ACOES_INVALIDAS)('recusa a acao %s numa tabela liberada', (action) => {
    const resultado = autoriza({ action, table: 'jobs', params: { data: {} } }, ['admin']);
    expect(resultado.ok, `${action} deveria ser recusado`).toBe(false);
    expect(resultado.error).toMatch(/^Ação inválida/);
  });

  it.each(ACOES_SOBRE_TABELA)('aceita a acao valida %s de admin numa tabela liberada', (action) => {
    expect(autoriza({ action, table: 'jobs', params: { data: {} } }, ['admin'])).toEqual({ ok: true });
  });
});

describe('external-db-bridge: allowlist de RPCs', () => {
  it.each(RPCS_FORA_DA_LISTA)('recusa a RPC %s', (rpc) => {
    const resultado = autoriza({ action: 'rpc', rpc, params: {} }, ['admin']);
    expect(resultado.ok, `rpc ${rpc} deveria ser recusada`).toBe(false);
    expect(resultado.error).toBe('RPC não permitida');
  });

  it.each([...ALLOWED_RPCS])('aceita a RPC %s, que esta na allowlist', (rpc) => {
    expect(autoriza({ action: 'rpc', rpc, params: {} }, ['manager'])).toEqual({ ok: true });
  });

  it('recusa a acao rpc sem o campo rpc', () => {
    const resultado = validateBridgeRequest({ action: 'rpc', params: {} });
    expect(resultado.valid).toBe(false);
    expect(resultado.error).toBe("RPC action requires a 'rpc' field");
  });
});

describe('external-db-bridge: escrita so com papel admin', () => {
  it.each(['manager', 'operator', 'viewer'])('nao libera escrita para %s', (papel) => {
    for (const action of WRITE_ACTIONS) {
      expect(
        isWriteAllowedForRoles(action, [papel]),
        `${action} nao deveria ser liberado para ${papel}`,
      ).toBe(false);
    }
  });

  it('nao libera escrita sem nenhum papel', () => {
    for (const action of WRITE_ACTIONS) {
      expect(isWriteAllowedForRoles(action, [])).toBe(false);
    }
  });

  it('libera escrita para admin', () => {
    for (const action of WRITE_ACTIONS) {
      expect(isWriteAllowedForRoles(action, ['admin'])).toBe(true);
    }
  });

  it('deixa o manager ler e barra o manager escrevendo na mesma tabela liberada', () => {
    expect(autoriza({ action: 'select', table: 'jobs', params: { limit: 1 } }, ['manager'])).toEqual({
      ok: true,
    });
    for (const action of WRITE_ACTIONS) {
      const resultado = autoriza({ action, table: 'jobs', params: { data: {} } }, ['manager']);
      expect(resultado.ok, `${action} de manager deveria ser recusado`).toBe(false);
      expect(resultado.error).toBe(`Action '${action}' requires the 'admin' role`);
    }
  });

  it('cobre as quatro acoes de escrita', () => {
    expect([...WRITE_ACTIONS].sort()).toEqual(['delete', 'insert', 'update', 'upsert']);
  });
});
