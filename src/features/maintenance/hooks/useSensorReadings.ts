import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/features/auth/hooks/useAuth';
import { showErrorToast } from '@/lib/errorHandling';
import { toast } from 'sonner';

/**
 * Leituras de telemetria gravadas em `public.maintenance_sensor_readings`
 * (migration 20261207290000_g21_leituras_de_telemetria.sql). A tabela existe em
 * producao desde a G21 — conferida na coleta do banco vivo em
 * docs/contexto/supabase/tables/public/maintenance_sensor_readings.md — e foi
 * criada exatamente para os paineis pararem de desenhar Math.random():
 * "nunca apresentar source=simulado como leitura de sensor" (COMMENT da tabela).
 *
 * G21/A.9.91 — o painel desenhava Math.random() a cada 2 s e nada era gravado:
 * nao havia historico, nem como saber se a maquina foi acompanhada. Agora cada
 * leitura vira linha na tabela e a serie sai da consulta.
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
  recorded_by?: string | null;
  notes: string | null;
  recorded_at: string;
  machines?: { name: string | null } | null;
}

/** Nome historico do tipo, mantido para quem ja importa `LeituraTelemetria`. */
export type LeituraTelemetria = SensorReading;

export interface NovaLeituraTelemetria {
  machine_id: string;
  vibration?: number | null;
  temperature?: number | null;
  power_w?: number | null;
  speed_rpm?: number | null;
  source?: SensorSource;
  sensor_id?: string | null;
  notes?: string | null;
  recorded_at?: string;
}

const COLUNAS =
  'id, machine_id, vibration, temperature, power_w, speed_rpm, source, sensor_id, recorded_by, notes, recorded_at, machines(name)';

const CHAVE_BASE = 'maintenance-sensor-readings';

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
 *
 * Aceita `useSensorReadings({ machineId, limit })` ou, na forma curta,
 * `useSensorReadings(machineId, limit)` (neste caso so consulta com maquina).
 */
export function useSensorReadings(
  opcoesOuMaquina: UseSensorReadingsOptions | string | undefined = {},
  limiteCurto?: number,
) {
  const forma = typeof opcoesOuMaquina === 'object' ? opcoesOuMaquina : null;
  const machineId = typeof opcoesOuMaquina === 'object' ? opcoesOuMaquina.machineId : opcoesOuMaquina;
  const limit = forma ? (forma.limit ?? 20) : (limiteCurto ?? 40);
  const enabled = forma ? (forma.enabled ?? true) : Boolean(machineId);

  return useQuery({
    queryKey: [CHAVE_BASE, machineId ?? 'fabrica', limit],
    enabled,
    staleTime: 30_000,
    queryFn: async (): Promise<SensorReading[]> => {
      let q = supabase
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

export function useSensorReadingMutations(_machineId?: string) {
  const queryClient = useQueryClient();
  const { user } = useAuth();

  // Invalida pelo prefixo: a leitura nova tambem muda a visao da fabrica
  // (chave 'fabrica'), nao so a da maquina.
  const invalidate = () => queryClient.invalidateQueries({ queryKey: [CHAVE_BASE] });

  const adicionar = useMutation({
    mutationFn: async (leitura: NovaLeituraTelemetria) => {
      const { error } = await supabase.from('maintenance_sensor_readings').insert({
        ...leitura,
        recorded_by: leitura.source === 'sensor' ? null : user?.id ?? null,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      void invalidate();
      toast.success('Leitura registrada');
    },
    onError: (error: Error) => showErrorToast(error, 'Não foi possível registrar a leitura'),
  });

  return { adicionar, isSaving: adicionar.isPending };
}

/** Ultima leitura de cada grandeza, para os cartoes de destaque. */
export function ultimaLeitura(leituras: SensorReading[]) {
  const inverter = [...leituras].reverse();
  const ultimoDe = (campo: 'vibration' | 'temperature' | 'power_w' | 'speed_rpm') => {
    const achado = inverter.find((l) => typeof l[campo] === 'number');
    return achado ? (achado[campo] as number) : null;
  };
  return {
    vibration: ultimoDe('vibration'),
    temperature: ultimoDe('temperature'),
    power_w: ultimoDe('power_w'),
    speed_rpm: ultimoDe('speed_rpm'),
  };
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
