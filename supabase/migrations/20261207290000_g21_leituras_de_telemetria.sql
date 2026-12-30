-- G21/A.9.91 -- sensor virtual sai do numero aleatorio e passa a ler o banco.
--
-- Problema: o painel de telemetria da manutencao desenhava Math.random() a cada
-- 2 s e nenhum valor era gravado — nem historico, nem prova de que a maquina
-- foi acompanhada. Agora cada leitura vira linha em maintenance_sensor_readings
-- e a serie sai da consulta.
--
-- A origem do dado fica explicita na coluna `source`: 'manual' (operador
-- digitou), 'sensor' (gateway/MQTT real) e 'simulado' (prototipo). Sem isso o
-- numero simulado volta a se passar por medicao real.
CREATE TABLE IF NOT EXISTS public.maintenance_sensor_readings (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  machine_id UUID NOT NULL REFERENCES public.machines(id) ON DELETE CASCADE,
  vibration NUMERIC(8,3),
  temperature NUMERIC(8,3),
  power_w NUMERIC(10,2),
  speed_rpm NUMERIC(10,2),
  source TEXT NOT NULL DEFAULT 'manual',
  sensor_id TEXT,
  recorded_by UUID REFERENCES auth.users(id),
  notes TEXT,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT maintenance_sensor_readings_source_check
    CHECK (source IN ('manual', 'sensor', 'simulado')),
  CONSTRAINT maintenance_sensor_readings_valores_check
    CHECK (vibration IS NOT NULL OR temperature IS NOT NULL OR power_w IS NOT NULL OR speed_rpm IS NOT NULL)
);

COMMENT ON TABLE public.maintenance_sensor_readings IS
  'Leituras de telemetria por maquina. `source` separa medicao real de simulacao: nunca apresentar source=simulado como leitura de sensor.';

GRANT SELECT, INSERT, UPDATE, DELETE ON public.maintenance_sensor_readings TO authenticated;
GRANT ALL ON public.maintenance_sensor_readings TO service_role;

ALTER TABLE public.maintenance_sensor_readings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Equipe de manutencao e gestao leem leituras"
ON public.maintenance_sensor_readings
FOR SELECT
TO authenticated
USING (
  public.has_role(auth.uid(), 'admin')
  OR public.has_role(auth.uid(), 'manager')
  OR public.has_role(auth.uid(), 'coordinator')
);

CREATE POLICY "Operador registra leitura propria"
ON public.maintenance_sensor_readings
FOR INSERT
TO authenticated
WITH CHECK (
  public.has_role(auth.uid(), 'admin')
  OR public.has_role(auth.uid(), 'manager')
  OR public.has_role(auth.uid(), 'coordinator')
  OR recorded_by = auth.uid()
);

CREATE POLICY "Quem lancou ou gestao corrige leitura"
ON public.maintenance_sensor_readings
FOR UPDATE
TO authenticated
USING (
  public.has_role(auth.uid(), 'admin')
  OR public.has_role(auth.uid(), 'manager')
  OR recorded_by = auth.uid()
)
WITH CHECK (
  public.has_role(auth.uid(), 'admin')
  OR public.has_role(auth.uid(), 'manager')
  OR recorded_by = auth.uid()
);

CREATE POLICY "Admin e gestor apagam leitura"
ON public.maintenance_sensor_readings
FOR DELETE
TO authenticated
USING (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'manager'));

CREATE INDEX IF NOT EXISTS idx_maintenance_sensor_readings_machine_time
  ON public.maintenance_sensor_readings (machine_id, recorded_at DESC);

-- Limpeza: telemetria simulada serve para prototipo, nao para BI de 5 anos.
SELECT cron.schedule(
  'manutencao-poda-leituras-simuladas',
  '15 4 * * *',
  $$DELETE FROM public.maintenance_sensor_readings
    WHERE source = 'simulado' AND recorded_at < now() - INTERVAL '30 days';$$
);