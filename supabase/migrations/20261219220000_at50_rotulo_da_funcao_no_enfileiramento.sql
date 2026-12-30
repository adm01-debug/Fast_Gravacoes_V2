-- AT.50: substituida por 20261231215000_at50_vinculo_do_pedido_das_rotinas.sql. Nao faz nada.
--
-- A versao anterior deste arquivo trocava o comando das rotinas agendadas para chamar
-- `app_private.enfileirar_cron`, criada dentro da 20261205141000 depois de ela ja estar
-- aplicada. Banco que ja a tinha (producao) ficaria sem a funcao, e as 16 rotinas parariam.
-- Tambem descartava o corpo e o tempo limite de cada rotina. Nunca foi aplicada em producao.
-- O arquivo fica para o historico de versoes bater com o de quem ja o rodou localmente.
DO $$ BEGIN RAISE NOTICE 'AT.50: substituida por 20261231215000'; END $$;
