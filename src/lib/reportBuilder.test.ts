import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { STATUS_OPTIONS } from './reportBuilder';

const RAIZ = process.cwd();
const DIR_MIGRATIONS = 'supabase/migrations';

/**
 * Le os status que `jobs_status_check` aceita hoje.
 *
 * Antes este teste fixava uma migration so (20260723125433). Migration no repo
 * e historico, nao estado (AGENTS.md), e foi exatamente isso que quebrou: a
 * 20261223170000 acrescentou 'waiting_art' e 'waiting_material' ao CHECK, e o
 * teste continuou lendo a definicao de julho — passou a cobrar que o filtro de
 * relatorios nao oferecesse dois status que o banco ja aceita. Agora vale a
 * ultima migration que redefine o constraint, nas duas sintaxes usadas no
 * repo: `status IN (...)` e `status = ANY (ARRAY[...])`.
 */
function statusAceitos(): string[] {
  const dir = path.join(RAIZ, DIR_MIGRATIONS);
  const vigente = readdirSync(dir)
    .filter((nome) => nome.endsWith('.sql'))
    .sort()
    .reverse()
    .map((nome) => readFileSync(path.join(dir, nome), 'utf8'))
    .find((sql) => /jobs_status_check/.test(sql) && /CHECK \(status (IN|= ANY)/.test(sql));
  expect(vigente, 'nenhuma migration define jobs_status_check').toBeDefined();

  const lista = (vigente ?? '').match(/CHECK \(status (?:IN \(|= ANY \(ARRAY\[)([\s\S]*?)[\])]\)/);
  expect(lista, 'CHECK de jobs.status nao reconhecido').not.toBeNull();

  return (lista?.[1] ?? '')
    .split(',')
    .map((valor) => valor.trim().replace(/::text/g, '').replace(/'/g, ''))
    .filter(Boolean);
}

describe('filtro de status dos relatórios', () => {
  it('oferece todos os status que o CHECK de jobs.status aceita', () => {
    const aceitos = statusAceitos();
    const faltando = aceitos.filter((status) => !STATUS_OPTIONS.jobs.includes(status));

    expect(faltando).toEqual([]);
  });

  it('não oferece status que o banco rejeitaria', () => {
    const aceitos = new Set(statusAceitos());
    const invalidos = STATUS_OPTIONS.jobs.filter((status) => !aceitos.has(status));

    expect(invalidos).toEqual([]);
  });

  it('permite filtrar ordens canceladas, que antes não apareciam na lista', () => {
    expect(STATUS_OPTIONS.jobs).toContain('cancelled');
    expect(STATUS_OPTIONS.jobs).toContain('paused');
    expect(STATUS_OPTIONS.jobs).toContain('packaging');
  });

  it('filtra manutenção aprovada, que o banco grava e o filtro não oferecia', () => {
    expect(STATUS_OPTIONS.maintenance_records).toContain('approved');
  });
});