import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import * as roteador from 'react-router-dom';
import type { SetURLSearchParams as SetURLSearchParamsArg } from 'react-router-dom';

const ContextoDeNavegacao = (roteador as { UNSAFE_NavigationContext?: React.Context<unknown> })
  .UNSAFE_NavigationContext;
const ContextoNulo = createContext<unknown>(null);

/**
 * A.18.44: guarda a aba aberta em `?tab=`, para o link enviado por outra pessoa
 * abrir direto na aba certa e o Voltar devolver a aba anterior em vez da pagina
 * inteira. Trocar de aba usa replace: cada clique no menu de abas nao deve
 * criar uma entrada nova no historico.
 */
export function useTabParam<T extends string>(
  defaultTab: T,
  validTabs?: readonly T[],
  /** Nome do parametro quando a tela tem mais de uma aba na URL (ex.: modal sobre uma pagina com abas). */
  param = 'tab'
): readonly [T, (next: T) => void] {
  // Fora de um <Router> (montagem isolada em teste) a URL nao existe: a aba
  // escolhida fica so em memoria, em vez de derrubar a tela.
  const [paramsDaUrl, gravarNaUrl] = useSearchParamsComSeguranca();
  const [abaEmMemoria, setAbaEmMemoria] = useState<T>(defaultTab);
  const raw = paramsDaUrl ? paramsDaUrl.get(param) : abaEmMemoria;

  const tab = useMemo<T>(() => {
    if (!raw) return defaultTab;
    if (validTabs && !validTabs.includes(raw as T)) return defaultTab;
    return raw as T;
  }, [raw, defaultTab, validTabs]);

  const setTab = useCallback(
    (next: T) => {
      if (!gravarNaUrl) {
        setAbaEmMemoria(next);
        return;
      }
      gravarNaUrl(
        (params) => {
          const novos = new URLSearchParams(params);
          if (next === defaultTab) novos.delete(param);
          else novos.set(param, next);
          return novos;
        },
        { replace: true }
      );
    },
    [defaultTab, param, gravarNaUrl]
  );

  return [tab, setTab] as const;
}

function useSearchParamsComSeguranca() {
  // O contexto nao existe fora de <Router> e pode nao estar no mock de teste.
  const modulo = roteador as unknown as {
    useSearchParams?: () => readonly [URLSearchParams, SetURLSearchParamsArg];
  };
  const semContexto = useContext(ContextoDeNavegacao ?? ContextoNulo);
  const contexto = semContexto as { navigator?: unknown } | null;
  const usarParametros = ContextoDeNavegacao ? modulo.useSearchParams : undefined;
  const disponivel = Boolean(contexto?.navigator) && Boolean(usarParametros);
  const [parametros, gravar] = disponivel
    ? (usarParametros as NonNullable<typeof usarParametros>)()
    : ([new URLSearchParams(), null] as const);
  return disponivel ? ([parametros, gravar] as const) : ([null, null] as const);
}
