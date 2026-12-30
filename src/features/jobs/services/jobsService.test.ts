import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest';
import { jobsService, ArchiveRefusedError } from './jobsService';
import { supabase } from '@/integrations/supabase/client';
import { JobInsert } from './jobsService';
import { logger } from '@/lib/logger';

// Mock Supabase
const { rpcMock } = vi.hoisted(() => ({ rpcMock: vi.fn() }));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    rpc: rpcMock,
    from: vi.fn(() => ({
      select: vi.fn(() => ({
        eq: vi.fn(() => ({
          order: vi.fn(() => ({
            limit: vi.fn(() => ({ data: [], error: null })),
            data: [],
            error: null
          })),
          single: vi.fn(() => ({
            data: null,
            error: null
          }))
        })),
        order: vi.fn(() => ({
          // Etapa 180: getAll encadeia .order().limit()
          limit: vi.fn(() => ({ data: [], error: null })),
          data: [],
          error: null
        })),
        // deleteMany consulta production_losses/shipments por .in(): sem
        // vinculo, lista vazia (as FKs RESTRICT do banco entram depois).
        in: vi.fn(() => ({ data: [], error: null }))
      })),
      insert: vi.fn(() => ({
        select: vi.fn(() => ({
          single: vi.fn(() => ({
            data: { id: '123', status: 'pending' },
            error: null
          }))
        }))
      })),
      update: vi.fn(() => ({
        eq: vi.fn(() => ({
          data: null,
          error: null
        }))
      }))
    }))
  }
}));

