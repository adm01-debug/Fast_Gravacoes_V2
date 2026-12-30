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
 *   2. alguma acao de escrita for liberada a papel diferente de `admin`.
 */
import { describe, it, expect } from 'vitest';
import {
  ALLOWED_TABLES,
  WRITE_ACTIONS,
  isWriteAllowedForRoles,
  validateBridgeRequest,
} from '../../supabase/functions/external-db-bridge/policy';

/** Tabelas que definem quem e quem e o que aconteceu: nunca na allowlist. */
const TABELAS_PROIBIDAS = ['user_roles', 'audit_log', 'job_status_audit', 'security_events'];

const ACOES_SOBRE_TABELA = ['select', 'insert', 'update', 'upsert', 'delete'];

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

  it('continua aceitando uma tabela operacional da allowlist', () => {
    const resultado = validateBridgeRequest({ action: 'select', table: 'jobs', params: { limit: 1 } });
    expect(resultado.valid).toBe(true);
    expect(resultado.data?.table).toBe('jobs');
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

  it('mantem a leitura liberada para manager', () => {
    expect(isWriteAllowedForRoles('select', ['manager'])).toBe(true);
    expect(isWriteAllowedForRoles('rpc', ['manager'])).toBe(true);
  });

  it('cobre as quatro acoes de escrita', () => {
    expect([...WRITE_ACTIONS].sort()).toEqual(['delete', 'insert', 'update', 'upsert']);
  });
});
