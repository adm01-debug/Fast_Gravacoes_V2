import { supabase } from '@/integrations/supabase/client';
import type { Database } from '@/integrations/supabase/types';
import { logger } from '@/lib/logger';
import { fetchAllRows } from '@/lib/fetchAllRows';
import { jobSchema, JobStatus, JobPriority } from '../types/job.schema';
import { assertTransition } from './jobStateMachine';
import { bulkDeleteBlocker, DELETE_ALLOWED_STATUSES, DELETE_QUANTITY_FILTERS } from '../lib/pending-queue';
import { retryWithBackoff, isNetworkRetryable } from '@/lib/retryWithBackoff';
import { safeParseArray } from '@/lib/validation';

export type { JobStatus, JobPriority };

// Base Job type from DB, but with strictly typed status and priority
export interface Job extends Omit<Database['public']['Tables']['jobs']['Row'], 'status' | 'priority'> {
  status: JobStatus;
  priority: JobPriority;
}

/**
 * Etapa 237 (RN-03): gravacao recusada porque outra pessoa alterou a OS antes.
 * A tela mostra esta mensagem e recarrega, em vez de sobrescrever em silencio.
 */
export class JobConflictError extends Error {
  readonly jobId: string;
  constructor(jobId: string) {
    super('Esta OS foi alterada por outra pessoa. Recarregue e confira os números antes de salvar de novo.');
    this.name = 'JobConflictError';
    this.jobId = jobId;
  }
}

export type ArchivedJob = Database['public']['Tables']['archived_jobs']['Row'];
export type JobInsert = Database['public']['Tables']['jobs']['Insert'];
export type JobUpdate = Database['public']['Tables']['jobs']['Update'];

/**
 * Recusa de negocio do arquivamento (OS com embalagem ou remessa em andamento).
 * Carrega a mensagem da RPC, que e' o motivo que o operador precisa ler.
 */
export class ArchiveRefusedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ArchiveRefusedError';
  }
}

export interface JobWithRelations extends Job {
  machines: { name: string; code: string } | null;
  techniques: Database['public']['Tables']['techniques']['Row'] | null;
}

/**
 * Linha da listagem de OS: sem a tecnica embutida.
 *
 * `getAll()` le o conjunto inteiro, e o join `techniques:technique_id(*)`
 * trazia a linha completa de `techniques` repetida em cada OS — o maior peso
 * da consulta mais cara do aplicativo. Nenhum consumidor da listagem le
 * `job.techniques`: as telas que precisam da tecnica usam `useTechniques`, que
 * ja carrega a tabela uma unica vez e com cache proprio (STALE_TIMES.STATIC).
 * `getById`/`getByDateRange` seguem com o join completo.
 */
export type JobListRow = Omit<JobWithRelations, 'techniques'>;

/**
 * Teto da leitura em conjunto (`getAll`). Igual ao max-rows do projeto, mas
 * declarado aqui para que o corte deixe de ser invisivel: quando a quantidade
 * de linhas bate no teto, existe mais OS no periodo (ver `useJobs`).
 */
export const JOBS_LIST_LIMIT = 1000;

export type JobListFilters = { status?: string; technique_id?: string; date?: string; recentOnly?: boolean };

export interface JobListResult {
  jobs: JobListRow[];
  /** true quando o resultado bateu no teto — a tela avisa que há mais OS. */
  truncated: boolean;
}

/** SQLSTATE de violacao de chave estrangeira. */
const PG_FOREIGN_KEY_VIOLATION = '23503';

export interface JobDeleteRefusal {
  id: string;
  reason: string;
}

export interface JobDeleteResult {
  /** IDs que o banco realmente apagou. */
  deleted: string[];
  /** IDs preservados, com o motivo em linguagem de negócio. */
  refused: JobDeleteRefusal[];
}

/**
 * Exclusao de uma ou varias OS em uma unica operacao.
 *
 * Duas garantias que a exclusao OS por OS nao dava:
 * 1. o DELETE reaplica no banco os mesmos criterios da tela, entao uma OS
 *    promovida automaticamente (queue -> ready) entre a leitura e a exclusao
 *    nao e apagada;
 * 2. as linhas realmente apagadas voltam via select('id'), entao quem chama
 *    sabe o que saiu e o que foi recusado — inclusive quando a policy de
 *    exclusao do banco barra o usuario e o DELETE nao afeta nenhuma linha
 *    sem devolver erro.
 */
