import { useState, useCallback } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { PAGINATION } from '@/constants';
import { calculateRange } from '@/lib/queryConfig';
import type { ArchivedJob } from './useArchivedJobs';

/**
 * Paginacao real de `archived_jobs`.
 *
 * `archive_jobs()` MOVE a linha de `jobs` para `archived_jobs`, entao paginar a
 * tabela `jobs` (como `usePaginatedJobs` faz) devolvia a operacao ativa na tela
 * de OS arquivadas. Aqui o range e o count saem da tabela certa.
 */
export interface ArchivedPaginationOptions {
  page: number;
  pageSize: number;
  search: string;
}

const DEFAULT_OPTIONS: ArchivedPaginationOptions = {
  page: 1,
  pageSize: PAGINATION.DEFAULT_PAGE_SIZE,
  search: '',
};

export function usePaginatedArchivedJobs(initialOptions?: Partial<ArchivedPaginationOptions>) {
  const [options, setOptions] = useState<ArchivedPaginationOptions>({
    ...DEFAULT_OPTIONS,
    ...initialOptions,
  });

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['paginated-archived-jobs', options],
    queryFn: async () => {
      const { page, pageSize, search } = options;
      // A.2.60: a conta do range saiu daqui e vive em calculateRange, que limita
      // pagina invalida e tamanho acima do teto antes de virar offset no PostgREST.
      const { from, to } = calculateRange(page, pageSize);

      let query = supabase
        .from('archived_jobs')
        .select('*', { count: 'exact' })
        .order('archived_at', { ascending: false })
        .range(from, to);

      // O termo entra numa expressao `or()` do PostgREST: virgula, parentese e
      // curinga digitados pelo usuario mudariam a expressao ou a derrubariam.
      const termo = search.trim().replace(/[,()%*\\]/g, '');
      if (termo) {
        query = query.or(
          `order_number.ilike.%${termo}%,client.ilike.%${termo}%,product.ilike.%${termo}%`,
        );
      }

      const { data: linhas, error: erro, count } = await query;
      if (erro) throw erro;

      const totalCount = count ?? 0;
      const totalPages = Math.ceil(totalCount / pageSize);

      return {
        data: (linhas ?? []) as unknown as ArchivedJob[],
        totalCount,
        totalPages,
        currentPage: page,
        pageSize,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1,
      };
    },
  });

  const goToPage = useCallback((page: number) => {
    setOptions((prev) => ({ ...prev, page }));
  }, []);

  const nextPage = useCallback(() => {
    setOptions((prev) => ({ ...prev, page: prev.page + 1 }));
  }, []);

  const previousPage = useCallback(() => {
    setOptions((prev) => ({ ...prev, page: Math.max(1, prev.page - 1) }));
  }, []);

  const setPageSize = useCallback((pageSize: number) => {
    setOptions((prev) => ({ ...prev, pageSize, page: 1 }));
  }, []);

  const setSearch = useCallback((search: string) => {
    setOptions((prev) => ({ ...prev, search, page: 1 }));
  }, []);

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
    setSearch,
  };
}
