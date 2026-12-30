import { describe, it, expect, vi, beforeEach } from 'vitest';

type Filtro = [string, unknown];

const estado = {
  filtros: [] as Filtro[],
  payload: null as Record<string, unknown> | null,
  linhaGravada: null as Record<string, unknown> | null,
  linhaAindaExiste: true as boolean,
  selectsDeExistencia: 0,
};

vi.mock('@/lib/logger', () => ({ logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() } }));
vi.mock('@/lib/edgeFunctionFetch', () => ({ edgeFunctionFetch: vi.fn(() => Promise.resolve({})) }));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    auth: { getUser: () => Promise.resolve({ data: { user: { id: 'u1' } } }) },
    from: () => ({
      update: (payload: Record<string, unknown>) => {
        estado.payload = payload;
        const cadeia: Record<string, unknown> = {
          eq: (coluna: string, valor: unknown) => {
            estado.filtros.push([coluna, valor]);
            return cadeia;
          },
          select: () => ({
            single: () => Promise.resolve({ data: estado.linhaGravada, error: null }),
            maybeSingle: () => Promise.resolve({ data: estado.linhaGravada, error: null }),
          }),
        };
        return cadeia;
      },
      select: () => ({
        eq: () => ({
          single: () => Promise.resolve({ data: { status: 'production', actual_start_time: '2026-01-01T00:00:00Z', actual_end_time: null, operator_id: 'u1' }, error: null }),
          maybeSingle: () => {
            estado.selectsDeExistencia += 1;
            return Promise.resolve({ data: estado.linhaAindaExiste ? { id: 'job-1' } : null, error: null });
          },
        }),
      }),
    }),
  },
}));

import { jobsService, JobConflictError } from './jobsService';

const MARCA = '2026-12-02T10:00:00.000Z';

describe('jobsService.update — concorrência otimista (etapa 237)', () => {
  beforeEach(() => {
    estado.filtros = [];
    estado.payload = null;
    estado.linhaGravada = { id: 'job-1', status: 'production', updated_at: '2026-12-02T11:00:00.000Z' };
    estado.linhaAindaExiste = true;
    estado.selectsDeExistencia = 0;
  });

  it('sem marca de versão grava como antes: nenhum filtro por updated_at e nenhum carimbo', async () => {
    await jobsService.update('job-1', { notes: 'x' });

    expect(estado.filtros).toEqual([['id', 'job-1']]);
    expect(estado.payload).toEqual({ notes: 'x' });
    expect(estado.payload).not.toHaveProperty('updated_at');
  });

  it('com marca de versão filtra por ela e carimba a marca nova', async () => {
    await jobsService.update('job-1', { produced_quantity: 10 }, { expectedUpdatedAt: MARCA });

    expect(estado.filtros).toEqual([
      ['id', 'job-1'],
      ['updated_at', MARCA],
    ]);
    expect(estado.payload?.produced_quantity).toBe(10);
    // A marca precisa ser carimbada pela propria gravacao: `jobs` nao tem gatilho
    // que mantenha updated_at, so o default de INSERT.
    expect(typeof estado.payload?.updated_at).toBe('string');
    expect(estado.payload?.updated_at).not.toBe(MARCA);
  });

  it('nenhuma linha gravada com a OS ainda existindo = conflito, não sucesso', async () => {
    estado.linhaGravada = null;
    estado.linhaAindaExiste = true;

    await expect(
      jobsService.update('job-1', { produced_quantity: 10 }, { expectedUpdatedAt: MARCA }),
    ).rejects.toBeInstanceOf(JobConflictError);
    expect(estado.selectsDeExistencia).toBe(1);
  });

  it('a mensagem do conflito diz o que fazer, em português', async () => {
    estado.linhaGravada = null;
    await expect(
      jobsService.update('job-1', { produced_quantity: 10 }, { expectedUpdatedAt: MARCA }),
    ).rejects.toThrow(/alterada por outra pessoa.*[Rr]ecarregue/);
  });

  it('nenhuma linha gravada e OS apagada = mensagem de OS inexistente, não conflito', async () => {
    estado.linhaGravada = null;
    estado.linhaAindaExiste = false;

    await expect(
      jobsService.update('job-1', { produced_quantity: 10 }, { expectedUpdatedAt: MARCA }),
    ).rejects.toThrow(/não existe mais/);
  });

  it('updateStatus repassa a marca para o update', async () => {
    await jobsService.updateStatus('job-1', 'finished', undefined, { expectedUpdatedAt: MARCA });

    expect(estado.filtros).toEqual([
      ['id', 'job-1'],
      ['updated_at', MARCA],
    ]);
    expect(estado.payload?.status).toBe('finished');
  });

  // A.18.75: Desfazer do Kanban precisa devolver o job ao estado anterior
  // inteiro (status + cronometro + operador), nao so o rotulo da coluna.
  it('restore devolve status, inicio, fim e operador do estado anterior', async () => {
    await jobsService.updateStatus('job-1', 'scheduled', undefined, {
      expectedUpdatedAt: MARCA,
      restore: { actual_start_time: null, actual_end_time: null, operator_id: null },
    });

    expect(estado.payload).toMatchObject({
      status: 'scheduled',
      actual_start_time: null,
      actual_end_time: null,
      operator_id: null,
    });
    expect(estado.filtros).toContainEqual(['updated_at', MARCA]);
  });
});
