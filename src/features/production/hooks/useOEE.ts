import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useSchedulingData } from '@/features/jobs';
import { useBusinessConfig } from '@/features/admin';
import { startOfDay, endOfDay, subDays, differenceInMinutes, parseISO, isWithinInterval, isValid } from 'date-fns';
import { toZonedTime } from 'date-fns-tz';
import { logger } from '@/lib/logger';
import { downloadWorkbook, type Cell } from '@/lib/excel';
import { calculateRealOEE } from '@/features/production/services/oeeCalculations';
import { operatingWindowMinutes } from '@/lib/businessHours';
import { fetchAllRows } from '@/lib/fetchAllRows';
import {
  extrairConsumiveis,
  niveisDeConsumiveis,
  type ConsumableLike,
  type StockItemLike,
} from '@/features/production/lib/studioConsumables';
import { STUDIOS } from '@/features/analytics/constants/oee';
import { shiftOfHour } from '@/hooks/shift-handover/shiftSchedule';
import { useShiftSchedule } from '@/hooks/shift-handover/useShiftSchedule';

const SP_TIMEZONE = 'America/Sao_Paulo';

/**
 * A.4.52 - heuristica de saude: sem falha corretiva a maquina e 100% saudavel;
 * cada falha no periodo custa 15 pontos; uma hora de reparo custa 5 pontos
 * (MTTR >= 20h zera). O OEE continua sendo OEE - antes o cartao repetia o OEE
 * chamando de saude, o que escondia maquina que falha mas produz.
 */
const PENALIDADE_POR_FALHA = 15;
const PENALIDADE_POR_HORA_REPARO = 5;

export function saudeDaMaquina(
  m: Pick<StudioHealthMetrics, 'falhasCorretivas' | 'mttrHoras'>,
): number {
  const bruto =
    100 -
    m.falhasCorretivas * PENALIDADE_POR_FALHA -
    (m.mttrHoras ?? 0) * PENALIDADE_POR_HORA_REPARO;
  return Math.round(Math.max(0, Math.min(100, bruto)));
}

// Data validation helpers
function isValidDate(dateStr: string | null | undefined): dateStr is string {
  if (!dateStr) return false;
  try {
    const date = parseISO(dateStr);
    return isValid(date);
  } catch {
    return false;
  }
}


export interface LinhaSaudeMaquina {
  machine_id: string;
  period_start: string;
  period_end: string;
  calculated_at: string;
  maintenance_count: number | null;
  corrective_maintenance_count: number | null;
  avg_time_between_failures: number | null;
  avg_repair_time: number | null;
}

/**
 * Consolida o retrato mais recente de cada maquina do estudio. Devolve `null`
 * quando nenhuma maquina tem metrica - a tela mostra "sem leitura" em vez de
 * um numero inventado.
 */
export function saudeDoEstudio(
  linhas: LinhaSaudeMaquina[],
): { score: number; metrics: StudioHealthMetrics } | null {
  if (linhas.length === 0) return null;
  const notas: number[] = [];
  let falhas = 0;
  let manutencoes = 0;
  const mtbfs: number[] = [];
  const mttrs: number[] = [];
  for (const l of linhas) {
    const falhasCorretivas = sanitizeNumber(l.corrective_maintenance_count ?? 0);
    const mttrHoras =
      typeof l.avg_repair_time === 'number' && Number.isFinite(l.avg_repair_time)
        ? Math.max(0, l.avg_repair_time)
        : null;
    notas.push(saudeDaMaquina({ falhasCorretivas, mttrHoras }));
    falhas += falhasCorretivas;
    manutencoes += sanitizeNumber(l.maintenance_count ?? 0);
    if (typeof l.avg_time_between_failures === 'number' && Number.isFinite(l.avg_time_between_failures)) {
      mtbfs.push(Math.max(0, l.avg_time_between_failures));
    }
    if (mttrHoras !== null) mttrs.push(mttrHoras);
  }
  const media = (valores: number[]) =>
    valores.length === 0
      ? null
      : Math.round((valores.reduce((soma, v) => soma + v, 0) / valores.length) * 10) / 10;
  return {
    score: Math.round(notas.reduce((soma, n) => soma + n, 0) / notas.length),
    metrics: {
      equipamentos: linhas.length,
      falhasCorretivas: falhas,
      mtbfHoras: media(mtbfs),
      mttrHoras: media(mttrs),
      manutencoes,
    },
  };
}