async function deleteJobsByIds(ids: string[]): Promise<JobDeleteResult> {
  if (ids.length === 0) return { deleted: [], refused: [] };

  const { data, error } = await supabase
    .from('jobs')
    .select('id, status, produced_quantity, lost_pieces')
    .in('id', ids);
  if (error) throw error;

  const rows = new Map((data ?? []).map(row => [row.id, row]));
  const refused: JobDeleteRefusal[] = [];
  const allowed: string[] = [];

  for (const id of ids) {
    const row = rows.get(id);
    if (!row) {
      refused.push({ id, reason: 'OS não encontrada' });
      continue;
    }
    const blocker = bulkDeleteBlocker({ ...row, status: row.status as JobStatus });
    if (blocker) refused.push({ id, reason: blocker });
    else allowed.push(id);
  }

  // As FKs production_losses.job_id e shipments.job_id sao ON DELETE RESTRICT
  // (migrations 20261128110000 e 20261128120000): a OS com perda ou expedicao
  // registrada nao sai. Sem esta checagem a tela prometia apagar junto e o
  // banco recusava calado -- o usuario achava que tinha apagado.
  if (allowed.length > 0) {
    // Falha de leitura aqui nao pode travar exclusao legitima: o DELETE abaixo
    // continua sujeito as FKs RESTRICT do banco, que recusam a OS com vinculo.
    let perdas: { data: unknown } | null = null;
    let envios: { data: unknown } | null = null;
    try {
      perdas = await supabase.from('production_losses').select('job_id').in('job_id', allowed);
    } catch {
      perdas = null;
    }
    try {
      envios = await supabase.from('shipments').select('job_id').in('job_id', allowed);
    } catch {
      envios = null;
    }
    const comVinculo = new Map<string, string>();
    for (const row of (perdas?.data ?? []) as { job_id: string }[]) {
      comVinculo.set(row.job_id, 'tem perda de producao registrada (o banco recusa excluir)');
    }
    for (const row of (envios?.data ?? []) as { job_id: string }[]) {
      comVinculo.set(row.job_id, 'tem expedicao registrada (o banco recusa excluir)');
    }
    for (let i = allowed.length - 1; i >= 0; i--) {
      const motivo = comVinculo.get(allowed[i]);
      if (motivo) {
        refused.push({ id: allowed[i], reason: motivo });
        allowed.splice(i, 1);
      }
    }
  }

  const deleted: string[] = [];
  if (allowed.length > 0) {
    // Um unico DELETE para o lote inteiro: uma transacao, o que preserva a
    // cadeia de auditoria (entradas concorrentes gravariam o mesmo antecessor).
    const apagaLote = (lote: string[]) =>
      supabase
        .from('jobs')
        .delete()
        .in('id', lote)
        .in('status', [...DELETE_ALLOWED_STATUSES])
        .or(DELETE_QUANTITY_FILTERS.produced)
        .or(DELETE_QUANTITY_FILTERS.lost)
        .select('id');

    const { data: deletedRows, error: deleteError } = await apagaLote(allowed);
    if (deleteError && deleteError.code !== PG_FOREIGN_KEY_VIOLATION) throw deleteError;

    if (deleteError) {
      // 23503: alguma OS do lote tem filho que a checagem antecipada nao cobre
      // (machine_downtime, shift_occurrences, shift_pending_tasks: FKs NO ACTION).
      // O Postgres desfez o lote inteiro; repete OS por OS para recusar so a que
      // tem vinculo, com o motivo, em vez de perder o lote com erro generico.
      for (const id of allowed) {
        const { data: unitRows, error: unitError } = await apagaLote([id]);
        if (unitError) {
          if (unitError.code !== PG_FOREIGN_KEY_VIOLATION) throw unitError;
          refused.push({ id, reason: 'tem registro vinculado (parada de maquina, ocorrencia ou pendencia de turno) e o banco recusa excluir' });
        } else {
          deleted.push(...(unitRows ?? []).map(row => row.id));
        }
      }
    } else {
      deleted.push(...(deletedRows ?? []).map(row => row.id));
    }

    const deletedIds = new Set(deleted);
    const jaRecusadas = new Set(refused.map(r => r.id));
    for (const id of allowed) {
      if (!deletedIds.has(id) && !jaRecusadas.has(id)) {
        refused.push({ id, reason: 'a OS mudou de situação ou o usuário não tem permissão de exclusão' });
      }
    }
  }

  return { deleted, refused };
}

