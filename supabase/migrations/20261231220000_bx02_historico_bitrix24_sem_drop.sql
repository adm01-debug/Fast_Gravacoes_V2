-- ============================================================================
-- BX-02 ? descomissionamento do Bitrix24: o historico fica, o acesso sai.
--
-- A BX-01 (20261229120000) tirou o Bitrix24 do caminho vivo e o CRM proprio
-- (`/crm`, `crm_negocios`) assumiu os negocios. O que sobrou foram QUATRO
-- tabelas do Bitrix e DUAS permissoes que ninguem mais le.
--
-- REGRA DO DONO (recado 11116): tabela nao se derruba ? nem vazia. O historico
-- fica. O que esta migration faz e SO fechar o acesso de tela e registrar que
-- essas tabelas sao historico, sem uso. Nao ha DROP e nao ha DELETE.
--
-- Inventario conferido em producao (projeto uoujzvpecohinketylud):
--
--   tabela                      linhas  conteudo real
--   --------------------------  ------  -------------------------------------
--   bitrix24_field_mappings          0  vazio
--   bitrix24_oauth_tokens            0  vazio
--   bitrix24_oauth_states            2  nonces OAuth de 23/12/2026, ja expirados
--   bitrix24_sync_history          500  TODOS de 2026-07-22, TODOS com
--                                        status <> 'success' (retry em laco de
--                                        uma sync que nunca funcionou)
--
-- Corroboracao no codigo: `src/` e `supabase/functions` tem 0 leituras de
-- `bitrix24_*`; 0 chaves estrangeiras apontam para essas tabelas; 0 jobs de
-- cron citam bitrix; 0 usos de `bitrix:read` ou `bitrix:sync` no codigo.
--
-- O que fica de proposito:
--   - as 4 tabelas inteiras, com todas as linhas (historico);
--   - as linhas de `role_permissions` de `bitrix:read`/`bitrix:sync`: saem do
--     uso (o codigo nao consulta), mas nao se apaga registro (recado 11116).
-- ============================================================================

-- 1. Fecha o acesso de tela: anon e authenticated nao leem nem escrevem.
--    REVOKE de privilegio inexistente e no-op; rodar duas vezes e seguro.
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'bitrix24_sync_history',
    'bitrix24_oauth_states',
    'bitrix24_oauth_tokens',
    'bitrix24_field_mappings'
  ]
  LOOP
    IF to_regclass(format('public.%I', t)) IS NOT NULL THEN
      EXECUTE format('REVOKE ALL ON TABLE public.%I FROM anon, authenticated', t);
      -- leitura publica tambem nao: sem SELECT de PUBLIC (por padrao nao ha,
      -- mas o REVOKE abaixo garante que nada vaze por papel herdado)
      EXECUTE format('REVOKE ALL ON TABLE public.%I FROM PUBLIC', t);
    END IF;
  END LOOP;
END;
$$;

-- 2. Marca como historico, sem uso, para quem olhar o banco daqui em diante.
DO $$
BEGIN
  IF to_regclass('public.bitrix24_sync_history') IS NOT NULL THEN
    COMMENT ON TABLE public.bitrix24_sync_history IS 'historico, sem uso (Bitrix24 descomissionado; ver 20261231220000_bx02_historico_bitrix24_sem_drop)';
  END IF;
  IF to_regclass('public.bitrix24_oauth_states') IS NOT NULL THEN
    COMMENT ON TABLE public.bitrix24_oauth_states IS 'historico, sem uso (Bitrix24 descomissionado; ver 20261231220000_bx02_historico_bitrix24_sem_drop)';
  END IF;
  IF to_regclass('public.bitrix24_oauth_tokens') IS NOT NULL THEN
    COMMENT ON TABLE public.bitrix24_oauth_tokens IS 'historico, sem uso (Bitrix24 descomissionado; ver 20261231220000_bx02_historico_bitrix24_sem_drop)';
  END IF;
  IF to_regclass('public.bitrix24_field_mappings') IS NOT NULL THEN
    COMMENT ON TABLE public.bitrix24_field_mappings IS 'historico, sem uso (Bitrix24 descomissionado; ver 20261231220000_bx02_historico_bitrix24_sem_drop)';
  END IF;
END;
$$;
