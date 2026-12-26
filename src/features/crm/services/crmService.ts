import { supabase } from '@/integrations/supabase/client';
import type { Database, Json } from '@/integrations/supabase/types';
import type { JobPriority } from '@/features/jobs/types/job.schema';
import { jobsService } from '@/features/jobs/services/jobsService';
import { JOB_STATUSES, type JobStatus } from '@/constants';

/**
 * CRM nativo ? substitui o funil que vivia no Bitrix24.
 * Negocio entra aqui, avanca de estagio e, quando ganho, vira OS (`jobs`).
 * O status da OS volta para a linha do tempo do negocio por trigger no banco
 * (`crm_negocio_espelhar_status_da_os`), entao a tela nao depende de push externo.
 */

export const ESTAGIOS = [
  'novo',
  'qualificado',
  'proposta',
  'negociacao',
  'ganho',
  'perdido',
] as const;
export type EstagioNegocio = (typeof ESTAGIOS)[number];

export const ESTAGIO_LABELS: Record<EstagioNegocio, string> = {
  novo: 'Novo',
  qualificado: 'Qualificado',
  proposta: 'Proposta enviada',
  negociacao: 'Em negociacao',
  ganho: 'Ganho',
  perdido: 'Perdido',
};

/** Ordem do funil: um estagio so avanca livremente dentro destas transicoes. */
const TRANSICOES_PERMITIDAS: Record<EstagioNegocio, EstagioNegocio[]> = {
  novo: ['qualificado', 'perdido'],
  qualificado: ['proposta', 'perdido', 'novo'],
  proposta: ['negociacao', 'ganho', 'perdido', 'qualificado'],
  negociacao: ['ganho', 'perdido', 'proposta'],
  ganho: ['perdido'],
  perdido: ['novo'],
};

export function transicaoDeEstagioPermitida(
  de: EstagioNegocio,
  para: EstagioNegocio
): boolean {
  return de === para || TRANSICOES_PERMITIDAS[de].includes(para);
}

export function proximosEstagios(de: EstagioNegocio): EstagioNegocio[] {
  return TRANSICOES_PERMITIDAS[de].filter((e) => e !== de);
}

export function podeGerarOs(negocio: {
  estagio: EstagioNegocio;
  job_id: string | null;
}): boolean {
  return negocio.estagio === 'ganho' && !negocio.job_id;
}

export type CrmNegocio = Database['public']['Tables']['crm_negocios']['Row'];
export type CrmNegocioHistorico =
  Database['public']['Tables']['crm_negocio_historico']['Row'];

export interface NovoCrmNegocio {
  titulo: string;
  cliente: string;
  contato?: string | null;
  produto: string;
  quantidade: number;
  tecnica_id?: string | null;
  prioridade: JobPriority;
  cor_gravura?: string | null;
  data_prevista?: string | null;
  duracao_estimada_min: number;
  valor_estimado?: number | null;
  observacoes?: string | null;
  responsavel_id?: string | null;
}

export interface FiltrosCrm {
  estagio?: EstagioNegocio | 'todos';
  busca?: string;
}

function limpar(v: string | null | undefined): string | null {
  if (v == null) return null;
  const t = String(v).trim();
  return t.length === 0 ? null : t;
}

/**
 * Mapeia o status da OS para o estagio do negocio correspondente.
 * Antes esse mapa vivia no mapeamento de valores do Bitrix (stage -> status);
 * agora mora aqui, unico lugar, e vale para os dois sentidos.
 */
export const STATUS_PARA_ESTAGIO: Record<JobStatus, EstagioNegocio> = {
  queue: 'ganho',
  scheduled: 'ganho',
  ready: 'ganho',
  production: 'ganho',
  paused: 'ganho',
  delayed: 'ganho',
  rework: 'ganho',
  buffer: 'ganho',
  packaging: 'ganho',
  finished: 'ganho',
  cancelled: 'perdido',
  // AT.64: as esperas existem no enum do banco e nao podem ficar de fora do
  // mapa - um Record<JobStatus, ...> incompleto quebra o typecheck. A OS que
  // espera arte ou material ja e negocio ganho; ela so nao pode produzir.
  waiting_art: 'ganho',
  waiting_material: 'ganho',
};

export function estagioDoStatus(status: JobStatus): EstagioNegocio {
  return STATUS_PARA_ESTAGIO[status] ?? 'ganho';
}

