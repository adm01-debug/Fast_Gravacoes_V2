import { useEffect, useRef } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { fetchAllRows } from '@/lib/fetchAllRows';
import { format, startOfWeek, endOfWeek, startOfMonth, endOfMonth, startOfDay, endOfDay } from 'date-fns';
import { toast } from 'sonner';
import { useCelebration } from '@/components/ui/celebration';
import { useAuth } from '@/features/auth';
import { latestRankingSnapshot } from '@/features/production/hooks/useOperatorRankings';
import { logger } from '@/lib/logger';
import { unwrap } from '@/lib/unwrap';

export interface Achievement {
  id: string;
  operator_id: string;
  achievement_type: string;
  achievement_name: string;
  description: string | null;
  icon: string;
  points: number;
  achieved_at: string;
  period_start?: string;
  period_end?: string;
}

export interface OperatorRanking {
  id: string;
  operator_id: string;
  ranking_type: string;
  position: number;
  total_points: number;
  total_produced: number;
  efficiency_rate: number | null;
  quality_rate: number | null;
  period_start: string;
  period_end: string;
  calculated_at: string;
  profile?: { full_name: string | null; avatar_url?: string | null };
  level?: number;
  xp_progress?: number;
  xp_target?: number;
}

export interface Reward {
  id: string;
  name: string;
  description: string;
  cost_points: number;
  icon: string;
  color_class: string;
  stock: number;
}

export interface PendingRedemptionReward {
  id: string;
  name: string | null;
  description: string | null;
  icon: string | null;
  color_class: string | null;
  cost_points: number;
}

export interface PendingRedemption {
  id: string;
  user_id: string;
  points_spent: number;
  status: string | null;
  created_at: string | null;
  reward: PendingRedemptionReward | null;
  operator_name: string | null;
}

