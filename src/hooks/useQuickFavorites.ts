/* eslint-disable react-hooks/set-state-in-effect --
   Effects nesse arquivo sincronizam com sistemas externos legítimos
   (URL params, localStorage, timers, subscriptions Supabase realtime,
   matchMedia, event listeners DOM, deep-linking) e não são estado
   derivado. A cascata é intencional para refletir mudanças externas. */
import { useState, useEffect, useCallback, useMemo } from 'react';
import { useAuth } from '@/features/auth';
import { supabase } from '@/integrations/supabase/client';
import { useRealtimeChannel } from '@/lib/realtimeChannel';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from '@/hooks/use-toast';
import { createAppError } from '@/lib/errorHandling';
import { ROUTE_PATHS } from '@/routes/routePaths';

const FAVORITES_ERROR_CONTEXT = {
  fetch: { entity: 'user_favorites', operation: 'fetch' },
  save: { entity: 'user_favorites', operation: 'save' },
};

export interface QuickFavorite {
  id: string;
  label: string;
  href: string;
  icon: string;
}

const DEFAULT_FAVORITES: QuickFavorite[] = [
  { id: 'dashboard', label: 'Dashboard', href: '/', icon: 'Home' },
  { id: 'alerts', label: 'Alertas', href: '/alerts', icon: 'AlertTriangle' },
];

const AVAILABLE_SHORTCUTS: QuickFavorite[] = [
  { id: 'dashboard', label: 'Dashboard', href: '/', icon: 'Home' },
  { id: 'daily-calendar', label: 'Calendário Diário', href: '/calendar/daily', icon: 'Calendar' },
  { id: 'weekly-calendar', label: 'Calendário Semanal', href: '/calendar/weekly', icon: 'CalendarDays' },
  { id: 'kanban', label: 'Kanban', href: '/kanban', icon: 'LayoutGrid' },
  { id: 'pending', label: 'Pendências', href: '/pending', icon: 'List' },
  { id: 'efficiency', label: 'Eficiência', href: '/efficiency', icon: 'Zap' },
  { id: 'kpis', label: 'KPIs', href: '/kpis', icon: 'BarChart3' },
  { id: 'alerts', label: 'Alertas', href: '/alerts', icon: 'AlertTriangle' },
  { id: 'knowledge', label: 'Base de Conhecimento', href: '/knowledge', icon: 'BookOpen' },
  { id: 'operator', label: 'Visão Operador', href: '/operator', icon: 'UserCircle' },
  { id: 'scanner', label: 'Scanner QR', href: '/scanner', icon: 'QrCode' },
  { id: 'assistant', label: 'Assistente IA', href: '/assistant', icon: 'Bot' },
  { id: 'machines', label: 'Máquinas', href: '/machines', icon: 'Printer' },
  { id: 'operators', label: 'Operadores', href: '/operators', icon: 'Users' },
  { id: 'new-job', label: 'Novo Agendamento', href: ROUTE_PATHS.newJob, icon: 'Plus' },
];

const MAX_FAVORITES = 6;

