import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { startOfMonth, endOfMonth, subMonths, format } from 'date-fns';
import { showErrorToast } from '@/lib/errorHandling';
import { useBusinessConfig } from '@/features/admin/hooks/useBusinessConfig';
import { useAlertLimits } from '@/hooks/useAlertLimits';
import { queryKeys } from '@/lib/queryKeys';

// A.9.107 / A.4.20: limiares de alerta gravados em Configuracoes > Alertas
// (localStorage). O pico de energia configuravel era o unico sem leitor.

export const ENERGY_PEAK_KW_DEFAULT = 100;

export interface EnergyConsumption {
  id: string;
  machine_id: string | null;
  recorded_at: string;
  consumption_kwh: number;
  power_factor: number | null;
  voltage: number | null;
  current_amps: number | null;
  peak_demand_kw: number | null;
  cost_per_kwh: number;
  total_cost: number;
  reading_type: string;
  notes: string | null;
  machine?: { name: string; code: string };
}

export interface EnergyAlert {
  id: string;
  machine_id: string | null;
  alert_type: string;
  threshold_value: number;
  current_value: number;
  severity: string;
  message: string;
  is_resolved: boolean;
  resolved_at: string | null;
  resolved_by: string | null;
  created_at: string;
  machine?: { name: string };
  // Nome do responsavel pela resolucao, juntado em memoria (ver resolvedAlertsQuery).
  resolved_by_name?: string | null;
}

export interface EnergyTarget {
  id: string;
  machine_id: string | null;
  technique_id: string | null;
  target_type: string;
  target_value: number;
  period_start: string;
  period_end: string;
  is_active: boolean;
}

export interface EnergyStats {
  totalConsumption: number;
  totalCost: number;
  avgDailyConsumption: number;
  peakDemand: number;
  avgPowerFactor: number;
  costTrend: number;
  consumptionByMachine: { machineId: string; machineName: string; consumption: number; cost: number }[];
  dailyConsumption: { date: string; consumption: number; cost: number }[];
  hourlyPattern: { hour: number; avgConsumption: number }[];
  carbonFootprintKg: number;
  carbonFactor: number;
  energyScore: number;
  /** Maior pico (kW) entre as leituras do periodo. */
  peakDemandKw: number;
  /** Leitura que registrou esse pico (para identificar a maquina). */
  peakDemandAt: { recordedAt: string; machineName: string | null; peakKw: number } | null;
  /** Limite de pico configurado em Configuracoes > Alertas. */
  peakThresholdKw: number;
  /** true quando alguma leitura do periodo passou do limite configurado. */
  peakExceeded: boolean;
}

export interface UseEnergyOptions {
  start?: Date;
  end?: Date;
  // false desativa as consultas (ex.: sem permissao energy:read o RLS
  // bloquearia e o hook retornaria "erro" em vez de dados). E tambem evita
  // devolver dados de cache: stats e os arrays ficam vazios quando disabled.
  enabled?: boolean;
}

/**
 * Fator médio de emissão da matriz elétrica brasileira (kg CO2 por kWh).
 * Padrão do próprio sistema; pode ser trocado em `business_config` na chave
 * `carbon_factor_kg_kwh` (o relatório MCTI publica a série mensal).
 */
export const CARBON_FACTOR_DEFAULT = 0.088;

