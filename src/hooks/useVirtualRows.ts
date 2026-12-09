import { useMemo, useState } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';

/**
 * Etapa 154 (A.19.41): virtualização de linhas de tabela para as telas que
 * trazem centenas de linhas de uma vez (telemetria, monitoramento, SPC, OEE,
 * BI e registro de execução). O contêiner de rolagem é o próprio elemento com
 * `overflow-auto`; as linhas viram posicionadas por `transform` dentro do
 * `<tbody>`/`shrink-0`, então o cabeçalho continua pegajoso.
 *
 * Antes da primeira medição o virtualizador pode devolver lista vazia (o
 * elemento ainda não tem altura). Nesse caso devolvemos TODAS as linhas: a
 * tabela nunca aparece vazia por causa da medição.
 */
export function useVirtualRows<T>(items: T[], estimateSize = 48, overscan = 10) {
  // Callback ref (nao `useRef`): o elemento de rolagem vai para um estado, entao
  // nenhum ref e lido durante o render (regra react-hooks/refs).
  const [scrollEl, setScrollEl] = useState<HTMLDivElement | null>(null);
  // eslint-disable-next-line react-hooks/incompatible-library -- o mesmo uso de PendingQueue/TraceabilityPage; as posicoes vem de getVirtualItems()
  const virtualizer = useVirtualizer({
    count: items.length,
    getScrollElement: () => scrollEl,
    estimateSize: () => estimateSize,
    overscan,
  });

  const virtualItems = virtualizer.getVirtualItems();
  const usarTodas = virtualItems.length === 0;
  const rows = usarTodas
    ? items.map((item, index) => ({ item, index, start: 0, size: estimateSize, key: index }))
    : virtualItems.map((v) => ({
        item: items[v.index],
        index: v.index,
        start: v.start,
        size: v.size,
        key: v.key,
      }));

  // Objeto devolvido inteiro (sem desestruturar `.scrollRef` na chamada) para
  // o lint react-hooks/refs nao enxergar a leitura do ref durante o render.
  return useMemo(
    () => ({
      /** Callback ref do contêiner de rolagem. */
      scrollRef: setScrollEl,
      /** Estilo do `<tbody>` (ou do wrapper) que posiciona as linhas. */
      bodyStyle: usarTodas
        ? undefined
        : { height: `${totalSize(rows)}px`, position: 'relative' as const },
      /** Estilo de cada linha virtualizada. */
      rowStyle: (row: { start: number; size: number }) =>
        usarTodas
          ? undefined
          : {
              position: 'absolute' as const,
              top: 0,
              left: 0,
              width: '100%',
              height: `${row.size}px`,
              transform: `translateY(${row.start}px)`,
            },
      rows,
      isVirtualized: !usarTodas,
    }),
    [rows, usarTodas],
  );
}

function totalSize(rows: { start: number; size: number }[]): number {
  if (rows.length === 0) return 0;
  const last = rows[rows.length - 1];
  return last.start + last.size;
}
