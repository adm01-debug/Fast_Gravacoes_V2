-- ============================================================================
-- A.4.99 / A.4.100 — `public.tpm_executions` NAO e apagada.
--
-- Esta migration antes fazia DROP TABLE (nenhum codigo escrevia nela). Regra do
-- dono: tabela orfa recebe uso, nao e descartada. A tabela fica intacta, com
-- policies e grants como estao; so ganha comentario que documenta o papel dela.
--
-- Papel: registro da execucao de TPM por agenda (agenda, maquina, tecnico,
-- assinatura, checklist, ficha tecnica, parametros de ajuste e resultado de
-- qualidade) — um subconjunto das colunas de `maintenance_records` (nao tem, por
-- exemplo, tipo de manutencao nem itens), que hoje e o fluxo vivo de
-- "concluir manutencao". O caminho de escrita (espelhar a conclusao
-- aprovada em tpm_executions) e a tela de historico por agenda dependem de
-- decisao de negocio sobre qual das duas tabelas e a fonte da verdade; ate la
-- nada e escrito aqui e nada e perdido. Idempotente.
-- ============================================================================

DO $$
BEGIN
  IF to_regclass('public.tpm_executions') IS NOT NULL THEN
    COMMENT ON TABLE public.tpm_executions IS
      'Execucao de TPM por agenda (subconjunto das colunas de maintenance_records). Sem escritor hoje; mantida de proposito, nao apagar.';
  END IF;
END $$;
