import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { STATUS_OPTIONS } from './reportBuilder';

const RAIZ = process.cwd();
const MIGRATION_STATUS_JOBS = 'supabase/migrations/20261223170000_prazo_despacho_e_esperas_validar_transicao_de_os_no_banco.sql';

function statusAceitos(): string[] {
  const sql = readFileSync(path.join(RAIZ, MIGRATION_STATUS_JOBS), 'utf8');
  // A migration atual grava o CHECK como `status = ANY (ARRAY[...])`; a forma
  // anterior usava `status IN (...)`. Aceitar as duas evita quebrar o teste a
  // cada reescrita equivalente da constraint.
  const check =
    sql.match(/CHECK \(status = ANY \(ARRAY\[([\s\S]+?)\]\)\)/) ??
    sql.match(/CHECK \(status IN \(([\s\S]+?)\)\)/);
  expect(check).not.toBeNull();

  return (check?.[1] ?? '')
    .replace(/--[^\n]*/g, '')
    .replace(/::text/g, '')
    .split(',')
    .map((valor) => valor.trim().replace(/'/g, ''))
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