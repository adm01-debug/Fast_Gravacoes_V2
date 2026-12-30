import { useEffect } from "react";

/**
 * A.18b.16: gatilhos de tela que a paleta de comandos precisa acionar por
 * link (?editar=1, ?novo=1). Le da URL real e limpa o parametro depois de
 * consumir, para recarregar/voltar nao reabrir o modo sozinho.
 *
 * Nao usa useSearchParams porque a leitura precisa funcionar tambem nas telas
 * renderizadas fora de um Router (testes de componente).
 */
export function useDeepLinkFlag(param: string): boolean {
  const ativo = new URLSearchParams(window.location.search).get(param) === '1';

  useEffect(() => {
    if (!ativo) return;
    const params = new URLSearchParams(window.location.search);
    params.delete(param);
    const query = params.toString();
    const url = `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`;
    window.history.replaceState(window.history.state, '', url);
  }, [param, ativo]);

  return ativo;
}