export function useQuickFavorites() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [hasMigrated, setHasMigrated] = useState(false);
  const [isSyncing] = useState(false);

  // Fetch favorites from database
  // Etapa 102 (EST-06): a falha de leitura era criada como erro e descartada,
  // devolvendo DEFAULT_FAVORITES — a consulta terminava com sucesso aparente.
  // Como as mutacoes recalculam a lista inteira a partir desse estado e gravam
  // por substituicao, a primeira edicao depois de uma falha SOBRESCREVIA os
  // favoritos reais da pessoa. Agora o erro sobe, a consulta fica em `isError`
  // e nenhuma gravacao parte de um estado inventado.
  const { data: dbFavorites, isLoading, isFetched, isSuccess, isError, error: favoritesError, refetch: refetchFavorites } = useQuery({
    queryKey: ['user-favorites', user?.id],
    queryFn: async () => {
      if (!user?.id) return DEFAULT_FAVORITES;

      try {
        const { data, error } = await supabase
          .from('user_favorites')
          .select('favorites')
          .eq('user_id', user.id)
          .maybeSingle();

        if (error) throw createAppError(error, FAVORITES_ERROR_CONTEXT.fetch);

        // Linha ausente e leitura legitima de "usuario sem favoritos": o
        // padrao vale aqui, diferente da falha de leitura.
        if (!data?.favorites) {
          return DEFAULT_FAVORITES;
        }

        return data.favorites as unknown as QuickFavorite[];
      } catch (error) {
        throw createAppError(error, FAVORITES_ERROR_CONTEXT.fetch);
      }
    },
    enabled: !!user?.id,
    staleTime: 1000 * 60 * 5, // 5 minutes
  });

  // Migrate from localStorage to database on first access
  useEffect(() => {
    if (!user?.id || !isFetched || hasMigrated) return;

    // Only migrate if favorites are still default (no custom saved)
    const isDefaultFavorites = dbFavorites &&
      dbFavorites.length === DEFAULT_FAVORITES.length &&
      dbFavorites.every((f, i) => f.id === DEFAULT_FAVORITES[i]?.id);

    if (isDefaultFavorites) {
      const storageKey = `quick-favorites-${user.id}`;
      const localStorageFavorites = localStorage.getItem(storageKey);

      if (localStorageFavorites) {
        try {
          const parsed = JSON.parse(localStorageFavorites) as QuickFavorite[];
          if (Array.isArray(parsed) && parsed.length > 0) {

            // Save to database
            supabase
              .from('user_favorites')
              .upsert([{
                user_id: user.id,
                favorites: JSON.parse(JSON.stringify(parsed)),
              }], { onConflict: 'user_id' })
              .then(({ error }) => {
                if (error) {
                  toast({
                    title: 'Erro na migração',
                    description: 'Não foi possível migrar seus favoritos para a nuvem.',
                    variant: 'destructive',
                  });
                } else {
                  // Update query cache
                  queryClient.setQueryData(['user-favorites', user.id], parsed);
                  // Clean up localStorage
                  localStorage.removeItem(storageKey);
                  toast({
                    title: 'Favoritos sincronizados',
                    description: 'Seus atalhos foram migrados para a nuvem e agora sincronizam entre dispositivos.',
                  });
                }
              });
          }
        } catch {
          // Favoritos legados corrompidos no localStorage: ignora a migração.
        }
      }
    }

    setHasMigrated(true);
  }, [user?.id, isFetched, dbFavorites, hasMigrated, queryClient]);

  // Canal compartilhado (registry): a barra de atalhos existe em varias telas
  // ao mesmo tempo e cada copia abria um canal proprio por usuario.
  useRealtimeChannel(
    user?.id ? `user-favorites-${user.id}` : 'user-favorites-anonimo',
    user?.id
      ? [{ event: '*', table: 'user_favorites', filter: `user_id=eq.${user.id}` }]
      : [],
    (payload) => {
      const linha = payload.new as Record<string, unknown> | undefined;
      if (!user?.id || !linha || !('favorites' in linha)) return;
      queryClient.setQueryData(
        ['user-favorites', user.id],
        linha.favorites as unknown as QuickFavorite[]
      );
      toast({
        title: '🔄 Favoritos atualizados',
        description: 'Seus atalhos foram sincronizados de outro dispositivo.',
        duration: 3000,
      });
    },
  );

  // Com a leitura em erro `dbFavorites` e undefined: a barra fica vazia em vez
  // de mostrar atalhos que podem nao ser os da pessoa.
  const favorites = useMemo(
    () => (isSuccess ? (dbFavorites ?? DEFAULT_FAVORITES) : (dbFavorites ?? [])),
    [isSuccess, dbFavorites],
  );

  // Mutation to save favorites
  const saveMutation = useMutation({
    mutationFn: async (newFavorites: QuickFavorite[]) => {
      if (!user?.id) throw new Error('User not authenticated');

      // Check if record exists
      const { data: existing } = await supabase
        .from('user_favorites')
        .select('id')
        .eq('user_id', user.id)
        .maybeSingle();

      if (existing) {
        // Update existing record
        const { error } = await supabase
          .from('user_favorites')
          .update({ favorites: JSON.parse(JSON.stringify(newFavorites)) })
          .eq('user_id', user.id);

        if (error) throw error;
      } else {
        // Insert new record
        const { error } = await supabase
          .from('user_favorites')
          .insert([{
            user_id: user.id,
            favorites: JSON.parse(JSON.stringify(newFavorites)),
          }]);

        if (error) throw error;
      }

      return newFavorites;
    },
    onSuccess: (newFavorites) => {
      queryClient.setQueryData(['user-favorites', user?.id], newFavorites);
    },
    onError: () => {
      toast({ title: 'Erro ao salvar favoritos', description: 'Não foi possível salvar seus atalhos.', variant: 'destructive' });
    },
  });

  // Etapa 102: sem leitura bem-sucedida nao ha base confiavel para recalcular
  // a lista — gravar aqui apagaria os favoritos reais.
  const bloqueadoSemLeitura = !isSuccess;

  const addFavorite = useCallback((shortcut: QuickFavorite) => {
    if (bloqueadoSemLeitura) {
      toast({
        title: 'Favoritos não carregados',
        description: 'A leitura dos seus atalhos falhou. Recarregue antes de alterar, para não sobrescrever o que está salvo.',
        variant: 'destructive',
      });
      return;
    }
    const currentFavorites = dbFavorites ?? DEFAULT_FAVORITES;
    if (currentFavorites.some(f => f.id === shortcut.id)) return;
    if (currentFavorites.length >= MAX_FAVORITES) return;

    const newFavorites = [...currentFavorites, shortcut];
    saveMutation.mutate(newFavorites);
  }, [bloqueadoSemLeitura, dbFavorites, saveMutation]);

  const removeFavorite = useCallback((id: string) => {
    if (bloqueadoSemLeitura) {
      toast({
        title: 'Favoritos não carregados',
        description: 'A leitura dos seus atalhos falhou. Recarregue antes de alterar, para não sobrescrever o que está salvo.',
        variant: 'destructive',
      });
      return;
    }
    const currentFavorites = dbFavorites ?? DEFAULT_FAVORITES;
    const newFavorites = currentFavorites.filter(f => f.id !== id);
    saveMutation.mutate(newFavorites);
  }, [bloqueadoSemLeitura, dbFavorites, saveMutation]);

  const reorderFavorites = useCallback((newOrder: QuickFavorite[]) => {
    if (bloqueadoSemLeitura) return;
    saveMutation.mutate(newOrder);
  }, [bloqueadoSemLeitura, saveMutation]);

  const resetToDefault = useCallback(() => {
    saveMutation.mutate(DEFAULT_FAVORITES);
  }, [saveMutation]);

  const isFavorite = useCallback((id: string) => {
    return favorites.some(f => f.id === id);
  }, [favorites]);

  return {
    favorites,
    /** Etapa 102: a tela precisa distinguir "sem favoritos" de "nao carregou". */
    error: favoritesError,
    /** Etapa 102 / A.18.147: permite recarregar sem sair da tela. */
    retryLoad: refetchFavorites,
    availableShortcuts: AVAILABLE_SHORTCUTS,
    addFavorite,
    removeFavorite,
    reorderFavorites,
    resetToDefault,
    isFavorite,
    maxFavorites: MAX_FAVORITES,
    isLoading,
    isSyncing: isSyncing || saveMutation.isPending,
    /** A.18.147: verdadeiro quando a leitura falhou e nao ha base confiavel. */
    isLoadFailed: isError || !isSuccess,
  };
}
