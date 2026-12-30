import { createContext, useContext, useState, useCallback, useMemo, ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

type FeatureFlags = Record<string, boolean>;

interface FeatureFlagsContextType {
  flags: FeatureFlags;
  /** Nome fora da tabela cai no valor padrao informado (default: false). */
  isEnabled: (flag: string, defaultValue?: boolean) => boolean;
  setFlag: (flag: string, enabled: boolean) => void;
  setFlags: (flags: FeatureFlags) => void;
  /** Relê a tabela depois que o painel de flags altera algo. */
  refresh: () => void;
}

const defaultFlags: FeatureFlags = {
  gamification: true,
  mlPredictions: true,
  energyDashboard: true,
  spcDashboard: true,
  offlineMode: true,
  pushNotifications: true,
  voiceCommands: true,
  qrScanner: true,
};

const FeatureFlagsContext = createContext<FeatureFlagsContextType | undefined>(undefined);

export function FeatureFlagsProvider({ children, initial }: { children: ReactNode; initial?: FeatureFlags }) {
  // Alteracoes locais (setFlag/setFlags) continuam valendo por cima do banco.
  const [overrides, setOverrides] = useState<FeatureFlags>({});

  // A.17.38: existiam dois sistemas de flags — este contexto (valores fixos em
  // memoria, montado no AppProviders e nunca lido) e o hook que le a tabela
  // feature_flags. Agora o contexto usa a MESMA query do painel: o banco manda,
  // desligar uma flag no painel vale no menu sem recarregar a pagina, e os
  // nomes de produto que ainda nao estao na tabela seguem nos padroes acima.
  const queryClient = useQueryClient();
  const { data: daTabela } = useQuery({
    queryKey: ['feature-flags'],
    queryFn: async () => {
      const { data, error } = await supabase.from('feature_flags').select('name, is_enabled');
      if (error) throw error;
      const mapa: FeatureFlags = {};
      (data ?? []).forEach((linha) => { mapa[linha.name] = !!linha.is_enabled; });
      return mapa;
    },
    staleTime: 5 * 60 * 1000,
  });

  const refresh = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: ['feature-flags'] });
  }, [queryClient]);

  const flags = useMemo(
    () => ({ ...defaultFlags, ...initial, ...(daTabela ?? {}), ...overrides }),
    [initial, daTabela, overrides],
  );

  const isEnabled = useCallback(
    (flag: string, defaultValue = false) => flags[flag] ?? defaultValue,
    [flags],
  );

  const setFlag = useCallback((flag: string, enabled: boolean) => {
    setOverrides((prev) => ({ ...prev, [flag]: enabled }));
  }, []);

  const setFlags = useCallback((newFlags: FeatureFlags) => {
    setOverrides((prev) => ({ ...prev, ...newFlags }));
  }, []);

  const value = useMemo(
    () => ({ flags, isEnabled, setFlag, setFlags, refresh }),
    [flags, isEnabled, setFlag, setFlags, refresh],
  );

  return (
    <FeatureFlagsContext.Provider value={value}>
      {children}
    </FeatureFlagsContext.Provider>
  );
}

export function useFeatureFlags() {
  const ctx = useContext(FeatureFlagsContext);
  if (!ctx) throw new Error('useFeatureFlags must be used within FeatureFlagsProvider');
  return ctx;
}
