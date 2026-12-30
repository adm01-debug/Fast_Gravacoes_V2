import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useMemo } from 'react';
import { format, startOfDay, endOfDay, startOfWeek, endOfWeek, startOfMonth, endOfMonth } from 'date-fns';
import { useAuth } from '@/features/auth';

export interface OperatorRanking {
  operatorId: string;
  operatorName: string;
  position: number;
  totalPoints: number;
  totalProduced: number;
  efficiencyRate: number;
  qualityRate: number;
  rankingType: string;
  periodStart: string;
  periodEnd: string;
}

/** Janela do período corrente para o tipo de ranking, igual ao useGamification. */
function getPeriodRange(rankingType: string): { start: Date; end: Date } {
  const now = new Date();

  if (rankingType === 'daily') {
    return { start: startOfDay(now), end: endOfDay(now) };
  }
  if (rankingType === 'monthly') {
    return { start: startOfMonth(now), end: endOfMonth(now) };
  }
  return { start: startOfWeek(now, { weekStartsOn: 1 }), end: endOfWeek(now, { weekStartsOn: 1 }) };
}

/**
 * O cron grava um retrato por dia (period_end = dia do cálculo), então a janela da
 * semana/mês repete o operador e o 1º lugar. Fica só o retrato calculado por
 * último: as linhas com o period_end da linha de calculated_at mais novo. O maior
 * period_end não serve: o cálculo manual grava o fim do período e esconderia os
 * retratos seguintes do cron. As linhas recebidas precisam ser de um só period_start.
 */
export function latestRankingSnapshot<T extends { period_end: string; calculated_at: string }>(
  rows: T[],
): T[] {
  let latest = rows[0];
  for (const row of rows) {
    if (Date.parse(row.calculated_at) > Date.parse(latest.calculated_at)) latest = row;
  }
  return rows.filter(row => row.period_end === latest.period_end);
}

export function useOperatorRankings(rankingType: string = 'weekly') {
  const { user } = useAuth();
  const isAuthenticated = Boolean(user?.id);

  const { start: periodStart, end: periodEnd } = getPeriodRange(rankingType);
  // period_start/period_end são colunas `date`: enviar o timestamp UTC jogaria a
  // borda superior um dia adiante (23:59 em -03:00 vira o dia seguinte em UTC).
  const periodStartDate = format(periodStart, 'yyyy-MM-dd');
  const periodEndDate = format(periodEnd, 'yyyy-MM-dd');

  const {
    data: rankings,
    isLoading: isLoadingRankings,
    isError: isErrorRankings,
  } = useQuery({
    queryKey: ['operator-rankings', rankingType, periodStartDate, periodEndDate],
    queryFn: async () => {
      // Sem o filtro de período o ranking soma todos os períodos já gravados
      // e aparece mais de um 1º lugar.
      const { data, error } = await supabase
        .from('operator_rankings')
        .select('*')
        .eq('ranking_type', rankingType)
        .gte('period_start', periodStartDate)
        .lte('period_end', periodEndDate)
        .order('position', { ascending: true });

      if (error) throw error;
      return latestRankingSnapshot(data ?? []);
    },
    enabled: isAuthenticated,
  });

  const {
    data: profiles,
    isLoading: isLoadingProfiles,
    isError: isErrorProfiles,
  } = useQuery({
    queryKey: ['profiles-for-rankings'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('profiles')
        .select('id, full_name, avatar_url');

      if (error) throw error;
      return data ?? [];
    },
    enabled: isAuthenticated,
  });

  const enrichedRankings = useMemo((): OperatorRanking[] => {
    if (!rankings || !profiles) return [];

    return rankings.map(r => {
      const profile = profiles.find(p => p.id === r.operator_id);
      return {
        operatorId: r.operator_id,
        operatorName: profile?.full_name ?? 'Operador',
        position: r.position,
        totalPoints: r.total_points,
        totalProduced: r.total_produced,
        efficiencyRate: Number(r.efficiency_rate ?? 0),
        qualityRate: Number(r.quality_rate ?? 0),
        rankingType: r.ranking_type,
        periodStart: r.period_start,
        periodEnd: r.period_end,
      };
    });
  }, [rankings, profiles]);

  const topPerformers = useMemo(() => {
    return enrichedRankings.slice(0, 5);
  }, [enrichedRankings]);

  const getRankingByOperator = (operatorId: string) => {
    return enrichedRankings.find(r => r.operatorId === operatorId) ?? null;
  };

  return {
    rankings: enrichedRankings,
    topPerformers,
    getRankingByOperator,
    isLoading: isLoadingRankings || isLoadingProfiles,
    isError: isErrorRankings || isErrorProfiles,
    periodStart,
    periodEnd,
  };
}

/**
 * A.8.42: recorde pessoal = melhor eficiencia semanal de todos os periodos ja
 * gravados. `useOperatorRankings` so enxerga a janela corrente.
 */
export function useOperatorPersonalBest(operatorId: string): number | null {
  const { user } = useAuth();

  const { data } = useQuery({
    queryKey: ['operator-rankings', 'personal-best', operatorId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('operator_rankings')
        .select('efficiency_rate')
        .eq('operator_id', operatorId)
        .eq('ranking_type', 'weekly')
        .order('efficiency_rate', { ascending: false, nullsFirst: false })
        .limit(1);

      if (error) throw error;
      const melhor = data?.[0]?.efficiency_rate;
      return melhor == null ? null : Number(melhor);
    },
    enabled: Boolean(user?.id),
  });

  return data ?? null;
}
