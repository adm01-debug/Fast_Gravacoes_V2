-- Desfaz 20261231245000_energia_custo_total_calculado_no_banco.
--
-- Remove o gatilho que calcula total_cost. A linha ja calculada fica como esta:
-- apagar o gatilho nao reescreve historico. Em producao total_cost nao era
-- coluna gerada, por isso o gatilho era necessario.
-- Roda sozinho: psql -v ON_ERROR_STOP=1 --single-transaction -f <este arquivo>
BEGIN;

DROP TRIGGER IF EXISTS tr_energy_consumption_total_cost ON public.energy_consumption;
DROP FUNCTION IF EXISTS app_private.calcular_custo_energia();

COMMIT;
