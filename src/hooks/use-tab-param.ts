import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';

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
  const [searchParams, setSearchParams] = useSearchParams();
  const raw = searchParams.get(param);

  const tab = useMemo<T>(() => {
    if (!raw) return defaultTab;
    if (validTabs && !validTabs.includes(raw as T)) return defaultTab;
    return raw as T;
  }, [raw, defaultTab, validTabs]);

  const setTab = useCallback(
    (next: T) => {
      setSearchParams(
        (params) => {
          const novos = new URLSearchParams(params);
          if (next === defaultTab) novos.delete(param);
          else novos.set(param, next);
          return novos;
        },
        { replace: true }
      );
    },
    [defaultTab, param, setSearchParams]
  );

  return [tab, setTab] as const;
}