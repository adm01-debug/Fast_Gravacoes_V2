import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { JOB_STATUSES, MACHINE_BLOCKING_STATUSES } from './index';

/**
 * Etapa 053 (RN-08): aplicativo e banco precisam concordar sobre qual OS ocupa
 * o horário da máquina.
 *
 * O aplicativo decide por `MACHINE_BLOCKING_STATUSES`; o banco decide dentro de
 * `public.check_job_overlap`, usada pelo gatilho `trigger_check_job_overlap`.
 * As duas listas já divergiram uma vez: o aplicativo contava `packaging` como
 * ocupante e o banco não, e o desencontro só apareceria quando existisse uma OS
 * de embalagem com horário — situação que ainda não tinha nenhum registro.
 *
 * Aqui a definição mais recente da função é lida das migrations (é a que
 * `supabase db push` aplica) e comparada com a lista do aplicativo.
 */

const MIGRATIONS = 'supabase/migrations';
const STATUS_SEM_HORARIO = ['cancelled', 'finished'];

/** A definição que vale em produção é a da última migration que a redefiniu. */
function ultimaDefinicao(): string {
  const arquivos = readdirSync(MIGRATIONS)
    .filter((nome) => nome.endsWith('.sql'))
    .sort(); // prefixo é a data, então ordem lexicográfica = ordem de aplicação
  for (let i = arquivos.length - 1; i >= 0; i -= 1) {
    const sql = readFileSync(`${MIGRATIONS}/${arquivos[i]}`, 'utf8');
    if (/FUNCTION\s+public\.check_job_overlap/i.test(sql)) return sql;
  }
  throw new Error('nenhuma migration define public.check_job_overlap()');
}

describe("quem ocupa o horário da máquina (etapa 053)", () => {
  it('no aplicativo, concluída e cancelada liberam o horário e embalagem ocupa', () => {
    expect(MACHINE_BLOCKING_STATUSES).not.toContain(JOB_STATUSES.FINISHED);
    expect(MACHINE_BLOCKING_STATUSES).not.toContain(JOB_STATUSES.CANCELLED);
    expect(MACHINE_BLOCKING_STATUSES).toContain('packaging');
  });

  it('o banco conta como ocupante exatamente o mesmo conjunto do aplicativo', () => {
    const sql = ultimaDefinicao();

    // A contagem de sobreposição no banco precisa excluir o mesmo conjunto.
    const contagem = /status\s+NOT\s+IN\s*\(([^)]*)\)/i.exec(sql);
    expect(contagem, 'a contagem de sobreposição não tem cláusula de status').not.toBeNull();
    const excluidos = contagem![1]
      .split(',')
      .map((s) => s.trim().replace(/^'|'$/g, ''))
      .filter(Boolean);

    // O atalho do gatilho ("esta OS ocupa?") precisa usar a mesma lista.
    const atalho = /NEW\.status\s+IN\s*\(([^)]*)\)\s*THEN\s*\n\s*RETURN\s+NEW/is.exec(sql);
    expect(atalho, 'o gatilho não tem verificação de status da própria OS').not.toBeNull();
    const liberados = atalho![1]
      .split(',')
      .map((s) => s.trim().replace(/^'|'$/g, ''))
      .filter(Boolean);

    expect(excluidos).toEqual(liberados);

    // E o conjunto liberado no banco tem de ser o mesmo que o aplicativo libera.
    const appLibera = Object.values(JOB_STATUSES).filter(
      (status) => !MACHINE_BLOCKING_STATUSES.includes(status),
    );
    expect(liberados.sort()).toEqual([...appLibera].sort());
    // A regra de negocio e' literal: so concluida e cancelada liberam o horario.
    expect(liberados.sort()).toEqual([...STATUS_SEM_HORARIO].sort());
  });
});
