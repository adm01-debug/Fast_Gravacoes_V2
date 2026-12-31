-- Volta da 20261231245000: tira o gatilho e a funcao do custo calculado.
-- O UPDATE que preencheu total_cost nas leituras antigas nao e desfeito (o valor e o mesmo
-- que a coluna gerada das migrations sempre calculou).
DROP TRIGGER IF EXISTS tr_energy_consumption_total_cost ON public.energy_consumption;
DROP FUNCTION IF EXISTS app_private.calcular_custo_energia();
