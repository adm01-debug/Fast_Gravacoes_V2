-- Em produção `energy_consumption.total_cost` é coluna comum, sem default nem gatilho (snapshot de 24/12);
-- nas migrations ela nasce GENERATED ALWAYS AS (consumption_kwh * cost_per_kwh) (20251220150157). A tela não
-- envia o valor, então em produção a leitura nova ficava sem custo e fora do custo de energia do mês.
--
-- Onde a coluna é comum, um gatilho aplica a mesma fórmula e as leituras sem custo são preenchidas.
-- Onde ela é gerada (ambiente montado pelas migrations), nada muda: o Postgres já calcula.
-- A coluna não é convertida para gerada porque isso exigiria apagá-la.
--
-- Idempotente. Rollback: DROP TRIGGER tr_energy_consumption_total_cost ON public.energy_consumption;

CREATE OR REPLACE FUNCTION app_private.calcular_custo_energia()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, pg_temp
AS $$
BEGIN
  NEW.total_cost := NEW.consumption_kwh * NEW.cost_per_kwh;
  RETURN NEW;
END;
$$;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_attribute
     WHERE attrelid = 'public.energy_consumption'::regclass
       AND attname = 'total_cost'
       AND attgenerated = ''
  ) THEN
    CREATE OR REPLACE TRIGGER tr_energy_consumption_total_cost
      BEFORE INSERT OR UPDATE OF consumption_kwh, cost_per_kwh, total_cost ON public.energy_consumption
      FOR EACH ROW EXECUTE FUNCTION app_private.calcular_custo_energia();

    UPDATE public.energy_consumption
       SET total_cost = consumption_kwh * cost_per_kwh
     WHERE total_cost IS NULL
       AND cost_per_kwh IS NOT NULL;
  END IF;
END;
$$;