export const crmService = {
  async listar(filtros: FiltrosCrm = {}): Promise<CrmNegocio[]> {
    let query = supabase
      .from('crm_negocios')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(500);

    if (filtros.estagio && filtros.estagio !== 'todos') {
      query = query.eq('estagio', filtros.estagio);
    }
    const busca = limpar(filtros.busca);
    if (busca) {
      // Aspas protegidas contra a sintaxe do filtro .or do PostgREST.
      const termo = `%${busca.replace(/[%_,]/g, '')}%`;
      query = query.or(
        `cliente.ilike.${termo},produto.ilike.${termo},titulo.ilike.${termo},numero.ilike.${termo}`
      );
    }

    const { data, error } = await query;
    if (error) throw error;
    return (data ?? []) as unknown as CrmNegocio[];
  },

  async obter(id: string): Promise<CrmNegocio> {
    const { data, error } = await supabase
      .from('crm_negocios')
      .select('*')
      .eq('id', id)
      .single();
    if (error) throw error;
    return data as unknown as CrmNegocio;
  },

  async historico(negocioId: string): Promise<CrmNegocioHistorico[]> {
    const { data, error } = await supabase
      .from('crm_negocio_historico')
      .select('*')
      .eq('negocio_id', negocioId)
      .order('criado_em', { ascending: false })
      .limit(200);
    if (error) throw error;
    return (data ?? []) as unknown as CrmNegocioHistorico[];
  },

  async criar(entrada: NovoCrmNegocio): Promise<CrmNegocio> {
    const titulo = limpar(entrada.titulo);
    if (!titulo) throw new Error('Informe o titulo do negocio.');
    const cliente = limpar(entrada.cliente);
    if (!cliente) throw new Error('Informe o cliente.');
    const produto = limpar(entrada.produto);
    if (!produto) throw new Error('Informe o produto.');
    if (!Number.isInteger(entrada.quantidade) || entrada.quantidade <= 0) {
      throw new Error(
        'A quantidade precisa ser um numero inteiro maior que zero.'
      );
    }
    if (
      !Number.isFinite(entrada.duracao_estimada_min) ||
      entrada.duracao_estimada_min <= 0
    ) {
      throw new Error('A duracao estimada precisa ser maior que zero.');
    }

    const { data: sessao } = await supabase.auth.getUser();
    const { data, error } = await supabase
      .from('crm_negocios')
      .insert({
        titulo,
        cliente,
        contato: limpar(entrada.contato),
        produto,
        quantidade: entrada.quantidade,
        tecnica_id: limpar(entrada.tecnica_id),
        prioridade: entrada.prioridade,
        cor_gravura: limpar(entrada.cor_gravura),
        data_prevista: limpar(entrada.data_prevista),
        duracao_estimada_min: Math.round(entrada.duracao_estimada_min),
        valor_estimado: entrada.valor_estimado ?? null,
        observacoes: limpar(entrada.observacoes),
        responsavel_id: entrada.responsavel_id ?? sessao.user?.id ?? null,
      })
      .select('*')
      .single();
    if (error) throw error;
    return data as unknown as CrmNegocio;
  },

  async mudarEstagio(
    id: string,
    novo: EstagioNegocio,
    motivoPerda?: string
  ): Promise<CrmNegocio> {
    const atual = await crmService.obter(id);
    const de = atual.estagio as EstagioNegocio;
    if (!transicaoDeEstagioPermitida(de, novo)) {
      throw new Error(
        `Nao da para ir de "${ESTAGIO_LABELS[de]}" para "${ESTAGIO_LABELS[novo]}" direto.`
      );
    }
    const motivo = limpar(motivoPerda);
    if (novo === 'perdido' && !motivo) {
      throw new Error('Informe o motivo da perda.');
    }
    const { data, error } = await supabase
      .from('crm_negocios')
      .update({
        estagio: novo,
        motivo_perda: novo === 'perdido' ? motivo : null,
      })
      .eq('id', id)
      .select('*')
      .single();
    if (error) throw error;
    return data as unknown as CrmNegocio;
  },

  async atualizar(
    id: string,
    mudancas: Partial<NovoCrmNegocio>
  ): Promise<CrmNegocio> {
    const atual = await crmService.obter(id);
    if (atual.job_id) {
      throw new Error(
        'Este negocio ja gerou uma OS. Edite os dados na propria OS.'
      );
    }
    const payload: Database['public']['Tables']['crm_negocios']['Update'] = {};
    if (mudancas.titulo !== undefined) {
      const titulo = limpar(mudancas.titulo);
      if (!titulo) throw new Error('Informe o titulo do negocio.');
      payload.titulo = titulo;
    }
    if (mudancas.cliente !== undefined) {
      const cliente = limpar(mudancas.cliente);
      if (!cliente) throw new Error('Informe o cliente.');
      payload.cliente = cliente;
    }
    if (mudancas.produto !== undefined) {
      const produto = limpar(mudancas.produto);
      if (!produto) throw new Error('Informe o produto.');
      payload.produto = produto;
    }
    if (mudancas.quantidade !== undefined) {
      if (!Number.isInteger(mudancas.quantidade) || mudancas.quantidade <= 0) {
        throw new Error(
          'A quantidade precisa ser um numero inteiro maior que zero.'
        );
      }
      payload.quantidade = mudancas.quantidade;
    }
    if (mudancas.duracao_estimada_min !== undefined) {
      if (
        !Number.isFinite(mudancas.duracao_estimada_min) ||
        mudancas.duracao_estimada_min <= 0
      ) {
        throw new Error('A duracao estimada precisa ser maior que zero.');
      }
      payload.duracao_estimada_min = Math.round(mudancas.duracao_estimada_min);
    }
    if (mudancas.contato !== undefined)
      payload.contato = limpar(mudancas.contato);
    if (mudancas.tecnica_id !== undefined)
      payload.tecnica_id = limpar(mudancas.tecnica_id);
    if (mudancas.prioridade !== undefined)
      payload.prioridade = mudancas.prioridade;
    if (mudancas.cor_gravura !== undefined)
      payload.cor_gravura = limpar(mudancas.cor_gravura);
    if (mudancas.data_prevista !== undefined)
      payload.data_prevista = limpar(mudancas.data_prevista);
    if (mudancas.valor_estimado !== undefined)
      payload.valor_estimado = mudancas.valor_estimado;
    if (mudancas.observacoes !== undefined)
      payload.observacoes = limpar(mudancas.observacoes);

    if (Object.keys(payload).length === 0) return atual;

    const { data, error } = await supabase
      .from('crm_negocios')
      .update(payload)
      .eq('id', id)
      .select('*')
      .single();
    if (error) throw error;

    const detalhes: Json = Object.fromEntries(
      Object.keys(payload).map((k) => [
        k,
        String((payload as Record<string, unknown>)[k] ?? ''),
      ])
    );
    await supabase.from('crm_negocio_historico').insert({
      negocio_id: id,
      tipo: 'edicao',
      detalhes,
      usuario_id: (await supabase.auth.getUser()).data.user?.id ?? null,
    });

    return data as unknown as CrmNegocio;
  },

  /**
   * Converte o negocio ganho em OS. Depois de criada, o status da OS passa a
   * movimentar o negocio (cancelled -> perdido), entao nao ha dois estados
   * independentes que possam discordar.
   */
  async gerarOs(id: string): Promise<{ jobId: string; orderNumber: string }> {
    const negocio = await crmService.obter(id);
    if (negocio.estagio !== 'ganho') {
      throw new Error('So um negocio ganho pode virar OS.');
    }
    if (negocio.job_id) {
      throw new Error('Este negocio ja tem uma OS.');
    }

    const job = await jobsService.create({
      order_number: negocio.numero,
      client: negocio.cliente,
      product: negocio.produto,
      quantity: negocio.quantidade,
      technique_id: negocio.tecnica_id ?? '',
      status: JOB_STATUSES.QUEUE,
      priority: negocio.prioridade as JobPriority,
      gravure_color: negocio.cor_gravura,
      scheduled_date: negocio.data_prevista,
      estimated_duration: negocio.duracao_estimada_min,
      notes: negocio.observacoes,
      operator_id: null,
    } as Database['public']['Tables']['jobs']['Insert']);

    const { error } = await supabase
      .from('crm_negocios')
      .update({ job_id: job.id })
      .eq('id', id);
    if (error) {
      // A OS ja existe: apaga para nao deixar OS orfa e o negocio sem vinculo.
      await supabase.from('jobs').delete().eq('id', job.id);
      throw error;
    }

    return { jobId: job.id, orderNumber: job.order_number };
  },

  async excluir(id: string): Promise<void> {
    const negocio = await crmService.obter(id);
    if (negocio.job_id) {
      throw new Error(
        'Este negocio ja gerou uma OS. Exclua ou cancele a OS primeiro.'
      );
    }
    const { error } = await supabase.from('crm_negocios').delete().eq('id', id);
    if (error) throw error;
  },
};
