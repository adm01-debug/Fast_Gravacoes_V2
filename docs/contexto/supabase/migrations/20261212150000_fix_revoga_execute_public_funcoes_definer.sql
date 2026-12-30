-- Endurecimento: tira o `EXECUTE` que o Postgres da a `PUBLIC` por padrao nas
-- funcoes `SECURITY DEFINER` que nao sao RPC publica.
--
-- `f236` (20261203170000) e `f287/f288` (20261204040200) revogaram de `anon` e
-- `authenticated`, mas o grant padrao de funcao e para `PUBLIC`, e revogar de um
-- papel que nao esta na ACL nao tira o privilegio herdado de `PUBLIC`. Resultado
-- medido em base limpa (434 migrations): as 9 funcoes abaixo continuavam com
-- `=X/...` (PUBLIC) na ACL, entao `anon` seguia com EXECUTE.
--
-- Nenhuma delas e exploravel hoje: as cinco chamaveis por RPC validam
-- `auth.uid()`/papel no proprio corpo (42501 sem usuario ou papel) e as quatro
-- restantes sao funcoes de trigger, que o PostgREST nao executa como RPC. O que
-- muda aqui e a defesa em profundidade: sem PUBLIC, um erro futuro de corpo nao
-- vira porta aberta para `anon`.
--
-- `get_public_tracking` e `request_password_reset` NAO entram: sao as duas
-- aberturas intencionais e ja tem `anon` explicito, sem `PUBLIC`.
DO $$
DECLARE
  f text;
BEGIN
  FOREACH f IN ARRAY ARRAY[
    'public.agendar_sync(text,text)',
    'public.archive_shipment(uuid,boolean)',
    'public.executar_fonte_cadastros(text)',
    'public.notificar_webhook_status_job()',
    'public.remover_agendamento_sync(uuid)',
    'public.sincronizar_fornecedor_componente()',
    'public.sincronizar_nome_transportadora()',
    'public.trg_production_lots_audit()',
    'public.update_shipment_status(uuid,text,text)'
  ] LOOP
    IF to_regprocedure(f) IS NOT NULL THEN
      EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', f);
    END IF;
  END LOOP;
END $$
