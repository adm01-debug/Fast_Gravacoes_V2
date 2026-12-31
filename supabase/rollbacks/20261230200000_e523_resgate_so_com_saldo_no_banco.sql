-- DESFAZER de 20261230200000_e523_resgate_so_com_saldo_no_banco.
-- O gatilho e a funcao de apoio saem; as funcoes publicas (resgatar_recompensa e
-- decidir_resgate) voltam para a versao da migration 20261231235700, que as
-- substitui depois desta. Nenhum dado de resgate e apagado.
BEGIN;

DROP TRIGGER IF EXISTS trg_e523_resgate_so_com_saldo ON public.reward_redemptions;
DROP FUNCTION IF EXISTS public.e523_validar_resgate();

COMMIT;
