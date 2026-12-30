import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { STATUS_OPTIONS } from './reportBuilder';

const RAIZ = process.cwd();
const MIGRATION_STATUS_JOBS = 'supabase/migrations/20260723125433_314d8f93-3261-4e54-88c8-c5111249a8dd.sql';

function statusAceitos(): string[] {
  const sql = readFileSync(path.join(RAIZ, MIGRATION_STATUS_JOBS), 'utf8');
  const check = sql.match(/CHECK \(status IN \(([^)]+)\)\)/);
  expect(check).not.toBeNull();

  return (check?.[1] ?? '').split(',').map((valor) => valor.trim().replace(/'/g, ''));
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