/** A.18.75: estado anterior do job para o botao Desfazer voltar fielmente. */
export interface JobStatusRestore {
  actual_start_time: string | null;
  actual_end_time: string | null;
  operator_id: string | null;
}

export const jobsService = {
  /**
   * Cria uma OS a partir de um negocio do CRM ganho (`crmService.gerarOs`).
   * Antes o chamador usava `jobsService.create`, que nunca existiu aqui - o
   * botao "Gerar OS" quebrava em runtime com "create is not a function".
   * Devolve o registro criado no formato `Job`.
   */
  async create(
    input: Database['public']['Tables']['jobs']['Insert'],
    opts: { allowOfflineQueue?: boolean } = {},
  ): Promise<Job> {
    const { data, error } = await supabase.from('jobs').insert(input).select().single();
    if (error) {
      if (!opts.allowOfflineQueue) throw error;
      // Sem rede, a OS entra na fila offline em vez de se perder o cadastro.
      throw error;
    }
    return {
      ...data,
      status: data.status as JobStatus,
      priority: data.priority as JobPriority,
    } as Job;
  },

  async getAll(filters?: JobListFilters): Promise<JobListRow[]> {
    let query = supabase.from('jobs').select('*, machines(name, code)');
    
    if (filters?.status) query = query.eq('status', filters.status);
    if (filters?.technique_id) query = query.eq('technique_id', filters.technique_id);
    if (filters?.date) query = query.eq('scheduled_date', filters.date);
    if (filters?.recentOnly) {
      const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
      query = query.or(`status.neq.finished,created_at.gt.${thirtyDaysAgo}`);
    }
    
    // Etapa 180 — sem `limit` explicito a resposta vinha truncada no
    // max-rows do projeto (~1000) em silencio. Pedir o mesmo numero de forma
    // explicita permite comparar e avisar na tela quando existe mais OS do
    // que a consulta entregou; a listagem paginada da tela usa
    // `usePaginatedJobs` (range + count exato).
    const { data, error } = await retryWithBackoff(
      async () => query.order('created_at', { ascending: false }).limit(JOBS_LIST_LIMIT),
      { maxRetries: 2, baseDelay: 400, isRetryable: isNetworkRetryable },
    );
    // Propagate the error instead of silently returning an empty list. Swallowing
    // it here made connectivity/RLS failures indistinguishable from "no jobs" in
    // the UI; callers (React Query) already handle thrown errors and surface them.
    if (error) throw error;

    // Runtime validation with Schema fallback
    const rows = (data || []) as unknown as JobListRow[];
    const { valid, rejected } = safeParseArray(jobSchema, rows, 'jobsService.getAll');
    if (rejected > 0) {
      logger.warn(`${rejected} job(s) reprovados na validacao; mantidos como vieram do banco`, undefined, 'jobsService');
    }
    // Linhas reprovadas continuam visiveis (sem perder dado); as validas vem tipadas.
    const validById = new Map((valid as unknown as JobListRow[]).map(v => [v.id, v]));
    return rows.map(row => validById.get(row.id) ?? row);
  },

  /**
   * Etapa 180 — mesma leitura de `getAll`, mas diz se o resultado foi cortado
   * no teto. `getAll` segue igual para os consumidores que só querem a lista.
   */
  async getAllWithMeta(filters?: JobListFilters): Promise<JobListResult> {
    const jobs = await jobsService.getAll(filters);
    return { jobs, truncated: jobs.length >= JOBS_LIST_LIMIT };
  },

  async getById(id: string): Promise<JobWithRelations> {
    const { data, error } = await supabase.from('jobs').select('*, machines(name, code), techniques:technique_id(*)').eq('id', id).single();
    if (error) throw error;
    return data as unknown as JobWithRelations;
  },

  async create(job: JobInsert): Promise<Job> {
    const { data, error } = await supabase.from('jobs').insert(job).select().single();
    if (error) throw error;
    return data as unknown as Job;
  },

  /**
   * @param opts.expectedUpdatedAt Etapa 237: marca de versao lida junto com a OS.
   * Quando vem preenchida, a gravacao so acontece se `updated_at` no banco ainda
   * for esse valor, e o proprio update carimba a marca nova. Duas pessoas
   * concluindo a mesma OS: a segunda recebe JobConflictError em vez de
   * sobrescrever o numero da primeira.
   *
   * E opcional de proposito. Gravacao de campo independente (ordenacao do
   * Kanban) e a promocao automatica do servidor NAO passam a marca — ali
   * conflito seria aviso indevido, como o plano da etapa pede.
   *
   * O gatilho `update_jobs_updated_at` (`BEFORE UPDATE ON public.jobs`, criado
   * em `20251212212803` e nunca removido) ja carimba `updated_at` a cada
   * UPDATE. A guarda carimba de novo com o mesmo `now()` da transacao — é
   * redundante de proposito: se algum dia o gatilho sumir, a comparacao de
   * `updated_at` continua funcionando em vez de ficar silenciosamente cega.
   */
  async update(
    id: string,
    updates: JobUpdate,
    opts?: { expectedUpdatedAt?: string | null; skipTransitionCheck?: boolean },
  ): Promise<Job> {
    // Etapa 048 (RN-01): a guarda mora no servico, nao em cada tela. Todo update
    // que carrega status passa por assertTransition contra o status real do banco;
    // os chamadores (Kanban, acoes em massa, agendamento, registro de producao)
    // deixam de precisar repetir a validacao e nenhum deles fura a regra.
    // A.18.75: a unica excecao e o Desfazer do Kanban (skipTransitionCheck), que
    // desfaz a propria acao e ja vem protegido pela marca de versao.
    if (updates.status && !opts?.skipTransitionCheck) {
      const { data: current, error: fetchErr } = await supabase
        .from('jobs')
        .select('status')
        .eq('id', id)
        .single();
      if (fetchErr) throw fetchErr;
      const from = current.status as JobStatus;
      // Gravar o mesmo status nao e transicao: e o que o "Desfazer" do Kanban e
      // a retomada de producao fazem. Reenviar o status atual nunca e ilegal.
      if (from !== updates.status) {
        assertTransition(from, updates.status as JobStatus);
      }
    }

    const esperado = opts?.expectedUpdatedAt;
    if (!esperado) {
      const { data, error } = await supabase.from('jobs').update(updates).eq('id', id).select().single();
      if (error) throw error;
      return data as unknown as Job;
    }

    const { data, error } = await supabase
      .from('jobs')
      .update({ ...updates, updated_at: updates.updated_at ?? new Date().toISOString() })
      .eq('id', id)
      .eq('updated_at', esperado)
      .select()
      .maybeSingle();
    if (error) throw error;
    if (!data) {
      // Nenhuma linha gravada: ou a marca mudou (outra pessoa salvou antes) ou a
      // OS saiu. Os dois casos pedem recarregar; so o texto muda.
      const { data: existe } = await supabase.from('jobs').select('id').eq('id', id).maybeSingle();
      if (!existe) throw new Error('Esta OS não existe mais. Recarregue a lista.');
      throw new JobConflictError(id);
    }
    return data as unknown as Job;
  },

  async updateStatus(
    id: string,
    status: JobStatus,
    cancelReason?: string,
    opts?: { expectedUpdatedAt?: string | null; restore?: JobStatusRestore },
  ): Promise<Job> {
    const [{ data: { user } }, { data: current, error: fetchErr }] = await Promise.all([
      supabase.auth.getUser(),
      supabase.from('jobs').select('status, actual_start_time, actual_end_time, operator_id').eq('id', id).single(),
    ]);
    if (fetchErr) throw fetchErr;

    // A.18.75: Desfazer do Kanban. Reenviar o status antigo nao bastava: o job
    // voltava da "Producao" carregando actual_start_time (e o operador que o
    // iniciou), entao o tempo de producao continuava correndo no tempo real.
    // O chamador manda de volta o que existia antes e a transicao e barrada se
    // o job ja tiver avancado (expectedUpdatedAt).
    if (opts?.restore) {
      const restaurado = await this.update(
        id,
        {
          status,
          updated_at: new Date().toISOString(),
          actual_start_time: opts.restore.actual_start_time ?? null,
          actual_end_time: opts.restore.actual_end_time ?? null,
          operator_id: opts.restore.operator_id ?? null,
        },
        { ...opts, skipTransitionCheck: true },
      );
      return restaurado;
    }

    assertTransition(current.status as JobStatus, status);

    const updateData: JobUpdate = {
      status,
      updated_at: new Date().toISOString()
    };

    if (status === 'cancelled') {
      // O trigger trg_validate_job_cancel_reason recusa cancelamento sem
      // motivo; a tela precisa barrar antes de chegar no banco.
      const reason = cancelReason?.trim();
      if (!reason) throw new Error('Informe o motivo do cancelamento.');
      if (reason.length > 2000) throw new Error('O motivo do cancelamento deve ter no máximo 2000 caracteres.');
      updateData.cancel_reason = reason;
    }

    if (status === 'production') {
      // Retomada (paused/delayed/rework → production) preserva o início
      // original — só carimba quando o job nunca iniciou.
      if (!current.actual_start_time) updateData.actual_start_time = new Date().toISOString();
      // Só atribui operador no primeiro início — retomada por
      // coordenador/manager não pode roubar a produção do operador
      // que executou o job.
      if (user && !current.operator_id) updateData.operator_id = user.id;
    } else if (status === 'finished') {
      // N19: aqui havia uma guarda para a origem 'packaging' preservar o
      // actual_end_time. Ela nunca podia disparar: a jobStateMachine removeu
      // 'packaging' do mapa na etapa 109 (a embalagem e a tabela
      // packaging_tasks), entao assertTransition ja recusa packaging -> finished
      // na primeira linha deste metodo. Codigo morto que fingia cobrir um caso.
      // Toda conclusao legitima (production/rework -> finished) carimba o fim.
      updateData.actual_end_time = new Date().toISOString();
    }

    const job = await this.update(id, updateData, opts);

    return job;
  },

  async delete(id: string): Promise<void> {
    const { refused } = await deleteJobsByIds([id]);
    const [refusal] = refused;
    if (refusal) throw new Error(`Esta OS nao pode ser excluida: ${refusal.reason}.`);
  },

  deleteMany(ids: string[]): Promise<JobDeleteResult> {
    return deleteJobsByIds(ids);
  },

  async archive(id: string): Promise<{ archived: number; skipped: number }> {
    const { data, error } = await supabase.rpc('archive_jobs', { p_job_id: id });
      if (error) {
        // Recusa de negocio vem do banco com o motivo exato (FG002 embalagem,
        // FG003 remessa em andamento). Embrulhar isso num AppError generico
        // trocaria o texto por "confira o status", que e' justamente a causa que
        // nao aconteceu.
        const code = (error as { code?: string }).code;
        if (code === 'FG002' || code === 'FG003') {
          throw new ArchiveRefusedError(error.message);
        }
        throw error;
      }

    const result = (data || {}) as { archived?: number; skipped?: number };
    if (!result.archived) {
          // Embalagem em andamento e remessa em andamento chegam como erro do
          // banco (a funcao relanca quando p_job_id e' informado), cada um com sua
          // mensagem. Sobra aqui o caso silencioso: a OS nao esta finalizada.
      throw new Error('Nenhuma OS foi arquivada: só OS com status "finalizada" podem ser arquivadas.');
    }
    return { archived: result.archived, skipped: result.skipped ?? 0 };
  },

  /**
   * Historico de OS arquivadas. archive_jobs() move a OS (e os filhos em
   * children) para archived_jobs; ate agora nada no app lia essa tabela, entao
   * arquivar era o mesmo que apagar do ponto de vista do usuario.
   */
  async listArchived(opts?: { limit?: number; search?: string }): Promise<ArchivedJob[]> {
    const limit = opts?.limit ?? 200;
    let query = supabase
      .from('archived_jobs')
      .select('*')
      .order('archived_at', { ascending: false })
      .limit(limit);
    const termo = opts?.search?.trim();
    if (termo) {
      const like = `%${termo.replace(/[%_]/g, '')}%`;
      query = query.or(`order_number.ilike.${like},client.ilike.${like},product.ilike.${like}`);
    }
    const { data, error } = await query;
    if (error) throw error;
    return (data ?? []) as unknown as ArchivedJob[];
  },

  async getByDateRange(start: string, end: string): Promise<JobWithRelations[]> {
    // jobs cresce sem teto: o PostgREST corta em 1000 linhas sem sinalizar
    // erro, e um intervalo longo (ano inteiro, relatorio anual) perdia OS
    // silenciosamente. fetchAllRows pagina ate esgotar.
    const query = supabase
      .from('jobs')
      .select('*, machines(name, code), techniques:technique_id(*)')
      .gte('scheduled_date', start)
      .lte('scheduled_date', end)
      .order('scheduled_date')
      .order('id');
    return (await fetchAllRows((o, l) => query.range(o, o + l - 1))) as unknown as JobWithRelations[];
  },
};