export function useEnergy(dateRange?: { start: Date; end: Date }, options?: UseEnergyOptions) {
  const { enabled = true } = options || {};
  const { getConfig } = useBusinessConfig();
  const carbonFactor = Number(getConfig<number>('carbon_factor_kg_kwh', CARBON_FACTOR_DEFAULT));
  // A.9.107 / A.10.30: o pico configuravel vem de business_config; o ref evita
  // que a mutation leia um valor velho capturado no render.
  const { limites } = useAlertLimits();
  const peakThresholdRef = useRef(limites.energyPeakKw);
  useEffect(() => { peakThresholdRef.current = limites.energyPeakKw; }, [limites.energyPeakKw]);
  const queryClient = useQueryClient();
  const now = new Date();
  const start = dateRange?.start || startOfMonth(now);
  const end = dateRange?.end || endOfMonth(now);
  const prevStart = startOfMonth(subMonths(start, 1));
  const prevEnd = endOfMonth(subMonths(start, 1));

  // Fetch consumption data
  const consumptionQuery = useQuery({
    queryKey: queryKeys.energy.consumptionBetween(start.toISOString(), end.toISOString()),
    enabled,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('energy_consumption')
        .select('*, machine:machines(name, code)')
        .gte('recorded_at', start.toISOString())
        .lte('recorded_at', end.toISOString())
        .order('recorded_at', { ascending: false });

      if (error) throw error;
      return data as EnergyConsumption[];
    },
    staleTime: 60000,
  });

  // Fetch previous month consumption for trend comparison
  const prevConsumptionQuery = useQuery({
    queryKey: queryKeys.energy.previousBetween(prevStart.toISOString(), prevEnd.toISOString()),
    enabled,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('energy_consumption')
        .select('total_cost')
        .gte('recorded_at', prevStart.toISOString())
        .lte('recorded_at', prevEnd.toISOString());

      if (error) throw error;
      return data as { total_cost: number }[];
    },
    staleTime: 300000, // 5 min - previous month rarely changes
  });

  // Fetch alerts
  const alertsQuery = useQuery({
    queryKey: queryKeys.energy.alerts,
    enabled,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('energy_alerts')
        .select('*, machine:machines(name)')
        .eq('is_resolved', false)
        .order('created_at', { ascending: false })
        .limit(50);

      if (error) throw error;
      return data as EnergyAlert[];
    },
    staleTime: 30000,
  });

  // Historico dos alertas ja resolvidos, com o responsavel. resolved_by nao tem
  // FK para profiles, entao um embed do PostgREST cairia em PGRST200 e derrubaria
  // a query inteira: o nome vem de uma consulta separada juntada em memoria.
  const resolvedAlertsQuery = useQuery({
    queryKey: queryKeys.energy.resolvedAlerts,
    enabled,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('energy_alerts')
        .select('*, machine:machines(name)')
        .eq('is_resolved', true)
        .order('resolved_at', { ascending: false })
        .limit(10);

      if (error) throw error;

      const resolved = (data || []) as EnergyAlert[];
      const resolverIds = [...new Set(
        resolved.map(a => a.resolved_by).filter((id): id is string => Boolean(id))
      )];

      // Sem permissao de ler profiles o nome fica nulo e a tela mostra o aviso
      // de responsavel nao identificado - nao e motivo para esconder o historico.
      let profileMap = new Map<string, string | null>();
      if (resolverIds.length > 0) {
        const { data: profiles } = await supabase
          .from('profiles')
          .select('id, full_name')
          .in('id', resolverIds);
        profileMap = new Map((profiles || []).map(p => [p.id, p.full_name]));
      }

      return resolved.map(a => ({
        ...a,
        resolved_by_name: a.resolved_by ? profileMap.get(a.resolved_by) ?? null : null,
      }));
    },
    staleTime: 30000,
  });

  // Fetch targets
  const targetsQuery = useQuery({
    queryKey: queryKeys.energy.targets,
    enabled,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('energy_targets')
        .select('*')
        .eq('is_active', true);

      if (error) throw error;
      return data as EnergyTarget[];
    },
    staleTime: 60000,
  });

  // Calculate stats
  const stats: EnergyStats = (() => {
    // enabled=false (ex.: sem energy:read) nao deve computar stats com dados
    // de cache: react-query mantem data mesmo com o fetch desativado.
    const consumption = enabled ? (consumptionQuery.data || []) : [];

    const totalConsumption = consumption.reduce((sum, c) => sum + Number(c.consumption_kwh), 0);
    const totalCost = consumption.reduce((sum, c) => sum + Number(c.total_cost), 0);
    const peakDemand = Math.max(...consumption.map(c => Number(c.peak_demand_kw) || 0), 0);
    const peakThresholdKw = limites.energyPeakKw;
    const peakReading = consumption.reduce<EnergyConsumption | null>((worst, c) => {
      const kw = Number(c.peak_demand_kw) || 0;
      if (kw <= 0) return worst;
      if (!worst || kw > (Number(worst.peak_demand_kw) || 0)) return c;
      return worst;
    }, null);
    const powerFactorEntries = consumption.filter(c => c.power_factor != null);
    const avgPowerFactor = powerFactorEntries.length > 0
      ? powerFactorEntries.reduce((sum, c) => sum + (Number(c.power_factor) || 0), 0) / powerFactorEntries.length
      : 0;

    // Days in range
    const days = Math.max(1, Math.ceil((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)));
    const avgDailyConsumption = totalConsumption / days;

    // Compare with previous month using separate query
    const prevData = enabled ? (prevConsumptionQuery.data || []) : [];
    const prevTotal = prevData.reduce((sum, c) => sum + Number(c.total_cost), 0);
    const costTrend = prevTotal > 0 ? ((totalCost - prevTotal) / prevTotal) * 100 : 0;

    // Group by machine
    const byMachine = new Map<string, { name: string; consumption: number; cost: number }>();
    consumption.forEach(c => {
      if (c.machine_id) {
        const existing = byMachine.get(c.machine_id) || {
          name: c.machine?.name || 'Desconhecida',
          consumption: 0,
          cost: 0
        };
        existing.consumption += Number(c.consumption_kwh);
        existing.cost += Number(c.total_cost);
        byMachine.set(c.machine_id, existing);
      }
    });
    const consumptionByMachine = Array.from(byMachine.entries()).map(([id, data]) => ({
      machineId: id,
      machineName: data.name,
      consumption: data.consumption,
      cost: data.cost,
    })).sort((a, b) => b.consumption - a.consumption);

    // Group by day
    const byDay = new Map<string, { consumption: number; cost: number }>();
    consumption.forEach(c => {
      const date = format(new Date(c.recorded_at), 'yyyy-MM-dd');
      const existing = byDay.get(date) || { consumption: 0, cost: 0 };
      existing.consumption += Number(c.consumption_kwh);
      existing.cost += Number(c.total_cost);
      byDay.set(date, existing);
    });
    const dailyConsumption = Array.from(byDay.entries())
      .map(([date, data]) => ({ date, ...data }))
      .sort((a, b) => a.date.localeCompare(b.date));

    // Hourly pattern
    const byHour = new Map<number, number[]>();
    consumption.forEach(c => {
      const hour = new Date(c.recorded_at).getHours();
      const existing = byHour.get(hour) || [];
      existing.push(Number(c.consumption_kwh));
      byHour.set(hour, existing);
    });
    const hourlyPattern = Array.from({ length: 24 }, (_, i) => {
      const values = byHour.get(i) || [];
      return {
        hour: i,
        avgConsumption: values.length > 0 ? values.reduce((a, b) => a + b, 0) / values.length : 0,
      };
    });

    // A.9.56: o fator era um 0,088 fixo no código (média histórica da matriz
    // brasileira). Agora vem de business_config.carbon_factor_kg_kwh, com
    // 0,088 como reserva, então o número exibido é auditável.
    const fatorCarbono = Number.isFinite(carbonFactor) && carbonFactor > 0 ? carbonFactor : CARBON_FACTOR_DEFAULT;
    const carbonFootprintKg = totalConsumption * fatorCarbono;

    // Nota de energia (0-100): fator de potência 40%, pico de demanda 30%,
    // tendência de custo 30%. O pico perde nota quando passa de 5x a média
    // diária de consumo (indicador de partidas simultâneas).
    const powerFactorBonus = avgPowerFactor >= 0.92 ? 40 : (avgPowerFactor / 0.92) * 40;
    const peakDemandPenalty = peakDemand > avgDailyConsumption * 5 ? 0 : 30;
    const trendBonus = costTrend <= 0 ? 30 : Math.max(0, 30 - costTrend);
    const energyScore = Math.min(100, Math.round(powerFactorBonus + peakDemandPenalty + trendBonus));

    return {
      totalConsumption,
      totalCost,
      avgDailyConsumption,
      peakDemand,
      avgPowerFactor,
      costTrend,
      consumptionByMachine,
      dailyConsumption,
      hourlyPattern,
      carbonFootprintKg,
      carbonFactor: fatorCarbono,
      energyScore,
      peakDemandKw: peakDemand,
      peakDemandAt: peakReading
        ? {
            recordedAt: peakReading.recorded_at,
            machineName: peakReading.machine?.name ?? null,
            peakKw: Number(peakReading.peak_demand_kw) || 0,
          }
        : null,
      peakThresholdKw,
      peakExceeded: peakDemand > peakThresholdKw,
    };
  })();

  // Add consumption reading
  const addConsumption = useMutation({
    mutationFn: async (data: {
      machine_id: string;
      consumption_kwh: number;
      power_factor?: number;
      voltage?: number;
      current_amps?: number;
      peak_demand_kw?: number;
      reading_type?: string;
      notes?: string;
    }) => {
      const { error } = await supabase
        .from('energy_consumption')
        .insert(data);
      if (error) throw error;

      // A.9.107 / A.4.20: a leitura que passa do pico configurado gera alerta
      // na propria tabela energy_alerts, que a tela de Energia ja lista.
      const peakKw = Number(data.peak_demand_kw) || 0;
      const peakThresholdKw = peakThresholdRef.current;
      if (peakKw > peakThresholdKw) {
        const severity = peakKw > peakThresholdKw * 1.2 ? 'critical' : 'warning';
        const { error: alertError } = await supabase.from('energy_alerts').insert({
          alert_type: 'peak_demand',
          threshold_value: peakThresholdKw,
          current_value: peakKw,
          severity,
          message: `Pico de ${peakKw.toFixed(1)} kW acima do limite de ${peakThresholdKw} kW`,
          machine_id: data.machine_id,
        });
        // Alerta e acessorio: falha aqui nao invalida a leitura ja gravada.
        if (alertError) showErrorToast(alertError, 'Leitura salva, mas o alerta de pico não foi gerado');
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.energy.consumption });
      queryClient.invalidateQueries({ queryKey: queryKeys.energy.alerts });
    },
    onError: (error: Error) => {
      showErrorToast(error, 'Erro ao registrar consumo');
    },
  });

  // A.9.10: leitura errada (digitacao ou estimativa) nao podia ser corrigida
  // nem removida, e ficava somando no custo do mes.
  const updateConsumption = useMutation({
    mutationFn: async ({ id, ...data }: { id: string } & Partial<{
      consumption_kwh: number;
      power_factor: number | null;
      peak_demand_kw: number | null;
      voltage: number | null;
      current_amps: number | null;
      notes: string | null;
    }>) => {
      const totalCost = data.consumption_kwh !== undefined
        ? null
        : undefined;
      // A.9.10: sem `.select()` um UPDATE barrado pela policy responde 0 linhas
      // e sem erro - a tela dizia "salvo" com a leitura intacta.
      const { data: alteradas, error } = await supabase
        .from('energy_consumption')
        .update({ ...data, ...(totalCost === null ? { total_cost: null } : {}) })
        .eq('id', id)
        .select('id');
      if (error) throw error;
      if (!alteradas || alteradas.length === 0) {
        throw new Error('Nenhuma leitura foi corrigida. Verifique sua permissao (coordenador ou gestor).');
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.energy.consumption });
    },
    onError: (error: Error) => {
      showErrorToast(error, 'Erro ao corrigir leitura');
    },
  });

  const deleteConsumption = useMutation({
    mutationFn: async (id: string) => {
      // A.9.10: mesma armadilha do update - DELETE sem retorno mostra
      // "excluida" mesmo quando a policy bloqueia.
      const { data: excluidas, error } = await supabase
        .from('energy_consumption')
        .delete()
        .eq('id', id)
        .select('id');
      if (error) throw error;
      if (!excluidas || excluidas.length === 0) {
        throw new Error('Nenhuma leitura foi excluida. Verifique sua permissao (coordenador ou gestor).');
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.energy.consumption });
    },
    onError: (error: Error) => {
      showErrorToast(error, 'Erro ao excluir leitura');
    },
  });

  // Resolve alert
  const resolveAlert = useMutation({
    mutationFn: async (alertId: string) => {
      // Sem resolved_by o historico registra quando o alerta foi resolvido mas
      // nao por quem, e nao ha responsavel a cobrar se o consumo voltar a subir.
      const { data: { session } } = await supabase.auth.getSession();
      const resolvedBy = session?.user?.id;
      if (!resolvedBy) {
        throw new Error('Sessao expirada. Entre novamente para resolver o alerta.');
      }

      // A policy de UPDATE exige papel (coordinator/manager/operator/admin):
      // barrada, o PostgREST volta sem erro e sem linha, e a tela confirmaria
      // uma resolucao que nao aconteceu.
      const { data, error } = await supabase
        .from('energy_alerts')
        .update({ is_resolved: true, resolved_at: new Date().toISOString(), resolved_by: resolvedBy })
        .eq('id', alertId)
        .select('id')
        .maybeSingle();
      if (error) throw error;
      if (!data) {
        throw new Error('Nenhum alerta foi resolvido. Verifique sua permissao (admin, gestor, coordenador ou operador).');
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.energy.alerts });
      queryClient.invalidateQueries({ queryKey: queryKeys.energy.resolvedAlerts });
    },
    onError: (error: Error) => {
      showErrorToast(error, 'Erro ao resolver alerta de energia');
    },
  });

  // Create target
  const createTarget = useMutation({
    mutationFn: async (data: Omit<EnergyTarget, 'id'>) => {
      // A.9.10: insert barrado nao lanca erro; so descobre com `.select()`.
      const { data: criadas, error } = await supabase
        .from('energy_targets')
        .insert(data)
        .select('id');
      if (error) throw error;
      if (!criadas || criadas.length === 0) {
        throw new Error('Nenhuma meta foi cadastrada. Verifique sua permissao (coordenador ou gestor).');
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.energy.targets });
    },
    onError: (error: Error) => {
      showErrorToast(error, 'Erro ao criar meta de energia');
    },
  });

  // A.9.10: a meta so podia ser criada - quem digitava o valor errado tinha de
  // conviver com ele. Editar e desativar usam as mesmas policies de UPDATE.
  const updateTarget = useMutation({
    mutationFn: async ({ id, ...data }: { id: string } & Partial<{
      target_value: number;
      target_type: string;
      machine_id: string | null;
      period_start: string;
      period_end: string;
      is_active: boolean;
    }>) => {
      const { data: alteradas, error } = await supabase
        .from('energy_targets')
        .update(data)
        .eq('id', id)
        .select('id');
      if (error) throw error;
      if (!alteradas || alteradas.length === 0) {
        throw new Error('Nenhuma meta foi alterada. Verifique sua permissao (coordenador ou gestor).');
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.energy.targets });
    },
    onError: (error: Error) => {
      showErrorToast(error, 'Erro ao alterar meta de energia');
    },
  });

  const deleteTarget = useMutation({
    mutationFn: async (id: string) => {
      const { data: excluidas, error } = await supabase
        .from('energy_targets')
        .delete()
        .eq('id', id)
        .select('id');
      if (error) throw error;
      if (!excluidas || excluidas.length === 0) {
        throw new Error('Nenhuma meta foi excluida. Verifique sua permissao (coordenador ou gestor).');
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.energy.targets });
    },
    onError: (error: Error) => {
      showErrorToast(error, 'Erro ao excluir meta de energia');
    },
  });

  return {
    consumption: enabled ? (consumptionQuery.data || []) : [],
    alerts: enabled ? (alertsQuery.data || []) : [],
    resolvedAlerts: enabled ? (resolvedAlertsQuery.data || []) : [],
    targets: enabled ? (targetsQuery.data || []) : [],
    stats,
    isLoading: consumptionQuery.isLoading || alertsQuery.isLoading,
    // RLS/permissao negando a leitura (energy:read revogada) produz erro de
    // query em vez de stats zerados; o chamador distingue "indisponivel"
    // (sem acesso) de consumo zero real. So as consultas de consumo importam
    // para o total exibido - falha em alerts/targets/historico nao esconde o
    // total (falha auxiliar esconderia o dado principal).
    hasError: Boolean(
      consumptionQuery.error ||
      prevConsumptionQuery.error
    ),
    // Falha na consulta de alertas precisa ser distinguida de "nenhum alerta":
    // sem isso a lista vazia esconderia um erro de RLS ou de rede.
    hasAlertsError: Boolean(alertsQuery.error),
    // Mesma distincao para o historico de resolvidos: lista vazia nao pode
    // esconder falha de leitura.
    hasResolvedAlertsError: Boolean(resolvedAlertsQuery.error),
    isResolvedAlertsLoading: enabled && resolvedAlertsQuery.isLoading,
    addConsumption,
    resolveAlert,
    updateConsumption,
    deleteConsumption,
    createTarget,
    updateTarget,
    deleteTarget,
  };
}
