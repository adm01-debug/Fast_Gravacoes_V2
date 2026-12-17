-- G15b — o vigia de acesso negado nao pode continuar ligado em `audit_log`.
--
-- Causa raiz: `20261207140000_g15_liga_vigia_de_acesso_negado.sql:44-60` criou
-- `trg_log_security_violation` em `user_roles` E em `audit_log`, AFTER INSERT OR
-- UPDATE OR DELETE FOR EACH STATEMENT, sem clausula WHEN. O comentario daquela
-- migration (linha 20) parte da premissa de que "ninguem, nem gestor, deveria
-- reescrever essas tabelas" — premissa falsa para `audit_log`: escrever nela e
-- exatamente a operacao normal do proprio sistema de auditoria.
--
-- `public.audit_trigger_func()` esta ligada FOR EACH ROW em 7 tabelas de
-- producao (jobs, lot_components, lot_quality_inspections, maintenance_schedules,
-- packaging_defects, packaging_task_checklist, packaging_tasks) e cada linha
-- alterada ali vira um INSERT em `audit_log`. Resultado medido no banco vivo:
-- mudar o status de uma OS, registrar defeito ou marcar item de checklist gera
-- um evento `RLS_VIOLATION` com severidade `high` em `security_events`.
--
-- Esses eventos sao falsos por construcao, nao por configuracao: um gatilho
-- AFTER so dispara em escrita que JA FOI AUTORIZADA pelo RLS. Uma tentativa
-- negada pelo RLS nunca chega a gravar, logo nunca aciona o gatilho — o vigia
-- e incapaz de observar o que foi criado para observar.
--
-- Efeito na tela: `security_events` esta na publicacao `supabase_realtime` e a
-- policy de SELECT libera coordenador e gestor, entao cada um desses eventos
-- cai no toast vermelho de `src/features/admin/hooks/useSecurityEvents.ts:21-26`
-- (severidade `high`) e no contador de `src/features/admin/hooks/useMonitoringData.ts:39`.
-- Com o painel de seguranca aberto, trabalho normal de producao vira alarme, e
-- uma tentativa real de acesso indevido se perde no meio do ruido.
--
-- Escopo deliberado: so o gatilho de `audit_log` sai. Em `user_roles` ele fica —
-- ali a escrita e rara (mudanca de papel) e de fato merece registro de
-- seguranca. A funcao `public.log_security_violation()` nao e tocada: continua
-- com uso, como manda a regra do dono sobre funcao orfa.
--
-- Forward-only, sem CONCURRENTLY, idempotente.

BEGIN;

DO $$
BEGIN
  IF to_regclass('public.audit_log') IS NOT NULL THEN
    DROP TRIGGER IF EXISTS trg_log_security_violation ON public.audit_log;
  END IF;
END $$;

COMMIT;
