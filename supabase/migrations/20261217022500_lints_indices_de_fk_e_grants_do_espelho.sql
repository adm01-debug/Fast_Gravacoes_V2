-- ============================================================================
-- Lints do catálogo (docs/contexto/supabase/lints.md) — duas correções objetivas.
--
-- 1) FK sem índice (7 ocorrências, severidade BAIXA)
--
-- Toda FK sem índice no lado filho obriga o Postgres a varrer a tabela inteira
-- a cada DELETE/UPDATE na tabela pai. Seis destas sete apontam para
-- `auth.users`: apagar ou anonimizar um usuário (`anonymize_user`,
-- `deactivate_user`, `remove_operator`) varre `production_lots`,
-- `shipments`, `inventory_items`, `maintenance_sensor_readings` e
-- `autonomous_checklist_templates` por inteiro. A sétima é
-- `autonomous_maintenance_checks.template_id` -> `autonomous_checklist_templates`.
--
-- Conferido em docs/contexto/supabase/indexes.md (coleta do banco vivo): nenhuma
-- das sete colunas tem índice hoje.
--
-- 2) Grants do espelho de cadastros divergiram da G20
--
-- `20261207190000_g20_cadastros_espelho.sql` declara, com o motivo escrito no
-- cabeçalho ("O espelho NÃO é editável pela aplicação"):
--
--     grant select on public.cadastros_espelho to authenticated, service_role;
--     grant insert, update, delete on public.cadastros_espelho to service_role;
--     grant select on public.cadastros_espelho_fontes to service_role;
--
-- O banco vivo mostra `authenticated` com DELETE, INSERT, TRUNCATE e UPDATE nas
-- duas tabelas (docs/contexto/supabase/tables/public/cadastros_espelho.md e
-- .../cadastros_espelho_fontes.md). Hoje a RLS barra: o espelho só tem policy de
-- SELECT e `cadastros_espelho_fontes` não tem policy nenhuma. Mas grant largo +
-- uma policy futura escrita de forma permissiva = escrita no espelho, que é
-- exatamente a "segunda verdade" que a G20 existe para impedir.
--
-- Esta migration devolve os grants ao que a G20 declarou. Nada de
-- comportamento muda: a aplicação nunca escreveu nessas tabelas
-- (`grep -rn "cadastros_espelho" src/` só acha um comentário em
-- src/features/inventory/hooks/useLogistics.ts:13), quem grava é a edge
-- `erp-api` com service_role.
--
-- O que esta migration NÃO faz, de propósito:
--   * `security_events` com REPLICA IDENTITY FULL (lint INFO): o único
--     consumidor de realtime assina só INSERT
--     (src/features/admin/hooks/useSecurityEvents.ts:15), e INSERT já carrega a
--     linha inteira. FULL só aumentaria WAL em tabela de log.
--   * mover `pg_net` do schema public (lint BAIXA): os jobs do pg_cron chamam
--     `net.http_post`; mexer no schema da extensão é risco de derrubar o
--     agendador inteiro. Decisão do dono.
--   * `rpc_anon_executable` em `get_public_tracking` e `request_password_reset`
--     (lints INFO): são intencionais — rastreio público
--     (src/pages/PublicTrackingPage.tsx) e pedido de senha na tela de login.
--
-- Idempotente (IF NOT EXISTS / REVOKE repetível). Sem CONCURRENTLY: migration
-- roda em transação. Rollback:
--   drop index if exists public.idx_autonomous_checklist_templates_created_by;  (e as outras 6)
--   grant insert, update, delete, truncate on public.cadastros_espelho to authenticated;
--   grant select, insert, update, delete, truncate on public.cadastros_espelho_fontes to authenticated;
-- ============================================================================

BEGIN;

-- 1) Índices das FKs sem índice ----------------------------------------------

create index if not exists idx_autonomous_checklist_templates_created_by
  on public.autonomous_checklist_templates (created_by);

create index if not exists idx_autonomous_maintenance_checks_template_id
  on public.autonomous_maintenance_checks (template_id);

create index if not exists idx_inventory_items_deactivated_by
  on public.inventory_items (deactivated_by);

create index if not exists idx_maintenance_sensor_readings_recorded_by
  on public.maintenance_sensor_readings (recorded_by);

create index if not exists idx_production_lots_deleted_by
  on public.production_lots (deleted_by);

create index if not exists idx_production_lots_updated_by
  on public.production_lots (updated_by);

create index if not exists idx_shipments_archived_by
  on public.shipments (archived_by);

-- 2) Grants do espelho de volta ao que a G20 declarou -------------------------

revoke insert, update, delete, truncate on public.cadastros_espelho from authenticated;
grant select on public.cadastros_espelho to authenticated;

revoke select, insert, update, delete, truncate on public.cadastros_espelho_fontes from authenticated;

-- service_role (a edge `erp-api`) continua escrevendo nas duas.
grant select, insert, update, delete on public.cadastros_espelho to service_role;
grant select, insert, update, delete on public.cadastros_espelho_fontes to service_role;

COMMIT;
