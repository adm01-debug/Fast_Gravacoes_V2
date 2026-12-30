import { useState, useCallback } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Database } from '@/integrations/supabase/types';
import { jobSchema } from '../types/job.schema';
import { PAGINATION } from '@/constants';
import { AUTO_REFRESH_INTERVAL_MS, calculateRange, intervaloAuto } from '@/lib/queryConfig';
import type { JobListRow } from '../services/jobsService';

// O corte vai para `filteredJobs`, que e' o que as telas renderizam: precisa
// carregar as relacoes que a linha lista mostra (`machines(name, code)`), senao
// o nome da maquina some e a linha validada pelo schema perde campos.
type Job = JobListRow;
// Filtro/ordenacao so aceita colunas reais: `machines` vem do join, nao e'
// coluna, e nao pode virar `.eq('machines', ...)`.
type JobKey = keyof Database['public']['Tables']['jobs']['Row'];

export interface PaginationOptions {
  page: number;
  pageSize: number;
  sortBy: string;
  sortOrder: 'asc' | 'desc';
  search: string;
  filters: Record<string, string | string[]>;
}

export interface PaginatedResult<T> {
  data: T[];
  totalCount: number;
  totalPages: number;
  currentPage: number;
  pageSize: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

const DEFAULT_OPTIONS: PaginationOptions = {
  page: 1,
  // A.2.60: o 20 estava escrito aqui e outra vez em constants.PAGINATION, que
  // nenhuma tela lia. Agora o tamanho de pagina da listagem sai da constante.
  pageSize: PAGINATION.DEFAULT_PAGE_SIZE,
  sortBy: 'created_at',
  sortOrder: 'desc',
  search: '',
  filters: {},
};

interface Filtravel<Q> {
  or(filtro: string): Q;
  in(coluna: JobKey, valores: string[]): Q;
  eq(coluna: JobKey, valor: string): Q;
}

/** Busca e filtros da fila: a tabela e os cartões contam o mesmo recorte. */
function aplicarBuscaEFiltros<Q extends Filtravel<Q>>(
  inicial: Q,
  search: string,
  filters: PaginationOptions['filters'],
): Q {
  let query = inicial;
  // Apply search — quote values containing PostgREST structural chars (, ( ) ")
  // so that e.g. "ACME, Inc" is treated as a literal value, not a filter separator.
  const term = search.trim();
  if (term) {
    const ilikePat = `%${term}%`;
    const needsQuote = /[,"().:]/.test(term);
    const v = needsQuote ? `"${ilikePat.replace(/"/g, '""')}"` : ilikePat;
    query = query.or(`client.ilike.${v},product.ilike.${v},order_number.ilike.${v}`);
  }

  // Apply filters
  Object.entries(filters).forEach(([key, value]) => {
    if (value && value.length > 0) {
      if (Array.isArray(value)) {
        query = query.in(key as JobKey, value);
      } else {
        query = query.eq(key as JobKey, value);
      }
    }
  });
  return query;
}

/**
 * Cartões de resumo da fila contados no banco (só o número, sem linhas). A lista
 * carregada tem teto e usa outra busca, então divergia da tabela.
 */
export function useQueueCounts(search: string, filters: PaginationOptions['filters']) {
  return useQuery({
    // Prefixo 'paginated-jobs': o que invalida a tabela invalida os cartões.
    queryKey: ['paginated-jobs', 'contagens', search, filters],
    queryFn: async () => {
      const base = () =>
        aplicarBuscaEFiltros(
          supabase.from('jobs').select('id', { count: 'exact', head: true }),
          search,
          filters,
        );
      // Mesmo corte de `isJobStuck`: pronto e sem atualização há mais de 4h.
      const limiteParado = new Date(Date.now() - 4 * 60 * 60 * 1000).toISOString();
      const [total, urgent, delayed, stuck] = await Promise.all([
        base(),
        base().eq('priority', 'urgent'),
        base().eq('status', 'delayed'),
        base().eq('status', 'ready').lt('updated_at', limiteParado),
      ]);
      const erro = total.error ?? urgent.error ?? delayed.error ?? stuck.error;
      if (erro) throw erro;
      return {
        total: total.count ?? 0,
        urgent: urgent.count ?? 0,
        delayed: delayed.count ?? 0,
        stuck: stuck.count ?? 0,
      };
    },
    // Ao trocar filtro, segura a contagem anterior em vez de piscar o número local.
    placeholderData: keepPreviousData,
    refetchInterval: () => intervaloAuto(AUTO_REFRESH_INTERVAL_MS),
  });
}

export function usePaginatedJobs(initialOptions?: Partial<PaginationOptions>) {
  const [options, setOptions] = useState<PaginationOptions>({
    ...DEFAULT_OPTIONS,
    ...initialOptions,
  });

  const { data, isLoading, isFetching, error, refetch } = useQuery({
    queryKey: ['paginated-jobs', options],
    queryFn: async () => {
      const { page, pageSize, sortBy, sortOrder, search, filters } = options;
      // A.2.60: a conta do range saiu daqui e vive em calculateRange, que limita
      // pagina invalida e tamanho acima do teto antes de virar offset no PostgREST.
      const { from, to } = calculateRange(page, pageSize);

      let query = supabase
        .from('jobs')
        .select('*, machines(name, code)', { count: 'exact' });

      query = aplicarBuscaEFiltros(query, search, filters);

      // Apply sorting and pagination. Prioridade e' texto (urgent/high/medium/
      // low): a ordem alfabetica nao e' a do negocio, entao ordena pela coluna
      // calculada `priority_rank` (0 = urgente) e desempata pela mais antiga.
      if (sortBy === 'priority') {
        query = query
          .order('priority_rank' as JobKey, { ascending: sortOrder === 'asc' })
          .order('created_at', { ascending: true });
      } else {
        query = query.order(sortBy as JobKey, { ascending: sortOrder === 'asc' });
      }
      query = query.range(from, to);

      const { data: jobs, error, count } = await query;

      // Offset além do total (a fila encolheu) volta 416/PGRST103: vira página vazia, desfeita logo abaixo.
      if (error && !(page > 1 && error.code === 'PGRST103')) throw error;

      // Runtime validation. `priority_rank` e' coluna gerada so para ordenar:
      // sai da linha para nao voltar num insert/update (o banco recusa valor
      // explicito em coluna GENERATED), por exemplo ao duplicar a OS.
      const validatedJobs = (jobs || []).map(({ priority_rank: _rank, ...job }: Record<string, unknown>) => {
        const result = jobSchema.safeParse(job);
        if (!result.success) {
          import('@/lib/logger').then(({ logger }) => {
            logger.warn('Job validation failed (Paginated)', { error: result.error, jobId: job.id }, 'usePaginatedJobs');
          });
          return job as Job;
        }
        return result.data as Job;
      });

      const totalCount = count ?? 0;
      const totalPages = Math.ceil(totalCount / pageSize);

      return {
        data: validatedJobs,
        totalCount,
        totalPages,
        currentPage: page,
        pageSize,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1,
      };
    },
    // A fila de OS e' tela de operacao: declara a propria cadencia agora que o
    // QueryClient nao poe mais todas as consultas do app em poll.
    refetchInterval: () => intervaloAuto(AUTO_REFRESH_INTERVAL_MS),
  });

  const goToPage = useCallback((page: number) => {
    setOptions(prev => ({ ...prev, page }));
  }, []);

  // Página vazia depois da primeira: a fila encolheu, volta para a última que existe.
  // No render (não em efeito), para a tela de fila vazia nem chegar a aparecer.
  if (!isFetching && data && data.data.length === 0 && data.currentPage > 1) {
    goToPage(Math.max(1, Math.min(data.totalPages || data.currentPage, data.currentPage - 1)));
  }

  const nextPage = useCallback(() => {
    setOptions(prev => ({ ...prev, page: prev.page + 1 }));
  }, []);

  const previousPage = useCallback(() => {
    setOptions(prev => ({ ...prev, page: Math.max(1, prev.page - 1) }));
  }, []);

  const setPageSize = useCallback((pageSize: number) => {
    setOptions(prev => ({ ...prev, pageSize, page: 1 }));
  }, []);

  const setSort = useCallback((sortBy: string, sortOrder: 'asc' | 'desc' = 'desc') => {
    setOptions(prev => ({ ...prev, sortBy, sortOrder, page: 1 }));
  }, []);

  const setSearch = useCallback((search: string) => {
    setOptions(prev => ({ ...prev, search, page: 1 }));
  }, []);

  const setFilters = useCallback((filters: Record<string, string | string[]>) => {
    setOptions(prev => ({ ...prev, filters, page: 1 }));
  }, []);

  const resetOptions = useCallback(() => {
    setOptions({ ...DEFAULT_OPTIONS, ...initialOptions });
  }, [initialOptions]);

  return {
    ...data,
    isLoading,
    error,
    refetch,
    options,
    goToPage,
    nextPage,
    previousPage,
    setPageSize,
    setSort,
    setSearch,
    setFilters,
    resetOptions,
  };
}
