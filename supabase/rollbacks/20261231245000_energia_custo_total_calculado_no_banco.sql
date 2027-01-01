-- Volta da 20261231245000: remove o gatilho e a funcao de calculo de custo de energia.
\set ON_ERROR_STOP on
BEGIN;
DROP TRIGGER IF EXISTS "tr_energy_consumption_total_cost" ON public.energy_consumption;
DROP FUNCTION IF EXISTS app_private.calcular_custo_energia();
COMMIT;
