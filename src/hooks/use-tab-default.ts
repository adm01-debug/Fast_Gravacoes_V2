import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';

/**
 * A.18.46 (onda 2): mesma ideia do useTabParam, para as telas de aba solta.
 * Existe porque estes casos nao tem tipo literal: algumas telas montam e
 * desmontam a area de conteudo por `key` (Index, TPM), outras usam o Radix no
 * modo nao controlado (`defaultValue`), onde nao da para trocar `value` sem
 * reescrever o componente.
 *
 * - `aba`: a aba que a URL pede (validada contra `validTabs`; URL estragada cai
 *   na padrao, nunca em tela vazia).
 * - `irParaAba`: grava a aba na URL com replace, igual ao useTabParam.
 * - `propriedadesAbas`: `{ defaultValue, value, onValueChange }` para colar em
 *   `<Tabs {...propriedadesAbas}>` no modo nao controlado (so o onValueChange,
 *   que nao interfere no estado interno do Radix).
 */
export function useTabDefault(abaPadrao: string, abasValidas?: readonly string[]) {
  const [searchParams, setSearchParams] = useSearchParams();
  const bruta = searchParams.get('tab');

  const aba = useMemo(() => {
    if (!bruta) return abaPadrao;
    if (abasValidas && !abasValidas.includes(bruta)) return abaPadrao;
    return bruta;
  }, [bruta, abaPadrao, abasValidas]);

  const irParaAba = useCallback(
    (proxima: string) => {
      setSearchParams(
        (params) => {
          const novos = new URLSearchParams(params);
          if (proxima === abaPadrao) novos.delete('tab');
          else novos.set('tab', proxima);
          return novos;
        },
        { replace: true }
      );
    },
    [abaPadrao, setSearchParams]
  );

  const propriedadesAbas = useMemo(
    () => ({ defaultValue: aba, onValueChange: irParaAba }),
    [aba, irParaAba]
  );

  return { aba, irParaAba, propriedadesAbas };
}
