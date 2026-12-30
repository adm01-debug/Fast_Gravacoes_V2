-- ============================================================================
-- BX-02 — descomissionamento do Bitrix24: derruba a estrutura que sobrou.
--
-- A BX-01 (20261229120000) tirou o Bitrix24 do caminho vivo: a edge
-- `bitrix24-sync` foi removida, o CRM proprio (`/crm`, `crm_negocios`) assumiu
-- os negocios e `20261230140000_crm_negocios_substituto_bitrix24.sql` fez o
-- backfill das OS legadas BTX-*.
--
-- O que ficou para tras foram QUATRO tabelas e DUAS permissoes que ninguem
-- le. Inventario conferido em producao antes de escrever esta migration:
--
--   tabela                      linhas  conteudo real
--   --------------------------  ------  -------------------------------------
--   bitrix24_field_mappings          0  vazio
--   bitrix24_oauth_tokens            0  vazio
--   bitrix24_oauth_states            2  nonces OAuth de 23/12/2026, ja
--                                        expirados (nenhum fluxo os le)
--   bitrix24_sync_history          500  TODOS de 2026-07-22, TODOS com
--                                        status <> 'success' e a mesma
--                                        mensagem "logged_only: Bitrix24 ?
--                                        jobs mapping not yet implemented"
--                                        — ou seja, retry em laco de uma
--                                        sincronizacao que nunca funcionou.
--
--   No codigo do app (`src/`): 0 leituras de `from('bitrix24_*')`
--   No banco: 0 FKs apontando para elas, 0 cron jobs citando bitrix.
--   Permissoes `bitrix:read` e `bitrix:sync`: 0 usos em `src/`.
--
-- Nao ha dado de negocio a migrar: nenhuma das linhas descreve uma
-- sincronizacao bem-sucedida nem um mapeamento em uso. O que interessa do
-- legado (os negocios e as OS BTX-*) ja esta em `crm_negocios` e `jobs`.
--
-- Nao derruba `legado_bitrix_deal_id` de `crm_negocios` nem `origem`:
-- aquilo e rastreabilidade de dado real e fica.
--
-- Idempotente (IF EXISTS). Rollback:
--   -- as definicoes originais estao em:
--   --   supabase/migrations/20251213154910_d0453ca8-9e41-41c7-9aa8-d98d15ae8f33.sql
--   --   supabase/migrations/20261028223000_bitrix_oauth_states.sql
--   --   supabase/migrations/20251213161533_f8bdeca4-e767-44bf-b980-b5e4138b6150.sql
--   --   supabase/migrations/20251213150343_4a663971-c393-4202-bbc7-9804b116727c.sql
--   -- (recriar as tabelas vazias; os dados de `sync_history` nao voltam,
--   --  mas eram so erro repetido de uma sincronizacao desligada)
-- ============================================================================

-- 1. Historico de sincronizacao do Bitrix: 500 linhas, todas erro de
--    2026-07-22. Sem uso e sem valor de auditoria (nada sincronizou).
DROP TABLE IF EXISTS public.bitrix24_sync_history CASCADE;

-- 2. Estados OAuth: nonces de uso unico, ja expirados.
DROP TABLE IF EXISTS public.bitrix24_oauth_states CASCADE;

-- 3. Tokens OAuth do Bitrix: vazio. Descartar tambem remove do banco
--    qualquer credencial de terceiro que tivesse ficado guardada.
DROP TABLE IF EXISTS public.bitrix24_oauth_tokens CASCADE;

-- 4. Mapeamento de campos do Bitrix: vazio.
DROP TABLE IF EXISTS public.bitrix24_field_mappings CASCADE;

-- 5. Permissoes de papel que so existiam para operar o Bitrix. Sem a
--    integracao, `bitrix:read` e `bitrix:sync` prometem acao que nao existe
--    mais — permissao orfa vira falsa sensacao de acesso.
DO $$
BEGIN
  IF to_regclass('public.role_permissions') IS NOT NULL THEN
    DELETE FROM public.role_permissions WHERE permission IN ('bitrix:read', 'bitrix:sync');
  END IF;
END;
$$;