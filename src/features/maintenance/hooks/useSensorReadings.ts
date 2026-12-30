import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/features/auth/hooks/useAuth';
import { showErrorToast } from '@/lib/errorHandling';
import { toast } from 'sonner';

// G21/A.9.91 — telemetria deixa de ser numero aleatorio na tela.
// O painel desenhava Math.random() a cada 2 s e nada era gravado: nao havia
// historico, nem como saber se a maquina foi acompanhada. Agora cada leitura
// vira linha em maintenance_sensor_readings e a serie sai da consulta.
// `source` separa medicao real ('manual'/'sensor') de prototipo ('simulado'):
// enquanto nao ha gateway/MQTT ligado, o que existe e simulacao e assim e dito.

export type SensorSource = 'manual' | 'sensor' | 'simulado';

export interface LeituraTelemetria {
  id: string;
  machine_id: string;
  vibration: number | null;
  temperature: number | null;
  power_w: number | null;
  speed_rpm: number | null;
  source: SensorSource;
  sensor_id: string | null;
  recorded_by: string | null;
  notes: string | null;
  recorded_at: string;
}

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
  'id, machine_id, vibration, temperature, power_w, speed_rpm, source, sensor_id, recorded_by, notes, recorded_at';

export function useSensorReadings(machineId: string | undefined, limit = 40) {
  return useQuery({
    queryKey: ['maintenance-sensor-readings', machineId, limit],
    enabled: Boolean(machineId),
    queryFn: async (): Promise<LeituraTelemetria[]> => {
      const { data, error } = await supabase
        .from('maintenance_sensor_readings')
        .select(COLUNAS)
        .eq('machine_id', machineId as string)
        .order('recorded_at', { ascending: false })
        .limit(limit);
      if (error) throw error;
      return ((data ?? []) as LeituraTelemetria[]).reverse();
    },
    staleTime: 30_000,
  });
}

export function useSensorReadingMutations(machineId: string | undefined) {
  const queryClient = useQueryClient();
  const { user } = useAuth();

  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: ['maintenance-sensor-readings', machineId] });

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
export function ultimaLeitura(leituras: LeituraTelemetria[]) {
  const inverter = [...leituras].reverse();
  const ultimoDe = (campo: keyof LeituraTelemetria) => {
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