export function useGamification(period: 'daily' | 'weekly' | 'monthly' = 'weekly') {
  // A.8.18/A.8.27/A.8.57: o CelebrationProvider estava montado e nenhuma
  // tela comemorava nada. Quando o ranking recalcula e o operador ganha uma
  // conquista nova, a tela vibra com confete + toast. A primeira carga apenas
  // registra o que ja existia — ninguem e parabenizado por conquista antiga.
  const celebration = useCelebration();
  const seenAchievements = useRef<Set<string> | null>(null);

  const { user, isManager, isCoordinator } = useAuth();
  const queryClient = useQueryClient();
  const isAuthenticated = Boolean(user?.id);
  const now = new Date();

  let periodStart: Date;
  let periodEnd: Date;

  if (period === 'daily') {
    periodStart = startOfDay(now);
    periodEnd = endOfDay(now);
  } else if (period === 'weekly') {
    periodStart = startOfWeek(now, { weekStartsOn: 1 });
    periodEnd = endOfWeek(now, { weekStartsOn: 1 });
  } else {
    periodStart = startOfMonth(now);
    periodEnd = endOfMonth(now);
  }

  // Fetch rankings from database (persisted)
  const rankingsQuery = useQuery({
    queryKey: ['operator-rankings', period],
    queryFn: async () => {
      // First try to get persisted rankings
      const { data, error } = await supabase
        .from('operator_rankings')
        .select('id, operator_id, ranking_type, period_start, period_end, position, total_points, total_produced, efficiency_rate, quality_rate, calculated_at')
        .eq('ranking_type', period)
        // Igualdade: o lte abaixo alcança o dia seguinte e traria o período que começa nele.
        .eq('period_start', format(periodStart, 'yyyy-MM-dd'))
        .lte('period_end', periodEnd.toISOString())
        .order('position', { ascending: true });

      if (error) throw error;

      const rankings = latestRankingSnapshot(data ?? []);

      // Get profiles for operator names
      const operatorIds = rankings.map(r => r.operator_id);

      if (operatorIds.length === 0) {
        // No persisted rankings, calculate on the fly
        return await calculateRankingsLocally(periodStart, periodEnd, period);
      }

      const { data: profiles, error: profilesError } = await supabase
        .from('profiles')
        .select('id, full_name, avatar_url')
        .in('id', operatorIds);
      // Nome é secundário: o ranking aparece com "Operador N".
      if (profilesError) logger.warn('Falha ao buscar nomes do ranking', profilesError, 'useGamification');

      const profileMap = new Map(profiles?.map(p => [p.id, p]) || []);

      return rankings.map(r => {
        const profile = profileMap.get(r.operator_id) || { full_name: `Operador ${r.position}`, avatar_url: null };
        const levelInfo = calculateLevelInfo(r.total_points);
        return {
          ...r,
          profile,
          ...levelInfo,
        };
      }) as OperatorRanking[];
    },
    enabled: isAuthenticated,
    staleTime: 60000,
  });

  // Fetch achievements
  const achievementsQuery = useQuery({
    queryKey: ['operator-achievements'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('operator_achievements')
        .select('id, operator_id, achievement_type, achievement_name, description, icon, points, achieved_at, period_start, period_end')
        .order('achieved_at', { ascending: false })
        .limit(50);

      if (error) throw error;
      return data as Achievement[];
    },
    enabled: isAuthenticated,
    staleTime: 60000,
  });

  const achievements = achievementsQuery.data;
  useEffect(() => {
    if (!achievements) return;

    const atuais = new Set(achievements.map((a) => a.id));
    if (seenAchievements.current === null) {
      seenAchievements.current = atuais;
      return;
    }

    const anteriores = seenAchievements.current;
    const novas = achievements.filter((a) => !anteriores.has(a.id));
    seenAchievements.current = atuais;
    if (novas.length === 0) return;

    const primeira = novas[0];
    celebration.triggerConfetti();
    celebration.celebrate({
      title: novas.length === 1 ? 'Nova conquista!' : `${novas.length} novas conquistas!`,
      message: novas.length === 1
        ? `${primeira.achievement_name} (+${primeira.points} pontos)`
        : novas.map((a) => a.achievement_name).join(', '),
      icon: 'trophy',
    });
  }, [achievements, celebration]);

  // Mutation to trigger ranking calculation
  const calculateRankingsMutation = useMutation({
    mutationFn: async (rankingType: 'daily' | 'weekly' | 'monthly') => {
      const { data, error } = await supabase.functions.invoke('calculate-rankings', {
        body: { ranking_type: rankingType },
      });

      if (error) throw error;
      return data;
    },
    onSuccess: (data) => {
      toast.success(`Rankings ${period} calculados: ${data.rankings_count} operadores`);
      queryClient.invalidateQueries({ queryKey: ['operator-rankings'] });
      queryClient.invalidateQueries({ queryKey: ['operator-achievements'] });
    },
    onError: () => {
      toast.error('Erro ao calcular rankings');
    },
  });

  // Fetch rewards store
  const rewardsQuery = useQuery({
    queryKey: ['gamification-rewards'],
    queryFn: async () => {
      const { data, error } = await supabase.from('gamification_rewards').select('id, name, description, cost_points, icon, color_class, stock').eq('is_active', true);
      if (error) throw error;
      return data as Reward[];
    },
    enabled: isAuthenticated,
    staleTime: 300000,
  });

  // Calculate user balance
  const balanceQuery = useQuery({
    queryKey: ['user-points-balance', user?.id],
    enabled: !!user?.id,
    queryFn: async () => {
      if (!user?.id) return 0;

      // N35: os dois erros eram descartados. Uma falha de rede devolvia
      // `undefined` -> earned 0 / spent 0 e a tela anunciava "saldo 0" para
      // quem tinha pontos. Quem nao tem erro vira erro explicito.
      const { data: achievements, error: achievementsError } = await supabase
        .from('operator_achievements')
        .select('points')
        .eq('operator_id', user.id);
      if (achievementsError) throw achievementsError;

      const earned = (achievements || []).reduce((sum, a) => sum + a.points, 0);

      // Deduct redemptions
      const { data: redemptions, error: redemptionsError } = await supabase
        .from('reward_redemptions')
        .select('points_spent')
        .eq('user_id', user.id)
        .neq('status', 'cancelled');
      if (redemptionsError) throw redemptionsError;

      const spent = (redemptions || []).reduce((sum, r) => sum + r.points_spent, 0);

      return Math.max(0, earned - spent);
    },
    staleTime: 30000,
  });

  // Fetch redemptions history
  const redemptionsQuery = useQuery({
    queryKey: ['reward-redemptions', user?.id],
    enabled: !!user?.id,
    queryFn: async () => {
      if (!user?.id) return [];

      const { data, error } = await supabase
        .from('reward_redemptions')
        .select('*, reward:gamification_rewards(*)')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data;
    },
    staleTime: 60000,
  });

  // A.8.63: fila de resgates para a coordenacao. Antes nao havia tela nem
  // policy de UPDATE — o pedido do operador ficava 'pending' para sempre.
  const pendingRedemptionsQuery = useQuery<Array<PendingRedemption>>({
    queryKey: ['pending-reward-redemptions'],
    enabled: Boolean(user?.id) && (isManager || isCoordinator),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('reward_redemptions')
        .select('*, reward:gamification_rewards(*)')
        .eq('status', 'pending')
        .order('created_at', { ascending: true });
      if (error) throw error;
      const pendentes: PendingRedemption[] = (data ?? []).map((r) => ({ ...r, operator_name: null }));
      if (pendentes.length === 0) return pendentes;

      // `reward_redemptions.user_id` aponta para auth.users, nao para
      // `profiles` — nao existe FK para o PostgREST embutir o nome.
      const { data: perfis, error: perfisError } = await supabase
        .from('profiles')
        .select('id, full_name')
        .in('id', pendentes.map((r) => r.user_id));
      if (perfisError) throw perfisError;

      const nomePorId = new Map((perfis ?? []).map((p) => [p.id, p.full_name]));
      return pendentes.map((r) => ({ ...r, operator_name: nomePorId.get(r.user_id) ?? null }));
    },
    staleTime: 30000,
  });

  const reviewRedemption = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: 'approved' | 'cancelled' }) => {
      const { error } = await supabase
        .from('reward_redemptions')
        .update({ status })
        .eq('id', id)
        .eq('status', 'pending');
      if (error) throw new Error(error.message);
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['pending-reward-redemptions'] });
      queryClient.invalidateQueries({ queryKey: ['reward-redemptions'] });
      queryClient.invalidateQueries({ queryKey: ['user-points-balance'] });
      toast.success(
        variables.status === 'approved' ? 'Resgate aprovado.' : 'Resgate recusado e pontos devolvidos.'
      );
    },
    onError: (error: unknown) => {
      const msg = error instanceof Error ? error.message : '';
      toast.error(msg || 'Nao foi possivel atualizar o resgate.');
    },
  });

  // Redemption mutation
  const redeemReward = useMutation({
    mutationFn: async (reward: Reward) => {
      if (!user?.id) {
        throw new Error('Usuário não autenticado.');
      }

      // O saldo e conferido dentro de `resgatar_recompensa`, no mesmo comando
      // do banco que grava o resgate. Conferir aqui, em duas idas ao servidor,
      // deixava dois cliques simultaneos gastarem o mesmo saldo duas vezes.
      const { error } = await supabase.rpc('resgatar_recompensa', { p_reward_id: reward.id });
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['user-points-balance'] });
      toast.success('Resgate solicitado com sucesso! Aguardando aprovação.');
    },
    // Recusa de saldo/estoque vem do banco com o motivo escrito; sem isso o
    // operador so via 'erro ao solicitar' e nao sabia que faltava ponto.
    onError: (error: unknown) => {
      const msg = error instanceof Error ? error.message : '';
      toast.error(msg || 'Erro ao solicitar resgate. Tente novamente.');
    },
  });

  return {
    rankings: rankingsQuery.data || [],
    achievements: achievementsQuery.data || [],
    rewards: rewardsQuery.data || [],
    balance: balanceQuery.data || 0,
    isLoading: rankingsQuery.isLoading || achievementsQuery.isLoading || rewardsQuery.isLoading,
    // Etapa 080: sem o erro aqui, a tela mostrava ranking vazio, zero conquista
    // e saldo 0 quando a leitura falhava — o operador concluia que perdeu os
    // pontos dele.
    error: rankingsQuery.error || achievementsQuery.error || rewardsQuery.error,
    refetchAll: () => {
      rankingsQuery.refetch();
      achievementsQuery.refetch();
      rewardsQuery.refetch();
      balanceQuery.refetch();
    },
    periodStart,
    periodEnd,
    calculateRankings: () => calculateRankingsMutation.mutate(period),
    isCalculating: calculateRankingsMutation.isPending,
    redeemReward,
    redemptionsQuery,
    pendingRedemptionsQuery,
    reviewRedemption
  };
}

