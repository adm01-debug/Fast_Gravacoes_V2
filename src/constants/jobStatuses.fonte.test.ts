import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { JOB_STATUSES, MACHINE_BLOCKING_STATUSES } from './index';
import { jobStatusSchema } from '@/features/jobs/types/job.schema';

/**
 * AT.64 — `JobStatus` já teve quatro definições paralelas e por isso
 * `packaging` (que existe no enum do banco) ficava de fora em umas e dentro
 * em outras. Estes testes travam a fonte única.
 */
describe('AT.64 — fonte única de JobStatus', () => {
  it('o formulário aceita exatamente os status canônicos', () => {
    expect([...jobStatusSchema.options].sort()).toEqual([...Object.values(JOB_STATUSES)].sort());
  });

  it('packaging entra na lista canônica e continua bloqueando a máquina', () => {
    expect(JOB_STATUSES.PACKAGING).toBe('packaging');
    expect(MACHINE_BLOCKING_STATUSES).toContain('packaging');
    expect(MACHINE_BLOCKING_STATUSES).not.toContain(JOB_STATUSES.FINISHED);
  });

  it('nenhum arquivo repete a união de status literalmente', () => {
    // -E: sem isso o `\|` do grep básico vira "ou" e casa com quase tudo.
    const saida = executarGrep([
      '-rnE',
      "--include=*.ts",
      "--include=*.tsx",
      '\'queue\' *\\| *\'ready\'',
      'src',
    ]);
    // O próprio constants/index.ts usa aspas duplas no objeto JOB_STATUSES;
    // se alguém voltar a escrever a união literal, esta lista aparece aqui.
    expect(saida).toBe('');
  });
});

function executarGrep(args: string[]): string {
  try {
    return execFileSync('grep', args, { encoding: 'utf8' }).trim();
  } catch (erro) {
    const status = (erro as { status?: number }).status;
    if (status === 1) return '';
    throw erro;
  }
}
