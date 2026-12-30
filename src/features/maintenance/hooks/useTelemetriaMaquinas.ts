import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { AUTO_REFRESH_INTERVAL_MS, intervaloAuto } from '@/lib/queryConfig';
import { logger } from '@/lib/logger';

/** Origem explícita da leitura: `simulado` nunca pode ser exibido como medição de sensor. */
export type FonteLeitura = 'manual' | 'sensor' | 'simulado';

export interface LeituraTelemetria {
  machineId: string;
  vibration: number | null;
  temperature: number | null;
  powerW: number | null;
  speedRpm: number | null;
  fonte: FonteLeitura;
  registradaEm: string;
}

export interface LinhaLeituraTelemetria {
  machine_id: string;
  vibration: number | string | null;
  temperature: number | string | null;
  power_w: number | string | null;
  speed_rpm: number | string | null;
  source: string;
  recorded_at: string;
}

export interface NovaLeitura {
  machineId: string;
  vibration?: number | null;
  temperature?: number | null;
  powerW?: number | null;
  speedRpm?: number | null;
}

const FONTES: FonteLeitura[] = ['manual', 'sensor', 'simulado'];

export function numeroOuNulo(valor: number | string | null | undefined): number | null {
  if (valor === null || valor === undefined || valor === '') return null;
  const numero = typeof valor === 'number' ? valor : Number(valor);
  return Number.isFinite(numero) ? numero : null;
}

/** Guarda só a leitura mais recente de cada máquina — o mapa mostra o último estado conhecido. */
export function ultimaLeituraPorMaquina(linhas: LinhaLeituraTelemetria[]): Record<string, LeituraTelemetria> {
  const porMaquina: Record<string, LeituraTelemetria> = {};

  for (const linha of linhas) {
    if (!linha?.machine_id || !linha.recorded_at) continue;
    const anterior = porMaquina[linha.machine_id];
    if (anterior && new Date(anterior.registradaEm).getTime() >= new Date(linha.recorded_at).getTime()) continue;

    porMaquina[linha.machine_id] = {
      machineId: linha.machine_id,
      vibration: numeroOuNulo(linha.vibration),
      temperature: numeroOuNulo(linha.temperature),
      powerW: numeroOuNulo(linha.power_w),
      speedRpm: numeroOuNulo(linha.speed_rpm),
      fonte: FONTES.includes(linha.source as FonteLeitura) ? (linha.source as FonteLeitura) : 'manual',
      registradaEm: linha.recorded_at,
    };
  }

  return porMaquina;
}

/** Última leitura registrada de cada máquina em `maintenance_sensor_readings`. */
export function useTelemetriaMaquinas() {
  const { data, isLoading, isError } = useQuery({
    queryKey: ['telemetria-maquinas'],
    queryFn: async () => {
      const { data: linhas, error } = await supabase
        .from('maintenance_sensor_readings')
        .select('machine_id, vibration, temperature, power_w, speed_rpm, source, recorded_at')
        .order('recorded_at', { ascending: false })
        .limit(500);
      if (error) throw error;
      return ultimaLeituraPorMaquina((linhas ?? []) as LinhaLeituraTelemetria[]);
    },
    staleTime: 60_000,
    refetchInterval: () => intervaloAuto(AUTO_REFRESH_INTERVAL_MS),
  });

  return { leituras: data ?? {}, carregando: isLoading, falhou: isError };
}

/** Grava uma leitura digitada pelo operador (source='manual'). */
export function useRegistrarLeitura() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (nova: NovaLeitura) => {
      const { data: auth } = await supabase.auth.getUser();
      if (!auth?.user) throw new Error('É preciso estar autenticado para registrar a leitura.');

      const { error } = await supabase.from('maintenance_sensor_readings').insert({
        machine_id: nova.machineId,
        vibration: nova.vibration ?? null,
        temperature: nova.temperature ?? null,
        power_w: nova.powerW ?? null,
        speed_rpm: nova.speedRpm ?? null,
        source: 'manual',
        recorded_by: auth.user.id,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['telemetria-maquinas'] });
    },
    onError: (erro) => {
      logger.error('Falha ao registrar leitura de telemetria', erro, 'useTelemetriaMaquinas');
    },
  });
}