function sanitizeNumber(value: unknown, fallback = 0): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(0, value);
}

/** Narrowing helper — invariante já garantida pelo filtro `isValidDate` acima. */
const asStr = (v: string | null | undefined): string => (v ?? '') as string;


export interface MachineOEE {
  machineId: string;
  machineName: string;
  machineCode: string;
  techniqueId: string;
  techniqueName: string;
  techniqueColor: string;
  availability: number;
  performance: number;
  quality: number;
  oee: number;
  plannedProductionMinutes: number;
  actualOperatingMinutes: number;
  idealCycleMinutes: number;
  actualCycleMinutes: number;
  totalPiecesProduced: number;
  goodPieces: number;
  lostPieces: number;
  totalJobs: number;
  completedJobs: number;
  oeeClass: 'world-class' | 'excellent' | 'good' | 'acceptable' | 'poor';
  previousOee?: number;
}

export interface TechniqueOEE {
  techniqueId: string;
  techniqueName: string;
  techniqueColor: string;
  machines: MachineOEE[];
  averageOEE: number;
  averageAvailability: number;
  averagePerformance: number;
  averageQuality: number;
}

export interface MaterialOEE {
  material: string;
  oee: number;
  availability: number;
  performance: number;
  quality: number;
  totalPieces: number;
}

export interface StudioOEE {
  studioId: string;
  studioName: string;
  oee: number;
  availability: number;
  performance: number;
  quality: number;
  techniqueIds: string[];
  /**
   * Saude das maquinas do estudio (0-100) vinda de `machine_health_metrics`:
   * falhas corretivas (MTBF) e tempo medio de reparo (MTTR). `null` quando o
   * estudio ainda nao tem metrica calculada.
   */
  healthScore: number | null;
  maintenanceStatus: 'optimal' | 'warning' | 'critical';
  /** Detalhe que sustenta o healthScore, para a tela nao mostrar numero sem lastro. */
  healthMetrics: StudioHealthMetrics | null;
  consumables: {
    name: string;
    level: number;
  }[];
}

export interface StudioHealthMetrics {
  /** Maquinas do estudio com metrica calculada. */
  equipamentos: number;
  falhasCorretivas: number;
  /** Horas de operacao por falha corretiva (MTBF). */
  mtbfHoras: number | null;
  /** Horas medias para reparar uma falha corretiva (MTTR). */
  mttrHoras: number | null;
  manutencoes: number;
}

export interface OEEData {
  /** true quando há ao menos um job com status 'finished' no período; false = sem dados reais */
  hasOEEData: boolean;
  overallOEE: number;
  overallAvailability: number;
  overallPerformance: number;
  overallQuality: number;
  byMachine: MachineOEE[];
  byTechnique: TechniqueOEE[];
  byMaterial: MaterialOEE[];
  byStudio: StudioOEE[];
  trendData: {
    date: string;
    oee: number;
    availability: number;
    performance: number;
    quality: number;
  }[];
  heatmapData: {
    machineId: string;
    machineName: string;
    data: {
      date: string;
      oee: number;
      availability: number;
      performance: number;
      quality: number;
    }[];
  }[];
  maintenanceAlerts: {
    machineId: string;
    machineName: string;
    type: 'performance' | 'quality' | 'availability' | string;
    severity: 'high' | 'medium' | 'low';
    message: string;
    trend: number;
  }[];
  worldClassBenchmark: number;
  availabilityLosses: number;
  performanceLosses: number;
  qualityLosses: number;
  byShift?: {
    shiftId: string;
    shiftName: string;
    oee: number;
    availability: number;
    performance: number;
    quality: number;
  }[];
  comparison?: {
    currentOEE: number;
    previousOEE: number;
    currentAvailability: number;
    previousAvailability: number;
    currentPerformance: number;
    previousPerformance: number;
    currentQuality: number;
    previousQuality: number;
  };
}

export const WORLD_CLASS_OEE = 85;

