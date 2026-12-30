import { describe, it, expect } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { usePagination } from './usePagination';

const makeItems = (count: number) => Array.from({ length: count }, (_, i) => ({ id: i + 1 }));

describe('usePagination', () => {
  it('corta a lista no tamanho de pagina e nao perde itens', () => {
    const { result } = renderHook(() => usePagination(makeItems(45), { initialPageSize: 20 }));
    expect(result.current.pageItems).toHaveLength(20);
    expect(result.current.pageItems[0].id).toBe(1);
    expect(result.current.totalPages).toBe(3);
    act(() => result.current.setPage(3));
    expect(result.current.pageItems.map((i) => i.id)).toEqual([41, 42, 43, 44, 45]);
  });

  it('volta para a primeira pagina quando o filtro muda', () => {
    const { result, rerender } = renderHook(
      ({ key }) => usePagination(makeItems(45), { initialPageSize: 20, resetKey: key }),
      { initialProps: { key: 'a' } },
    );
    act(() => result.current.setPage(3));
    expect(result.current.page).toBe(3);
    rerender({ key: 'b' });
    expect(result.current.page).toBe(1);
  });

  it('voltar ao filtro anterior não restaura a página antiga', () => {
    const { result, rerender } = renderHook(
      ({ key }) => usePagination(makeItems(45), { initialPageSize: 20, resetKey: key }),
      { initialProps: { key: 'a' } },
    );
    act(() => result.current.setPage(3));
    rerender({ key: 'b' });
    rerender({ key: 'a' });
    expect(result.current.page).toBe(1);
    expect(result.current.pageItems[0].id).toBe(1);
  });

  it('puxa a pagina para dentro do intervalo quando a lista encolhe', () => {
    const { result, rerender } = renderHook(
      ({ items }) => usePagination(items, { initialPageSize: 20 }),
      { initialProps: { items: makeItems(45) } },
    );
    act(() => result.current.setPage(3));
    rerender({ items: makeItems(5) });
    expect(result.current.page).toBe(1);
    expect(result.current.pageItems).toHaveLength(5);
  });

  it('trocar o tamanho da pagina volta para a primeira', () => {
    const { result } = renderHook(() => usePagination(makeItems(45), { initialPageSize: 20 }));
    act(() => result.current.setPage(2));
    act(() => result.current.setPageSize(50));
    expect(result.current.page).toBe(1);
    expect(result.current.pageItems).toHaveLength(45);
  });
});