// Local calculation fallback when no persisted rankings exist
async function calculateRankingsLocally(
  periodStart: Date,
  periodEnd: Date,
  period: string
): Promise<OperatorRanking[]> {
  // jobs cresce sem teto: paginado para não truncar em 1000 linhas
  // (cap do PostgREST) e distorcer o ranking.
  const jobsQuery = supabase
    .from('jobs')
    .select('id, machine_id, produced_quantity, quantity, lost_pieces')
    .eq('status', 'finished')
    .gte('actual_end_time', periodStart.toISOString())
    .lte('actual_end_time', periodEnd.toISOString())
    .order('id');
  const jobs = await fetchAllRows((o, l) => jobsQuery.range(o, o + l - 1));

  // Sem o vínculo operador-máquina o ranking sairia vazio: a falha é da tela.
  const assignments = unwrap(
    await supabase.from('operator_machines').select('operator_id, machine_id'),
  );

  const { data: profiles, error: profilesError } = await supabase.from('profiles').select('id, full_name, avatar_url');
  if (profilesError) logger.warn('Falha ao buscar nomes do ranking', profilesError, 'useGamification');

  // Build machine to operator map
  const machineToOperator: Record<string, string> = {};
  (assignments || []).forEach((a) => {
    machineToOperator[a.machine_id] = a.operator_id;
  });

  // Aggregate stats by operator
  const operatorStats: Record<string, { produced: number; quantity: number; lost: number; jobs: number }> = {};

  jobs.forEach(job => {
    if (!job.machine_id) return;
    const operatorId = machineToOperator[job.machine_id];
    if (!operatorId) return;

    if (!operatorStats[operatorId]) {
      operatorStats[operatorId] = { produced: 0, quantity: 0, lost: 0, jobs: 0 };
    }
    operatorStats[operatorId].produced += job.produced_quantity || 0;
    operatorStats[operatorId].quantity += job.quantity || 0;
    operatorStats[operatorId].lost += job.lost_pieces || 0;
    operatorStats[operatorId].jobs += 1;
  });

  const profileMap = new Map(profiles?.map(p => [p.id, p]) || []);

  const rankings: OperatorRanking[] = Object.entries(operatorStats)
    .map(([id, stats]) => {
      const efficiency = stats.quantity > 0 ? (stats.produced / stats.quantity) * 100 : 0;
      const quality = (stats.produced + stats.lost) > 0
        ? (stats.produced / (stats.produced + stats.lost)) * 100
        : 100;

      const points = Math.round(stats.produced + efficiency * 10 + quality * 5 + stats.jobs * 2);

      return {
        id: crypto.randomUUID(),
        operator_id: id,
        ranking_type: period,
        position: 0,
        total_points: points,
        total_produced: stats.produced,
        efficiency_rate: Math.round(efficiency * 100) / 100,
        quality_rate: Math.round(quality * 100) / 100,
        period_start: periodStart.toISOString(),
        period_end: periodEnd.toISOString(),
        calculated_at: new Date().toISOString(),
        profile: profileMap.get(id) || { full_name: `Operador`, avatar_url: null },
        ...calculateLevelInfo(points),
      };
    })
    .sort((a, b) => b.total_points - a.total_points)
    .map((r, i) => ({ ...r, position: i + 1 }));

  return rankings;
}

function calculateLevelInfo(points: number) {
  const level = Math.floor(points / 1000) + 1;
  const xp_progress = points % 1000;
  const xp_target = 1000;
  return { level, xp_progress, xp_target };
}
