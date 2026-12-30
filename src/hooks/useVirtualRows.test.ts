import { describe, expect, it } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useVirtualRows } from './useVirtualRows';

// Etapa 154 (A.19.41): as telas de telemetria, monitoramento, SPC, OEE e BI
// passaram a renderizar so as linhas visiveis. Se o virtualizador medir o
// conteiner antes de ter altura, ele devolve lista vazia -- e a tabela nao
// pode aparecer vazia na primeira pintura.
describe('useVirtualRows', () => {
  it('sem elemento medido devolve todas as linhas, sem posicionamento absoluto', () => {
    const itens = [{ id: 1 }, { id: 2 }, { id: 3 }];
    const { result } = renderHook(() => useVirtualRows(itens, 40));

    expect(result.current.rows.map((r) => r.item)).toEqual(itens);
    expect(result.current.isVirtualized).toBe(false);
    expect(result.current.bodyStyle).toBeUndefined();
    expect(result.current.rowStyle(result.current.rows[0])).toBeUndefined();
  });

  it('com lista vazia nao quebra e devolve zero linhas', () => {
    const { result } = renderHook(() => useVirtualRows([], 40));
    expect(result.current.rows).toEqual([]);
    expect(result.current.isVirtualized).toBe(false);
  });

  it('expoe um callback ref para o conteiner de rolagem', () => {
    const { result } = renderHook(() => useVirtualRows([{ id: 1 }], 40));
    expect(typeof result.current.scrollRef).toBe('function');
  });
});
