-- Desfaz 20261231250000_at46b_fator_de_mao_de_obra.
--
-- APAGA a tabela abc_settings, com o fator combinado com a equipe. Salve antes
-- se houver ajuste a fazer:
--   SELECT labor_hours_factor FROM public.abc_settings;
-- Enquanto a tabela nao existir, o codigo volta ao fator fixo 1.2.
-- Roda sozinho: psql -v ON_ERROR_STOP=1 --single-transaction -f <este arquivo>
BEGIN;

DROP TABLE IF EXISTS public.abc_settings;

COMMIT;
