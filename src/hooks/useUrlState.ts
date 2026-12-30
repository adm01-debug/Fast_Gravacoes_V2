import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';

/**
 * A.18.49: estado de filtro que vive na URL.
 *
 * Antes cada lista guardava a busca em useState; recarregar a pagina (ou usar o
 * Voltar do navegador) devolvia a lista inteira, e o link compartilhado com o
 * coordenador abria sem o filtro. Aqui o valor mora em `?chave=`, com o mesmo
 * comportamento do InventoryPage: `replace: true`, para digitar na busca nao
 * encher o historico de uma entrada por letra.
 */
export function useUrlState(chave: string, padrao = '') {
  const [searchParams, setSearchParams] = useSearchParams();

  const valor = searchParams.get(chave) ?? padrao;

  const setValor = useCallback(
    (novo: string) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (novo && novo !== padrao) next.set(chave, novo);
          else next.delete(chave);
          return next;
        },
        { replace: true },
      );
    },
    [chave, padrao, setSearchParams],
  );

  return useMemo(() => [valor, setValor] as const, [valor, setValor]);
}
