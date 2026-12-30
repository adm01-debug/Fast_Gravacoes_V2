import { useCallback, useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { logger } from '@/lib/logger';
import { useLocalStorage } from '@/hooks/useLocalStorage';
import { queryKeys } from '@/lib/queryKeys';

const TABELA = 'technical_sheet_checklist_progress';

/**
 * A.12.3: progresso do checklist de qualidade por ficha e por usuario.
 *
 * Antes vivia so em `localStorage`: trocar de posto/tablet zerava o que o
 * operador ja tinha conferido, e nem ele nem o coordenador sabiam em que pe a
 * ficha estava. Agora a fonte e o banco (`technical_sheet_checklist_progress`,
 * uma linha por ficha+usuario); o navegador fica como cache para funcionar
 * offline e quando a tabela ainda nao existe no ambiente.
 *
 * Gravar exige `.select()`: o PostgREST devolve 0 linhas e `error: null`
 * quando a RLS barra, o que faria a tela mostrar "salvo" sem gravar nada.
 */
export function useChecklistProgress(sheetId: string) {
  const queryClient = useQueryClient();
  const chaveLocal = `ficha-tecnica:checklist:${sheetId}`;
  const [cache, setCache] = useLocalStorage<string[]>(chaveLocal, []);
  const [userId, setUserId] = useState<string | null>(null);
  const [erroDeGravacao, setErroDeGravacao] = useState<string | null>(null);
  const ultimoGravado = useRef<string>('');

  useEffect(() => {
    let ativo = true;
    supabase.auth
      .getUser()
      .then(({ data }) => {
        if (ativo) setUserId(data.user?.id ?? null);
      })
      .catch(() => {
        if (ativo) setUserId(null);
      });
    return () => {
      ativo = false;
    };
  }, []);

  const { data: doBanco, isSuccess } = useQuery({
    queryKey: queryKeys.technicalSheets.checklistOfUser(sheetId, userId),
    enabled: Boolean(userId),
    staleTime: 30_000,
    queryFn: async (): Promise<string[] | null> => {
      const { data, error } = await supabase
        .from(TABELA)
        .select('completed_items')
        .eq('technical_sheet_id', sheetId)
        .eq('user_id', userId as string)
        .maybeSingle();
      if (error) {
        // Tabela ainda nao criada no ambiente, ou sem permissao: o cache local
        // continua valendo, sem quebrar a ficha.
        logger.warn('checklist_progress_indisponivel', { code: error.code }, 'useChecklistProgress');
        return null;
      }
      return (data?.completed_items as string[] | undefined) ?? [];
    },
  });

  // Fonte e o banco; o localStorage e cache offline e so entra quando a
  // consulta nao conseguiu responder (tabela ausente no ambiente, sem rede).
  const concluidos = isSuccess ? (doBanco ?? []) : cache;

  const definir = useCallback(
    async (proximos: string[]) => {
      setCache(proximos);
      if (!userId) return;
      const assinatura = `${sheetId}:${proximos.slice().sort().join(',')}`;
      if (assinatura === ultimoGravado.current) return;
      ultimoGravado.current = assinatura;
      const { data, error } = await supabase
        .from(TABELA)
        .upsert(
          {
            technical_sheet_id: sheetId,
            user_id: userId,
            completed_items: proximos,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'technical_sheet_id,user_id' },
        )
        .select('technical_sheet_id');

      if (error || !data || data.length === 0) {
        ultimoGravado.current = '';
        setErroDeGravacao(
          'Nao foi possivel gravar o checklist no servidor. O progresso continua neste navegador.',
        );
        logger.warn('checklist_progress_falhou', { code: error?.code }, 'useChecklistProgress');
        return;
      }
      setErroDeGravacao(null);
      void queryClient.invalidateQueries({ queryKey: queryKeys.technicalSheets.checklistOf(sheetId) });
    },
    [sheetId, userId, setCache, queryClient],
  );

  const limpar = useCallback(async () => {
    setCache([]);
    if (!userId) return;
    ultimoGravado.current = '';
    const { error } = await supabase
      .from(TABELA)
      .delete()
      .eq('technical_sheet_id', sheetId)
      .eq('user_id', userId);
    if (error) {
      logger.warn('checklist_progress_limpar_falhou', { code: error.code }, 'useChecklistProgress');
      return;
    }
    void queryClient.invalidateQueries({ queryKey: queryKeys.technicalSheets.checklistOf(sheetId) });
  }, [sheetId, userId, setCache, queryClient]);

  return {
    /** ids dos itens ja conferidos pelo usuario nesta ficha */
    concluidos,
    /** true quando o valor veio do banco (e nao so do cache do navegador) */
    persistidoNoBanco: isSuccess,
    erroDeGravacao,
    definir,
    limpar,
  };
}
