import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

/**
 * Leituras de telemetria gravadas em `public.maintenance_sensor_readings`
 * (migration 20261207290000_g21_leituras_de_telemetria.sql). A tabela existe em
 * producao desde a G21 — conferida na coleta do banco vivo em
 * docs/contexto/supabase/tables/public/maintenance_sensor_readings.md — e foi
 * criada exatamente para os paineis pararem de desenhar Math.random():
 * "nunca apresentar source=simulado como leitura de sensor" (COMMENT da tabela).
 *
 * `source` separa a origem: 'sensor' (gateway/MQTT), 'manual' (operador digitou)
 * e 'simulado' (prototipo). Quem renderiza tem de mostrar a origem; este hook
 * nunca inventa valor, e quando nao ha linha devolve lista vazia.
 */
export type SensorSource = 'manual' | 'sensor' | 'simulado';

export interface SensorReading {
  id: string;
  machine_id: string;
  vibration: number | null;
  temperature: number | null;
  power_w: number | null;
  speed_rpm: number | null;
  source: SensorSource;
  sensor_id: string | null;
  notes: string | null;
  recorded_at: string;
  machines?: { name: string | null } | null;
}

// A tabela ainda nao esta no types.ts gerado (arquivo gerado do banco, nao se
// edita a mao — AGENTS.md). Mesmo cast estreito que
// src/features/admin/hooks/useDetailedAuditTrail.ts:38 ja usa.
const untypedClient = supabase as unknown as {
  from: (t: string) => ReturnType<typeof supabase.from>;
};

const COLUNAS =
  'id, machine_id, vibration, temperature, power_w, speed_rpm, source, sensor_id, notes, recorded_at, machines(name)';

export interface UseSensorReadingsOptions {
  /** Sem `machineId` a consulta traz as leituras mais recentes da fabrica. */
  machineId?: string;
  /** Teto de linhas (o PostgREST corta em ~1000 de qualquer forma). */
  limit?: number;
  enabled?: boolean;
}

/**
 * Devolve as leituras em ordem cronologica (a mais antiga primeiro), que e a
 * ordem que o grafico espera. A consulta pede as mais recentes do banco e
 * inverte aqui: `recorded_at desc` + `limit` e o unico jeito de pegar "as N
 * ultimas" numa tabela que cresce.
 */
export function useSensorReadings({ machineId, limit = 20, enabled = true }: UseSensorReadingsOptions = {}) {
  return useQuery({
    queryKey: ['maintenance-sensor-readings', machineId ?? 'fabrica', limit],
    enabled,
    staleTime: 30_000,
    queryFn: async (): Promise<SensorReading[]> => {
      let q = untypedClient
        .from('maintenance_sensor_readings')
        .select(COLUNAS)
        .order('recorded_at', { ascending: false })
        .limit(limit);
      if (machineId) q = q.eq('machine_id', machineId);

      const { data, error } = await q;
      // Propaga: engolir o erro faria "falha de RLS/rede" virar "sem leitura",
      // e a tela diria que nao ha medicao quando ha.
      if (error) throw error;
      return ((data ?? []) as unknown as SensorReading[]).slice().reverse();
    },
  });
}

/** A ultima leitura de cada maquina, a partir de uma lista em ordem cronologica. */
export function ultimaLeituraPorMaquina(readings: SensorReading[]): Record<string, SensorReading> {
  const porMaquina: Record<string, SensorReading> = {};
  for (const r of readings) {
    const atual = porMaquina[r.machine_id];
    if (!atual || r.recorded_at >= atual.recorded_at) porMaquina[r.machine_id] = r;
  }
  return porMaquina;
}

export const ROTULO_ORIGEM: Record<SensorSource, string> = {
  sensor: 'SENSOR',
  manual: 'REGISTRO MANUAL',
  simulado: 'SIMULADO',
};