describe('jobsService', () => {
  let warnSpy: { mockRestore: () => void } | null = null;

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    // Sem isso, uma assercao que falha deixa o logger silenciado
    // (clearAllMocks limpa o historico, mas nao restaura o spy).
    warnSpy?.mockRestore();
    warnSpy = null;
  });

  it('deve chamar select ao buscar todos os jobs', async () => {
    await jobsService.getAll();
    expect(supabase.from).toHaveBeenCalledWith('jobs');
  });

  it('deve criar um novo job com sucesso', async () => {
    const newJob: JobInsert = { 
      order_number: 'OS-001', 
      client: 'Cliente Teste',
      product: 'Camiseta',
      quantity: 100,
      technique_id: 'tech-1'
    };

    const result = await jobsService.create(newJob);
    expect(result).toEqual({ id: '123', status: 'pending' });
    expect(supabase.from).toHaveBeenCalledWith('jobs');
  });

  it('deve lidar com erros na busca de jobs', async () => {
    // Override mock for this test
    (supabase.from as unknown as { mockReturnValueOnce: (v: unknown) => void }).mockReturnValueOnce({
      select: vi.fn(() => ({
        order: vi.fn(() => ({
          limit: vi.fn(() => ({ data: null, error: new Error('Erro de conexão') })),
          data: null,
          error: new Error('Erro de conexão')
        }))
      }))
    });

    await expect(jobsService.getAll()).rejects.toThrow('Erro de conexão');
  });

  it('arquiva uma OS pela RPC archive_jobs', async () => {
    rpcMock.mockResolvedValue({ data: { archived: 1, skipped: 0 }, error: null });

    await expect(jobsService.archive('job-9')).resolves.toEqual({ archived: 1, skipped: 0 });
    expect(rpcMock).toHaveBeenCalledWith('archive_jobs', { p_job_id: 'job-9' });
  });

  it('falha quando a RPC não arquiva nada', async () => {
    rpcMock.mockResolvedValue({ data: { archived: 0, skipped: 1 }, error: null });

    await expect(jobsService.archive('job-9')).rejects.toThrow(/Nenhuma OS foi arquivada/);
  });

    it('preserva o motivo de negócio quando o arquivamento é recusado', async () => {
      rpcMock.mockResolvedValue({
        data: null,
        error: { code: 'FG003', message: 'OS com remessa em andamento nao pode ser arquivada.' },
      });

      await expect(jobsService.archive('job-9')).rejects.toBeInstanceOf(ArchiveRefusedError);
      await expect(jobsService.archive('job-9')).rejects.toThrow(/remessa em andamento/);
    });

    it('não trata erro de infraestrutura como recusa de negócio', async () => {
      rpcMock.mockResolvedValue({
        data: null,
        error: { code: '42501', message: 'permission denied' },
      });

      await expect(jobsService.archive('job-9')).rejects.not.toBeInstanceOf(ArchiveRefusedError);
    });

      it('mantém produced_quantity e lost_pieces depois da validação do schema', async () => {
        (supabase.from as unknown as ReturnType<typeof vi.fn>).mockReturnValueOnce({
          select: () => ({
            order: () => ({
              limit: () => ({ data: [{
                id: '11111111-1111-4111-8111-111111111111',
                order_number: 'PED-9', client: 'Cliente', product: 'Caneca', quantity: 10,
                technique_id: '22222222-2222-4222-8222-222222222222',
                priority: 'medium', status: 'queue', estimated_duration: 60,
                produced_quantity: 40, lost_pieces: 2,
              }], error: null }),
              data: [{
                id: '11111111-1111-4111-8111-111111111111',
                order_number: 'PED-9', client: 'Cliente', product: 'Caneca', quantity: 10,
                technique_id: '22222222-2222-4222-8222-222222222222',
                priority: 'medium', status: 'queue', estimated_duration: 60,
                produced_quantity: 40, lost_pieces: 2,
              }],
              error: null,
            }),
          }),
        });

        const [job] = await jobsService.getAll();
        expect(job.produced_quantity).toBe(40);
        expect(job.lost_pieces).toBe(2);
      });

      it('devolve a OS com a técnica textual e as relações da consulta', async () => {
        (supabase.from as unknown as ReturnType<typeof vi.fn>).mockReturnValueOnce({
          select: () => ({
            order: () => ({
              limit: () => ({ data: [{
                id: '66666666-6666-4666-8666-666666666666',
                order_number: 'PED-11', client: 'Cliente', product: 'Caneca', quantity: 10,
                technique_id: 'bordado', machine_id: null,
                priority: 'medium', status: 'queue', estimated_duration: 520,
                created_at: '2026-11-25T12:00:00.000Z',
                machines: { name: 'Bordado 1', code: 'BRD1' },
              }], error: null }),
              data: [{
                id: '66666666-6666-4666-8666-666666666666',
                order_number: 'PED-11', client: 'Cliente', product: 'Caneca', quantity: 10,
                technique_id: 'bordado', machine_id: null,
                priority: 'medium', status: 'queue', estimated_duration: 520,
                created_at: '2026-11-25T12:00:00.000Z',
                machines: { name: 'Bordado 1', code: 'BRD1' },
              }],
              error: null,
            }),
          }),
        });

        warnSpy = vi.spyOn(logger, 'warn').mockImplementation(() => undefined);
        const [job] = await jobsService.getAll();
        const linha = job as unknown as Record<string, unknown>;
        expect(linha.technique_id).toBe('bordado');
        expect(linha.machines).toEqual({ name: 'Bordado 1', code: 'BRD1' });
        // A linha original tambem passaria no teste acima quando o safeParse falha
        // (o fallback devolve a row crua), entao o aviso de validacao e a prova de
        // que a validacao realmente passou.
        expect(warnSpy).not.toHaveBeenCalled();
      });

      // Etapa 180 (PERF-04): a listagem pede so' a maquina. O join
      // `techniques:technique_id(*)` repetia a linha inteira de `techniques` em
      // cada OS, e nenhum consumidor da lista le `job.techniques`.
      it('nao pede a tecnica inteira por OS na listagem', async () => {
        const selectSpy = vi.fn(() => ({
          order: () => ({ limit: () => ({ data: [], error: null }) }),
        }));
        (supabase.from as unknown as ReturnType<typeof vi.fn>).mockReturnValueOnce({ select: selectSpy });

        await jobsService.getAll();

        expect(selectSpy).toHaveBeenCalledWith('*, machines(name, code)');
      });

      it('avisa quando a tecnica esta ausente na linha do banco', async () => {
        (supabase.from as unknown as ReturnType<typeof vi.fn>).mockReturnValueOnce({
          select: () => ({
            order: () => ({
              limit: () => ({ data: [{
                id: '77777777-7777-4777-8777-777777777777',
                order_number: 'PED-12', client: 'Cliente', product: 'Caneca', quantity: 10,
                technique_id: '', machine_id: null,
                priority: 'medium', status: 'queue', estimated_duration: 60,
              }], error: null }),
              data: [{
                id: '77777777-7777-4777-8777-777777777777',
                order_number: 'PED-12', client: 'Cliente', product: 'Caneca', quantity: 10,
                technique_id: '', machine_id: null,
                priority: 'medium', status: 'queue', estimated_duration: 60,
              }],
              error: null,
            }),
          }),
        });

        warnSpy = vi.spyOn(logger, 'warn').mockImplementation(() => undefined);
        await jobsService.getAll();
        // Aviso agregado (1 log por leitura, em vez de 1 por linha reprovada)
        expect(warnSpy).toHaveBeenCalledWith(
          expect.stringContaining('1 job(s) reprovados'),
          undefined,
          'jobsService',
        );
      });

      it('recusa a exclusao de OS com producao registrada no proprio servico', async () => {
        const fromMock = supabase.from as unknown as ReturnType<typeof vi.fn>;
        fromMock.mockReturnValueOnce({
          select: () => ({
            in: () => ({
              data: [{ id: '33333333-3333-4333-8333-333333333333', status: 'queue', produced_quantity: 12, lost_pieces: 0 }],
              error: null,
            }),
          }),
        });

        await expect(jobsService.delete('33333333-3333-4333-8333-333333333333')).rejects.toThrow(/nao pode ser excluida/);
      });

      it('exclui a OS sem producao e com status permitido', async () => {
        const fromMock = supabase.from as unknown as ReturnType<typeof vi.fn>;
        const id = '44444444-4444-4444-8444-444444444444';
        const chain = {
          in: vi.fn(),
          or: vi.fn(),
          select: vi.fn(() => ({ data: [{ id }], error: null })),
        };
        chain.in.mockReturnValue(chain);
        chain.or.mockReturnValue(chain);
        const deleteSpy = vi.fn(() => chain);

        // 1a consulta: a OS. As duas seguintes checam vinculo em
        // production_losses/shipments (FKs RESTRICT) -- sem vinculo elas voltam
        // vazias e a exclusao segue normalmente.
        fromMock.mockReturnValueOnce({
          select: () => ({
            in: () => ({
              data: [{ id, status: 'queue', produced_quantity: 0, lost_pieces: 0 }],
              error: null,
            }),
          }),
        });
        fromMock.mockReturnValueOnce({ select: () => ({ in: () => ({ data: [], error: null }) }) });
        fromMock.mockReturnValueOnce({ select: () => ({ in: () => ({ data: [], error: null }) }) });
        fromMock.mockReturnValueOnce({ delete: deleteSpy });

        await jobsService.delete(id);

        expect(deleteSpy).toHaveBeenCalled();
        expect(chain.in).toHaveBeenCalledWith('id', [id]);
      });

      it('nao anuncia exclusao quando o banco nao apaga nenhuma linha', async () => {
        // Operador sem permissao de exclusao: a policy filtra as linhas, o DELETE
        // termina sem erro e antes disso a tela contava como exclusao concluida.
        const fromMock = supabase.from as unknown as ReturnType<typeof vi.fn>;
        const id = '55555555-5555-4555-8555-555555555555';
        const chain = {
          in: vi.fn(),
          or: vi.fn(),
          select: vi.fn(() => ({ data: [], error: null })),
        };
        chain.in.mockReturnValue(chain);
        chain.or.mockReturnValue(chain);

        // 1a consulta: a OS. As duas seguintes checam vinculo em
        // production_losses/shipments (FKs RESTRICT) -- sem vinculo elas voltam
        // vazias e a exclusao segue normalmente.
        fromMock.mockReturnValueOnce({
          select: () => ({
            in: () => ({
              data: [{ id, status: 'queue', produced_quantity: 0, lost_pieces: 0 }],
              error: null,
            }),
          }),
        });
        fromMock.mockReturnValueOnce({ select: () => ({ in: () => ({ data: [], error: null }) }) });
        fromMock.mockReturnValueOnce({ select: () => ({ in: () => ({ data: [], error: null }) }) });
        fromMock.mockReturnValueOnce({ delete: () => chain });

        const result = await jobsService.deleteMany([id]);

        expect(result.deleted).toEqual([]);
        expect(result.refused).toEqual([
          { id, reason: 'a OS mudou de situação ou o usuário não tem permissão de exclusão' },
        ]);
      });

      it('recusa a OS com perda de producao registrada antes de tentar apagar', async () => {
        // FKs RESTRICT (20261128110000/20261128120000): o banco recusaria a OS
        // e a tela contava como apagada. A checagem antecipada diz o motivo.
        const fromMock = supabase.from as unknown as ReturnType<typeof vi.fn>;
        const id = '66666666-6666-4666-8666-666666666666';
        fromMock.mockReturnValueOnce({
          select: () => ({
            in: () => ({
              data: [{ id, status: 'queue', produced_quantity: 0, lost_pieces: 0 }],
              error: null,
            }),
          }),
        });
        fromMock.mockReturnValueOnce({ select: () => ({ in: () => ({ data: [{ job_id: id }], error: null }) }) });
        fromMock.mockReturnValueOnce({ select: () => ({ in: () => ({ data: [], error: null }) }) });

        const result = await jobsService.deleteMany([id]);

        expect(result.deleted).toEqual([]);
        expect(result.refused[0].id).toBe(id);
        expect(result.refused[0].reason).toMatch(/perda de producao/);
      });

      it('recusa a OS com expedicao registrada antes de tentar apagar', async () => {
        const fromMock = supabase.from as unknown as ReturnType<typeof vi.fn>;
        const id = '77777777-7777-4777-8777-777777777778';
        fromMock.mockReturnValueOnce({
          select: () => ({
            in: () => ({
              data: [{ id, status: 'queue', produced_quantity: 0, lost_pieces: 0 }],
              error: null,
            }),
          }),
        });
        fromMock.mockReturnValueOnce({ select: () => ({ in: () => ({ data: [], error: null }) }) });
        fromMock.mockReturnValueOnce({ select: () => ({ in: () => ({ data: [{ job_id: id }], error: null }) }) });

        const result = await jobsService.deleteMany([id]);

        expect(result.deleted).toEqual([]);
        expect(result.refused[0].reason).toMatch(/expedicao/);
      });

      it('nao trava a exclusao quando a checagem de vinculo falha', async () => {
        // Falha de leitura das tabelas filhas nao pode impedir exclusao
        // legitima: o DELETE segue sujeito as FKs do banco.
        const fromMock = supabase.from as unknown as ReturnType<typeof vi.fn>;
        const id = '88888888-8888-4888-8888-888888888888';
        const chain = { in: vi.fn(), or: vi.fn(), select: vi.fn(() => ({ data: [{ id }], error: null })) };
        chain.in.mockReturnValue(chain);
        chain.or.mockReturnValue(chain);
        fromMock.mockReturnValueOnce({
          select: () => ({
            in: () => ({
              data: [{ id, status: 'queue', produced_quantity: 0, lost_pieces: 0 }],
              error: null,
            }),
          }),
        });
        fromMock.mockReturnValueOnce({ select: () => { throw new Error('sem permissao'); } });
        fromMock.mockReturnValueOnce({ select: () => { throw new Error('sem permissao'); } });
        fromMock.mockReturnValueOnce({ delete: () => chain });

        const result = await jobsService.deleteMany([id]);

        expect(result.deleted).toEqual([id]);
      });

      it('recusa so a OS com filho NO ACTION quando o lote falha com 23503', async () => {
        // machine_downtime/shift_occurrences/shift_pending_tasks nao entram na
        // checagem antecipada: o DELETE em lote falha inteiro com 23503. O servico
        // repete OS por OS e recusa so a que tem vinculo, com motivo.
        const fromMock = supabase.from as unknown as ReturnType<typeof vi.fn>;
        const livre = '99999999-9999-4999-8999-999999999991';
        const presa = '99999999-9999-4999-8999-999999999992';
        const cadeia = (resultado: { data: unknown; error: unknown }) => {
          const chain = { in: vi.fn(), or: vi.fn(), select: vi.fn(() => resultado) };
          chain.in.mockReturnValue(chain);
          chain.or.mockReturnValue(chain);
          return { delete: () => chain };
        };
        fromMock.mockReturnValueOnce({
          select: () => ({
            in: () => ({
              data: [
                { id: livre, status: 'queue', produced_quantity: 0, lost_pieces: 0 },
                { id: presa, status: 'queue', produced_quantity: 0, lost_pieces: 0 },
              ],
              error: null,
            }),
          }),
        });
        fromMock.mockReturnValueOnce({ select: () => ({ in: () => ({ data: [], error: null }) }) });
        fromMock.mockReturnValueOnce({ select: () => ({ in: () => ({ data: [], error: null }) }) });
        fromMock.mockReturnValueOnce(cadeia({ data: null, error: { code: '23503', message: 'fk' } }));
        fromMock.mockReturnValueOnce(cadeia({ data: [{ id: livre }], error: null }));
        fromMock.mockReturnValueOnce(cadeia({ data: null, error: { code: '23503', message: 'fk' } }));

        const result = await jobsService.deleteMany([livre, presa]);

        expect(result.deleted).toEqual([livre]);
        expect(result.refused).toHaveLength(1);
        expect(result.refused[0].id).toBe(presa);
        expect(result.refused[0].reason).toMatch(/vinculado/);
      });

      it('propaga erro de banco que nao e violacao de FK', async () => {
        const fromMock = supabase.from as unknown as ReturnType<typeof vi.fn>;
        const id = '99999999-9999-4999-8999-999999999993';
        const chain = { in: vi.fn(), or: vi.fn(), select: vi.fn(() => ({ data: null, error: { code: '42501', message: 'negado' } })) };
        chain.in.mockReturnValue(chain);
        chain.or.mockReturnValue(chain);
        fromMock.mockReturnValueOnce({
          select: () => ({ in: () => ({ data: [{ id, status: 'queue', produced_quantity: 0, lost_pieces: 0 }], error: null }) }),
        });
        fromMock.mockReturnValueOnce({ select: () => ({ in: () => ({ data: [], error: null }) }) });
        fromMock.mockReturnValueOnce({ select: () => ({ in: () => ({ data: [], error: null }) }) });
        fromMock.mockReturnValueOnce({ delete: () => chain });

        await expect(jobsService.deleteMany([id])).rejects.toMatchObject({ code: '42501' });
      });
});
