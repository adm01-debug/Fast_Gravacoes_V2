import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it, expect } from 'vitest';
import { getValidTransitions } from './jobStateMachine';
import type { JobStatus } from '../types/job.schema';

/**
 * R1.3: o mapa de transicoes existe em duas copias que precisam andar juntas,
 * o TypeScript (jobStateMachine.ts) e o gatilho trg_validar_transicao_status_os
 * (migration F109). A propria migration promete um teste de contrato; sem ele,
 * mudar so um dos lados reabre o buraco "UPDATE direto no banco ignora a regra".
 */
const dirMigrations = join(process.cwd(), 'supabase', 'migrations');

function mapaDoBanco(): Record<string, string[]> {
  // A F109 existe em duas versoes identicas; vale a ultima aplicada.
  const arquivos = readdirSync(dirMigrations)
    .filter((f) => f.includes('validar_transicao_de_os_no_banco'))
    .sort();
  expect(arquivos.length).toBeGreaterThan(0);
  const sql = readFileSync(join(dirMigrations, arquivos[arquivos.length - 1]), 'utf8');

  const mapa: Record<string, string[]> = {};
  const re = /WHEN\s+'([a-z_]+)'\s+THEN\s+ARRAY\[([^\]]*)\]/g;
  for (const m of sql.matchAll(re)) {
    mapa[m[1]] = [...m[2].matchAll(/'([a-z_]+)'/g)].map((x) => x[1]);
  }
  return mapa;
}

describe('jobStateMachine x trigger do banco (R1.3)', () => {
  const banco = mapaDoBanco();

  it('o gatilho cobre todos os status do mapa do TypeScript', () => {
    expect(Object.keys(banco).sort()).toEqual(
      ['cancelled', 'delayed', 'finished', 'paused', 'production', 'queue', 'ready', 'rework', 'scheduled', 'waiting_art', 'waiting_material'],
    );
  });

  it.each(Object.keys(mapaDoBanco()))('transicoes a partir de %s sao iguais nas duas copias', (origem) => {
    expect([...getValidTransitions(origem as JobStatus)].sort()).toEqual([...banco[origem]].sort());
  });

  it('finished e terminal nas duas copias (finished -> cancelled recusado)', () => {
    expect(getValidTransitions('finished' as JobStatus)).toEqual([]);
    expect(banco.finished).toEqual([]);
  });
});
