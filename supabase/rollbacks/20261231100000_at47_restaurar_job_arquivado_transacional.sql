-- Volta da 20261231100000 (AT.47 restaurar OS arquivada transacional).
-- Fica fora de supabase/migrations para nunca ser aplicada em fila.
-- restaurar_job_arquivado e nova: sai a funcao. archived_jobs_restauradas e nova: sem ela o
-- historico das restauracoes que ja aconteceram e PERDIDO - as linhas contam o que foi restaurado.
-- Por isso a tabela NAO e apagada aqui; so se quiser depois de conferir que ninguem precisa.
-- dispatch_deadline fica: a coluna so deixa o dado da OS nao sumir ao arquivar.

BEGIN;
SET LOCAL lock_timeout = '5s';

DROP FUNCTION IF EXISTS public.restaurar_job_arquivado(uuid);

-- Descomente so depois de decidir que o historico de restauracoes pode sumir:
-- DROP TABLE IF EXISTS public.archived_jobs_restauradas;

COMMIT;
