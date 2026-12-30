import { supabase } from '@/integrations/supabase/client';
import { logger } from '@/lib/logger';
import { validateFileMagicBytes } from '@/lib/file-validation';
import { compressImage } from '@/lib/imageCompression';
import type {
  PackagingTask,
  PackagingTaskStatus,
  DefectTriageForm,
  PackagingRegisterForm,
} from '../types/packaging.schema';

// Fotos de defeito de embalagem: mesma lista do accept do formulario, sem
// HEIC porque o navegador nao entrega o tipo real dele em file-type.
const DEFECT_PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

// Teto de tamanho da foto de defeito. E o mesmo limite do balde
// `production-photos` (10 MB, migration 20261129260000_etapa023_limites_dos_buckets.sql:18):
// sem esta checagem a foto subia inteira pela rede da fabrica para o storage
// recusar no fim, e o operador via um erro do Supabase em vez de saber que a
// foto e grande demais.
export const MAX_DEFECT_PHOTO_BYTES = 10 * 1024 * 1024;

// Supabase generated types don't include the new packaging tables yet.
// Access them through a locally-typed handle to preserve type-safety at the call sites
// without polluting the codebase with `any` casts.
type PgResult = { data: unknown; error: Error | null };
type PgBuilder = {
  select: (cols?: string) => PgBuilder;
  order: (col: string, opts?: { ascending?: boolean }) => PgBuilder;
  eq: (col: string, val: unknown) => PgBuilder;
  in: (col: string, vals: unknown[]) => PgBuilder;
  or: (filter: string) => PgBuilder;
  limit: (count: number) => PgBuilder;
  maybeSingle: () => Promise<PgResult>;
  single: () => Promise<PgResult>;
  then: PromiseLike<PgResult>['then'];
};
type UntypedSupabase = {
  from: (table: string) => {
    select: (cols?: string) => PgBuilder;
    insert: (values: Record<string, unknown> | Record<string, unknown>[]) => PgBuilder;
    update: (values: Record<string, unknown>) => PgBuilder;
  };
};
const db = supabase as unknown as UntypedSupabase;

export interface PackagingTaskWithJob extends PackagingTask {
  jobs?: {
    id: string;
    order_number: string | null;
    client: string | null;
    product: string | null;
    quantity: number | null;
    technique_id: string | null;
    techniques?: { name: string; short_name: string } | null;
  } | null;
}