// Fonte unica dos estudios: constants/oee.ts. Antes daqui havia uma copia
// propria com outro nome de campo, e um estudio novo entrava so em uma das
// listas — o OEE dele aparecia na tela e sumia do agrupamento (A.9.102).
const STUDIOS_MAP = STUDIOS.filter(studio => studio.id !== 'all').map(studio => ({
  ...studio,
  techniques: studio.techniques ?? [],
}));

export function classifyOEE(oee: number): MachineOEE['oeeClass'] {
  if (oee >= 85) return 'world-class';
  if (oee >= 75) return 'excellent';
  if (oee >= 65) return 'good';
  if (oee >= 50) return 'acceptable';
  return 'poor';
}

export function getOEEColor(oee: number): string {
  if (oee >= 85) return 'hsl(var(--success))';
  if (oee >= 75) return 'hsl(142 76% 46%)';
  if (oee >= 65) return 'hsl(48 96% 53%)';
  if (oee >= 50) return 'hsl(25 95% 53%)';
  return 'hsl(var(--destructive))';
}

export function useOEE(daysBack: number = 30, comparisonDaysBack: number = 30, filters?: { machineId?: string; startDate?: Date; endDate?: Date; techniqueId?: string; shift?: string }) {
  const effectiveDaysBack = Math.max(daysBack + comparisonDaysBack, 60);
  const { jobs, machines, techniques, isLoading: schedulingLoading, error } = useSchedulingData();
  const { getConfig, isLoading: configLoading } = useBusinessConfig();
  // A.8.72: turnos vêm de business_config.shift_schedule (fallback 06/14/22).
  const { schedule: scheduleTurnos } = useShiftSchedule();
  
  // A.4.21 — fonte real dos consumíveis por estúdio: a ficha técnica de cada
  // máquina diz o insumo recomendado e o estoque diz quanto resta. Antes daqui
  // a lista vinha sempre vazia porque nenhuma consulta existia.
  const { data: estoqueConsumiveis, isLoading: consumiveisLoading } = useQuery({
    queryKey: ['oee-consumibles-stock'],
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const [fichas, estoque] = await Promise.all([
        supabase.from('technical_sheets').select('recommended_machine_id, technique_id, consumables'),
        supabase.from('inventory_items').select('id, name, current_stock, min_stock_level').eq('is_active', true),
      ]);
      if (fichas.error) throw fichas.error;
      if (estoque.error) throw estoque.error;
      return {
        porMaquina: new Map<string, ConsumableLike[]>(
          (fichas.data ?? [])
            .filter((f) => Boolean(f.recommended_machine_id))
            .map((f) => [f.recommended_machine_id as string, extrairConsumiveis(f.consumables)]),
        ),
        porTecnica: new Map<string, ConsumableLike[]>(
          (fichas.data ?? [])
            .filter((f) => !f.recommended_machine_id)
            .reduce<[string, ConsumableLike[]][]>((acc, f) => {
              acc.push([f.technique_id as string, extrairConsumiveis(f.consumables)]);
              return acc;
            }, []),
        ),
        estoque: (estoque.data ?? []) as StockItemLike[],
      };
    },
  });

  // A.4.52 - saude real das maquinas: falhas corretivas, MTBF e MTTR calculados
  // por refresh_machine_health_metrics. Antes o cartao de estudio repetia o OEE
  // como se fosse saude fisica. Pega o retrato mais recente de cada maquina.
  const { data: saudeMaquinas, isLoading: saudeLoading } = useQuery({
    queryKey: ['oee-machine-health'],
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const corte = subDays(new Date(), 60).toISOString().slice(0, 10);
      const linhas = await fetchAllRows<LinhaSaudeMaquina>((o, l) =>
        supabase
          .from('machine_health_metrics')
          .select(
            'machine_id, period_start, period_end, calculated_at, maintenance_count, corrective_maintenance_count, avg_time_between_failures, avg_repair_time',
          )
          .gte('period_end', corte)
          .order('machine_id')
          .order('period_start')
          .order('id')
          .range(o, o + l - 1),
      );
      const porMaquina = new Map<string, LinhaSaudeMaquina>();
      for (const linha of linhas) {
        const atual = porMaquina.get(linha.machine_id);
        if (!atual || linha.calculated_at > atual.calculated_at) {
          porMaquina.set(linha.machine_id, linha);
        }
      }
      return porMaquina;
    },
  });

  const isLoading = schedulingLoading || configLoading || consumiveisLoading || saudeLoading;

  const PLANNED_MINUTES_PER_DAY = useMemo(() => {
    const hours = getConfig<{ start?: string; end?: string }>('operating_hours', {});
    return operatingWindowMinutes(hours);
  }, [getConfig]);

  const data = useMemo<OEEData | null>(() => {
    if (!jobs || !machines || !techniques) return null;

    const validDaysBack = Math.max(1, Math.min(365, effectiveDaysBack));
    const now = new Date();
    const startDate = filters?.startDate || startOfDay(subDays(now, validDaysBack));
    const endDate = filters?.endDate || endOfDay(now);

    const previousStartDate = startOfDay(subDays(startDate, comparisonDaysBack));
    const previousEndDate = new Date(startOfDay(startDate).getTime() - 1);

    const allRelevantJobs = jobs.filter(job => {
      if (filters?.machineId && job.machine_id !== filters.machineId) return false;
      if (filters?.techniqueId && job.technique_id !== filters.techniqueId) return false;
      if (job.status !== 'finished') return false;
      if (!isValidDate(job.actual_end_time)) return false;
      return true;
    });

    const periodJobs = allRelevantJobs.filter(job => {
      const endTime = parseISO(asStr(job.actual_end_time));
      return isWithinInterval(endTime, { start: startDate, end: endDate });
    });

    const prevPeriodJobs = allRelevantJobs.filter(job => {
      const endTime = parseISO(asStr(job.actual_end_time));
      return isWithinInterval(endTime, { start: previousStartDate, end: previousEndDate });
    });

    const calculateMetrics = (jobList: typeof jobs, machineDays: number = 1, plannedMinPerDay: number) => {
      let actual = 0, estimated = 0, produced = 0, lost = 0;
      for (const job of jobList) {
        if (isValidDate(job.actual_start_time) && isValidDate(job.actual_end_time)) {
          try { 
            const start = parseISO(asStr(job.actual_start_time));
            const end = parseISO(asStr(job.actual_end_time));
            actual += differenceInMinutes(end, start);
          } catch {
            // Datas já validadas acima; ignora qualquer falha residual de parse.
          }
        }
        estimated += sanitizeNumber(job.estimated_duration || 60);
        // Null produced_quantity means "not recorded", not "fully produced as
        // ordered" — falling back to job.quantity fabricated 100% output with
        // zero loss for finished jobs whose production was never logged.
        produced += sanitizeNumber(job.produced_quantity ?? 0);
        lost += sanitizeNumber(job.lost_pieces);
      }
      const planned = Math.max(machineDays * plannedMinPerDay, estimated);
      const avail = planned > 0 ? Math.min(100, (actual / planned) * 100) : 100;
      const perf = actual > 0 ? Math.min(100, (estimated / actual) * 100) : 100;
      const qual = produced > 0 ? Math.max(0, Math.min(100, ((produced - lost) / produced) * 100)) : 100;
      const oee = (avail / 100) * (perf / 100) * (qual / 100) * 100;
      return { oee, avail, perf, qual, actual, estimated, produced, lost, planned };
    };

    const machineOEEMap = new Map<string, MachineOEE>();
    for (const machine of machines) {
      const technique = techniques.find(t => t.id === machine.technique_id);
      if (!technique) continue;

      const machineJobs = periodJobs.filter(j => j.machine_id === machine.id);
      const prevMachineJobs = prevPeriodJobs.filter(j => j.machine_id === machine.id);

      const daysWithJobs = new Set(machineJobs.map(j => startOfDay(parseISO(asStr(j.actual_end_time))).toISOString())).size || 1;
      const prevDaysWithJobs = new Set(prevMachineJobs.map(j => startOfDay(parseISO(asStr(j.actual_end_time))).toISOString())).size || 1;

      const current = calculateMetrics(machineJobs, daysWithJobs, PLANNED_MINUTES_PER_DAY);
      const previous = calculateMetrics(prevMachineJobs, prevDaysWithJobs, PLANNED_MINUTES_PER_DAY);

      machineOEEMap.set(machine.id, {
        machineId: machine.id,
        machineName: machine.name,
        machineCode: machine.code,
        techniqueId: machine.technique_id,
        techniqueName: technique.name,
        techniqueColor: technique.color,
        availability: Math.round(current.avail * 10) / 10,
        performance: Math.round(current.perf * 10) / 10,
        quality: Math.round(current.qual * 10) / 10,
        oee: Math.round(current.oee * 10) / 10,
        previousOee: Math.round(previous.oee * 10) / 10,
        plannedProductionMinutes: current.planned,
        actualOperatingMinutes: current.actual,
        idealCycleMinutes: current.estimated,
        actualCycleMinutes: current.actual,
        totalPiecesProduced: current.produced,
        goodPieces: Math.max(0, current.produced - current.lost),
        lostPieces: current.lost,
        totalJobs: machineJobs.length,
        completedJobs: machineJobs.length,
        oeeClass: classifyOEE(current.oee)
      });
    }

    const byMachine = Array.from(machineOEEMap.values()).sort((a, b) => b.oee - a.oee);

    // Group by shift — mesmos limites de SHIFT_TYPE_LABELS (06/14/22), A.9.109
    const shifts = ['morning', 'afternoon', 'night'] as const;
    const shiftLabels: Record<typeof shifts[number], { id: string; name: string }> = {
      morning: { id: '1', name: 'Manhã' },
      afternoon: { id: '2', name: 'Tarde' },
      night: { id: '3', name: 'Noite' }
    };
    const byShift = shifts.map(shiftKey => {
      const shiftJobs = periodJobs.filter(job => {
        const timeToUse = job.actual_start_time || job.start_time;
        if (!timeToUse) return false;
        const hour = timeToUse.includes('T')
          ? toZonedTime(new Date(timeToUse), SP_TIMEZONE).getHours()
          : parseInt(timeToUse.split(':')[0], 10);
        return shiftOfHour(hour, scheduleTurnos) === shiftKey;
      });
      const sId = shiftLabels[shiftKey].id;
      const m = calculateMetrics(shiftJobs, 1, PLANNED_MINUTES_PER_DAY);
      return {
        shiftId: sId,
        shiftName: shiftLabels[shiftKey].name,
        oee: Math.round(m.oee * 10) / 10,
        availability: Math.round(m.avail * 10) / 10,
        performance: Math.round(m.perf * 10) / 10,
        quality: Math.round(m.qual * 10) / 10
      };
    });

    // Group by technique
    const byTechnique: TechniqueOEE[] = techniques.map(tech => {
      const techMachines = byMachine.filter(m => m.techniqueId === tech.id);
      if (techMachines.length === 0) return null;
      const count = techMachines.length;
      return {
        techniqueId: tech.id,
        techniqueName: tech.name,
        techniqueColor: tech.color,
        machines: techMachines,
        averageOEE: Math.round(techMachines.reduce((s, m) => s + m.oee, 0) / count * 10) / 10,
        averageAvailability: Math.round(techMachines.reduce((s, m) => s + m.availability, 0) / count * 10) / 10,
        averagePerformance: Math.round(techMachines.reduce((s, m) => s + m.performance, 0) / count * 10) / 10,
        averageQuality: Math.round(techMachines.reduce((s, m) => s + m.quality, 0) / count * 10) / 10,
      };
    }).filter(Boolean) as TechniqueOEE[];

    // Build a map from technique_id → normalized technique name for studio matching
    const techniqueNameById = new Map(
      techniques.map(t => [t.id, t.name.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')])
    );

    // Group by Studio
    const byStudio: StudioOEE[] = STUDIOS_MAP.map(studio => {
      const studioJobs = periodJobs.filter(j => {
        const techName = techniqueNameById.get(j.technique_id) || '';
        return studio.techniques.some(pattern => techName.includes(pattern));
      });
      const daysWithStudioJobs = new Set(
        studioJobs.filter(j => j.actual_end_time).map(j => startOfDay(parseISO(asStr(j.actual_end_time))).toISOString())
      ).size || 1;
      const m = calculateMetrics(studioJobs, daysWithStudioJobs, PLANNED_MINUTES_PER_DAY);

      // A.4.52 - saude das maquinas do estudio a partir de machine_health_metrics
      // (falhas corretivas / MTBF / MTTR). Sem metrica calculada o estudio fica
      // sem leitura de saude, em vez de repetir o OEE.
      const maquinasDoEstudio = machines.filter((machine) => {
        const techName = techniqueNameById.get(machine.technique_id ?? '') || '';
        return studio.techniques.some((pattern) => techName.includes(pattern));
      });
      const linhasSaude = maquinasDoEstudio
        .map((machine) => saudeMaquinas?.get(machine.id))
        .filter((linha): linha is LinhaSaudeMaquina => Boolean(linha));
      const saude = saudeDoEstudio(linhasSaude);
      const healthScore = saude ? saude.score : null;
      const healthMetrics = saude ? saude.metrics : null;
      let maintenanceStatus: StudioOEE['maintenanceStatus'] = 'optimal';
      if (healthScore !== null && healthScore < 60) maintenanceStatus = 'critical';
      else if (healthScore !== null && healthScore < 80) maintenanceStatus = 'warning';
      // Insumos das máquinas do estúdio, com nível calculado pelo estoque.
      const consumables: StudioOEE['consumables'] = (() => {
        const consumiveisDoEstudio: ConsumableLike[] = [];
        for (const machine of maquinasDoEstudio) {
          consumiveisDoEstudio.push(
            ...(estoqueConsumiveis?.porMaquina.get(machine.id) ?? []),
            ...(estoqueConsumiveis?.porTecnica.get(machine.technique_id ?? '') ?? []),
          );
        }
        if (consumiveisDoEstudio.length === 0) return [];
        return niveisDeConsumiveis(consumiveisDoEstudio, estoqueConsumiveis?.estoque ?? []).map(
          ({ name, level }) => ({ name, level }),
        );
      })();

      return {
        studioId: studio.id,
        studioName: studio.label,
        oee: Math.round(m.oee * 10) / 10,
        availability: Math.round(m.avail * 10) / 10,
        performance: Math.round(m.perf * 10) / 10,
        quality: Math.round(m.qual * 10) / 10,
        techniqueIds: studio.techniques,
        healthScore,
        healthMetrics,
        maintenanceStatus,
        consumables
      };
    });

    // Group by Material (Inferred from product name)
    const materialsList = ['Metal', 'Plástico', 'Têxtil', 'Papel', 'Couro', 'Vidro', 'Cerâmica'];
    const materialJobsMap = new Map<string, typeof periodJobs>();

    periodJobs.forEach(job => {
      const product = job.product?.toLowerCase() || '';
      let material = 'Outros';
      for (const m of materialsList) {
        if (product.includes(m.toLowerCase())) {
          material = m;
          break;
        }
      }
      const existing = materialJobsMap.get(material) || [];
      existing.push(job);
      materialJobsMap.set(material, existing);
    });

    const byMaterial = Array.from(materialJobsMap.entries()).map(([material, matJobs]) => {
      const daysWithMatJobs = new Set(
        matJobs.filter(j => j.actual_end_time).map(j => startOfDay(parseISO(asStr(j.actual_end_time))).toISOString())
      ).size || 1;
      const m = calculateMetrics(matJobs, daysWithMatJobs, PLANNED_MINUTES_PER_DAY);
      const totalPieces = matJobs.reduce((s, j) => s + sanitizeNumber(j.produced_quantity ?? 0), 0);
      return {
        material,
        oee: Math.round(m.oee * 10) / 10,
        availability: Math.round(m.avail * 10) / 10,
        performance: Math.round(m.perf * 10) / 10,
        quality: Math.round(m.qual * 10) / 10,
        totalPieces,
      };
    });

    // ISO 22400-2: aggregate raw production totals first, then compute ratios.
    // An arithmetic mean of per-machine OEE ratios is mathematically incorrect
    // (it weights idle machines equally with busy ones).
    const globalOEE = calculateRealOEE(periodJobs);
    // hasData=false quando não há job finalizado no período: retorna 0 em vez de 100
    // para não enganar o dashboard (100% OEE sem dados é falso positivo crítico).
    const hasOEEData = globalOEE.hasData;
    const overallOEE = hasOEEData ? globalOEE.oee : 0;
    const overallAvailability = hasOEEData ? globalOEE.availability : 0;
    const overallPerformance = hasOEEData ? globalOEE.performance : 0;
    const overallQuality = hasOEEData ? globalOEE.quality : 0;

    const prevMetrics = calculateMetrics(prevPeriodJobs, Math.max(1, comparisonDaysBack), PLANNED_MINUTES_PER_DAY);
    const prevOEE = Math.round(prevMetrics.oee * 10) / 10;
    const prevAvail = Math.round(prevMetrics.avail * 10) / 10;
    const prevPerf = Math.round(prevMetrics.perf * 10) / 10;
    const prevQual = Math.round(prevMetrics.qual * 10) / 10;

    // Group periodJobs by date for efficient trend calculation
    const jobsByDate = new Map<string, typeof periodJobs>();
    periodJobs.forEach(job => {
      const dateKey = startOfDay(parseISO(asStr(job.actual_end_time))).toISOString();
      const existing = jobsByDate.get(dateKey) || [];
      existing.push(job);
      jobsByDate.set(dateKey, existing);
    });

    const trendData: OEEData['trendData'] = [];
    for (let i = validDaysBack - 1; i >= 0; i--) {
      const date = subDays(now, i);
      const dateKey = startOfDay(date).toISOString();
      const dayJobs = jobsByDate.get(dateKey) || [];
      const m = calculateMetrics(dayJobs, 1, PLANNED_MINUTES_PER_DAY);
      trendData.push({
        date: dateKey,
        oee: Math.round(m.oee * 10) / 10,
        availability: Math.round(m.avail * 10) / 10,
        performance: Math.round(m.perf * 10) / 10,
        quality: Math.round(m.qual * 10) / 10
      });
    }

    const heatmapData = byMachine.map(machine => {
      const machineDayData = [];
      const machineDateJobs = periodJobs.filter(j => j.machine_id === machine.machineId);
      const mJobsByDate = new Map<string, typeof periodJobs>();
      machineDateJobs.forEach(job => {
        const dateKey = startOfDay(parseISO(asStr(job.actual_end_time))).toISOString();
        const existing = mJobsByDate.get(dateKey) || [];
        existing.push(job);
        mJobsByDate.set(dateKey, existing);
      });

      for (let i = validDaysBack - 1; i >= 0; i--) {
        const date = subDays(now, i);
        const dateKey = startOfDay(date).toISOString();
        const dayJobs = mJobsByDate.get(dateKey) || [];
        const m = calculateMetrics(dayJobs, 1, PLANNED_MINUTES_PER_DAY);
        machineDayData.push({
          date: startOfDay(date).toISOString(),
          oee: Math.round(m.oee * 10) / 10,
          availability: Math.round(m.avail * 10) / 10,
          performance: Math.round(m.perf * 10) / 10,
          quality: Math.round(m.qual * 10) / 10
        });
      }
      return {
        machineId: machine.machineId,
        machineName: machine.machineName,
        data: machineDayData
      };
    });

    return {
      hasOEEData,
      overallOEE: Math.round(overallOEE * 10) / 10,
      overallAvailability: Math.round(overallAvailability * 10) / 10,
      overallPerformance: Math.round(overallPerformance * 10) / 10,
      overallQuality: Math.round(overallQuality * 10) / 10,
      byMachine,
      byTechnique,
      byMaterial,
      byStudio,
      trendData,
      heatmapData,
      maintenanceAlerts: byMachine
        .filter(m => m.oee < 65 || m.quality < 90 || m.availability < 80)
        .map(m => {
          const isQuality = m.quality < 90;
          const isAvail = m.availability < 80;
          const type = isAvail ? 'availability' : isQuality ? 'quality' : 'performance';
          const val = isAvail ? m.availability : isQuality ? m.quality : m.performance;
          const trend = m.previousOee !== undefined ? Math.round((m.oee - m.previousOee) * 10) / 10 : 0;
          const severity: 'high' | 'medium' | 'low' = val < 60 ? 'high' : val < 75 ? 'medium' : 'low';
          const messages: Record<string, string> = {
            availability: `Disponibilidade crítica (${m.availability}%). Verificar paradas não planejadas.`,
            quality: `Taxa de qualidade abaixo do aceitável (${m.quality}%). Revisar processo.`,
            performance: `Performance reduzida (${m.performance}%). Verificar velocidade de ciclo.`,
          };
          return {
            machineId: m.machineId,
            machineName: m.machineName,
            type,
            severity,
            message: messages[type],
            trend,
          };
        })
        .slice(0, 5),
      worldClassBenchmark: WORLD_CLASS_OEE,
      availabilityLosses: hasOEEData ? 100 - overallAvailability : 0,
      performanceLosses: hasOEEData ? 100 - overallPerformance : 0,
      qualityLosses: hasOEEData ? 100 - overallQuality : 0,
      byShift,
      comparison: {
        currentOEE: overallOEE,
        previousOEE: prevOEE,
        currentAvailability: overallAvailability,
        previousAvailability: prevAvail,
        currentPerformance: overallPerformance,
        previousPerformance: prevPerf,
        currentQuality: overallQuality,
        previousQuality: prevQual,
      }
    };
  }, [jobs, machines, techniques, effectiveDaysBack, comparisonDaysBack, filters, PLANNED_MINUTES_PER_DAY, estoqueConsumiveis, saudeMaquinas, scheduleTurnos]);

  // A.14.22: a opcao "Excel" do botao de exportacao so escrevia no console e a
  // tela exibia "Relatorio exportado com sucesso" sem baixar nada. Agora monta
  // a planilha real (resumo, maquinas, tecnicas, materiais, estudios e
  // tendencia diaria) com os mesmos dados que a tela mostra.
  const downloadReport = async (format: 'excel' | 'pdf' | 'csv') => {
    if (!data) {
      throw new Error('Sem dados de OEE para exportar no periodo.');
    }
    if (format !== 'excel') {
      logger.debug(`Formato ${format} sem exportador no hook de OEE`, undefined, 'useOEE');
      return;
    }
    const pct = (v: number) => Number(v.toFixed(1));
    const resumo: Cell[][] = [
      ['Indicador', 'Valor (%)'],
      ['OEE global', pct(data.overallOEE)],
      ['Disponibilidade', pct(data.overallAvailability)],
      ['Performance', pct(data.overallPerformance)],
      ['Qualidade', pct(data.overallQuality)],
    ];
    const maquinas: Cell[][] = [
      ['Maquina', 'Codigo', 'Tecnica', 'Disponibilidade (%)', 'Performance (%)', 'Qualidade (%)', 'OEE (%)'],
      ...data.byMachine.map(m => [
        m.machineName, m.machineCode, m.techniqueName,
        pct(m.availability), pct(m.performance), pct(m.quality), pct(m.oee),
      ]),
    ];
    const tecnicas: Cell[][] = [
      ['Tecnica', 'Disponibilidade (%)', 'Performance (%)', 'Qualidade (%)', 'OEE medio (%)'],
      ...data.byTechnique.map(t => [
        t.techniqueName, pct(t.averageAvailability), pct(t.averagePerformance),
        pct(t.averageQuality), pct(t.averageOEE),
      ]),
    ];
    const materiais: Cell[][] = [
      ['Material', 'Pecas', 'Disponibilidade (%)', 'Performance (%)', 'Qualidade (%)', 'OEE (%)'],
      ...data.byMaterial.map(m => [
        m.material, m.totalPieces, pct(m.availability), pct(m.performance), pct(m.quality), pct(m.oee),
      ]),
    ];
    const estudios: Cell[][] = [
      ['Estudio', 'Disponibilidade (%)', 'Performance (%)', 'Qualidade (%)', 'OEE (%)', 'Saude (%)'],
      ...data.byStudio.map(e => [
        e.studioName, pct(e.availability), pct(e.performance), pct(e.quality), pct(e.oee), e.healthScore === null ? '-' : pct(e.healthScore),
      ]),
    ];
    const tendencia: Cell[][] = [
      ['Data', 'Disponibilidade (%)', 'Performance (%)', 'Qualidade (%)', 'OEE (%)'],
      ...data.trendData.map(d => [
        d.date, pct(d.availability), pct(d.performance), pct(d.quality), pct(d.oee),
      ]),
    ];
    await downloadWorkbook(
      [
        { name: 'Resumo', rows: resumo },
        { name: 'Maquinas', rows: maquinas },
        { name: 'Tecnicas', rows: tecnicas },
        { name: 'Materiais', rows: materiais },
        { name: 'Estudios', rows: estudios },
        { name: 'Tendencia diaria', rows: tendencia },
      ],
      `OEE_${new Date().toISOString().slice(0, 10)}.xlsx`,
    );
  };

  return { data, isLoading, error, downloadReport };
}
