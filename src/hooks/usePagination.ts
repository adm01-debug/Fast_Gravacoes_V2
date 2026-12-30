import { useCallback, useMemo, useState } from 'react';
import { PAGINATION } from '@/constants';

interface UsePaginationOptions {
  initialPageSize?: number;
  /** Muda junto com os filtros: qualquer troca de filtro volta para a pagina 1. */
  resetKey?: unknown;
}

/**
 * Paginacao client-side para listas que ja vieram inteiras da consulta.
 *
 * Devolve o corte (`pageItems`) e os controles do rodape. A pagina corrente e'
 * guardada junto do `resetKey` e do tamanho de pagina que a originaram: trocar
 * filtro ou tamanho de pagina volta para a primeira sem precisar de efeito, e
 * quando a lista encolhe (exclusao) a pagina e' puxada para dentro do intervalo
 * em vez de ficar presa numa pagina vazia.
 */
export function usePagination<T>(items: T[], options: UsePaginationOptions = {}) {
  const { initialPageSize = PAGINATION.DEFAULT_PAGE_SIZE, resetKey } = options;
  const [state, setState] = useState({
    page: 1,
    pageSize: initialPageSize,
    resetKey,
    pageSizeAtStart: initialPageSize,
  });

  // Esquece a página antiga assim que o filtro muda: só ignorá-la no cálculo
  // fazia a volta ao filtro anterior restaurá-la.
  if (!Object.is(state.resetKey, resetKey)) {
    setState((prev) => ({ ...prev, page: 1, resetKey }));
  }

  const totalPages = Math.max(1, Math.ceil(items.length / state.pageSize));
  const page =
    state.resetKey === resetKey && state.pageSizeAtStart === state.pageSize
      ? Math.min(state.page, totalPages)
      : 1;

  const pageItems = useMemo(() => {
    const from = (page - 1) * state.pageSize;
    return items.slice(from, from + state.pageSize);
  }, [items, page, state.pageSize]);

  const setPage = useCallback((next: number) => {
    setState((prev) => ({ ...prev, page: next, resetKey, pageSizeAtStart: prev.pageSize }));
  }, [resetKey]);

  const setPageSize = useCallback((size: number) => {
    setState((prev) => ({ ...prev, pageSize: size, page: 1, resetKey, pageSizeAtStart: size }));
  }, [resetKey]);

  return {
    page,
    pageSize: state.pageSize,
    totalPages,
    totalItems: items.length,
    pageItems,
    setPage,
    setPageSize,
  };
}