export interface PackagingDefectRow {
  id: string;
  packaging_task_id: string;
  quantity: number;
  defect_type: string;
  severity: string;
  decision: string;
  photo_url: string | null;
  reported_by: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

/**
 * A.7.3 ? teto explicito da fila de embalagem. Antes de `limit`, a resposta
 * vinha cortada no max-rows do projeto (~1000) sem ninguem saber: a fila
 * parecia ter menos tarefas do que tem. Mesmo tratamento de `getAll` de OS.
 */
export const PACKAGING_QUEUE_LIMIT = 1000;

export const packagingService = {
  async listTasks(filter?: { status?: PackagingTaskStatus | PackagingTaskStatus[] }): Promise<PackagingTaskWithJob[]> {
    let query = db
      .from('packaging_tasks')
      .select('*, jobs:job_id (id, order_number, client, product, quantity, technique_id, techniques:technique_id (name, short_name))')
      .order('created_at', { ascending: false });

    if (filter?.status) {
      if (Array.isArray(filter.status)) {
        query = query.in('status', filter.status);
      } else {
        query = query.eq('status', filter.status);
      }
    }

    const { data, error } = await query.limit(PACKAGING_QUEUE_LIMIT);
    if (error) {
      logger.error('packagingService.listTasks failed', error, 'packagingService');
      throw error;
    }
    return (data ?? []) as PackagingTaskWithJob[];
  },

  /**
   * A.7.3 ? a fila estourou o teto? Alimenta o aviso de lista parcial na tela
   * (mesmo padrao de `JobsTruncationAlert`).
   */
  isQueueTruncated(tasks: PackagingTaskWithJob[] | undefined): boolean {
    return (tasks?.length ?? 0) >= PACKAGING_QUEUE_LIMIT;
  },

  async getTask(id: string): Promise<PackagingTaskWithJob | null> {
    const { data, error } = await db
      .from('packaging_tasks')
      .select('*, jobs:job_id (id, order_number, client, product, quantity, technique_id, techniques:technique_id (name, short_name))')
      .eq('id', id)
      .maybeSingle();
    if (error) {
      logger.error('packagingService.getTask failed', error, 'packagingService');
      throw error;
    }
    return (data as PackagingTaskWithJob) ?? null;
  },

  async assignToMe(taskId: string): Promise<void> {
    // RPC atomica (F-010): assume a tarefa preservando on_hold (defeito critico
    // aguardando coordenador) e valida papel ativo + autorizacao no banco.
    const { error } = await supabase.rpc('assign_packaging_task', { p_task_id: taskId });
    if (error) throw error;
  },

  /**
   * Bulk-assign multiple packaging tasks to a single user.
   * - Overrides current assignee (used for SLA rescue).
   * - Leaves status untouched (does not force in_triage) so an already-in-progress task keeps its state.
   * - Returns the real number of rows updated by the database (A.7.9/A.7.19:
   *   antes devolvia `taskIds.length`, contando tambem as tarefas que a RLS
   *   ou um id inexistente deixaram de fora — o toast anunciava mais do que
   *   aconteceu).
   */
  async bulkAssign(taskIds: string[], userId: string): Promise<number> {
    if (taskIds.length === 0) return 0;
    const { data, error } = await db
      .from('packaging_tasks')
      .update({ assigned_to: userId })
      .in('id', taskIds)
      .select('id');
    if (error) throw error;
    return Array.isArray(data) ? data.length : 0;
  },

  async updateStatus(
    taskId: string,
    status: PackagingTaskStatus,
    extra?: { delay_reason?: string; delay_category?: string; was_overdue?: boolean },
  ): Promise<void> {
    const patch: Record<string, unknown> = { status };
    if (status === 'ready_to_ship') patch.completed_at = new Date().toISOString();
    if (extra?.delay_reason) patch.delay_reason = extra.delay_reason;
    if (extra?.delay_category) patch.delay_category = extra.delay_category;
    if (typeof extra?.was_overdue === 'boolean') patch.was_overdue_on_complete = extra.was_overdue;
    const { error } = await db
      .from('packaging_tasks')
      .update(patch)
      .eq('id', taskId);
    if (error) throw error;
  },

  async registerPackaging(taskId: string, values: PackagingRegisterForm): Promise<void> {
    const { error } = await db
      .from('packaging_tasks')
      .update({
        package_type: values.package_type,
        packages_count: values.packages_count,
        total_weight_kg: values.total_weight_kg ?? null,
        approved_quantity: values.approved_quantity,
        notes: values.notes ?? null,
        status: 'packaging',
      })
      .eq('id', taskId);
    if (error) throw error;
  },

  async listDefects(taskId: string): Promise<PackagingDefectRow[]> {
    const { data, error } = await db
      .from('packaging_defects')
      .select('*')
      .eq('packaging_task_id', taskId)
      .order('created_at', { ascending: false });
    if (error) throw error;
    return (data ?? []) as PackagingDefectRow[];
  },

  async recordDefect(
    taskId: string,
    form: DefectTriageForm & { requestId?: string },
  ): Promise<void> {
    // Operação única e atômica no banco: INSERT do defeito + incremento de
    // rejected_quantity na mesma transação (evita duplicação em retry) com a
    // mesma checagem de autorização da policy RLS (F-010). p_request_id é a
    // chave de idempotência gerada no form; um retry do React Query com a
    // mesma chave não registra defeito/quantidade duplicados.
    const { error } = await supabase.rpc('record_packaging_defect', {
      p_task_id: taskId,
      p_quantity: form.quantity,
      p_defect_type: form.defect_type,
      p_severity: form.severity,
      p_decision: form.decision,
      p_photo_url: form.photo_url || undefined,
      p_notes: form.notes ?? undefined,
      p_loss_reason: form.loss_reason || undefined,
      p_request_id: form.requestId || undefined,
    });
    if (error) throw error;
  },

  async uploadDefectPhoto(taskId: string, file: File): Promise<string> {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('Não autenticado');

    // Validacao no cliente e conveniencia: quem manda e a restricao do balde.
    // O envio ia direito para o storage, entao um .exe renomeado para .jpg
    // passava (SEG-06).
    const validation = await validateFileMagicBytes(file, DEFECT_PHOTO_TYPES);
    if (!validation.isValid) {
      throw new Error(validation.error ?? 'Arquivo inválido.');
    }

    if (file.size > MAX_DEFECT_PHOTO_BYTES) {
      throw new Error('Foto muito grande (máximo 10 MB). Tire outra com menos resolução.');
    }

    // AT.104: o nome vinha do cliente direto para o caminho do objeto — um
    // nome com "../" escrevia fora da pasta da tarefa e um nome com "/" criava
    // subpasta. O caminho agora é só uuid + extensão derivada do tipo já
    // validado por magic bytes.
    const EXTENSAO_POR_TIPO: Record<string, string> = {
      'image/jpeg': 'jpg',
      'image/png': 'png',
      'image/webp': 'webp',
    };
    // A.1.11: a foto de celular subia inteira (ate 10 MB) pela rede da fabrica,
    // como ja acontecia nas evidencias de manutencao (etapa 183).
    const paraEnviar = await compressImage(file);
    const extensao = EXTENSAO_POR_TIPO[paraEnviar.type] ?? 'jpg';
    const path = `${user.id}/packaging/${taskId}/${crypto.randomUUID()}.${extensao}`;
    const { error } = await supabase.storage.from('production-photos').upload(path, paraEnviar, {
      cacheControl: '3600',
      upsert: false,
    });
    if (error) throw error;
    // Devolve o caminho do objeto, nao a URL assinada: a assinatura expirava
    // e a evidencia deixava de abrir (etapa 021).
    return path;
  },
};
