-- Volta da 20261231100500 (AT.47 criar envio transacional).
-- Fica fora de supabase/migrations para nunca ser aplicada em fila.
-- criar_envio e nova: sai a funcao. A tela volta a fazer INSERT + UPDATE em duas chamadas
-- (e o envio orfao pode voltar). Sem tabela nova nesta migration.

BEGIN;
SET LOCAL lock_timeout = '5s';

DROP FUNCTION IF EXISTS public.criar_envio(jsonb);

COMMIT;
