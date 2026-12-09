import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';

export type FiltroPadroes = Record<string, string>;

/**
 * A.18.47: varios filtros da mesma tela na URL, com um unico "limpar".
 *
 * Cada lista tinha um `useUrlState` por filtro e um `clearFilters` que chamava
 * os setters em sequencia — tres escritas na URL, tres entradas de historico e
 * um render por filtro. Aqui os padroes do filtro sao declarados uma vez, a
 * leitura devolve o conjunto e o `limpar` remove tudo de uma vez.
 */
export function useFilterParams<T extends FiltroPadroes>(padroes: T) {
  const [searchParams, setSearchParams] = useSearchParams();

  const valores = useMemo(() => {
    const lidos = {} as { [K in keyof T]: string };
    (Object.keys(padroes) as Array<keyof T>).forEach((chave) => {
      lidos[chave] = searchParams.get(chave as string) ?? padroes[chave];
    });
    return lidos;
  }, [searchParams, padroes]);

  const setFiltro = useCallback(
    (chave: keyof T, valor: string) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (!valor || valor === padroes[chave]) next.delete(chave as string);
          else next.set(chave as string, valor);
          return next;
        },
        { replace: true }
      );
    },
    [padroes, setSearchParams]
  );

  const limpar = useCallback(() => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        (Object.keys(padroes) as string[]).forEach((chave) => next.delete(chave));
        return next;
      },
      { replace: true }
    );
  }, [padroes, setSearchParams]);

  return useMemo(() => ({ valores, setFiltro, limpar }), [valores, setFiltro, limpar]);
}