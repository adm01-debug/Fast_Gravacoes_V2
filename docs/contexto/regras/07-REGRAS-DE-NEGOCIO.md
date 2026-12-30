# 07 · REGRAS DE NEGÓCIO

> Gerado automaticamente por AI Context Sync v1.3.2 · commit `bdd18223f6` · branch `main` · 2026-12-24 16:41 UTC
> Não edite à mão — regras humanas vão em `manual/`.

> Seções B, C, D e E.1 (RLS, restrições, triggers e colunas de status): **banco real, snapshot de 2026-12-24T13:45:21Z**. Detalhe por tabela/função em `docs/contexto/supabase/`.

## A. Regras escritas por humanos (`manual/` — prioridade máxima, nunca sobrescrito)

### regras-implementadas-2026-11.md

# Regras de Negócio Implementadas — Nov 2026

Fonte: decisão do dono, implementadas na sessão claude_05/nifty-carson-jdgnem.

---

## Grupo R1 — Ciclo de vida do job

**R1.1 — Bloquear exclusão de job com peças produzidas ou perdidas**
Job não pode ser excluído se `produced_quantity > 0` ou `lost_pieces > 0`, ou se `status` não for `queue`, `scheduled` ou `cancelled`.
Impl: `src/components/jobs/JobDetailsModal.tsx` — botão Excluir desabilitado via `canDelete`.

**R1.2 — Cancelamento exige motivo**
Cancelar um job requer preenchimento de `cancel_reason` (texto obrigatório).
Impl: coluna `cancel_reason` + trigger `trg_validate_job_cancel_reason` em `jobs` — `supabase/migrations/20261108000001_business_rules_ddl.sql`. Confirmado no banco real (trigger `enabled`).

**R1.3 — finished só avança para packaging**
Transição `finished → cancelled` não existe na state machine; job no estado `finished` só avança para `packaging`.
Impl: já enforçado em `src/features/jobs/services/jobStateMachine.ts` — sem alteração de código.

**R1.4 — Cancelar job muda packaging para on_hold**
Ao cancelar um job, qualquer `packaging_task` associada (exceto `ready_to_ship`) deve ter status atualizado para `on_hold`.
Impl: trigger `trg_job_cancelled_hold_packaging` → `public.on_job_cancelled_hold_packaging` — `supabase/migrations/20261108000001_business_rules_ddl.sql`. Confirmado no banco real.

**R1.5 — Checklist pré-produção obrigatório**
Botão "Pular checklist" removido de `PreProductionChecklistModal`. Operador deve completar todos os itens.
Impl: `src/components/operator/PreProductionChecklistModal.tsx` — prop `onSkip` removida.

---

## Grupo R2 — SLA

**R2.1–R2.3 — Valores padrão de SLA e auto-reatribuição**
Padrões mantidos: triagem 4h, embalagem 8h, total 24h, warning 75%.
Breach de SLA exige razão mas não bloqueia o fluxo (UI valida mas deixa continuar).
Auto-reatribuição de tarefas ociosas >30 min: implementado — pg_cron `auto-reassign-packaging-30min` (`*/5 * * * *`) chama `public.auto_reassign_stale_packaging_tasks` — `supabase/migrations/20261108000001_business_rules_ddl.sql`. Confirmado ativo no banco real.

**R2.4 — Override de SLA restrito a coordenador/gerente**
Criar, editar e excluir overrides de SLA só permite roles `coordinator`, `manager` ou `admin`.
Impl: `src/features/packaging/components/PackagingSlaOverridesManager.tsx` — botões Salvar e Excluir desabilitados via `canManageSla`.

---

## Grupo R3 — Privacidade do cliente

**R3.1 — Operador vê cliente e pedido**
Mantido como está; operador autenticado tem acesso a `client` e `order`.

**R3.2 — Página pública oculta nome do cliente**
Bloco com `{job.client}` removido da rota pública `/tracking`.
Impl: `src/pages/PublicTrackingPage.tsx` — div `tracking.client` removida.

**R3.3 — Caller anônimo nunca vê nome do cliente**
RPC functions com dados sensíveis tiveram REVOKE EXECUTE de `anon`.
Impl: `REVOKE EXECUTE ... FROM anon` em `get_packaging_manifest`, `get_packaging_leaderboard`, `get_system_status_summary`, `get_cron_health`, `auto_reassign_stale_packaging_tasks` — `supabase/migrations/20261108000001_business_rules_ddl.sql`. A única função com dados de job ainda `anon`-executável é `get_public_tracking` (rastreio público, etapa 025) — por design: não expõe cliente, custo, notas, operador, técnica nem lotes (ver comentário da função).

---

## Grupo R4 — Triagem de defeitos

**R4.1 — Decisão minor/major é do operador**
Mantido como está; operador escolhe livremente entre minor e major.

**R4.2 — Defeito crítico → tarefa on_hold + notificar coordenador**
Ao submeter triagem com `severity === 'critical'`, `packagingService.updateStatus(taskId, 'on_hold')` é chamado antes de registrar o defeito. Toast informa que o coordenador deve ser notificado.
Impl: `src/features/packaging/components/DefectTriageForm.tsx` — `handleFormSubmit`.

**R4.3 — Sem decisão padrão no formulário de defeito**
`defaultValues.decision = 'discard'` removido; campo mostra placeholder "Selecione uma decisão" e é obrigatório.
Impl: `src/features/packaging/components/DefectTriageForm.tsx`.

**R4.4 — accept_with_note exige observação**
Validação Zod adicionada: se `decision === 'accept_with_note'` e `notes` vazio → erro "Observação obrigatória ao aceitar com nota".
Impl: `src/features/packaging/types/packaging.schema.ts` — `superRefine`.

---

## Grupo R5 — Embalagem

**R5.1 — Máximo 30 kg por pacote**
CHECK constraint em `packaging_tasks.total_weight_kg / packages_count <= 30`.
Impl: constraint `packaging_tasks_weight_per_package_check` — `supabase/migrations/20261108000001_business_rules_ddl.sql`. Confirmada no banco real.

**R5.2 — Máximo 500 pacotes por tarefa**
CHECK constraint em `packaging_tasks.packages_count <= 500`.
Impl: constraint `packaging_tasks_packages_count_check` — `supabase/migrations/20261108000001_business_rules_ddl.sql`. Confirmada no banco real.

**R5.3 — Perda >5% exige razão**
Coluna `loss_reason TEXT` em `packaging_tasks`; validação de negócio quando `rejected_quantity / received_quantity > 0.05`.
Impl: coluna `loss_reason` + trigger `trg_validate_packaging_loss_reason` → `public.validate_packaging_loss_reason` — `supabase/migrations/20261108000001_business_rules_ddl.sql`. Confirmado no banco real.

**R5.4 — Cadeia de retrabalho limitada a 2 níveis**
Trigger DB impede criação de rework job se a cadeia já tem 2 níveis de profundidade.
Impl: trigger `trg_validate_job_rework_depth` → `public.validate_job_rework_depth` — `supabase/migrations/20261108000001_business_rules_ddl.sql`. Confirmado no banco real.

**R5.5 — Sem lógica de preço na embalagem**
Nenhuma coluna de preço adicionada; regra confirmada como não-escopo.

## B. Quem pode ver/alterar o quê (RLS — banco real, snapshot de 2026-12-24T13:45:21Z)

> Como ler: políticas **permissive** da mesma tabela e comando somam-se com **OU**; cada **RESTRICTIVE** é um **E** obrigatório por cima delas (sozinha não libera nada). `USING` filtra a linha existente (SELECT/UPDATE/DELETE); `WITH CHECK` valida a linha nova (INSERT/UPDATE). Em `ALL`/`UPDATE` sem `WITH CHECK` o Postgres usa o `USING` também como `WITH CHECK`.

419 política(s) em 144 tabela(s), agrupadas por tabela — lista completa, sem cortes.

| Tabela | Política | Comando | Roles | Modo | USING | WITH CHECK |
|---|---|---|---|---|---|---|
| `abc_activities` | Coordinators can manage activities | ALL | public | permissive | `(has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` | `(has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |
| `abc_activities` | Authenticated users can view activities | SELECT | authenticated | permissive | `has_any_active_role()` |  |
| `abc_activity_rates` | Coordinators can manage activity rates | ALL | public | permissive | `(has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` | `(has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |
| `abc_activity_rates` | Authenticated users can view activity rates | SELECT | authenticated | permissive | `has_any_active_role()` |  |
| `abc_cost_pools` | Coordinators can manage cost pools | ALL | public | permissive | `(has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` | `(has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |
| `abc_cost_pools` | Authenticated users can view cost pools | SELECT | authenticated | permissive | `has_any_active_role()` |  |
| `abc_job_costs` | Coordinators can manage job costs | ALL | public | permissive | `(has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` | `(has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |
| `abc_job_costs` | Authenticated users can view job costs | SELECT | authenticated | permissive | `has_any_active_role()` |  |
| `archived_jobs` | Staff grava archived_jobs | ALL | authenticated | permissive | `is_staff()` | `is_staff()` |
| `archived_jobs` | Managers and admins can read archived jobs | SELECT | public | permissive | `(app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |  |
| `archived_jobs` | Staff le archived_jobs | SELECT | authenticated | permissive | `is_staff()` |  |
| `audit_log` | Staff grava audit_log | ALL | authenticated | permissive | `is_staff()` | `is_staff()` |
| `audit_log` | Deny all changes to audit logs | ALL | public | **RESTRICTIVE (E obrigatório)** | `false` | `false` |
| `audit_log` | Coordinators and managers can view audit log | SELECT | authenticated | permissive | `(app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role)))` |  |
| `audit_log` | Staff le audit_log | SELECT | authenticated | permissive | `is_staff()` |  |
| `autonomous_checklist_templates` | Leitura de modelos de checklist autonomo | SELECT | authenticated | permissive | `(app_private.has_role(( SELECT auth.uid() AS uid), 'operator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |  |
| `autonomous_checklist_templates` | Gestores criam modelos de checklist autonomo | INSERT | authenticated | permissive |  | `(app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |
| `autonomous_checklist_templates` | Gestores atualizam modelos de checklist autonomo | UPDATE | authenticated | permissive | `(app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` | `(app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |
| `autonomous_maintenance_checks` | Operador ve os proprios registros autonomos | SELECT | authenticated | permissive | `((operator_id = ( SELECT auth.uid() AS uid)) OR app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |  |
| `autonomous_maintenance_checks` | Operador cria o proprio registro autonomo | INSERT | authenticated | permissive |  | `((operator_id = ( SELECT auth.uid() AS uid)) OR app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |
| `autonomous_maintenance_checks` | Autor ou gestao atualiza registro autonomo | UPDATE | authenticated | permissive | `((operator_id = ( SELECT auth.uid() AS uid)) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` | `(app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR (operator_id IN ( SELECT c.operator_id FROM autonomous_maintenance_checks c WHERE (c.id = autonomous_maintenance_checks.id))))` |
| `backup_logs` | Staff grava backup_logs | ALL | authenticated | permissive | `is_staff()` | `is_staff()` |
| `backup_logs` | Managers and admins can read backup logs | SELECT | public | permissive | `(app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |  |
| `backup_logs` | Staff le backup_logs | SELECT | authenticated | permissive | `is_staff()` |  |
| `bitrix24_field_mappings` | Coordinators can manage mappings | ALL | authenticated | permissive | `(has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` | `(has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |
| `bitrix24_field_mappings` | Authenticated users can view field mappings | SELECT | authenticated | permissive | `has_any_active_role()` |  |
| `bitrix24_oauth_states` | Service role only access | ALL | public | permissive | `false` | `false` |
| `bitrix24_oauth_tokens` | Service role only access | ALL | public | permissive | `false` | `false` |
| `bitrix24_sync_history` | Coordinators and managers can view sync history | SELECT | public | permissive | `(app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role))` |  |
| `bitrix24_sync_history` | Elevated can insert sync records | INSERT | authenticated | permissive |  | `(app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |
| `bitrix24_sync_history` | Elevated can update sync records | UPDATE | authenticated | permissive | `(app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` | `(app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |
| `blocked_ips` | Coordinators can manage blocked IPs | ALL | public | permissive | `(has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` | `(has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |
| `blocked_ips` | Managers can view blocked IPs | SELECT | public | permissive | `(app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role))` |  |
| `business_config` | Configs são visíveis por todos autenticados | SELECT | authenticated | permissive | `has_any_active_role()` |  |
| `business_config` | Gestores, coordenadores e admins inserem configs | INSERT | authenticated | permissive |  | `(app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |
| `business_config` | Gestores, coordenadores e admins atualizam configs | UPDATE | authenticated | permissive | `(app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` | `(app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |
| `cadastros_espelho` | cadastros_espelho_leitura_operacional | SELECT | authenticated | permissive | `(app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role))` |  |
| `chat_messages` | Authenticated users can view chat messages | SELECT | authenticated | permissive | `has_any_active_role()` |  |
| `chat_messages` | Authenticated users can send chat messages | INSERT | authenticated | permissive |  | `(( SELECT auth.uid() AS uid) = sender_id)` |
| `chat_messages` | Users can update own messages | UPDATE | authenticated | permissive | `(( SELECT auth.uid() AS uid) = sender_id)` | _= USING_ |
| `cron_health_history` | Staff grava cron_health_history | ALL | authenticated | permissive | `is_staff()` | `is_staff()` |
| `cron_health_history` | Coordenadores e gestores leem historico de cron | SELECT | authenticated | permissive | `(app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role))` |  |
| `cron_health_history` | Staff le cron_health_history | SELECT | authenticated | permissive | `is_staff()` |  |
| `cron_p95_daily` | Staff grava cron_p95_daily | ALL | authenticated | permissive | `is_staff()` | `is_staff()` |
| `cron_p95_daily` | Coordenadores e gestores leem tendencia p95 | SELECT | authenticated | permissive | `(app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role))` |  |
| `cron_p95_daily` | Staff le cron_p95_daily | SELECT | authenticated | permissive | `is_staff()` |  |
| `csp_violation_reports` | Coordinators and managers can view csp reports | SELECT | public | permissive | `(app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |  |
| `daily_summaries` | Coordinators can manage summaries | ALL | authenticated | permissive | `(has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR (has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)))` | `(has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR (has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)))` |
| `daily_summaries` | Authenticated users can view summaries | SELECT | authenticated | permissive | `has_any_active_role()` |  |
| `dashboard_layouts` | Users can view their own dashboard layout | SELECT | public | permissive | `(( SELECT auth.uid() AS uid) = user_id)` |  |
| `dashboard_layouts` | Users can view their own layouts | SELECT | authenticated | permissive | `(( SELECT auth.uid() AS uid) = user_id)` |  |
| `dashboard_layouts` | Users can insert their own dashboard layout | INSERT | public | permissive |  | `(( SELECT auth.uid() AS uid) = user_id)` |
| `dashboard_layouts` | Users can update their own dashboard layout | UPDATE | public | permissive | `(( SELECT auth.uid() AS uid) = user_id)` | _= USING_ |
| `dashboard_presets` | Users can view their own presets | SELECT | public | permissive | `(( SELECT auth.uid() AS uid) = user_id)` |  |
| `dashboard_presets` | Users can create their own presets | INSERT | public | permissive |  | `(( SELECT auth.uid() AS uid) = user_id)` |
| `dashboard_presets` | Users can update their own presets | UPDATE | public | permissive | `(( SELECT auth.uid() AS uid) = user_id)` | _= USING_ |
| `dashboard_presets` | Users can delete their own presets | DELETE | public | permissive | `(( SELECT auth.uid() AS uid) = user_id)` |  |
| `document_versions` | Coordinators can manage versions | ALL | public | permissive | `(has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` | `(has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |
| `document_versions` | Active roles can view approved document versions | SELECT | authenticated | permissive | `(has_any_active_role() AND (EXISTS ( SELECT 1 FROM technical_documents td WHERE ((td.id = document_versions.document_id) AND ((td.status = 'approved'::text) OR app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role))))))` |  |
| `edge_health_history` | Staff grava edge_health_history | ALL | authenticated | permissive | `is_staff()` | `is_staff()` |
| `edge_health_history` | Coordinators and managers can view edge health | SELECT | authenticated | permissive | `(app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role))` |  |
| `edge_health_history` | Staff le edge_health_history | SELECT | authenticated | permissive | `is_staff()` |  |
| `efficiency_alert_history` | Authenticated users can view efficiency alert history | SELECT | authenticated | permissive | `has_any_active_role()` |  |
| `efficiency_alert_history` | Elevated can insert efficiency alerts | INSERT | authenticated | permissive |  | `(app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |
| `efficiency_alert_history` | Elevated can update efficiency alerts | UPDATE | authenticated | permissive | `(app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` | `(app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |
| `energy_alerts` | Authenticated users can view energy alerts | SELECT | authenticated | permissive | `has_any_active_role()` |  |
| `energy_alerts` | Energy readers can view energy alerts | SELECT | authenticated | permissive | `has_permission('energy:read'::text)` |  |
| `energy_alerts` | Active roles can create energy alerts | INSERT | authenticated | permissive |  | `(app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'operator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |
| `energy_alerts` | Active roles can update energy alerts | UPDATE | authenticated | permissive | `(app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'operator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` | `(app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'operator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |
| `energy_alerts` | Active roles can delete energy alerts | DELETE | authenticated | permissive | `(app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'operator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |  |
| `energy_alerts` | Elevated roles can delete energy alerts | DELETE | authenticated | permissive | `(app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |  |
| `energy_consumption` | Authenticated users can view energy consumption | SELECT | authenticated | permissive | `has_any_active_role()` |  |
| `energy_consumption` | Energy readers can view energy consumption | SELECT | authenticated | permissive | `has_permission('energy:read'::text)` |  |
| `energy_consumption` | Coordinators can create energy consumption | INSERT | authenticated | permissive |  | `app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role)` |
| `energy_consumption` | Coordinators can update energy consumption | UPDATE | authenticated | permissive | `app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role)` | `app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role)` |
| `energy_consumption` | Coordinators can delete energy consumption | DELETE | authenticated | permissive | `app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role)` |  |
| `energy_targets` | Authenticated users can view energy targets | SELECT | authenticated | permissive | `has_any_active_role()` |  |
| `energy_targets` | Energy readers can view energy targets | SELECT | authenticated | permissive | `has_permission('energy:read'::text)` |  |
| `energy_targets` | Coordinators can create energy targets | INSERT | authenticated | permissive |  | `app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role)` |
| `energy_targets` | Coordinators can update energy targets | UPDATE | authenticated | permissive | `app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role)` | `app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role)` |
| `energy_targets` | Coordinators can delete energy targets | DELETE | authenticated | permissive | `app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role)` |  |
| `erp_api_keys` | Managers and admins can manage API keys | ALL | authenticated | permissive | `(app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` | `(app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |
| `erp_api_keys` | Staff grava erp_api_keys | ALL | authenticated | permissive | `is_staff()` | `is_staff()` |
| `erp_api_keys` | Staff le erp_api_keys | SELECT | authenticated | permissive | `is_staff()` |  |
| `error_logs` | Elevated roles can view all error logs | SELECT | authenticated | permissive | `(app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role))` |  |
| `error_logs` | Users can view their own error logs | SELECT | public | permissive | `(( SELECT auth.uid() AS uid) = user_id)` |  |
| `error_logs` | Operador ativo registra erro | INSERT | authenticated | permissive |  | `has_any_active_role()` |
| `feature_flags` | Apenas administradores gerenciam flags | ALL | authenticated | permissive | `(has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` | `(has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |
| `feature_flags` | Flags visíveis por todos autenticados | SELECT | authenticated | permissive | `has_any_active_role()` |  |
| `first_piece_approvals` | Perfis ativos leem primeira peca | SELECT | authenticated | permissive | `has_any_active_role()` |  |
| `first_piece_approvals` | Perfis ativos registram primeira peca | INSERT | authenticated | permissive |  | `(has_any_active_role() AND (registrado_por = auth.uid()) AND (status = 'pendente'::text))` |
| `first_piece_approvals` | Coordenacao decide primeira peca | UPDATE | authenticated | permissive | `(has_role(auth.uid(), 'coordinator'::app_role) OR has_role(auth.uid(), 'manager'::app_role))` | `(has_role(auth.uid(), 'coordinator'::app_role) OR has_role(auth.uid(), 'manager'::app_role))` |
| `gamification_rewards` | Active roles can view active rewards | SELECT | authenticated | permissive | `((is_active = true) AND has_any_active_role())` |  |
| `geo_blocking_logs` | Coordinators and managers can view geo logs | SELECT | public | permissive | `(app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role))` |  |
| `geo_blocking_rules` | Coordinators and managers can manage geo rules | ALL | authenticated | permissive | `(app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` | `(app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |
| `geo_blocking_rules` | Coordinators can manage geo blocking rules | ALL | public | permissive | `app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role)` | `app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role)` |
| `geo_blocking_rules` | Coordinators and managers can view geo blocking rules | SELECT | authenticated | permissive | `(app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role))` |  |
| `geo_blocking_settings` | Coordinators and managers can manage geo settings | ALL | authenticated | permissive | `(app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` | `(app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |
| `geo_blocking_settings` | Coordinators can manage geo settings | ALL | public | permissive | `app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role)` | `app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role)` |
| `geo_blocking_settings` | Coordinators and managers can view geo settings | SELECT | authenticated | permissive | `(app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role))` |  |
| `inventory_items` | Inventory items managed by managers/coordinators | ALL | authenticated | permissive | `(app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role))` | `(app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role))` |
| `inventory_items` | Active roles can view inventory items | SELECT | authenticated | permissive | `has_any_active_role()` |  |
| `inventory_movements` | Active roles can view inventory movements | SELECT | authenticated | permissive | `has_any_active_role()` |  |
| `inventory_movements` | Active roles can insert inventory movements | INSERT | authenticated | permissive |  | `(has_any_active_role() AND (user_id = ( SELECT auth.uid() AS uid)))` |
| `inventory_movements` | Active roles can delete own inventory movements | DELETE | authenticated | permissive | `(has_any_active_role() AND (user_id = ( SELECT auth.uid() AS uid)))` |  |
| `ip_allowlist` | Coordinators can manage IP allowlist | ALL | public | permissive | `(has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` | `(has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |
| `ip_allowlist` | Coordinators can view IP allowlist | SELECT | public | permissive | `(app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role)))` |  |
| `job_status_audit` | Deny direct client writes to job_status_audit | ALL | anon, authenticated | **RESTRICTIVE (E obrigatório)** | `false` | `false` |
| `job_status_audit` | Staff can view job status audit | SELECT | authenticated | permissive | `(app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role))` |  |
| `job_status_history` | Authenticated users can view job status history | SELECT | authenticated | permissive | `has_any_active_role()` |  |
| `jobs` | Authenticated users can view jobs | SELECT | authenticated | permissive | `(app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR has_any_active_role())` |  |
| `jobs` | Coordinators and managers can insert jobs | INSERT | public | permissive |  | `(has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR (has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)))` |
| `jobs` | Coordinators and managers can update jobs | UPDATE | public | permissive | `(has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR (has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)))` | _= USING_ |
| `jobs` | Operators can update jobs on assigned machines | UPDATE | authenticated | permissive | `(app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR (app_private.has_role(( SELECT auth.uid() AS uid), 'operator'::app_role) AND (machine_id IN ( SELECT operator_machines.machine_id FROM operator_machines WHERE (operator_machines.operator_id = ( SELECT auth.uid() AS uid))))))` | _= USING_ |
| `jobs` | Coordinators and managers can delete jobs | DELETE | public | permissive | `(has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR (has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)))` |  |
| `kpi_alerts` | Admins can view all alerts | SELECT | authenticated | permissive | `(app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role))` |  |
| `login_audit` | Coordinators can view all login audit | SELECT | public | permissive | `(app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role))` |  |
| `login_audit` | Users can view own login audit | SELECT | public | permissive | `(( SELECT auth.uid() AS uid) = user_id)` |  |
| `login_lockouts` | Service role only | ALL | anon, authenticated | **RESTRICTIVE (E obrigatório)** | `false` | `false` |
| `lot_components` | Coordinators can manage lot components | ALL | public | permissive | `(has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR (has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)))` | `(has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR (has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)))` |
| `lot_components` | Authenticated users can view lot components | SELECT | authenticated | permissive | `has_any_active_role()` |  |
| `lot_movements` | Authenticated users can view lot movements | SELECT | authenticated | permissive | `has_any_active_role()` |  |
| `lot_movements` | Active roles can insert movements | INSERT | authenticated | permissive |  | `has_any_active_role()` |
| `lot_quality_inspections` | Authenticated users can view quality inspections | SELECT | authenticated | permissive | `has_any_active_role()` |  |
| `lot_quality_inspections` | Active roles can register quality inspections | INSERT | authenticated | permissive |  | `(has_any_active_role() AND ((inspector_id IS NULL) OR (inspector_id = ( SELECT auth.uid() AS uid))))` |
| `lot_quality_inspections` | Elevated roles can update quality inspections | UPDATE | authenticated | permissive | `(app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` | `(app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |
| `lot_quality_inspections` | Elevated roles can delete quality inspections | DELETE | authenticated | permissive | `(app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |  |
| `machine_downtime` | Authenticated users can view machine downtime | SELECT | authenticated | permissive | `has_any_active_role()` |  |
| `machine_downtime` | Active roles can register machine downtime | INSERT | authenticated | permissive |  | `(has_any_active_role() AND ((operator_id IS NULL) OR (operator_id = ( SELECT auth.uid() AS uid))))` |
| `machine_downtime` | Owner or elevated can update machine downtime | UPDATE | authenticated | permissive | `((operator_id = ( SELECT auth.uid() AS uid)) OR app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` | `((operator_id = ( SELECT auth.uid() AS uid)) OR app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |
| `machine_downtime` | Elevated roles can delete machine downtime | DELETE | authenticated | permissive | `(app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |  |
| `machine_event_audit` | Staff can view machine event audit | SELECT | authenticated | permissive | `(app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role))` |  |
| `machine_health_metrics` | Only coordinators can manage health metrics | ALL | public | permissive | `(app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` | `(app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |
| `machine_health_metrics` | Authenticated users can view health metrics | SELECT | authenticated | permissive | `has_any_active_role()` |  |
| `machine_predictions` | Only coordinators can manage predictions | ALL | public | permissive | `(app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` | `(app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |
| `machine_predictions` | Authenticated users can view predictions | SELECT | authenticated | permissive | `has_any_active_role()` |  |
| `machine_setting_profiles` | Active roles can view machine_setting_profiles | SELECT | authenticated | permissive | `has_any_active_role()` |  |
| `machine_setting_profiles` | Coordinators can insert machine_setting_profiles | INSERT | authenticated | permissive |  | `app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role)` |
| `machine_setting_profiles` | Coordinators can update machine_setting_profiles | UPDATE | authenticated | permissive | `app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role)` | `app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role)` |
| `machines` | Coordinators can manage machines | ALL | authenticated | permissive | `(has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` | `(has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |
| `machines` | Authenticated users can view machines | SELECT | authenticated | permissive | `has_any_active_role()` |  |
| `maintenance_alerts` | Authenticated users can view maintenance alerts | SELECT | authenticated | permissive | `has_any_active_role()` |  |
| `maintenance_alerts` | Elevated can insert maintenance alerts | INSERT | authenticated | permissive |  | `(app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |
| `maintenance_alerts` | Elevated can update maintenance alerts | UPDATE | authenticated | permissive | `(app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` | `(app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |
| `maintenance_checklist_items` | Coordinators can manage checklist items | ALL | public | permissive | `(has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` | `(has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |
| `maintenance_checklist_items` | Authenticated users can view maintenance checklist items | SELECT | authenticated | permissive | `has_any_active_role()` |  |
| `maintenance_checklists` | Coordinators can manage maintenance checklists | ALL | public | permissive | `(has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` | `(has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |
| `maintenance_checklists` | Authenticated users can view maintenance checklists | SELECT | authenticated | permissive | `has_any_active_role()` |  |
| `maintenance_item_responses` | Authenticated users can view item responses | SELECT | authenticated | permissive | `has_any_active_role()` |  |
| `maintenance_item_responses` | Executors can insert their item responses | INSERT | authenticated | permissive |  | `(EXISTS ( SELECT 1 FROM maintenance_records mr WHERE ((mr.id = maintenance_item_responses.record_id) AND (mr.performed_by = ( SELECT auth.uid() AS uid)))))` |
| `maintenance_item_responses` | Elevated roles can update item responses | UPDATE | authenticated | permissive | `(app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` | `(app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |
| `maintenance_item_responses` | Elevated roles can delete item responses | DELETE | authenticated | permissive | `(app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |  |
| `maintenance_records` | Authenticated users can view maintenance records | SELECT | authenticated | permissive | `has_any_active_role()` |  |
| `maintenance_records` | Active roles can insert maintenance records | INSERT | authenticated | permissive |  | `has_any_active_role()` |
| `maintenance_records` | Owner or elevated can update maintenance records | UPDATE | authenticated | permissive | `((performed_by = ( SELECT auth.uid() AS uid)) OR (approver_id = ( SELECT auth.uid() AS uid)) OR app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` | `((performed_by = ( SELECT auth.uid() AS uid)) OR (approver_id = ( SELECT auth.uid() AS uid)) OR app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |
| `maintenance_schedules` | Admins can manage maintenance schedules | ALL | public | permissive | `app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)` | `app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)` |
| `maintenance_schedules` | Coordinators can manage maintenance schedules | ALL | public | permissive | `(has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` | `(has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |
| `maintenance_schedules` | Managers can manage maintenance schedules | ALL | public | permissive | `app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role)` | `app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role)` |
| `maintenance_schedules` | Authenticated users can view maintenance schedules | SELECT | authenticated | permissive | `has_any_active_role()` |  |
| `maintenance_sensor_readings` | Equipe de manutencao e gestao leem leituras | SELECT | authenticated | permissive | `(has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role))` |  |
| `maintenance_sensor_readings` | Operador registra leitura propria | INSERT | authenticated | permissive |  | `(has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR (recorded_by = ( SELECT auth.uid() AS uid)))` |
| `maintenance_sensor_readings` | Quem lancou ou gestao corrige leitura | UPDATE | authenticated | permissive | `(has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR (recorded_by = ( SELECT auth.uid() AS uid)))` | `(has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR (recorded_by = ( SELECT auth.uid() AS uid)))` |
| `maintenance_sensor_readings` | Admin e gestor apagam leitura | DELETE | authenticated | permissive | `(has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR has_role(( SELECT auth.uid() AS uid), 'manager'::app_role))` |  |
| `maintenance_types` | Coordinators can manage maintenance types | ALL | public | permissive | `(has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` | `(has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |
| `maintenance_types` | Authenticated users can view maintenance types | SELECT | authenticated | permissive | `has_any_active_role()` |  |
| `materials` | Coordinators can manage materials | ALL | public | permissive | `(has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` | `(has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |
| `materials` | Authenticated users can view materials | SELECT | authenticated | permissive | `has_any_active_role()` |  |
| `new_device_alerts` | Users can view their own alerts | SELECT | public | permissive | `(( SELECT auth.uid() AS uid) = user_id)` |  |
| `new_device_alerts` | Authenticated can insert device alerts | INSERT | authenticated | permissive |  | `(( SELECT auth.uid() AS uid) = user_id)` |
| `new_device_alerts` | Authenticated can update device alerts | UPDATE | authenticated | permissive | `(( SELECT auth.uid() AS uid) = user_id)` | _= USING_ |
| `operator_achievements` | Coordinators can manage achievements | ALL | authenticated | permissive | `app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role)` | `app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role)` |
| `operator_achievements` | Authenticated users can view achievements | SELECT | authenticated | permissive | `has_any_active_role()` |  |
| `operator_goals` | Coordinators can manage operator goals | ALL | public | permissive | `(has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` | `(has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |
| `operator_goals` | Authenticated users can view operator goals | SELECT | authenticated | permissive | `has_any_active_role()` |  |
| `operator_machines` | Coordinators can manage operator machines | ALL | public | permissive | `(has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` | `(has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |
| `operator_machines` | Authenticated users can view operator machines | SELECT | authenticated | permissive | `has_any_active_role()` |  |
| `operator_rankings` | Coordinators can manage rankings | ALL | authenticated | permissive | `app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role)` | `app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role)` |
| `operator_rankings` | Authenticated users can view rankings | SELECT | authenticated | permissive | `has_any_active_role()` |  |
| `operator_skills` | Coordinators can manage operator skills | ALL | public | permissive | `(has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` | _= USING_ |
| `operator_skills` | Authenticated users can view operator skills | SELECT | authenticated | permissive | `has_any_active_role()` |  |
| `operator_status_audit` | Coordinators can view operator audit logs | SELECT | public | permissive | `(app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role))` |  |
| `operator_status_audit` | Coordinators can insert operator audit logs | INSERT | public | permissive |  | `(has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |
| `packaging_checklist_items` | checklist_items_manage | ALL | authenticated | permissive | `(app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role))` | `(app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role))` |
| `packaging_checklist_items` | checklist_items_read | SELECT | authenticated | permissive | `has_any_active_role()` |  |
| `packaging_defects` | Authorized defect management | ALL | authenticated | permissive | `(EXISTS ( SELECT 1 FROM packaging_tasks WHERE ((packaging_tasks.id = packaging_defects.packaging_task_id) AND ((packaging_tasks.assigned_to = ( SELECT auth.uid() AS uid)) OR app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role)))))` | _= USING_ |
| `packaging_defects` | Staff grava packaging_defects | ALL | authenticated | permissive | `is_staff()` | `is_staff()` |
| `packaging_defects` | Staff manage all defects | ALL | authenticated | permissive | `(app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` | `(app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |
| `packaging_defects` | Operador le os defeitos que registrou | SELECT | authenticated | permissive | `app_private.has_role(( SELECT auth.uid() AS uid), 'operator'::app_role)` |  |
| `packaging_defects` | Operators view defects of accessible tasks | SELECT | authenticated | permissive | `(has_any_active_role() AND (EXISTS ( SELECT 1 FROM packaging_tasks t WHERE ((t.id = packaging_defects.packaging_task_id) AND ((t.assigned_to IS NULL) OR (t.assigned_to = ( SELECT auth.uid() AS uid)))))))` |  |
| `packaging_defects` | Staff le packaging_defects | SELECT | authenticated | permissive | `is_staff()` |  |
| `packaging_defects` | Operador registra defeito | INSERT | authenticated | permissive |  | `app_private.has_role(( SELECT auth.uid() AS uid), 'operator'::app_role)` |
| `packaging_defects` | Operators insert defects on their tasks | INSERT | authenticated | permissive |  | `(app_private.has_role(( SELECT auth.uid() AS uid), 'operator'::app_role) AND (reported_by = ( SELECT auth.uid() AS uid)) AND (EXISTS ( SELECT 1 FROM packaging_tasks t WHERE ((t.id = packaging_defects.packaging_task_id) AND ((t.assigned_to IS NULL) OR (t.assigned_to = ( SELECT auth.uid() AS uid)))))))` |
| `packaging_settings` | Staff manage settings | ALL | authenticated | permissive | `(app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` | `(app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |
| `packaging_settings` | All active users read settings | SELECT | authenticated | permissive | `has_any_active_role()` |  |
| `packaging_sla_overrides` | packaging_sla_overrides_select_authenticated | SELECT | authenticated | permissive | `has_any_active_role()` |  |
| `packaging_sla_overrides` | packaging_sla_overrides_insert_coord | INSERT | authenticated | permissive |  | `(app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |
| `packaging_sla_overrides` | packaging_sla_overrides_update_coord | UPDATE | authenticated | permissive | `(app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` | `(app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |
| `packaging_sla_overrides` | packaging_sla_overrides_delete_coord | DELETE | authenticated | permissive | `(app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |  |
| `packaging_task_checklist` | pkg_task_checklist_write | ALL | authenticated | permissive | `(app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'operator'::app_role))` | `(app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'operator'::app_role))` |
| `packaging_task_checklist` | pkg_task_checklist_read | SELECT | authenticated | permissive | `has_any_active_role()` |  |
| `packaging_tasks` | Staff grava packaging_tasks | ALL | authenticated | permissive | `is_staff()` | `is_staff()` |
| `packaging_tasks` | Staff manage all packaging tasks | ALL | authenticated | permissive | `(app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` | `(app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |
| `packaging_tasks` | Operador le tarefas de embalagem | SELECT | authenticated | permissive | `app_private.has_role(( SELECT auth.uid() AS uid), 'operator'::app_role)` |  |
| `packaging_tasks` | Operators view unassigned or own packaging tasks | SELECT | authenticated | permissive | `(has_any_active_role() AND ((assigned_to IS NULL) OR (assigned_to = ( SELECT auth.uid() AS uid))))` |  |
| `packaging_tasks` | Staff le packaging_tasks | SELECT | authenticated | permissive | `is_staff()` |  |
| `packaging_tasks` | Operador conclui tarefas de embalagem | UPDATE | authenticated | permissive | `app_private.has_role(( SELECT auth.uid() AS uid), 'operator'::app_role)` | `app_private.has_role(( SELECT auth.uid() AS uid), 'operator'::app_role)` |
| `packaging_tasks` | Operators update their own packaging tasks | UPDATE | authenticated | permissive | `(app_private.has_role(( SELECT auth.uid() AS uid), 'operator'::app_role) AND ((assigned_to IS NULL) OR (assigned_to = ( SELECT auth.uid() AS uid))))` | `(app_private.has_role(( SELECT auth.uid() AS uid), 'operator'::app_role) AND ((assigned_to IS NULL) OR (assigned_to = ( SELECT auth.uid() AS uid))))` |
| `password_reset_requests` | Coordinators and managers can view all requests | SELECT | authenticated | permissive | `(app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |  |
| `password_reset_requests` | Coordinators and managers can update requests | UPDATE | authenticated | permissive | `(app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` | `(app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |
| `password_reset_requests` | Coordinators can update password reset requests | UPDATE | authenticated | permissive | `app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role)` | `app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role)` |
| `pre_production_checklists` | Anyone can view checklists | SELECT | authenticated | permissive | `has_any_active_role()` |  |
| `pre_production_checklists` | Active roles can insert pre-prod checklists | INSERT | authenticated | permissive |  | `has_any_active_role()` |
| `pre_production_checklists` | Active roles can update pre-prod checklists | UPDATE | authenticated | permissive | `has_any_active_role()` | `has_any_active_role()` |
| `prediction_history` | Coordinators can manage prediction history | ALL | authenticated | permissive | `app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role)` | `app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role)` |
| `prediction_history` | Authenticated users can view prediction history | SELECT | authenticated | permissive | `has_any_active_role()` |  |
| `product_categories` | Coordinators can manage product categories | ALL | public | permissive | `(has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` | `(has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |
| `product_categories` | Authenticated users can view product categories | SELECT | authenticated | permissive | `has_any_active_role()` |  |
| `production_inks` | Active roles can view production_inks | SELECT | authenticated | permissive | `has_any_active_role()` |  |
| `production_inks` | Coordinators can insert production_inks | INSERT | authenticated | permissive |  | `app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role)` |
| `production_inks` | Coordinators can update production_inks | UPDATE | authenticated | permissive | `app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role)` | `app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role)` |
| `production_losses` | Authenticated users can view production losses | SELECT | authenticated | permissive | `has_any_active_role()` |  |
| `production_losses` | Active roles can insert losses | INSERT | authenticated | permissive |  | `has_any_active_role()` |
| `production_lots` | Coordinators can manage production lots | ALL | public | permissive | `(has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR (has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)))` | `(has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR (has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)))` |
| `production_lots` | Authenticated users can view production lots | SELECT | authenticated | permissive | `has_any_active_role()` |  |
| `profiles` | Coordinators can view all profiles | SELECT | public | permissive | `(app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role))` |  |
| `profiles` | Staff can view all profiles | SELECT | authenticated | permissive | `((id = ( SELECT auth.uid() AS uid)) OR is_staff())` |  |
| `profiles` | Users can view own profile | SELECT | public | permissive | `(( SELECT auth.uid() AS uid) = id)` |  |
| `profiles` | Users view own profile or staff view all | SELECT | authenticated | permissive | `((id = ( SELECT auth.uid() AS uid)) OR app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |  |
| `profiles` | Users can insert own profile | INSERT | public | permissive |  | `(( SELECT auth.uid() AS uid) = id)` |
| `profiles` | Staff can update other profiles | UPDATE | authenticated | permissive | `((( SELECT auth.uid() AS uid) <> id) AND (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role)) AND (NOT (EXISTS ( SELECT 1 FROM user_roles ur WHERE ((ur.user_id = profiles.id) AND (ur.role = 'admin'::app_role))))))` | `((( SELECT auth.uid() AS uid) <> id) AND (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role)) AND (NOT (EXISTS ( SELECT 1 FROM user_roles ur WHERE ((ur.user_id = profiles.id) AND (ur.role = 'admin'::app_role))))))` |
| `profiles` | Users can update own profile | UPDATE | public | permissive | `(( SELECT auth.uid() AS uid) = id)` | _= USING_ |
| `profiles` | Users can update their own profile | UPDATE | public | permissive | `(( SELECT auth.uid() AS uid) = id)` | _= USING_ |
| `push_notifications` | Users can view their own notifications | SELECT | public | permissive | `(( SELECT auth.uid() AS uid) = user_id)` |  |
| `push_notifications` | Users can insert own notifications | INSERT | authenticated | permissive |  | `((user_id = ( SELECT auth.uid() AS uid)) OR app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |
| `push_notifications` | Users can update their own notifications | UPDATE | public | permissive | `(( SELECT auth.uid() AS uid) = user_id)` | `(( SELECT auth.uid() AS uid) = user_id)` |
| `push_notifications` | Users can delete their own notifications | DELETE | public | permissive | `(( SELECT auth.uid() AS uid) = user_id)` |  |
| `push_subscriptions` | Users can manage their own subscriptions | ALL | public | permissive | `(( SELECT auth.uid() AS uid) = user_id)` | `(( SELECT auth.uid() AS uid) = user_id)` |
| `qr_scan_history` | Authenticated users can view scan history | SELECT | authenticated | permissive | `has_any_active_role()` |  |
| `qr_scan_history` | Users can insert their own scans | INSERT | authenticated | permissive |  | `(( SELECT auth.uid() AS uid) = operator_id)` |
| `query_telemetry` | Coordinators and managers can view telemetry | SELECT | authenticated | permissive | `(app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role))` |  |
| `query_telemetry` | Coordinators can delete telemetry | DELETE | authenticated | permissive | `(has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |  |
| `rate_limit_logs` | Coordinators and managers can view rate limit logs | SELECT | public | permissive | `(app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role))` |  |
| `rate_limit_settings` | Coordinators can manage rate limit settings | ALL | public | permissive | `(has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` | `(has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |
| `rate_limit_settings` | Managers can view rate limit settings | SELECT | public | permissive | `(app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role))` |  |
| `report_templates` | Users can view their own templates | SELECT | public | permissive | `((( SELECT auth.uid() AS uid) = user_id) OR (is_public = true))` |  |
| `report_templates` | Users can create their own templates | INSERT | public | permissive |  | `(( SELECT auth.uid() AS uid) = user_id)` |
| `report_templates` | Users can update their own templates | UPDATE | public | permissive | `(( SELECT auth.uid() AS uid) = user_id)` | _= USING_ |
| `report_templates` | Users can delete their own templates | DELETE | public | permissive | `(( SELECT auth.uid() AS uid) = user_id)` |  |
| `reward_redemptions` | Coordenacao ve todos os resgates | SELECT | authenticated | permissive | `(has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role))` |  |
| `reward_redemptions` | Users can view their redemptions | SELECT | public | permissive | `(( SELECT auth.uid() AS uid) = user_id)` |  |
| `reward_redemptions` | Users can create redemptions | INSERT | public | permissive |  | `(( SELECT auth.uid() AS uid) = user_id)` |
| `reward_redemptions` | Coordenacao aprova resgates | UPDATE | authenticated | permissive | `(has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role))` | `(has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role))` |
| `rls_test_results` | Allow authenticated to view test results | SELECT | authenticated | permissive | `has_any_active_role()` |  |
| `role_permissions` | Coordinators can manage permissions | ALL | public | permissive | `(has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` | `(has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |
| `role_permissions` | Authenticated users can view permissions | SELECT | authenticated | permissive | `(app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR has_any_active_role())` |  |
| `security_events` | Coordinators and managers can view security events | SELECT | public | permissive | `(app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role))` |  |
| `shift_checklist_templates` | Coordinators can manage templates | ALL | public | permissive | `(has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` | `(has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |
| `shift_checklist_templates` | Authenticated users can view shift checklist templates | SELECT | authenticated | permissive | `has_any_active_role()` |  |
| `shift_handover_checklist` | Authenticated users can view checklist items | SELECT | authenticated | permissive | `has_any_active_role()` |  |
| `shift_handover_checklist` | Handover participants can insert checklist items | INSERT | authenticated | permissive |  | `((EXISTS ( SELECT 1 FROM shift_handovers h WHERE ((h.id = shift_handover_checklist.handover_id) AND ((h.outgoing_operator_id = ( SELECT auth.uid() AS uid)) OR (h.incoming_operator_id = ( SELECT auth.uid() AS uid)))))) OR app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |
| `shift_handover_checklist` | Handover participants can update checklist items | UPDATE | authenticated | permissive | `((EXISTS ( SELECT 1 FROM shift_handovers h WHERE ((h.id = shift_handover_checklist.handover_id) AND ((h.outgoing_operator_id = ( SELECT auth.uid() AS uid)) OR (h.incoming_operator_id = ( SELECT auth.uid() AS uid)))))) OR app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` | `((EXISTS ( SELECT 1 FROM shift_handovers h WHERE ((h.id = shift_handover_checklist.handover_id) AND ((h.outgoing_operator_id = ( SELECT auth.uid() AS uid)) OR (h.incoming_operator_id = ( SELECT auth.uid() AS uid)))))) OR app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |
| `shift_handover_checklist` | Elevated roles can delete checklist items | DELETE | authenticated | permissive | `(app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |  |
| `shift_handovers` | Authenticated users can view shift handovers | SELECT | authenticated | permissive | `has_any_active_role()` |  |
| `shift_handovers` | Operador ativo cria passagem | INSERT | authenticated | permissive |  | `(has_any_active_role() AND ((outgoing_operator_id = ( SELECT auth.uid() AS uid)) OR (incoming_operator_id = ( SELECT auth.uid() AS uid)) OR app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role)))` |
| `shift_handovers` | Operators can update their handovers | UPDATE | public | permissive | `((outgoing_operator_id = ( SELECT auth.uid() AS uid)) OR (incoming_operator_id = ( SELECT auth.uid() AS uid)) OR (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)))` | _= USING_ |
| `shift_occurrences` | Active roles can view shift occurrences | SELECT | authenticated | permissive | `has_any_active_role()` |  |
| `shift_occurrences` | Authenticated users can view occurrences | SELECT | authenticated | permissive | `has_any_active_role()` |  |
| `shift_occurrences` | Handover participants can insert occurrences | INSERT | authenticated | permissive |  | `((EXISTS ( SELECT 1 FROM shift_handovers h WHERE ((h.id = shift_occurrences.handover_id) AND ((h.outgoing_operator_id = ( SELECT auth.uid() AS uid)) OR (h.incoming_operator_id = ( SELECT auth.uid() AS uid)))))) OR app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |
| `shift_occurrences` | Handover participants can update occurrences | UPDATE | authenticated | permissive | `((EXISTS ( SELECT 1 FROM shift_handovers h WHERE ((h.id = shift_occurrences.handover_id) AND ((h.outgoing_operator_id = ( SELECT auth.uid() AS uid)) OR (h.incoming_operator_id = ( SELECT auth.uid() AS uid)))))) OR app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` | `((EXISTS ( SELECT 1 FROM shift_handovers h WHERE ((h.id = shift_occurrences.handover_id) AND ((h.outgoing_operator_id = ( SELECT auth.uid() AS uid)) OR (h.incoming_operator_id = ( SELECT auth.uid() AS uid)))))) OR app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |
| `shift_occurrences` | Elevated can delete occurrences | DELETE | authenticated | permissive | `(app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |  |
| `shift_pending_tasks` | Coordinators can manage shift pending tasks | ALL | authenticated | permissive | `app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role)` | `app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role)` |
| `shift_pending_tasks` | Active roles can view shift pending tasks | SELECT | authenticated | permissive | `has_any_active_role()` |  |
| `shift_pending_tasks` | Authenticated users can view pending tasks | SELECT | authenticated | permissive | `has_any_active_role()` |  |
| `shift_pending_tasks` | Handover participants can insert tasks | INSERT | authenticated | permissive |  | `((EXISTS ( SELECT 1 FROM shift_handovers h WHERE ((h.id = shift_pending_tasks.handover_id) AND ((h.outgoing_operator_id = ( SELECT auth.uid() AS uid)) OR (h.incoming_operator_id = ( SELECT auth.uid() AS uid)))))) OR app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |
| `shift_pending_tasks` | Handover participants can update tasks | UPDATE | authenticated | permissive | `((EXISTS ( SELECT 1 FROM shift_handovers h WHERE ((h.id = shift_pending_tasks.handover_id) AND ((h.outgoing_operator_id = ( SELECT auth.uid() AS uid)) OR (h.incoming_operator_id = ( SELECT auth.uid() AS uid)))))) OR (completed_by = ( SELECT auth.uid() AS uid)) OR app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` | `((EXISTS ( SELECT 1 FROM shift_handovers h WHERE ((h.id = shift_pending_tasks.handover_id) AND ((h.outgoing_operator_id = ( SELECT auth.uid() AS uid)) OR (h.incoming_operator_id = ( SELECT auth.uid() AS uid)))))) OR (completed_by = ( SELECT auth.uid() AS uid)) OR app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |
| `shift_pending_tasks` | Elevated can delete tasks | DELETE | authenticated | permissive | `(app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |  |
| `shipments` | Coordinators and above can manage shipments | ALL | authenticated | permissive | `(app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role))` | `(app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role))` |
| `shipments` | Active roles can view shipments | SELECT | authenticated | permissive | `has_any_active_role()` |  |
| `shipping_providers` | Managers and admins can manage shipping providers | ALL | authenticated | permissive | `(app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role))` | `(app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role))` |
| `shipping_providers` | Active roles can view shipping providers | SELECT | authenticated | permissive | `has_any_active_role()` |  |
| `spc_alerts` | Coordinators can manage SPC alerts | ALL | authenticated | permissive | `app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role)` | `app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role)` |
| `spc_alerts` | Authenticated users can view spc alerts | SELECT | authenticated | permissive | `has_any_active_role()` |  |
| `spc_capability_history` | Only coordinators can manage capability history | ALL | public | permissive | `(app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` | `(app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |
| `spc_capability_history` | Authenticated users can view capability history | SELECT | authenticated | permissive | `has_any_active_role()` |  |
| `spc_control_parameters` | Coordinators can manage SPC parameters | ALL | public | permissive | `(has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR (has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)))` | `(has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR (has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)))` |
| `spc_control_parameters` | Authenticated users can view control parameters | SELECT | authenticated | permissive | `has_any_active_role()` |  |
| `spc_measurements` | Authenticated users can view SPC measurements | SELECT | authenticated | permissive | `has_any_active_role()` |  |
| `spc_measurements` | Active roles can insert measurements | INSERT | authenticated | permissive |  | `has_any_active_role()` |
| `spc_measurements` | Operators insert own spc measurements | INSERT | authenticated | permissive |  | `((operator_id = ( SELECT auth.uid() AS uid)) OR app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |
| `storage.objects` | Active roles can view production photos | SELECT | authenticated | permissive | `((bucket_id = 'production-photos'::text) AND has_any_active_role())` |  |
| `storage.objects` | Gestores leem backups | SELECT | authenticated | permissive | `((bucket_id = 'backups'::text) AND (app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)))` |  |
| `storage.objects` | Owner or staff view execution evidence | SELECT | authenticated | permissive | `((bucket_id = 'execution-evidence'::text) AND has_any_active_role() AND ((owner = ( SELECT auth.uid() AS uid)) OR ((storage.foldername(name))[1] = (( SELECT auth.uid() AS uid))::text) OR app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)))` |  |
| `storage.objects` | Owner or staff view tpm evidences | SELECT | authenticated | permissive | `((bucket_id = 'tpm-evidences'::text) AND has_any_active_role() AND ((owner = ( SELECT auth.uid() AS uid)) OR ((storage.foldername(name))[1] = (( SELECT auth.uid() AS uid))::text) OR app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)))` |  |
| `storage.objects` | Staff or approved-only view technical documents | SELECT | authenticated | permissive | `((bucket_id = 'technical-documents'::text) AND has_any_active_role() AND ((owner = ( SELECT auth.uid() AS uid)) OR app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)))` |  |
| `storage.objects` | Active roles can upload own execution evidence | INSERT | authenticated | permissive |  | `((bucket_id = 'execution-evidence'::text) AND has_any_active_role() AND ((storage.foldername(name))[1] = (( SELECT auth.uid() AS uid))::text))` |
| `storage.objects` | Active roles can upload own production photos | INSERT | authenticated | permissive |  | `((bucket_id = 'production-photos'::text) AND has_any_active_role() AND ((storage.foldername(name))[1] = (( SELECT auth.uid() AS uid))::text))` |
| `storage.objects` | Active roles can upload own technical documents | INSERT | authenticated | permissive |  | `((bucket_id = 'technical-documents'::text) AND has_any_active_role() AND ((storage.foldername(name))[1] = (( SELECT auth.uid() AS uid))::text))` |
| `storage.objects` | Active roles can upload own tpm evidences | INSERT | authenticated | permissive |  | `((bucket_id = 'tpm-evidences'::text) AND has_any_active_role() AND ((storage.foldername(name))[1] = (( SELECT auth.uid() AS uid))::text))` |
| `storage.objects` | Coordinators can update technical documents | UPDATE | authenticated | permissive | `((bucket_id = 'technical-documents'::text) AND (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)))` | _= USING_ |
| `storage.objects` | Owners and staff can update execution-evidence | UPDATE | authenticated | permissive | `((bucket_id = 'execution-evidence'::text) AND ((( SELECT auth.uid() AS uid) = owner) OR app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role)))` | `((bucket_id = 'execution-evidence'::text) AND ((( SELECT auth.uid() AS uid) = owner) OR app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role)))` |
| `storage.objects` | Owners and staff can update production-photos | UPDATE | authenticated | permissive | `((bucket_id = 'production-photos'::text) AND ((owner = ( SELECT auth.uid() AS uid)) OR app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role)))` | _= USING_ |
| `storage.objects` | Owners and staff can update technical-documents | UPDATE | authenticated | permissive | `((bucket_id = 'technical-documents'::text) AND ((owner = ( SELECT auth.uid() AS uid)) OR app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role)))` | _= USING_ |
| `storage.objects` | Owners and staff can update tpm-evidences | UPDATE | authenticated | permissive | `((bucket_id = 'tpm-evidences'::text) AND ((( SELECT auth.uid() AS uid) = owner) OR app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role)))` | `((bucket_id = 'tpm-evidences'::text) AND ((( SELECT auth.uid() AS uid) = owner) OR app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role)))` |
| `storage.objects` | Owners and staff can update tpm_signatures | UPDATE | authenticated | permissive | `((bucket_id = 'tpm-signatures'::text) AND ((( SELECT auth.uid() AS uid) = owner) OR app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role)))` | `((bucket_id = 'tpm-signatures'::text) AND ((( SELECT auth.uid() AS uid) = owner) OR app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role)))` |
| `storage.objects` | Elevated roles can delete technical documents | DELETE | authenticated | permissive | `((bucket_id = 'technical-documents'::text) AND (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role)))` |  |
| `storage.objects` | Owners and staff can delete execution-evidence | DELETE | authenticated | permissive | `((bucket_id = 'execution-evidence'::text) AND ((( SELECT auth.uid() AS uid) = owner) OR app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role)))` |  |
| `storage.objects` | Owners and staff can delete production-photos | DELETE | authenticated | permissive | `((bucket_id = 'production-photos'::text) AND ((owner = ( SELECT auth.uid() AS uid)) OR app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role)))` |  |
| `storage.objects` | Owners and staff can delete technical-documents | DELETE | authenticated | permissive | `((bucket_id = 'technical-documents'::text) AND ((owner = ( SELECT auth.uid() AS uid)) OR app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role)))` |  |
| `storage.objects` | Owners and staff can delete tpm-evidences | DELETE | authenticated | permissive | `((bucket_id = 'tpm-evidences'::text) AND ((( SELECT auth.uid() AS uid) = owner) OR app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role)))` |  |
| `storage.objects` | Owners and staff can delete tpm_signatures | DELETE | authenticated | permissive | `((bucket_id = 'tpm-signatures'::text) AND ((( SELECT auth.uid() AS uid) = owner) OR app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role)))` |  |
| `sync_agendamentos` | Staff grava sync_agendamentos | ALL | authenticated | permissive | `is_staff()` | `is_staff()` |
| `sync_agendamentos` | Perfis ativos leem agenda de sync | SELECT | authenticated | permissive | `has_any_active_role()` |  |
| `sync_agendamentos` | Staff le sync_agendamentos | SELECT | authenticated | permissive | `is_staff()` |  |
| `sync_agendamentos` | Gestao apaga agenda de sync | DELETE | authenticated | permissive | `has_any_active_role()` |  |
| `system_metrics` | Staff grava system_metrics | ALL | authenticated | permissive | `is_staff()` | `is_staff()` |
| `system_metrics` | Managers and admins can read system metrics | SELECT | public | permissive | `(app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |  |
| `system_metrics` | Staff le system_metrics | SELECT | authenticated | permissive | `is_staff()` |  |
| `technical_conversations` | Users can view their own conversations | SELECT | public | permissive | `(( SELECT auth.uid() AS uid) = user_id)` |  |
| `technical_conversations` | Users can create their own conversations | INSERT | public | permissive |  | `(( SELECT auth.uid() AS uid) = user_id)` |
| `technical_conversations` | Users can update their own conversations | UPDATE | public | permissive | `(( SELECT auth.uid() AS uid) = user_id)` | _= USING_ |
| `technical_conversations` | Users can delete their own conversations | DELETE | public | permissive | `(( SELECT auth.uid() AS uid) = user_id)` |  |
| `technical_documents` | Coordinators can manage documents | ALL | public | permissive | `(has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR (has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)))` | `(has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR (has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)))` |
| `technical_documents` | Active roles can view approved documents | SELECT | authenticated | permissive | `(has_any_active_role() AND ((status = 'approved'::text) OR app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role)))` |  |
| `technical_message_feedback` | Usuario ve o proprio feedback | SELECT | authenticated | permissive | `(user_id = auth.uid())` |  |
| `technical_message_feedback` | Usuario grava o proprio feedback | INSERT | authenticated | permissive |  | `(user_id = auth.uid())` |
| `technical_message_feedback` | Usuario atualiza o proprio feedback | UPDATE | authenticated | permissive | `(user_id = auth.uid())` | `(user_id = auth.uid())` |
| `technical_message_feedback` | Usuario remove o proprio feedback | DELETE | authenticated | permissive | `(user_id = auth.uid())` |  |
| `technical_messages` | Users can view messages from their conversations | SELECT | public | permissive | `(EXISTS ( SELECT 1 FROM technical_conversations WHERE ((technical_conversations.id = technical_messages.conversation_id) AND (technical_conversations.user_id = ( SELECT auth.uid() AS uid)))))` |  |
| `technical_messages` | Users can insert messages to their conversations | INSERT | public | permissive |  | `(EXISTS ( SELECT 1 FROM technical_conversations WHERE ((technical_conversations.id = technical_messages.conversation_id) AND (technical_conversations.user_id = ( SELECT auth.uid() AS uid)))))` |
| `technical_sheet_audit` | Technical sheet audit visible to active roles | SELECT | authenticated | permissive | `has_any_active_role()` |  |
| `technical_sheet_audit_logs` | Staff grava technical_sheet_audit_logs | ALL | authenticated | permissive | `is_staff()` | `is_staff()` |
| `technical_sheet_audit_logs` | Elevated or published sheets audit visibility | SELECT | authenticated | permissive | `(app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR (EXISTS ( SELECT 1 FROM technical_sheets ts WHERE ((ts.id = technical_sheet_audit_logs.technical_sheet_id) AND (ts.status = 'published'::sheet_status)))))` |  |
| `technical_sheet_audit_logs` | Staff le technical_sheet_audit_logs | SELECT | authenticated | permissive | `is_staff()` |  |
| `technical_sheet_checklist_progress` | Gravar o proprio progresso do checklist | ALL | authenticated | permissive | `(user_id = auth.uid())` | `(user_id = auth.uid())` |
| `technical_sheet_checklist_progress` | Ver progresso do checklist | SELECT | authenticated | permissive | `((user_id = auth.uid()) OR has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'manager'::app_role) OR has_role(auth.uid(), 'coordinator'::app_role))` |  |
| `technical_sheet_favorites` | Users can manage their own favorites | ALL | public | permissive | `(( SELECT auth.uid() AS uid) = user_id)` | _= USING_ |
| `technical_sheet_materials` | Coordinators can manage sheet materials | ALL | public | permissive | `(has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` | `(has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |
| `technical_sheet_materials` | Authenticated users can view technical sheet materials | SELECT | authenticated | permissive | `has_any_active_role()` |  |
| `technical_sheet_steps` | Coordinators can manage sheet steps | ALL | public | permissive | `(has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` | `(has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |
| `technical_sheet_steps` | Authenticated users can view technical sheet steps | SELECT | authenticated | permissive | `has_any_active_role()` |  |
| `technical_sheet_tips` | Coordinators can manage sheet tips | ALL | public | permissive | `(has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` | `(has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |
| `technical_sheet_tips` | Authenticated users can view technical sheet tips | SELECT | authenticated | permissive | `has_any_active_role()` |  |
| `technical_sheet_versions` | Role-based technical sheet versions visibility | SELECT | authenticated | permissive | `(app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR (app_private.has_role(( SELECT auth.uid() AS uid), 'operator'::app_role) AND (EXISTS ( SELECT 1 FROM technical_sheets ts WHERE ((ts.id = technical_sheet_versions.sheet_id) AND (ts.status = 'published'::sheet_status))))))` |  |
| `technical_sheet_versions` | Versions can be inserted by coordinators | INSERT | public | permissive |  | `(has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |
| `technical_sheets` | Coordinators can manage technical sheets | ALL | public | permissive | `(has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` | `(has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |
| `technical_sheets` | Authenticated users can view technical sheets | SELECT | authenticated | permissive | `has_any_active_role()` |  |
| `technical_sheets` | Role-based technical sheets visibility | SELECT | authenticated | permissive | `((app_private.has_role(( SELECT auth.uid() AS uid), 'operator'::app_role) AND (status = 'published'::sheet_status)) OR app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |  |
| `techniques` | Coordinators can manage techniques | ALL | authenticated | permissive | `(has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` | `(has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |
| `techniques` | Authenticated users can view techniques | SELECT | authenticated | permissive | `has_any_active_role()` |  |
| `telemetry_traces` | Apenas administradores veem traces | SELECT | authenticated | permissive | `(app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role))` |  |
| `telemetry_traces` | Operador ativo grava trace | INSERT | authenticated | permissive |  | `has_any_active_role()` |
| `tpm_execution_alerts` | Authenticated users can view tpm execution alerts | SELECT | authenticated | permissive | `has_any_active_role()` |  |
| `tpm_execution_alerts` | Executors can insert their execution alerts | INSERT | authenticated | permissive |  | `(EXISTS ( SELECT 1 FROM maintenance_records mr WHERE ((mr.id = tpm_execution_alerts.execution_id) AND (mr.performed_by = ( SELECT auth.uid() AS uid)))))` |
| `tpm_execution_alerts` | Elevated roles can update execution alerts | UPDATE | authenticated | permissive | `(app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` | `(app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |
| `tpm_execution_alerts` | Elevated roles can delete execution alerts | DELETE | authenticated | permissive | `(app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |  |
| `tpm_execution_audit_logs` | Active roles can view tpm execution audit logs | SELECT | authenticated | permissive | `has_any_active_role()` |  |
| `tpm_execution_parts` | Active roles can view tpm parts | SELECT | authenticated | permissive | `has_any_active_role()` |  |
| `tpm_execution_parts` | Executors can insert their execution parts | INSERT | authenticated | permissive |  | `(EXISTS ( SELECT 1 FROM maintenance_records mr WHERE ((mr.id = tpm_execution_parts.execution_id) AND (mr.performed_by = ( SELECT auth.uid() AS uid)))))` |
| `tpm_execution_parts` | Elevated roles can update execution parts | UPDATE | authenticated | permissive | `(app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` | `(app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |
| `tpm_execution_parts` | Elevated roles can delete execution parts | DELETE | authenticated | permissive | `(app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |  |
| `tpm_execution_supplies` | Authenticated users can view tpm execution supplies | SELECT | authenticated | permissive | `has_any_active_role()` |  |
| `tpm_execution_supplies` | Executors can insert their execution supplies | INSERT | authenticated | permissive |  | `(EXISTS ( SELECT 1 FROM maintenance_records mr WHERE ((mr.id = tpm_execution_supplies.execution_id) AND (mr.performed_by = ( SELECT auth.uid() AS uid)))))` |
| `tpm_execution_supplies` | Elevated roles can update execution supplies | UPDATE | authenticated | permissive | `(app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` | `(app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |
| `tpm_execution_supplies` | Elevated roles can delete execution supplies | DELETE | authenticated | permissive | `(app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |  |
| `tpm_executions` | Active roles can view tpm executions | SELECT | authenticated | permissive | `has_any_active_role()` |  |
| `tpm_executions` | Technicians can insert own tpm executions | INSERT | authenticated | permissive |  | `((technician_id = ( SELECT auth.uid() AS uid)) OR app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |
| `tpm_executions` | Technician or elevated can update tpm executions | UPDATE | authenticated | permissive | `((technician_id = ( SELECT auth.uid() AS uid)) OR app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` | `((technician_id = ( SELECT auth.uid() AS uid)) OR app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |
| `tpm_executions` | Elevated can delete tpm executions | DELETE | authenticated | permissive | `(app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |  |
| `tpm_notification_logs` | Logs viewable by authenticated users | SELECT | authenticated | permissive | `has_any_active_role()` |  |
| `tpm_notification_queue` | Active roles can select tpm_notification_queue | SELECT | authenticated | permissive | `has_any_active_role()` |  |
| `tpm_notification_queue` | Active roles can insert tpm_notification_queue | INSERT | authenticated | permissive |  | `has_any_active_role()` |
| `tpm_notification_queue` | Elevated roles can retry tpm notifications | UPDATE | authenticated | permissive | `(app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` | `(app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |
| `tpm_notification_queue` | Elevated can delete tpm_notification_queue | DELETE | authenticated | permissive | `(app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |  |
| `tpm_notification_templates` | Templates editable by admins | ALL | public | permissive | `(app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role))` | _= USING_ |
| `tpm_notification_templates` | Templates viewable by authenticated users | SELECT | authenticated | permissive | `has_any_active_role()` |  |
| `tpm_notification_templates_published` | tpm_notification_templates_published_write | ALL | authenticated | permissive | `(has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` | `(has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |
| `tpm_notification_templates_published` | Published templates viewable by everyone | SELECT | authenticated | permissive | `has_any_active_role()` |  |
| `tpm_parameter_alerts` | Coordinators and admins can manage alerts | ALL | authenticated | permissive | `(app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role))` | `(app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role))` |
| `tpm_parameter_alerts` | Authenticated users can view parameter alerts | SELECT | authenticated | permissive | `has_any_active_role()` |  |
| `tpm_parameter_alerts` | Managers can create parameter alerts | INSERT | authenticated | permissive |  | `app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role)` |
| `tpm_severity_configs` | Severity configs viewable by authenticated users | SELECT | authenticated | permissive | `has_any_active_role()` |  |
| `tpm_severity_configs` | Elevated roles can insert severity configs | INSERT | authenticated | permissive |  | `(app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |
| `tpm_severity_configs` | Elevated roles can update severity configs | UPDATE | authenticated | permissive | `(app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` | `(app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |
| `tpm_severity_configs` | Elevated roles can delete severity configs | DELETE | authenticated | permissive | `(app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |  |
| `user_devices` | Users can view their own devices | SELECT | public | permissive | `(( SELECT auth.uid() AS uid) = user_id)` |  |
| `user_devices` | Authenticated can insert own devices | INSERT | authenticated | permissive |  | `(( SELECT auth.uid() AS uid) = user_id)` |
| `user_devices` | Authenticated can update own devices | UPDATE | authenticated | permissive | `(( SELECT auth.uid() AS uid) = user_id)` | _= USING_ |
| `user_devices` | Users can delete their own devices | DELETE | public | permissive | `(( SELECT auth.uid() AS uid) = user_id)` |  |
| `user_favorites` | Users can view own favorites | SELECT | public | permissive | `(( SELECT auth.uid() AS uid) = user_id)` |  |
| `user_favorites` | Users can insert own favorites | INSERT | public | permissive |  | `(( SELECT auth.uid() AS uid) = user_id)` |
| `user_favorites` | Users can update own favorites | UPDATE | public | permissive | `(( SELECT auth.uid() AS uid) = user_id)` | _= USING_ |
| `user_mfa_settings` | Coordinators can view all MFA settings | SELECT | public | permissive | `(app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role))` |  |
| `user_mfa_settings` | Users can view own MFA settings | SELECT | public | permissive | `(( SELECT auth.uid() AS uid) = user_id)` |  |
| `user_mfa_settings` | Users can insert own MFA settings | INSERT | public | permissive |  | `(( SELECT auth.uid() AS uid) = user_id)` |
| `user_mfa_settings` | Users can update own MFA settings | UPDATE | public | permissive | `(( SELECT auth.uid() AS uid) = user_id)` | _= USING_ |
| `user_notification_settings` | Users can view their own settings | SELECT | public | permissive | `(( SELECT auth.uid() AS uid) = user_id)` |  |
| `user_notification_settings` | Users can insert their own settings | INSERT | public | permissive |  | `(( SELECT auth.uid() AS uid) = user_id)` |
| `user_notification_settings` | Users can update their own settings | UPDATE | public | permissive | `(( SELECT auth.uid() AS uid) = user_id)` | _= USING_ |
| `user_roles` | Admins can manage all user roles | ALL | authenticated | permissive | `app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)` | `app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)` |
| `user_roles` | Coordinators can manage operator roles | ALL | authenticated | permissive | `((has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) AND (role = 'operator'::app_role)) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` | `((has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) AND (role = 'operator'::app_role)) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |
| `user_roles` | Managers can manage non-privileged roles | ALL | authenticated | permissive | `(app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) AND (role <> ALL (ARRAY['admin'::app_role, 'manager'::app_role])))` | `(app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) AND (role <> ALL (ARRAY['admin'::app_role, 'manager'::app_role])))` |
| `user_roles` | Coordinators can view all roles | SELECT | public | permissive | `app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role)` |  |
| `user_roles` | Managers can view all roles | SELECT | public | permissive | `(app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role))` |  |
| `user_roles` | Staff can view all user_roles | SELECT | authenticated | permissive | `((user_id = ( SELECT auth.uid() AS uid)) OR is_staff())` |  |
| `user_roles` | Users can view their own roles | SELECT | authenticated | permissive | `(( SELECT auth.uid() AS uid) = user_id)` |  |
| `user_roles` | AAL2 required for user_roles inserts | INSERT | authenticated | **RESTRICTIVE (E obrigatório)** |  | `(COALESCE((( SELECT auth.jwt() AS jwt) ->> 'aal'::text), 'aal1'::text) = 'aal2'::text)` |
| `user_roles` | Staff can update non-privileged roles | UPDATE | authenticated | permissive | `(app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR ((app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role)) AND (role <> ALL (ARRAY['admin'::app_role, 'manager'::app_role]))))` | `(app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR ((app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role)) AND (role <> ALL (ARRAY['admin'::app_role, 'manager'::app_role]))))` |
| `user_roles` | AAL2 required for user_roles updates | UPDATE | authenticated | **RESTRICTIVE (E obrigatório)** | `(COALESCE((( SELECT auth.jwt() AS jwt) ->> 'aal'::text), 'aal1'::text) = 'aal2'::text)` | `(COALESCE((( SELECT auth.jwt() AS jwt) ->> 'aal'::text), 'aal1'::text) = 'aal2'::text)` |
| `user_roles` | AAL2 required for user_roles deletes | DELETE | authenticated | **RESTRICTIVE (E obrigatório)** | `(COALESCE((( SELECT auth.jwt() AS jwt) ->> 'aal'::text), 'aal1'::text) = 'aal2'::text)` |  |
| `webhook_deliveries` | Staff grava webhook_deliveries | ALL | authenticated | permissive | `is_staff()` | `is_staff()` |
| `webhook_deliveries` | Perfis ativos leem entregas | SELECT | authenticated | permissive | `has_any_active_role()` |  |
| `webhook_deliveries` | Staff le webhook_deliveries | SELECT | authenticated | permissive | `is_staff()` |  |
| `webhook_endpoints` | Staff grava webhook_endpoints | ALL | authenticated | permissive | `is_staff()` | `is_staff()` |
| `webhook_endpoints` | Perfis ativos leem webhooks | SELECT | authenticated | permissive | `has_any_active_role()` |  |
| `webhook_endpoints` | Staff le webhook_endpoints | SELECT | authenticated | permissive | `is_staff()` |  |
| `webhook_endpoints` | Gestao cadastra webhooks | INSERT | authenticated | permissive |  | `(has_any_active_role() AND (criado_por = ( SELECT auth.uid() AS uid)))` |
| `webhook_endpoints` | Gestao atualiza webhooks | UPDATE | authenticated | permissive | `has_any_active_role()` | `has_any_active_role()` |
| `webhook_endpoints` | Gestao remove webhooks | DELETE | authenticated | permissive | `has_any_active_role()` |  |
| `webhook_logs` | Managers can view webhook logs | SELECT | authenticated | permissive | `app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role)` |  |

## C. Restrições de dados (obrigatório / único / default / CHECK / FK / calculada — banco real, snapshot de 2026-12-24T13:45:21Z)

| Tabela | Coluna | Regra |
|---|---|---|
| `abc_activities` | `id` | PK; default gen_random_uuid() |
| `abc_activities` | `name` | obrigatório |
| `abc_activities` | `cost_driver` | obrigatório |
| `abc_activities` | `technique_id` | FK → techniques.id |
| `abc_activities` | `is_active` | default true |
| `abc_activities` | `created_at` | default now() |
| `abc_activities` | `updated_at` | default now() |
| `abc_activity_rates` | `id` | PK; default gen_random_uuid() |
| `abc_activity_rates` | `activity_id` | obrigatório; FK → abc_activities.id on delete cascade |
| `abc_activity_rates` | `cost_pool_id` | obrigatório; FK → abc_cost_pools.id on delete cascade |
| `abc_activity_rates` | `rate_per_unit` | default 0 |
| `abc_activity_rates` | `period_start` | obrigatório |
| `abc_activity_rates` | `period_end` | obrigatório |
| `abc_activity_rates` | `created_at` | default now() |
| `abc_activity_rates` | `updated_at` | default now() |
| `abc_activity_rates` | `(tabela)` | constraint abc_activity_rates_activity_id_cost_pool_id_period_start_key UNIQUE (activity_id, cost_pool_id, period_start) |
| `abc_cost_pools` | `id` | PK; default gen_random_uuid() |
| `abc_cost_pools` | `name` | obrigatório |
| `abc_cost_pools` | `pool_type` | obrigatório |
| `abc_cost_pools` | `monthly_budget` | default 0 |
| `abc_cost_pools` | `is_active` | default true |
| `abc_cost_pools` | `created_at` | default now() |
| `abc_cost_pools` | `updated_at` | default now() |
| `abc_job_costs` | `id` | PK; default gen_random_uuid() |
| `abc_job_costs` | `job_id` | obrigatório; FK → jobs.id on delete cascade |
| `abc_job_costs` | `activity_id` | obrigatório; FK → abc_activities.id |
| `abc_job_costs` | `cost_pool_id` | obrigatório; FK → abc_cost_pools.id |
| `abc_job_costs` | `driver_quantity` | default 0 |
| `abc_job_costs` | `unit_rate` | default 0 |
| `abc_job_costs` | `total_cost` | default 0 |
| `abc_job_costs` | `calculated_at` | default now() |
| `abc_job_costs` | `created_at` | default now() |
| `app_private.runtime_config` | `key` | PK |
| `app_private.runtime_config` | `value` | obrigatório |
| `archived_jobs` | `id` | PK; default gen_random_uuid() |
| `archived_jobs` | `order_number` | obrigatório; único |
| `archived_jobs` | `client` | obrigatório |
| `archived_jobs` | `product` | obrigatório |
| `archived_jobs` | `quantity` | obrigatório |
| `archived_jobs` | `technique_id` | obrigatório |
| `archived_jobs` | `estimated_duration` | default 60 |
| `archived_jobs` | `status` | default 'queue'::text |
| `archived_jobs` | `lost_pieces` | default 0 |
| `archived_jobs` | `priority` | default 'medium'::text |
| `archived_jobs` | `created_at` | default now() |
| `archived_jobs` | `updated_at` | default now() |
| `archived_jobs` | `production_photos` | default '{}'::text[] |
| `archived_jobs` | `produced_quantity` | default 0 |
| `archived_jobs` | `sort_order` | default 0 |
| `archived_jobs` | `archived_at` | default now() |
| `archived_jobs` | `children` | default '{}'::jsonb |
| `archived_jobs` | `(tabela)` | constraint check_job_times CHECK (end_time >= start_time) |
| `archived_jobs` | `(tabela)` | constraint jobs_priority_check CHECK (priority = ANY (ARRAY['low'::text, 'medium'::text, 'high'::text, 'urgent'::text])) |
| `archived_jobs` | `(tabela)` | constraint jobs_quantity_positive CHECK (quantity >= 0) |
| `archived_jobs` | `(tabela)` | constraint jobs_status_check CHECK (status = ANY (ARRAY['queue'::text, 'ready'::text, 'scheduled'::text, 'production'::text, 'finished'::text, 'paused'::text, 'cancelled'::text, 'delayed'::text, 'rework'::text, 'buffer'::text, 'packaging'::text])) |
| `archived_jobs` | `(tabela)` | constraint lost_pieces_non_negative CHECK (lost_pieces >= 0) |
| `archived_jobs` | `(tabela)` | constraint produced_quantity_non_negative CHECK (produced_quantity >= 0) |
| `archived_jobs` | `(tabela)` | constraint quantity_non_negative CHECK (quantity >= 0) |
| `audit_log` | `id` | PK; default gen_random_uuid() |
| `audit_log` | `entity_type` | obrigatório |
| `audit_log` | `entity_id` | obrigatório |
| `audit_log` | `action` | obrigatório |
| `audit_log` | `metadata` | default '{}'::jsonb |
| `audit_log` | `created_at` | default now() |
| `audit_log` | `(tabela)` | constraint audit_log_action_check CHECK (action = ANY (ARRAY['INSERT'::text, 'UPDATE'::text, 'DELETE'::text, 'CREATE'::text])) |
| `autonomous_checklist_templates` | `id` | PK; default gen_random_uuid() |
| `autonomous_checklist_templates` | `machine_id` | obrigatório; FK → machines.id on delete cascade |
| `autonomous_checklist_templates` | `name` | obrigatório |
| `autonomous_checklist_templates` | `items` | default '[]'::jsonb |
| `autonomous_checklist_templates` | `is_active` | default true |
| `autonomous_checklist_templates` | `created_by` | FK → users.id on delete set null |
| `autonomous_checklist_templates` | `created_at` | default now() |
| `autonomous_checklist_templates` | `updated_at` | default now() |
| `autonomous_maintenance_checks` | `id` | PK; default gen_random_uuid() |
| `autonomous_maintenance_checks` | `template_id` | FK → autonomous_checklist_templates.id on delete set null |
| `autonomous_maintenance_checks` | `machine_id` | obrigatório; FK → machines.id on delete cascade |
| `autonomous_maintenance_checks` | `operator_id` | obrigatório; FK → users.id on delete cascade |
| `autonomous_maintenance_checks` | `responses` | default '[]'::jsonb |
| `autonomous_maintenance_checks` | `status` | default 'concluido'::text |
| `autonomous_maintenance_checks` | `abnormality_found` | default false |
| `autonomous_maintenance_checks` | `photo_urls` | default '{}'::text[] |
| `autonomous_maintenance_checks` | `completed_at` | default now() |
| `autonomous_maintenance_checks` | `created_at` | default now() |
| `autonomous_maintenance_checks` | `updated_at` | default now() |
| `autonomous_maintenance_checks` | `(tabela)` | constraint autonomous_maintenance_checks_status_check CHECK (status = ANY (ARRAY['concluido'::text, 'abnormalidade'::text])) |
| `backup_logs` | `id` | PK; default gen_random_uuid() |
| `backup_logs` | `backup_id` | obrigatório |
| `backup_logs` | `tables_backed_up` | default '{}'::jsonb |
| `backup_logs` | `created_at` | default now() |
| `bitrix24_field_mappings` | `id` | PK; default gen_random_uuid() |
| `bitrix24_field_mappings` | `mapping_type` | obrigatório |
| `bitrix24_field_mappings` | `source_key` | obrigatório |
| `bitrix24_field_mappings` | `target_key` | obrigatório |
| `bitrix24_field_mappings` | `priority` | default 0 |
| `bitrix24_field_mappings` | `is_active` | default true |
| `bitrix24_field_mappings` | `created_at` | default now() |
| `bitrix24_field_mappings` | `updated_at` | default now() |
| `bitrix24_field_mappings` | `(tabela)` | constraint bitrix24_field_mappings_mapping_type_source_key_target_key_key UNIQUE (mapping_type, source_key, target_key) |
| `bitrix24_oauth_states` | `state` | PK |
| `bitrix24_oauth_states` | `created_at` | default now() |
| `bitrix24_oauth_tokens` | `id` | PK; default gen_random_uuid() |
| `bitrix24_oauth_tokens` | `access_token` | obrigatório |
| `bitrix24_oauth_tokens` | `refresh_token` | obrigatório |
| `bitrix24_oauth_tokens` | `expires_at` | obrigatório |
| `bitrix24_oauth_tokens` | `created_at` | default now() |
| `bitrix24_oauth_tokens` | `updated_at` | default now() |
| `bitrix24_sync_history` | `id` | PK; default gen_random_uuid() |
| `bitrix24_sync_history` | `sync_type` | obrigatório |
| `bitrix24_sync_history` | `status` | obrigatório |
| `bitrix24_sync_history` | `jobs_synced` | default 0 |
| `bitrix24_sync_history` | `jobs_failed` | default 0 |
| `bitrix24_sync_history` | `details` | default '{}'::jsonb |
| `bitrix24_sync_history` | `started_at` | default now() |
| `bitrix24_sync_history` | `triggered_by` | default 'manual'::text |
| `bitrix24_sync_history` | `(tabela)` | constraint bitrix24_sync_history_status_check CHECK (status = ANY (ARRAY['success'::text, 'partial'::text, 'error'::text])) |
| `bitrix24_sync_history` | `(tabela)` | constraint bitrix24_sync_history_sync_type_check CHECK (sync_type = ANY (ARRAY['pull'::text, 'push'::text, 'webhook'::text])) |
| `blocked_ips` | `id` | PK; default gen_random_uuid() |
| `blocked_ips` | `ip_address` | obrigatório |
| `blocked_ips` | `reason` | obrigatório |
| `blocked_ips` | `blocked_at` | default now() |
| `blocked_ips` | `is_permanent` | default false |
| `blocked_ips` | `blocked_by` | FK → users.id on delete set null |
| `blocked_ips` | `unblocked_by` | FK → users.id on delete set null |
| `blocked_ips` | `created_at` | default now() |
| `business_config` | `key` | PK |
| `business_config` | `value` | obrigatório |
| `business_config` | `updated_at` | default now() |
| `business_config` | `updated_by` | FK → users.id |
| `cadastros_espelho` | `id` | PK |
| `cadastros_espelho` | `origem` | obrigatório |
| `cadastros_espelho` | `id_origem` | obrigatório |
| `cadastros_espelho` | `papeis` | default '{}'::text[] |
| `cadastros_espelho` | `detalhe` | default '{}'::jsonb |
| `cadastros_espelho` | `sincronizado_em` | default now() |
| `cadastros_espelho` | `(tabela)` | constraint cadastros_espelho_id_origem_uk UNIQUE (origem, id_origem) |
| `cadastros_espelho` | `(tabela)` | constraint cadastros_espelho_origem_check CHECK (origem = ANY (ARRAY['singu_empresas'::text, 'singu_contatos'::text, 'promo_produtos'::text, 'dp_colaboradores'::text])) |
| `cadastros_espelho_fontes` | `origem` | PK |
| `cadastros_espelho_fontes` | `descricao` | obrigatório |
| `cadastros_espelho_fontes` | `registros` | default '[]'::jsonb |
| `cadastros_espelho_fontes` | `total` | default 0 |
| `cadastros_espelho_fontes` | `entregue_em` | default now() |
| `cadastros_espelho_fontes` | `(tabela)` | constraint cadastros_espelho_fontes_origem_check CHECK (origem = ANY (ARRAY['singu_empresas'::text, 'singu_contatos'::text, 'promo_produtos'::text, 'dp_colaboradores'::text])) |
| `chat_messages` | `id` | PK; default gen_random_uuid() |
| `chat_messages` | `sender_id` | obrigatório |
| `chat_messages` | `sender_name` | obrigatório |
| `chat_messages` | `message` | obrigatório |
| `chat_messages` | `channel` | default 'general'::text |
| `chat_messages` | `is_read` | default false |
| `chat_messages` | `created_at` | default now() |
| `cron_health_history` | `id` | PK; default gen_random_uuid() |
| `cron_health_history` | `jobid` | obrigatório |
| `cron_health_history` | `consecutive_failures` | default 0 |
| `cron_health_history` | `captured_at` | default now() |
| `cron_health_history` | `created_at` | default now() |
| `cron_health_history` | `is_stale` | default false |
| `cron_p95_daily` | `id` | PK; default gen_random_uuid() |
| `cron_p95_daily` | `day` | obrigatório |
| `cron_p95_daily` | `jobid` | obrigatório |
| `cron_p95_daily` | `samples` | default 0 |
| `cron_p95_daily` | `failure_rate_pct` | default 0 |
| `cron_p95_daily` | `created_at` | default now() |
| `cron_p95_daily` | `updated_at` | default now() |
| `cron_p95_daily` | `(tabela)` | constraint cron_p95_daily_jobid_day_key UNIQUE (jobid, day) |
| `csp_violation_reports` | `id` | PK; default gen_random_uuid() |
| `csp_violation_reports` | `raw` | default '{}'::jsonb |
| `csp_violation_reports` | `created_at` | default now() |
| `daily_summaries` | `id` | PK; default gen_random_uuid() |
| `daily_summaries` | `date` | obrigatório |
| `daily_summaries` | `summary_type` | obrigatório |
| `daily_summaries` | `data` | default '{}'::jsonb |
| `daily_summaries` | `created_at` | default now() |
| `dashboard_layouts` | `id` | PK; default gen_random_uuid() |
| `dashboard_layouts` | `user_id` | obrigatório; único |
| `dashboard_layouts` | `layout` | obrigatório |
| `dashboard_layouts` | `created_at` | default now() |
| `dashboard_layouts` | `updated_at` | default now() |
| `dashboard_presets` | `id` | PK; default gen_random_uuid() |
| `dashboard_presets` | `user_id` | obrigatório; FK → users.id on delete cascade |
| `dashboard_presets` | `name` | obrigatório |
| `dashboard_presets` | `dashboard_id` | obrigatório |
| `dashboard_presets` | `filters` | default '{}'::jsonb |
| `dashboard_presets` | `is_default` | default false |
| `dashboard_presets` | `created_at` | default now() |
| `dashboard_presets` | `updated_at` | default now() |
| `document_versions` | `id` | PK; default gen_random_uuid() |
| `document_versions` | `document_id` | obrigatório; FK → technical_documents.id on delete cascade |
| `document_versions` | `version` | obrigatório |
| `document_versions` | `file_url` | obrigatório |
| `document_versions` | `file_name` | obrigatório |
| `document_versions` | `file_size` | default 0 |
| `document_versions` | `created_at` | default now() |
| `edge_health_history` | `id` | PK; default gen_random_uuid() |
| `edge_health_history` | `status` | obrigatório |
| `edge_health_history` | `checks` | default '{}'::jsonb |
| `edge_health_history` | `source` | default 'health-monitor'::text |
| `edge_health_history` | `captured_at` | default now() |
| `edge_health_history` | `created_at` | default now() |
| `edge_health_history` | `(tabela)` | constraint edge_health_history_status_check CHECK (status = ANY (ARRAY['pass'::text, 'warn'::text, 'fail'::text])) |
| `efficiency_alert_history` | `id` | PK; default gen_random_uuid() |
| `efficiency_alert_history` | `alert_type` | obrigatório |
| `efficiency_alert_history` | `severity` | obrigatório |
| `efficiency_alert_history` | `title` | obrigatório |
| `efficiency_alert_history` | `description` | obrigatório |
| `efficiency_alert_history` | `machine_id` | FK → machines.id |
| `efficiency_alert_history` | `detected_at` | default now() |
| `efficiency_alert_history` | `metadata` | default '{}'::jsonb |
| `efficiency_alert_history` | `created_at` | default now() |
| `energy_alerts` | `id` | PK; default gen_random_uuid() |
| `energy_alerts` | `machine_id` | FK → machines.id |
| `energy_alerts` | `alert_type` | obrigatório |
| `energy_alerts` | `threshold_value` | obrigatório |
| `energy_alerts` | `current_value` | obrigatório |
| `energy_alerts` | `severity` | default 'warning'::text |
| `energy_alerts` | `message` | obrigatório |
| `energy_alerts` | `is_resolved` | default false |
| `energy_alerts` | `created_at` | default now() |
| `energy_consumption` | `id` | PK; default gen_random_uuid() |
| `energy_consumption` | `machine_id` | FK → machines.id |
| `energy_consumption` | `recorded_at` | default now() |
| `energy_consumption` | `consumption_kwh` | default 0 |
| `energy_consumption` | `cost_per_kwh` | default 0.65 |
| `energy_consumption` | `reading_type` | default 'automatic'::text |
| `energy_consumption` | `created_at` | default now() |
| `energy_targets` | `id` | PK; default gen_random_uuid() |
| `energy_targets` | `machine_id` | FK → machines.id |
| `energy_targets` | `target_type` | obrigatório |
| `energy_targets` | `target_value` | obrigatório |
| `energy_targets` | `period_start` | obrigatório |
| `energy_targets` | `period_end` | obrigatório |
| `energy_targets` | `is_active` | default true |
| `energy_targets` | `created_at` | default now() |
| `energy_targets` | `updated_at` | default now() |
| `erp_api_keys` | `id` | PK; default gen_random_uuid() |
| `erp_api_keys` | `name` | obrigatório |
| `erp_api_keys` | `key_hash` | obrigatório; único |
| `erp_api_keys` | `is_active` | default true |
| `erp_api_keys` | `created_by` | FK → users.id |
| `erp_api_keys` | `created_at` | default now() |
| `error_logs` | `id` | PK; default gen_random_uuid() |
| `error_logs` | `message` | obrigatório |
| `error_logs` | `metadata` | default '{}'::jsonb |
| `error_logs` | `created_at` | default timezone('utc'::text |
| `feature_flags` | `id` | PK; default gen_random_uuid() |
| `feature_flags` | `name` | obrigatório; único |
| `feature_flags` | `is_enabled` | default false |
| `feature_flags` | `rules` | default '{}'::jsonb |
| `feature_flags` | `created_at` | default now() |
| `feature_flags` | `updated_at` | default now() |
| `first_piece_approvals` | `id` | PK; default gen_random_uuid() |
| `first_piece_approvals` | `job_id` | obrigatório; FK → jobs.id on delete cascade |
| `first_piece_approvals` | `fotos` | obrigatório |
| `first_piece_approvals` | `status` | default 'pendente'::text |
| `first_piece_approvals` | `registrado_por` | FK → users.id on delete set null |
| `first_piece_approvals` | `registrado_em` | default now() |
| `first_piece_approvals` | `decidido_por` | FK → users.id on delete set null |
| `first_piece_approvals` | `(tabela)` | constraint first_piece_approvals_decisao_coerente CHECK (status = 'pendente'::text AND decidido_por IS NULL AND decidido_em IS NULL OR status = 'aprovada'::text AND decidido_por IS NOT NULL AND decidido_em IS NOT NULL OR status = 'reprovada'::text AND decidido_por IS NOT NULL AND decidido_em IS NOT NULL AND length(btrim(COALESCE(motivo_reprovacao, ''::text))) > 0) |
| `first_piece_approvals` | `(tabela)` | constraint first_piece_approvals_fotos_obrigatorias CHECK (cardinality(fotos) >= 1 AND cardinality(fotos) <= 6) |
| `first_piece_approvals` | `(tabela)` | constraint first_piece_approvals_status_valido CHECK (status = ANY (ARRAY['pendente'::text, 'aprovada'::text, 'reprovada'::text])) |
| `gamification_rewards` | `id` | PK; default gen_random_uuid() |
| `gamification_rewards` | `name` | obrigatório |
| `gamification_rewards` | `cost_points` | obrigatório |
| `gamification_rewards` | `icon` | default 'star'::text |
| `gamification_rewards` | `stock` | default '-1'::integer |
| `gamification_rewards` | `is_active` | default true |
| `gamification_rewards` | `created_at` | default now() |
| `geo_blocking_logs` | `id` | PK; default gen_random_uuid() |
| `geo_blocking_logs` | `ip_address` | obrigatório |
| `geo_blocking_logs` | `action` | obrigatório |
| `geo_blocking_logs` | `created_at` | default now() |
| `geo_blocking_logs` | `(tabela)` | constraint geo_blocking_logs_action_check CHECK (action = ANY (ARRAY['blocked'::text, 'allowed'::text])) |
| `geo_blocking_rules` | `id` | PK; default gen_random_uuid() |
| `geo_blocking_rules` | `country_code` | obrigatório; único |
| `geo_blocking_rules` | `country_name` | obrigatório |
| `geo_blocking_rules` | `is_blocked` | default true |
| `geo_blocking_rules` | `block_type` | default 'block'::text |
| `geo_blocking_rules` | `created_at` | default now() |
| `geo_blocking_rules` | `updated_at` | default now() |
| `geo_blocking_rules` | `created_by` | FK → users.id |
| `geo_blocking_rules` | `(tabela)` | constraint geo_blocking_rules_block_type_check CHECK (block_type = ANY (ARRAY['block'::text, 'allow'::text])) |
| `geo_blocking_settings` | `id` | PK; default gen_random_uuid() |
| `geo_blocking_settings` | `is_enabled` | default false |
| `geo_blocking_settings` | `mode` | default 'blocklist'::text |
| `geo_blocking_settings` | `log_blocked_attempts` | default true |
| `geo_blocking_settings` | `block_unknown_countries` | default false |
| `geo_blocking_settings` | `updated_at` | default now() |
| `geo_blocking_settings` | `updated_by` | FK → users.id |
| `geo_blocking_settings` | `(tabela)` | constraint geo_blocking_settings_mode_check CHECK (mode = ANY (ARRAY['blocklist'::text, 'allowlist'::text])) |
| `geo_blocking_settings` | `(tabela)` | constraint geo_blocking_settings_mode_chk CHECK (mode = ANY (ARRAY['blocklist'::text, 'allowlist'::text])) |
| `inventory_items` | `id` | PK; default gen_random_uuid() |
| `inventory_items` | `name` | obrigatório |
| `inventory_items` | `category` | obrigatório |
| `inventory_items` | `current_stock` | default 0 |
| `inventory_items` | `unit` | obrigatório |
| `inventory_items` | `min_stock_level` | default 0 |
| `inventory_items` | `created_at` | default now() |
| `inventory_items` | `updated_at` | default now() |
| `inventory_items` | `price_per_unit` | default 0 |
| `inventory_items` | `daily_usage_avg` | default 0 |
| `inventory_items` | `days_of_supply` | default 0 |
| `inventory_items` | `is_active` | default true |
| `inventory_items` | `deactivated_by` | FK → users.id on delete set null |
| `inventory_items` | `(tabela)` | constraint stock_non_negative CHECK (current_stock >= 0::numeric) |
| `inventory_movements` | `id` | PK; default gen_random_uuid() |
| `inventory_movements` | `item_id` | obrigatório; FK → inventory_items.id on delete cascade |
| `inventory_movements` | `user_id` | FK → profiles.id on delete set null |
| `inventory_movements` | `type` | obrigatório |
| `inventory_movements` | `quantity` | obrigatório |
| `inventory_movements` | `job_id` | FK → jobs.id on delete set null |
| `inventory_movements` | `created_at` | default now() |
| `inventory_movements` | `(tabela)` | constraint inventory_movements_quantity_domain_check CHECK ((type = ANY (ARRAY['ADJUST'::text, 'TRANSFER'::text])) AND quantity >= 0::numeric OR (type = ANY (ARRAY['IN'::text, 'OUT'::text])) AND quantity > 0::numeric) NOT VALID NOT VALID |
| `inventory_movements` | `(tabela)` | constraint inventory_movements_type_check CHECK (type = ANY (ARRAY['IN'::text, 'OUT'::text, 'ADJUST'::text, 'TRANSFER'::text])) |
| `ip_allowlist` | `id` | PK; default gen_random_uuid() |
| `ip_allowlist` | `ip_address` | obrigatório |
| `ip_allowlist` | `is_global` | default false |
| `ip_allowlist` | `user_id` | FK → users.id on delete cascade |
| `ip_allowlist` | `created_at` | default now() |
| `ip_allowlist` | `is_active` | default true |
| `ip_allowlist` | `(tabela)` | constraint ip_or_global CHECK (is_global = true OR user_id IS NOT NULL) |
| `job_status_audit` | `id` | PK; default gen_random_uuid() |
| `job_status_audit` | `job_id` | obrigatório; FK → jobs.id on delete cascade |
| `job_status_audit` | `changed_by` | FK → users.id |
| `job_status_audit` | `changed_at` | default now() |
| `job_status_history` | `id` | PK; default gen_random_uuid() |
| `job_status_history` | `job_id` | obrigatório; FK → jobs.id on delete cascade |
| `job_status_history` | `new_status` | obrigatório |
| `job_status_history` | `changed_by` | FK → profiles.id on delete set null |
| `job_status_history` | `created_at` | default now() |
| `jobs` | `id` | PK; default gen_random_uuid() |
| `jobs` | `order_number` | obrigatório; único |
| `jobs` | `client` | obrigatório |
| `jobs` | `product` | obrigatório |
| `jobs` | `quantity` | obrigatório |
| `jobs` | `technique_id` | obrigatório; FK → techniques.id |
| `jobs` | `machine_id` | FK → machines.id |
| `jobs` | `estimated_duration` | default 60 |
| `jobs` | `status` | default 'queue'::text |
| `jobs` | `lost_pieces` | default 0 |
| `jobs` | `priority` | default 'medium'::text |
| `jobs` | `created_at` | default now() |
| `jobs` | `updated_at` | default now() |
| `jobs` | `production_photos` | default '{}'::text[] |
| `jobs` | `produced_quantity` | default 0 |
| `jobs` | `product_category_id` | FK → product_categories.id |
| `jobs` | `sort_order` | default 0 |
| `jobs` | `operator_id` | FK → users.id |
| `jobs` | `shipment_id` | FK → shipments.id |
| `jobs` | `parent_job_id` | FK → jobs.id on delete set null |
| `jobs` | `technical_sheet_id` | FK → technical_sheets.id on delete set null |
| `jobs` | `priority_rank` | CALCULADA = CASE priority WHEN 'urgent'::text THEN 0 WHEN 'high'::text THEN 1 WHEN 'medium'::text THEN 2 WHEN 'low'::text THEN 3 ELSE 4 END |
| `jobs` | `(tabela)` | constraint check_job_times CHECK (end_time >= start_time) |
| `jobs` | `(tabela)` | constraint jobs_priority_check CHECK (priority = ANY (ARRAY['low'::text, 'medium'::text, 'high'::text, 'urgent'::text])) |
| `jobs` | `(tabela)` | constraint jobs_quantity_positive CHECK (quantity >= 0) |
| `jobs` | `(tabela)` | constraint jobs_status_check CHECK (status = ANY (ARRAY['queue'::text, 'ready'::text, 'scheduled'::text, 'production'::text, 'finished'::text, 'paused'::text, 'cancelled'::text, 'delayed'::text, 'rework'::text, 'buffer'::text, 'packaging'::text])) |
| `jobs` | `(tabela)` | constraint lost_pieces_non_negative CHECK (lost_pieces >= 0) |
| `jobs` | `(tabela)` | constraint produced_quantity_non_negative CHECK (produced_quantity >= 0) |
| `jobs` | `(tabela)` | constraint quantity_non_negative CHECK (quantity >= 0) |
| `kpi_alerts` | `id` | PK; default gen_random_uuid() |
| `kpi_alerts` | `machine_id` | FK → machines.id on delete cascade |
| `kpi_alerts` | `metric_name` | obrigatório |
| `kpi_alerts` | `metric_value` | obrigatório |
| `kpi_alerts` | `threshold` | obrigatório |
| `kpi_alerts` | `is_resolved` | default false |
| `kpi_alerts` | `created_at` | default now() |
| `kpi_alerts` | `(tabela)` | constraint kpi_alerts_severity_check CHECK (severity = ANY (ARRAY['WARNING'::text, 'CRITICAL'::text])) |
| `login_audit` | `id` | PK; default gen_random_uuid() |
| `login_audit` | `user_id` | FK → users.id on delete cascade |
| `login_audit` | `user_email` | obrigatório |
| `login_audit` | `login_status` | obrigatório |
| `login_audit` | `created_at` | default now() |
| `login_lockouts` | `id` | PK; default gen_random_uuid() |
| `login_lockouts` | `identifier` | obrigatório |
| `login_lockouts` | `identifier_type` | obrigatório |
| `login_lockouts` | `failed_attempts` | default 0 |
| `login_lockouts` | `lockout_count` | default 0 |
| `login_lockouts` | `created_at` | default now() |
| `login_lockouts` | `updated_at` | default now() |
| `login_lockouts` | `(tabela)` | constraint login_lockouts_identifier_identifier_type_key UNIQUE (identifier, identifier_type) |
| `login_lockouts` | `(tabela)` | constraint login_lockouts_identifier_type_check CHECK (identifier_type = ANY (ARRAY['email'::text, 'ip'::text])) |
| `lot_components` | `id` | PK; default gen_random_uuid() |
| `lot_components` | `lot_id` | obrigatório; FK → production_lots.id on delete cascade |
| `lot_components` | `component_lot_id` | FK → production_lots.id on delete set null |
| `lot_components` | `material_id` | FK → materials.id on delete set null |
| `lot_components` | `component_name` | obrigatório |
| `lot_components` | `quantity_used` | default 0 |
| `lot_components` | `unit` | default 'un'::text |
| `lot_components` | `created_at` | default now() |
| `lot_movements` | `id` | PK; default gen_random_uuid() |
| `lot_movements` | `lot_id` | obrigatório; FK → production_lots.id on delete cascade |
| `lot_movements` | `movement_type` | obrigatório |
| `lot_movements` | `quantity` | obrigatório |
| `lot_movements` | `job_id` | FK → jobs.id on delete set null |
| `lot_movements` | `created_at` | default now() |
| `lot_quality_inspections` | `id` | PK; default gen_random_uuid() |
| `lot_quality_inspections` | `lot_id` | obrigatório; FK → production_lots.id on delete cascade |
| `lot_quality_inspections` | `inspection_type` | obrigatório |
| `lot_quality_inspections` | `result` | obrigatório |
| `lot_quality_inspections` | `defects_found` | default 0 |
| `lot_quality_inspections` | `photos` | default '{}'::text[] |
| `lot_quality_inspections` | `inspected_at` | default now() |
| `lot_quality_inspections` | `created_at` | default now() |
| `machine_downtime` | `id` | PK; default gen_random_uuid() |
| `machine_downtime` | `machine_id` | obrigatório; FK → machines.id on delete cascade |
| `machine_downtime` | `job_id` | FK → jobs.id |
| `machine_downtime` | `downtime_type` | obrigatório |
| `machine_downtime` | `start_time` | default now() |
| `machine_downtime` | `operator_id` | FK → users.id |
| `machine_downtime` | `created_at` | default now() |
| `machine_downtime` | `(tabela)` | constraint machine_downtime_downtime_type_check CHECK (downtime_type = ANY (ARRAY['setup'::text, 'maintenance'::text, 'breakdown'::text, 'idle'::text, 'other'::text])) |
| `machine_event_audit` | `id` | PK; default gen_random_uuid() |
| `machine_event_audit` | `machine_id` | obrigatório; FK → machines.id on delete cascade |
| `machine_event_audit` | `event_type` | obrigatório |
| `machine_event_audit` | `performed_by` | FK → users.id |
| `machine_event_audit` | `performed_at` | default now() |
| `machine_health_metrics` | `id` | PK; default gen_random_uuid() |
| `machine_health_metrics` | `machine_id` | obrigatório; FK → machines.id on delete cascade |
| `machine_health_metrics` | `period_start` | obrigatório |
| `machine_health_metrics` | `period_end` | obrigatório |
| `machine_health_metrics` | `total_jobs` | default 0 |
| `machine_health_metrics` | `total_produced` | default 0 |
| `machine_health_metrics` | `total_losses` | default 0 |
| `machine_health_metrics` | `total_production_hours` | default 0 |
| `machine_health_metrics` | `maintenance_count` | default 0 |
| `machine_health_metrics` | `corrective_maintenance_count` | default 0 |
| `machine_health_metrics` | `calculated_at` | default now() |
| `machine_health_metrics` | `(tabela)` | constraint machine_health_metrics_machine_id_period_start_period_end_key UNIQUE (machine_id, period_start, period_end) |
| `machine_predictions` | `id` | PK; default gen_random_uuid() |
| `machine_predictions` | `machine_id` | obrigatório; FK → machines.id on delete cascade |
| `machine_predictions` | `prediction_type` | obrigatório |
| `machine_predictions` | `risk_score` | obrigatório |
| `machine_predictions` | `confidence` | obrigatório |
| `machine_predictions` | `factors` | default '[]'::jsonb |
| `machine_predictions` | `model_version` | default 'v1.0'::text |
| `machine_predictions` | `is_active` | default true |
| `machine_predictions` | `created_at` | default now() |
| `machine_predictions` | `expires_at` | default (now() |
| `machine_setting_profiles` | `id` | PK; default gen_random_uuid() |
| `machine_setting_profiles` | `name` | obrigatório |
| `machine_setting_profiles` | `technique_id` | obrigatório; FK → techniques.id |
| `machine_setting_profiles` | `machine_id` | FK → machines.id on delete set null |
| `machine_setting_profiles` | `is_active` | default true |
| `machine_setting_profiles` | `created_by` | default auth.uid(); FK → users.id |
| `machine_setting_profiles` | `created_at` | default now() |
| `machine_setting_profiles` | `updated_at` | default now() |
| `machine_setting_profiles` | `(tabela)` | constraint machine_setting_profiles_config_file_ref_check CHECK (config_file_ref IS NULL OR char_length(config_file_ref) <= 300) |
| `machine_setting_profiles` | `(tabela)` | constraint machine_setting_profiles_laser_focus_offset_mm_check CHECK (laser_focus_offset_mm >= '-50'::integer::numeric AND laser_focus_offset_mm <= 50::numeric) |
| `machine_setting_profiles` | `(tabela)` | constraint machine_setting_profiles_laser_frequency_khz_check CHECK (laser_frequency_khz > 0::numeric) |
| `machine_setting_profiles` | `(tabela)` | constraint machine_setting_profiles_laser_passes_check CHECK (laser_passes >= 1 AND laser_passes <= 50) |
| `machine_setting_profiles` | `(tabela)` | constraint machine_setting_profiles_laser_power_percent_check CHECK (laser_power_percent > 0::numeric AND laser_power_percent <= 100::numeric) |
| `machine_setting_profiles` | `(tabela)` | constraint machine_setting_profiles_laser_speed_mm_s_check CHECK (laser_speed_mm_s > 0::numeric) |
| `machine_setting_profiles` | `(tabela)` | constraint machine_setting_profiles_name_check CHECK (char_length(btrim(name)) >= 1 AND char_length(btrim(name)) <= 120) |
| `machine_setting_profiles` | `(tabela)` | constraint machine_setting_profiles_notes_check CHECK (notes IS NULL OR char_length(notes) <= 2000) |
| `machines` | `id` | PK; default gen_random_uuid() |
| `machines` | `code` | obrigatório; único |
| `machines` | `name` | obrigatório |
| `machines` | `technique_id` | obrigatório; FK → techniques.id |
| `machines` | `is_active` | default true |
| `machines` | `created_at` | default now() |
| `maintenance_alerts` | `id` | PK; default gen_random_uuid() |
| `maintenance_alerts` | `schedule_id` | obrigatório; FK → maintenance_schedules.id on delete cascade |
| `maintenance_alerts` | `machine_id` | obrigatório; FK → machines.id |
| `maintenance_alerts` | `alert_type` | obrigatório |
| `maintenance_alerts` | `message` | obrigatório |
| `maintenance_alerts` | `is_read` | default false |
| `maintenance_alerts` | `is_resolved` | default false |
| `maintenance_alerts` | `created_at` | default now() |
| `maintenance_checklist_items` | `id` | PK; default gen_random_uuid() |
| `maintenance_checklist_items` | `checklist_id` | obrigatório; FK → maintenance_checklists.id on delete cascade |
| `maintenance_checklist_items` | `item_order` | default 0 |
| `maintenance_checklist_items` | `description` | obrigatório |
| `maintenance_checklist_items` | `is_critical` | default false |
| `maintenance_checklist_items` | `requires_photo` | default false |
| `maintenance_checklist_items` | `requires_measurement` | default false |
| `maintenance_checklist_items` | `created_at` | default now() |
| `maintenance_checklists` | `id` | PK; default gen_random_uuid() |
| `maintenance_checklists` | `maintenance_type_id` | obrigatório; FK → maintenance_types.id |
| `maintenance_checklists` | `name` | obrigatório |
| `maintenance_checklists` | `is_active` | default true |
| `maintenance_checklists` | `created_at` | default now() |
| `maintenance_checklists` | `updated_at` | default now() |
| `maintenance_checklists` | `version` | default 1 |
| `maintenance_checklists` | `technique_id` | FK → techniques.id |
| `maintenance_item_responses` | `id` | PK; default gen_random_uuid() |
| `maintenance_item_responses` | `record_id` | obrigatório; FK → maintenance_records.id on delete cascade |
| `maintenance_item_responses` | `checklist_item_id` | obrigatório; FK → maintenance_checklist_items.id |
| `maintenance_item_responses` | `is_checked` | default false |
| `maintenance_item_responses` | `responded_at` | default now() |
| `maintenance_records` | `id` | PK; default gen_random_uuid() |
| `maintenance_records` | `schedule_id` | obrigatório; FK → maintenance_schedules.id on delete cascade |
| `maintenance_records` | `machine_id` | obrigatório; FK → machines.id |
| `maintenance_records` | `maintenance_type_id` | obrigatório; FK → maintenance_types.id |
| `maintenance_records` | `started_at` | default now() |
| `maintenance_records` | `status` | default 'in_progress'::text |
| `maintenance_records` | `photos` | default '{}'::text[] |
| `maintenance_records` | `total_cost` | default 0 |
| `maintenance_records` | `downtime_minutes` | default 0 |
| `maintenance_records` | `created_at` | default now() |
| `maintenance_records` | `approver_id` | FK → users.id |
| `maintenance_records` | `technical_sheet_id` | FK → technical_sheets.id |
| `maintenance_records` | `adjustment_parameters` | default '{}'::jsonb |
| `maintenance_records` | `quality_responses` | default '[]'::jsonb |
| `maintenance_records` | `override_by` | FK → users.id |
| `maintenance_schedules` | `id` | PK; default gen_random_uuid() |
| `maintenance_schedules` | `machine_id` | obrigatório; FK → machines.id on delete cascade |
| `maintenance_schedules` | `maintenance_type_id` | obrigatório; FK → maintenance_types.id |
| `maintenance_schedules` | `name` | obrigatório |
| `maintenance_schedules` | `interval_days` | default 30 |
| `maintenance_schedules` | `next_due_at` | obrigatório |
| `maintenance_schedules` | `estimated_duration_minutes` | default 60 |
| `maintenance_schedules` | `is_active` | default true |
| `maintenance_schedules` | `created_at` | default now() |
| `maintenance_schedules` | `updated_at` | default now() |
| `maintenance_schedules` | `(tabela)` | constraint maintenance_schedule_dates_valid CHECK (next_due_at >= created_at) |
| `maintenance_sensor_readings` | `id` | PK; default gen_random_uuid() |
| `maintenance_sensor_readings` | `machine_id` | obrigatório; FK → machines.id on delete cascade |
| `maintenance_sensor_readings` | `source` | default 'manual'::text |
| `maintenance_sensor_readings` | `recorded_by` | FK → users.id |
| `maintenance_sensor_readings` | `recorded_at` | default now() |
| `maintenance_sensor_readings` | `created_at` | default now() |
| `maintenance_sensor_readings` | `(tabela)` | constraint maintenance_sensor_readings_source_check CHECK (source = ANY (ARRAY['manual'::text, 'sensor'::text, 'simulado'::text])) |
| `maintenance_sensor_readings` | `(tabela)` | constraint maintenance_sensor_readings_valores_check CHECK (vibration IS NOT NULL OR temperature IS NOT NULL OR power_w IS NOT NULL OR speed_rpm IS NOT NULL) |
| `maintenance_types` | `id` | PK |
| `maintenance_types` | `name` | obrigatório |
| `maintenance_types` | `default_interval_days` | default 30 |
| `maintenance_types` | `color` | default '#3b82f6'::text |
| `maintenance_types` | `created_at` | default now() |
| `materials` | `id` | PK; default gen_random_uuid() |
| `materials` | `name` | obrigatório |
| `materials` | `created_at` | default now() |
| `materials` | `updated_at` | default now() |
| `new_device_alerts` | `id` | PK; default gen_random_uuid() |
| `new_device_alerts` | `user_id` | obrigatório |
| `new_device_alerts` | `device_id` | FK → user_devices.id |
| `new_device_alerts` | `email_sent` | default false |
| `new_device_alerts` | `acknowledged` | default false |
| `new_device_alerts` | `created_at` | default now() |
| `operator_achievements` | `id` | PK; default gen_random_uuid() |
| `operator_achievements` | `operator_id` | obrigatório |
| `operator_achievements` | `achievement_type` | obrigatório |
| `operator_achievements` | `achievement_name` | obrigatório |
| `operator_achievements` | `icon` | default 'trophy'::text |
| `operator_achievements` | `points` | default 0 |
| `operator_achievements` | `achieved_at` | default now() |
| `operator_achievements` | `metadata` | default '{}'::jsonb |
| `operator_achievements` | `created_at` | default now() |
| `operator_goals` | `id` | PK; default gen_random_uuid() |
| `operator_goals` | `operator_id` | obrigatório |
| `operator_goals` | `goal_type` | obrigatório |
| `operator_goals` | `target_value` | obrigatório |
| `operator_goals` | `period_start` | obrigatório |
| `operator_goals` | `period_end` | obrigatório |
| `operator_goals` | `created_at` | default now() |
| `operator_goals` | `updated_at` | default now() |
| `operator_goals` | `(tabela)` | constraint valid_goal_type CHECK (goal_type = ANY (ARRAY['efficiency'::text, 'jobs_completed'::text, 'pieces_produced'::text, 'loss_rate'::text])) |
| `operator_goals` | `(tabela)` | constraint valid_period CHECK (period_end >= period_start) |
| `operator_machines` | `id` | PK; default gen_random_uuid() |
| `operator_machines` | `operator_id` | obrigatório; FK → users.id on delete cascade |
| `operator_machines` | `machine_id` | obrigatório; FK → machines.id on delete cascade |
| `operator_machines` | `assigned_at` | default now() |
| `operator_machines` | `assigned_by` | FK → users.id |
| `operator_machines` | `(tabela)` | constraint operator_machines_operator_id_machine_id_key UNIQUE (operator_id, machine_id) |
| `operator_rankings` | `id` | PK; default gen_random_uuid() |
| `operator_rankings` | `operator_id` | obrigatório |
| `operator_rankings` | `ranking_type` | obrigatório |
| `operator_rankings` | `period_start` | obrigatório |
| `operator_rankings` | `period_end` | obrigatório |
| `operator_rankings` | `position` | obrigatório |
| `operator_rankings` | `total_points` | default 0 |
| `operator_rankings` | `total_produced` | default 0 |
| `operator_rankings` | `efficiency_rate` | default 0 |
| `operator_rankings` | `quality_rate` | default 0 |
| `operator_rankings` | `calculated_at` | default now() |
| `operator_rankings` | `(tabela)` | constraint operator_rankings_operator_id_ranking_type_period_start_per_key UNIQUE (operator_id, ranking_type, period_start, period_end) |
| `operator_rankings` | `(tabela)` | constraint operator_rankings_operator_periodo_key UNIQUE (operator_id, ranking_type, period_start, period_end) |
| `operator_skills` | `id` | PK; default gen_random_uuid() |
| `operator_skills` | `operator_id` | obrigatório; FK → users.id on delete cascade |
| `operator_skills` | `technique_id` | obrigatório |
| `operator_skills` | `skill_level` | default 'basic'::skill_level |
| `operator_skills` | `certified_at` | default now() |
| `operator_skills` | `created_at` | default now() |
| `operator_skills` | `updated_at` | default now() |
| `operator_skills` | `(tabela)` | constraint operator_skills_operator_id_technique_id_key UNIQUE (operator_id, technique_id) |
| `operator_status_audit` | `id` | PK; default gen_random_uuid() |
| `operator_status_audit` | `operator_id` | obrigatório |
| `operator_status_audit` | `action` | obrigatório |
| `operator_status_audit` | `performed_by` | obrigatório |
| `operator_status_audit` | `created_at` | default now() |
| `operator_status_audit` | `(tabela)` | constraint operator_status_audit_action_check CHECK (action = ANY (ARRAY['activated'::text, 'deactivated'::text, 'removed'::text, 'profile_updated'::text])) |
| `packaging_checklist_items` | `id` | PK; default gen_random_uuid() |
| `packaging_checklist_items` | `label` | obrigatório |
| `packaging_checklist_items` | `is_required` | default true |
| `packaging_checklist_items` | `item_order` | default 0 |
| `packaging_checklist_items` | `is_active` | default true |
| `packaging_checklist_items` | `created_at` | default now() |
| `packaging_checklist_items` | `updated_at` | default now() |
| `packaging_defects` | `id` | PK; default gen_random_uuid() |
| `packaging_defects` | `packaging_task_id` | obrigatório; FK → packaging_tasks.id on delete cascade |
| `packaging_defects` | `quantity` | obrigatório |
| `packaging_defects` | `defect_type` | obrigatório |
| `packaging_defects` | `severity` | default 'minor'::text |
| `packaging_defects` | `decision` | default 'discard'::text |
| `packaging_defects` | `reported_by` | FK → users.id on delete set null |
| `packaging_defects` | `created_at` | default now() |
| `packaging_defects` | `updated_at` | default now() |
| `packaging_defects` | `(tabela)` | constraint packaging_defects_decision_check CHECK (decision = ANY (ARRAY['rework'::text, 'discard'::text, 'accept_with_note'::text])) |
| `packaging_defects` | `(tabela)` | constraint packaging_defects_defect_type_check CHECK (defect_type = ANY (ARRAY['print_misalignment'::text, 'color_deviation'::text, 'scratch'::text, 'contamination'::text, 'wrong_material'::text, 'dimensional'::text, 'other'::text])) |
| `packaging_defects` | `(tabela)` | constraint packaging_defects_quantity_check CHECK (quantity > 0) |
| `packaging_defects` | `(tabela)` | constraint packaging_defects_severity_check CHECK (severity = ANY (ARRAY['minor'::text, 'major'::text, 'critical'::text])) |
| `packaging_settings` | `id` | PK; default gen_random_uuid() |
| `packaging_settings` | `package_types` | default ARRAY['caixa'::text |
| `packaging_settings` | `defect_reasons` | default ARRAY['print_misalignment'::text |
| `packaging_settings` | `weight_unit` | default 'kg'::text |
| `packaging_settings` | `created_at` | default now() |
| `packaging_settings` | `updated_at` | default now() |
| `packaging_settings` | `sla_triage_hours` | default 4 |
| `packaging_settings` | `sla_packaging_hours` | default 8 |
| `packaging_settings` | `sla_total_hours` | default 24 |
| `packaging_settings` | `warning_threshold_pct` | default 75 |
| `packaging_settings` | `(tabela)` | constraint packaging_settings_weight_unit_check CHECK (weight_unit = ANY (ARRAY['kg'::text, 'g'::text, 'lb'::text])) |
| `packaging_sla_overrides` | `id` | PK; default gen_random_uuid() |
| `packaging_sla_overrides` | `technique_id` | FK → techniques.id on delete cascade |
| `packaging_sla_overrides` | `sla_triage_hours` | default 4 |
| `packaging_sla_overrides` | `sla_packaging_hours` | default 8 |
| `packaging_sla_overrides` | `sla_total_hours` | default 24 |
| `packaging_sla_overrides` | `warning_threshold_pct` | default 75 |
| `packaging_sla_overrides` | `is_active` | default true |
| `packaging_sla_overrides` | `created_at` | default now() |
| `packaging_sla_overrides` | `updated_at` | default now() |
| `packaging_sla_overrides` | `(tabela)` | constraint packaging_sla_overrides_scope_check CHECK (technique_id IS NOT NULL OR client IS NOT NULL) |
| `packaging_task_checklist` | `id` | PK; default gen_random_uuid() |
| `packaging_task_checklist` | `packaging_task_id` | obrigatório; FK → packaging_tasks.id on delete cascade |
| `packaging_task_checklist` | `item_id` | obrigatório; FK → packaging_checklist_items.id on delete cascade |
| `packaging_task_checklist` | `is_checked` | default false |
| `packaging_task_checklist` | `checked_by` | FK → users.id on delete set null |
| `packaging_task_checklist` | `created_at` | default now() |
| `packaging_task_checklist` | `updated_at` | default now() |
| `packaging_task_checklist` | `(tabela)` | constraint packaging_task_checklist_packaging_task_id_item_id_key UNIQUE (packaging_task_id, item_id) |
| `packaging_tasks` | `id` | PK; default gen_random_uuid() |
| `packaging_tasks` | `job_id` | obrigatório; único; FK → jobs.id on delete cascade |
| `packaging_tasks` | `status` | default 'pending'::text |
| `packaging_tasks` | `assigned_to` | FK → users.id on delete set null |
| `packaging_tasks` | `received_quantity` | default 0 |
| `packaging_tasks` | `approved_quantity` | default 0 |
| `packaging_tasks` | `rejected_quantity` | default 0 |
| `packaging_tasks` | `created_at` | default now() |
| `packaging_tasks` | `updated_at` | default now() |
| `packaging_tasks` | `was_overdue_on_complete` | default false |
| `packaging_tasks` | `(tabela)` | constraint packaging_tasks_approved_quantity_check CHECK (approved_quantity >= 0) |
| `packaging_tasks` | `(tabela)` | constraint packaging_tasks_job_id_fkey FOREIGN KEY (job_id) REFERENCES jobs(id) ON DELETE CASCADE |
| `packaging_tasks` | `(tabela)` | constraint packaging_tasks_packages_count_check CHECK (packages_count IS NULL OR packages_count >= 0 AND packages_count <= 500) |
| `packaging_tasks` | `(tabela)` | constraint packaging_tasks_qty_sum CHECK ((approved_quantity + rejected_quantity) <= received_quantity) |
| `packaging_tasks` | `(tabela)` | constraint packaging_tasks_received_quantity_check CHECK (received_quantity >= 0) |
| `packaging_tasks` | `(tabela)` | constraint packaging_tasks_rejected_quantity_check CHECK (rejected_quantity >= 0) |
| `packaging_tasks` | `(tabela)` | constraint packaging_tasks_status_check CHECK (status = ANY (ARRAY['pending'::text, 'in_triage'::text, 'packaging'::text, 'ready_to_ship'::text, 'on_hold'::text])) |
| `packaging_tasks` | `(tabela)` | constraint packaging_tasks_total_weight_kg_check CHECK (total_weight_kg IS NULL OR total_weight_kg >= 0::numeric) |
| `packaging_tasks` | `(tabela)` | constraint packaging_tasks_weight_per_package_check CHECK (total_weight_kg IS NULL OR packages_count IS NULL OR packages_count = 0 OR (total_weight_kg / packages_count::numeric) <= 30::numeric) |
| `password_reset_requests` | `id` | PK; default gen_random_uuid() |
| `password_reset_requests` | `user_email` | obrigatório |
| `password_reset_requests` | `status` | default 'pending'::text |
| `password_reset_requests` | `reviewed_by` | FK → users.id |
| `password_reset_requests` | `created_at` | default now() |
| `password_reset_requests` | `expires_at` | default (now() |
| `password_reset_requests` | `(tabela)` | constraint password_reset_requests_status_check CHECK (status = ANY (ARRAY['pending'::text, 'approved'::text, 'rejected'::text])) |
| `pre_production_checklists` | `id` | PK; default gen_random_uuid() |
| `pre_production_checklists` | `job_id` | obrigatório; FK → jobs.id on delete cascade |
| `pre_production_checklists` | `material_verified` | default false |
| `pre_production_checklists` | `color_verified` | default false |
| `pre_production_checklists` | `machine_clean` | default false |
| `pre_production_checklists` | `tools_ready` | default false |
| `pre_production_checklists` | `created_at` | default now() |
| `pre_production_checklists` | `consumables_confirmed` | default '[]'::jsonb |
| `prediction_history` | `id` | PK; default gen_random_uuid() |
| `prediction_history` | `prediction_id` | obrigatório; FK → machine_predictions.id on delete cascade |
| `prediction_history` | `machine_id` | obrigatório; FK → machines.id |
| `prediction_history` | `predicted_risk_score` | obrigatório |
| `prediction_history` | `created_at` | default now() |
| `product_categories` | `id` | PK; default gen_random_uuid() |
| `product_categories` | `name` | obrigatório |
| `product_categories` | `created_at` | default now() |
| `product_categories` | `updated_at` | default now() |
| `production_inks` | `id` | PK; default gen_random_uuid() |
| `production_inks` | `ink_type` | obrigatório |
| `production_inks` | `brand` | obrigatório |
| `production_inks` | `name` | obrigatório |
| `production_inks` | `is_active` | default true |
| `production_inks` | `created_by` | default auth.uid(); FK → users.id |
| `production_inks` | `created_at` | default now() |
| `production_inks` | `updated_at` | default now() |
| `production_inks` | `(tabela)` | constraint production_inks_brand_check CHECK (char_length(btrim(brand)) >= 1 AND char_length(btrim(brand)) <= 80) |
| `production_inks` | `(tabela)` | constraint production_inks_ink_type_check CHECK (ink_type = ANY (ARRAY['vinilica_brilhante'::text, 'vinilica_fosca'::text, 'vinilica_metalica'::text, 'epoxi'::text, 'uv'::text, 'hidrocolor'::text, 'plastisol'::text, 'plasicolor'::text, 'colorpaper'::text])) |
| `production_inks` | `(tabela)` | constraint production_inks_name_check CHECK (char_length(btrim(name)) >= 1 AND char_length(btrim(name)) <= 120) |
| `production_inks` | `(tabela)` | constraint production_inks_notes_check CHECK (notes IS NULL OR char_length(notes) <= 2000) |
| `production_losses` | `id` | PK; default gen_random_uuid() |
| `production_losses` | `job_id` | obrigatório; FK → jobs.id on delete restrict |
| `production_losses` | `quantity` | default 1 |
| `production_losses` | `operator_id` | FK → users.id |
| `production_losses` | `created_at` | default now() |
| `production_losses` | `loss_type` | default 'availability'::text |
| `production_losses` | `(tabela)` | constraint production_losses_loss_type_check CHECK (loss_type = ANY (ARRAY['availability'::text, 'performance'::text, 'quality'::text])) |
| `production_losses` | `(tabela)` | constraint production_losses_quantity_positive CHECK (quantity >= 0) |
| `production_lots` | `id` | PK; default gen_random_uuid() |
| `production_lots` | `lot_number` | obrigatório; único |
| `production_lots` | `job_id` | FK → jobs.id on delete set null |
| `production_lots` | `product_name` | obrigatório |
| `production_lots` | `quantity` | default 0 |
| `production_lots` | `produced_quantity` | default 0 |
| `production_lots` | `status` | default 'active'::text |
| `production_lots` | `production_date` | default CURRENT_DATE |
| `production_lots` | `created_at` | default now() |
| `production_lots` | `updated_at` | default now() |
| `production_lots` | `deleted_by` | FK → users.id on delete set null |
| `production_lots` | `updated_by` | FK → users.id on delete set null |
| `profiles` | `id` | PK; FK → users.id on delete cascade |
| `profiles` | `created_at` | default now() |
| `profiles` | `updated_at` | default now() |
| `profiles` | `(tabela)` | constraint profiles_id_fkey FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE |
| `push_notifications` | `id` | PK; default gen_random_uuid() |
| `push_notifications` | `user_id` | FK → users.id on delete cascade |
| `push_notifications` | `title` | obrigatório |
| `push_notifications` | `body` | obrigatório |
| `push_notifications` | `data` | default '{}'::jsonb |
| `push_notifications` | `status` | default 'pending'::text |
| `push_notifications` | `created_at` | default now() |
| `push_subscriptions` | `id` | PK; default gen_random_uuid() |
| `push_subscriptions` | `user_id` | obrigatório; FK → users.id on delete cascade |
| `push_subscriptions` | `endpoint` | obrigatório |
| `push_subscriptions` | `p256dh` | obrigatório |
| `push_subscriptions` | `auth` | obrigatório |
| `push_subscriptions` | `created_at` | default now() |
| `push_subscriptions` | `updated_at` | default now() |
| `push_subscriptions` | `(tabela)` | constraint push_subscriptions_user_id_endpoint_key UNIQUE (user_id, endpoint) |
| `qr_scan_history` | `id` | PK; default gen_random_uuid() |
| `qr_scan_history` | `job_id` | obrigatório; FK → jobs.id on delete cascade |
| `qr_scan_history` | `operator_id` | obrigatório; FK → users.id on delete cascade |
| `qr_scan_history` | `action` | obrigatório |
| `qr_scan_history` | `scanned_at` | default now() |
| `query_telemetry` | `id` | PK; default gen_random_uuid() |
| `query_telemetry` | `operation` | obrigatório |
| `query_telemetry` | `duration_ms` | default 0 |
| `query_telemetry` | `severity` | default 'normal'::text |
| `query_telemetry` | `created_at` | default now() |
| `rate_limit_logs` | `id` | PK; default gen_random_uuid() |
| `rate_limit_logs` | `ip_address` | obrigatório |
| `rate_limit_logs` | `endpoint` | obrigatório |
| `rate_limit_logs` | `user_id` | FK → users.id on delete set null |
| `rate_limit_logs` | `request_count` | default 1 |
| `rate_limit_logs` | `window_start` | default now() |
| `rate_limit_logs` | `window_end` | default (now() |
| `rate_limit_logs` | `is_blocked` | default false |
| `rate_limit_logs` | `created_at` | default now() |
| `rate_limit_settings` | `id` | PK; default gen_random_uuid() |
| `rate_limit_settings` | `endpoint_pattern` | obrigatório |
| `rate_limit_settings` | `max_requests` | default 100 |
| `rate_limit_settings` | `window_seconds` | default 60 |
| `rate_limit_settings` | `block_duration_minutes` | default 15 |
| `rate_limit_settings` | `is_active` | default true |
| `rate_limit_settings` | `created_by` | FK → users.id on delete set null |
| `rate_limit_settings` | `created_at` | default now() |
| `rate_limit_settings` | `updated_at` | default now() |
| `report_templates` | `id` | PK; default gen_random_uuid() |
| `report_templates` | `user_id` | obrigatório; FK → users.id on delete cascade |
| `report_templates` | `name` | obrigatório |
| `report_templates` | `table_name` | obrigatório |
| `report_templates` | `columns` | obrigatório |
| `report_templates` | `filters` | default '{}'::jsonb |
| `report_templates` | `format_type` | default 'pdf'::text |
| `report_templates` | `is_public` | default false |
| `report_templates` | `created_at` | default now() |
| `report_templates` | `updated_at` | default now() |
| `reward_redemptions` | `id` | PK; default gen_random_uuid() |
| `reward_redemptions` | `user_id` | obrigatório; FK → users.id |
| `reward_redemptions` | `reward_id` | obrigatório; FK → gamification_rewards.id |
| `reward_redemptions` | `points_spent` | obrigatório |
| `reward_redemptions` | `status` | default 'pending'::text |
| `reward_redemptions` | `created_at` | default now() |
| `rls_test_results` | `id` | PK; default gen_random_uuid() |
| `rls_test_results` | `test_name` | obrigatório |
| `rls_test_results` | `table_name` | obrigatório |
| `rls_test_results` | `role` | obrigatório |
| `rls_test_results` | `operation` | obrigatório |
| `rls_test_results` | `passed` | obrigatório |
| `rls_test_results` | `created_at` | default now() |
| `role_permissions` | `id` | PK; default gen_random_uuid() |
| `role_permissions` | `role` | obrigatório |
| `role_permissions` | `permission` | obrigatório |
| `role_permissions` | `resource` | obrigatório |
| `role_permissions` | `action` | obrigatório |
| `role_permissions` | `is_granted` | default true |
| `role_permissions` | `created_at` | default now() |
| `role_permissions` | `updated_at` | default now() |
| `role_permissions` | `created_by` | FK → users.id |
| `role_permissions` | `(tabela)` | constraint role_permissions_role_permission_key UNIQUE (role, permission) |
| `security_events` | `id` | PK; default gen_random_uuid() |
| `security_events` | `event_type` | obrigatório |
| `security_events` | `severity` | default 'info'::text |
| `security_events` | `user_id` | FK → users.id on delete set null |
| `security_events` | `details` | default '{}'::jsonb |
| `security_events` | `created_at` | default now() |
| `shift_checklist_templates` | `id` | PK; default gen_random_uuid() |
| `shift_checklist_templates` | `name` | obrigatório |
| `shift_checklist_templates` | `items` | default '[]'::jsonb |
| `shift_checklist_templates` | `machine_id` | FK → machines.id |
| `shift_checklist_templates` | `is_active` | default true |
| `shift_checklist_templates` | `created_at` | default now() |
| `shift_checklist_templates` | `updated_at` | default now() |
| `shift_handover_checklist` | `id` | PK; default gen_random_uuid() |
| `shift_handover_checklist` | `handover_id` | obrigatório; FK → shift_handovers.id on delete cascade |
| `shift_handover_checklist` | `item_description` | obrigatório |
| `shift_handover_checklist` | `is_checked` | default false |
| `shift_handover_checklist` | `item_order` | default 0 |
| `shift_handover_checklist` | `created_at` | default now() |
| `shift_handovers` | `id` | PK; default gen_random_uuid() |
| `shift_handovers` | `shift_date` | default CURRENT_DATE |
| `shift_handovers` | `shift_type` | obrigatório |
| `shift_handovers` | `outgoing_operator_id` | obrigatório |
| `shift_handovers` | `machine_id` | FK → machines.id |
| `shift_handovers` | `status` | default 'open'::text |
| `shift_handovers` | `started_at` | default now() |
| `shift_handovers` | `created_at` | default now() |
| `shift_handovers` | `updated_at` | default now() |
| `shift_handovers` | `context_links` | default '{}'::text[] |
| `shift_handovers` | `(tabela)` | constraint shift_handovers_shift_type_check CHECK (shift_type = ANY (ARRAY['morning'::text, 'afternoon'::text, 'night'::text])) |
| `shift_handovers` | `(tabela)` | constraint shift_handovers_status_check CHECK (status = ANY (ARRAY['open'::text, 'pending_acceptance'::text, 'completed'::text, 'cancelled'::text])) |
| `shift_occurrences` | `id` | PK; default gen_random_uuid() |
| `shift_occurrences` | `handover_id` | obrigatório; FK → shift_handovers.id on delete cascade |
| `shift_occurrences` | `occurrence_type` | obrigatório |
| `shift_occurrences` | `severity` | default 'info'::text |
| `shift_occurrences` | `title` | obrigatório |
| `shift_occurrences` | `description` | obrigatório |
| `shift_occurrences` | `machine_id` | FK → machines.id |
| `shift_occurrences` | `job_id` | FK → jobs.id |
| `shift_occurrences` | `occurred_at` | default now() |
| `shift_occurrences` | `photos` | default '{}'::text[] |
| `shift_occurrences` | `created_at` | default now() |
| `shift_occurrences` | `(tabela)` | constraint shift_occurrences_occurrence_type_check CHECK (occurrence_type = ANY (ARRAY['incident'::text, 'maintenance'::text, 'quality'::text, 'safety'::text, 'production'::text, 'other'::text])) |
| `shift_occurrences` | `(tabela)` | constraint shift_occurrences_severity_check CHECK (severity = ANY (ARRAY['info'::text, 'warning'::text, 'error'::text, 'critical'::text])) |
| `shift_pending_tasks` | `id` | PK; default gen_random_uuid() |
| `shift_pending_tasks` | `handover_id` | obrigatório; FK → shift_handovers.id on delete cascade |
| `shift_pending_tasks` | `title` | obrigatório |
| `shift_pending_tasks` | `priority` | default 'medium'::text |
| `shift_pending_tasks` | `status` | default 'pending'::text |
| `shift_pending_tasks` | `machine_id` | FK → machines.id |
| `shift_pending_tasks` | `job_id` | FK → jobs.id |
| `shift_pending_tasks` | `created_at` | default now() |
| `shift_pending_tasks` | `updated_at` | default now() |
| `shift_pending_tasks` | `(tabela)` | constraint shift_pending_tasks_priority_check CHECK (priority = ANY (ARRAY['low'::text, 'medium'::text, 'high'::text, 'critical'::text])) |
| `shift_pending_tasks` | `(tabela)` | constraint shift_pending_tasks_status_check CHECK (status = ANY (ARRAY['pending'::text, 'in_progress'::text, 'completed'::text, 'cancelled'::text])) |
| `shipments` | `id` | PK; default gen_random_uuid() |
| `shipments` | `job_id` | FK → jobs.id on delete restrict |
| `shipments` | `provider_id` | FK → shipping_providers.id |
| `shipments` | `status` | default 'pending'::text |
| `shipments` | `created_at` | default now() |
| `shipments` | `updated_at` | default now() |
| `shipments` | `freight_cost` | default 0 |
| `shipments` | `insurance_cost` | default 0 |
| `shipments` | `tax_cost` | default 0 |
| `shipments` | `cost_currency` | default 'BRL'::text |
| `shipments` | `archived_by` | FK → users.id |
| `shipments` | `(tabela)` | constraint shipments_status_check CHECK (status = ANY (ARRAY['pending'::text, 'in_transit'::text, 'delivered'::text, 'returned'::text, 'cancelled'::text])) |
| `shipping_providers` | `id` | PK; default gen_random_uuid() |
| `shipping_providers` | `name` | obrigatório |
| `shipping_providers` | `is_active` | default true |
| `shipping_providers` | `created_at` | default now() |
| `shipping_providers` | `updated_at` | default now() |
| `spc_alerts` | `id` | PK; default gen_random_uuid() |
| `spc_alerts` | `parameter_id` | obrigatório; FK → spc_control_parameters.id on delete cascade |
| `spc_alerts` | `measurement_id` | FK → spc_measurements.id on delete set null |
| `spc_alerts` | `alert_type` | obrigatório |
| `spc_alerts` | `severity` | default 'warning'::text |
| `spc_alerts` | `title` | obrigatório |
| `spc_alerts` | `description` | obrigatório |
| `spc_alerts` | `is_acknowledged` | default false |
| `spc_alerts` | `created_at` | default now() |
| `spc_capability_history` | `id` | PK; default gen_random_uuid() |
| `spc_capability_history` | `parameter_id` | obrigatório; FK → spc_control_parameters.id on delete cascade |
| `spc_capability_history` | `period_start` | obrigatório |
| `spc_capability_history` | `period_end` | obrigatório |
| `spc_capability_history` | `sample_count` | obrigatório |
| `spc_capability_history` | `mean` | obrigatório |
| `spc_capability_history` | `std_deviation` | obrigatório |
| `spc_capability_history` | `calculated_at` | default now() |
| `spc_control_parameters` | `id` | PK; default gen_random_uuid() |
| `spc_control_parameters` | `name` | obrigatório |
| `spc_control_parameters` | `machine_id` | FK → machines.id on delete set null |
| `spc_control_parameters` | `measurement_type` | obrigatório |
| `spc_control_parameters` | `unit` | default 'mm'::text |
| `spc_control_parameters` | `target_value` | obrigatório |
| `spc_control_parameters` | `upper_spec_limit` | obrigatório |
| `spc_control_parameters` | `lower_spec_limit` | obrigatório |
| `spc_control_parameters` | `sample_size` | default 5 |
| `spc_control_parameters` | `frequency_minutes` | default 60 |
| `spc_control_parameters` | `is_active` | default true |
| `spc_control_parameters` | `created_at` | default now() |
| `spc_control_parameters` | `updated_at` | default now() |
| `spc_measurements` | `id` | PK; default gen_random_uuid() |
| `spc_measurements` | `parameter_id` | obrigatório; FK → spc_control_parameters.id on delete cascade |
| `spc_measurements` | `job_id` | FK → jobs.id on delete set null |
| `spc_measurements` | `lot_id` | FK → production_lots.id on delete set null |
| `spc_measurements` | `sample_number` | obrigatório |
| `spc_measurements` | `values` | obrigatório |
| `spc_measurements` | `mean_value` | obrigatório |
| `spc_measurements` | `range_value` | obrigatório |
| `spc_measurements` | `is_in_control` | default true |
| `spc_measurements` | `measured_at` | default now() |
| `spc_measurements` | `created_at` | default now() |
| `sync_agendamentos` | `id` | PK; default gen_random_uuid() |
| `sync_agendamentos` | `integracao` | obrigatório; único |
| `sync_agendamentos` | `cron_expressao` | obrigatório |
| `sync_agendamentos` | `descricao_horario` | obrigatório |
| `sync_agendamentos` | `ativo` | default true |
| `sync_agendamentos` | `criado_por` | default auth.uid() |
| `sync_agendamentos` | `criado_em` | default now() |
| `sync_agendamentos` | `(tabela)` | constraint sync_agendamentos_integracao_check CHECK (integracao = ANY (ARRAY['bitrix24'::text, 'erp'::text, 'cadastros'::text])) |
| `system_metrics` | `id` | PK; default gen_random_uuid() |
| `system_metrics` | `collected_at` | default now() |
| `system_metrics` | `metrics` | default '{}'::jsonb |
| `technical_conversations` | `id` | PK; default gen_random_uuid() |
| `technical_conversations` | `user_id` | obrigatório |
| `technical_conversations` | `title` | default 'Nova |
| `technical_conversations` | `created_at` | default now() |
| `technical_conversations` | `updated_at` | default now() |
| `technical_documents` | `id` | PK; default gen_random_uuid() |
| `technical_documents` | `technical_sheet_id` | FK → technical_sheets.id on delete cascade |
| `technical_documents` | `title` | obrigatório |
| `technical_documents` | `file_url` | obrigatório |
| `technical_documents` | `file_name` | obrigatório |
| `technical_documents` | `file_size` | default 0 |
| `technical_documents` | `file_type` | default 'application/pdf'::text |
| `technical_documents` | `version` | default 1 |
| `technical_documents` | `is_current` | default true |
| `technical_documents` | `status` | default 'pending'::text |
| `technical_documents` | `created_at` | default now() |
| `technical_documents` | `updated_at` | default now() |
| `technical_documents` | `(tabela)` | constraint technical_documents_status_check CHECK (status = ANY (ARRAY['pending'::text, 'approved'::text, 'rejected'::text])) |
| `technical_message_feedback` | `id` | PK; default gen_random_uuid() |
| `technical_message_feedback` | `message_id` | obrigatório; FK → technical_messages.id on delete cascade |
| `technical_message_feedback` | `user_id` | obrigatório; FK → users.id on delete cascade |
| `technical_message_feedback` | `rating` | obrigatório |
| `technical_message_feedback` | `created_at` | default now() |
| `technical_message_feedback` | `updated_at` | default now() |
| `technical_message_feedback` | `(tabela)` | constraint technical_message_feedback_rating_check CHECK (rating = ANY (ARRAY['up'::text, 'down'::text])) |
| `technical_message_feedback` | `(tabela)` | constraint technical_message_feedback_um_voto_por_usuario UNIQUE (message_id, user_id) |
| `technical_messages` | `id` | PK; default gen_random_uuid() |
| `technical_messages` | `conversation_id` | obrigatório; FK → technical_conversations.id on delete cascade |
| `technical_messages` | `role` | obrigatório |
| `technical_messages` | `content` | obrigatório |
| `technical_messages` | `created_at` | default now() |
| `technical_messages` | `(tabela)` | constraint technical_messages_role_check CHECK (role = ANY (ARRAY['user'::text, 'assistant'::text])) |
| `technical_sheet_audit` | `id` | PK; default gen_random_uuid() |
| `technical_sheet_audit` | `technical_sheet_id` | FK → technical_sheets.id on delete cascade |
| `technical_sheet_audit` | `user_id` | FK → users.id |
| `technical_sheet_audit` | `action` | obrigatório |
| `technical_sheet_audit` | `created_at` | default now() |
| `technical_sheet_audit_logs` | `id` | PK; default gen_random_uuid() |
| `technical_sheet_audit_logs` | `technical_sheet_id` | FK → technical_sheets.id on delete cascade |
| `technical_sheet_audit_logs` | `user_id` | FK → users.id |
| `technical_sheet_audit_logs` | `action` | obrigatório |
| `technical_sheet_audit_logs` | `created_at` | default now() |
| `technical_sheet_checklist_progress` | `technical_sheet_id` | obrigatório; FK → technical_sheets.id on delete cascade |
| `technical_sheet_checklist_progress` | `user_id` | obrigatório; FK → users.id on delete cascade |
| `technical_sheet_checklist_progress` | `completed_items` | default '{}'::text[] |
| `technical_sheet_checklist_progress` | `updated_at` | default now() |
| `technical_sheet_checklist_progress` | `(tabela)` | constraint technical_sheet_checklist_progress_pkey PRIMARY KEY (technical_sheet_id, user_id) |
| `technical_sheet_favorites` | `id` | PK; default gen_random_uuid() |
| `technical_sheet_favorites` | `user_id` | FK → users.id on delete cascade |
| `technical_sheet_favorites` | `technical_sheet_id` | FK → technical_sheets.id on delete cascade |
| `technical_sheet_favorites` | `created_at` | default now() |
| `technical_sheet_favorites` | `(tabela)` | constraint technical_sheet_favorites_user_id_technical_sheet_id_key UNIQUE (user_id, technical_sheet_id) |
| `technical_sheet_materials` | `id` | PK; default gen_random_uuid() |
| `technical_sheet_materials` | `technical_sheet_id` | obrigatório; FK → technical_sheets.id on delete cascade |
| `technical_sheet_materials` | `name` | obrigatório |
| `technical_sheet_materials` | `created_at` | default now() |
| `technical_sheet_materials` | `inventory_item_id` | FK → inventory_items.id on delete set null |
| `technical_sheet_steps` | `id` | PK; default gen_random_uuid() |
| `technical_sheet_steps` | `technical_sheet_id` | obrigatório; FK → technical_sheets.id on delete cascade |
| `technical_sheet_steps` | `step_number` | obrigatório |
| `technical_sheet_steps` | `title` | obrigatório |
| `technical_sheet_steps` | `description` | obrigatório |
| `technical_sheet_steps` | `created_at` | default now() |
| `technical_sheet_tips` | `id` | PK; default gen_random_uuid() |
| `technical_sheet_tips` | `technical_sheet_id` | obrigatório; FK → technical_sheets.id on delete cascade |
| `technical_sheet_tips` | `tip_type` | default 'tip'::text |
| `technical_sheet_tips` | `content` | obrigatório |
| `technical_sheet_tips` | `created_at` | default now() |
| `technical_sheet_versions` | `id` | PK; default gen_random_uuid() |
| `technical_sheet_versions` | `sheet_id` | obrigatório; FK → technical_sheets.id on delete cascade |
| `technical_sheet_versions` | `version_number` | obrigatório |
| `technical_sheet_versions` | `data` | obrigatório |
| `technical_sheet_versions` | `created_by` | FK → users.id |
| `technical_sheet_versions` | `created_at` | default now() |
| `technical_sheets` | `id` | PK; default gen_random_uuid() |
| `technical_sheets` | `technique_id` | obrigatório; FK → techniques.id |
| `technical_sheets` | `product_category_id` | FK → product_categories.id |
| `technical_sheets` | `material_id` | FK → materials.id |
| `technical_sheets` | `title` | obrigatório |
| `technical_sheets` | `recommended_machine_id` | FK → machines.id |
| `technical_sheets` | `is_active` | default true |
| `technical_sheets` | `created_by` | FK → users.id |
| `technical_sheets` | `updated_by` | FK → users.id |
| `technical_sheets` | `created_at` | default now() |
| `technical_sheets` | `updated_at` | default now() |
| `technical_sheets` | `machine_settings` | default '{}'::jsonb |
| `technical_sheets` | `version` | default 1 |
| `technical_sheets` | `settings_ranges` | default '{}'::jsonb |
| `technical_sheets` | `quality_checklist` | default '[]'::jsonb |
| `technical_sheets` | `consumables` | default '[]'::jsonb |
| `technical_sheets` | `status` | default 'draft'::sheet_status |
| `technical_sheets` | `view_count` | default 0 |
| `technical_sheets` | `ink_id` | FK → production_inks.id |
| `technical_sheets` | `machine_setting_profile_id` | FK → machine_setting_profiles.id |
| `technical_sheets` | `(tabela)` | constraint technical_sheets_coats_check CHECK (coats IS NULL OR coats >= 1 AND coats <= 10) |
| `technical_sheets` | `(tabela)` | constraint technical_sheets_flash_cure_temperature_c_check CHECK (flash_cure_temperature_c IS NULL OR flash_cure_temperature_c >= 0::numeric AND flash_cure_temperature_c <= 300::numeric) |
| `technical_sheets` | `(tabela)` | constraint technical_sheets_gifts_product_id_check CHECK (gifts_product_id IS NULL OR char_length(btrim(gifts_product_id)) >= 1 AND char_length(btrim(gifts_product_id)) <= 64) |
| `technical_sheets` | `(tabela)` | constraint technical_sheets_screen_mesh_count_check CHECK (screen_mesh_count IS NULL OR screen_mesh_count >= 10 AND screen_mesh_count <= 200) |
| `technical_sheets` | `(tabela)` | constraint technical_sheets_screen_size_check CHECK (screen_size IS NULL OR screen_size ~ '^[0-9]{1,3}x[0-9]{1,3}$'::text) |
| `technical_sheets` | `(tabela)` | constraint technical_sheets_squeegee_edge_check CHECK (squeegee_edge IS NULL OR (squeegee_edge = ANY (ARRAY['reto'::text, 'chanfrado'::text]))) |
| `technical_sheets` | `(tabela)` | constraint technical_sheets_squeegee_length_cm_check CHECK (squeegee_length_cm IS NULL OR squeegee_length_cm > 0::numeric AND squeegee_length_cm <= 200::numeric) |
| `technical_sheets` | `(tabela)` | constraint technical_sheets_squeegee_shore_check CHECK (squeegee_shore IS NULL OR squeegee_shore >= 40 AND squeegee_shore <= 100) |
| `technical_sheets` | `(tabela)` | constraint technical_sheets_squeegee_type_check CHECK (squeegee_type IS NULL OR (squeegee_type = ANY (ARRAY['madeira'::text, 'aluminio'::text]))) |
| `technical_sheets` | `(tabela)` | constraint technical_sheets_uv_conveyor_speed_level_check CHECK (uv_conveyor_speed_level IS NULL OR uv_conveyor_speed_level >= 1 AND uv_conveyor_speed_level <= 10) |
| `technical_sheets` | `(tabela)` | constraint technical_sheets_uv_conveyor_temperature_c_check CHECK (uv_conveyor_temperature_c IS NULL OR uv_conveyor_temperature_c >= 0::numeric AND uv_conveyor_temperature_c <= 300::numeric) |
| `techniques` | `id` | PK |
| `techniques` | `name` | obrigatório |
| `techniques` | `short_name` | obrigatório |
| `techniques` | `color` | default '#3b82f6'::text |
| `techniques` | `setup_time` | default 10 |
| `techniques` | `created_at` | default now() |
| `techniques` | `low_threshold` | default 30 |
| `techniques` | `medium_threshold` | default 70 |
| `techniques` | `high_threshold` | default 90 |
| `telemetry_traces` | `id` | PK; default gen_random_uuid() |
| `telemetry_traces` | `trace_id` | obrigatório |
| `telemetry_traces` | `span_id` | obrigatório |
| `telemetry_traces` | `name` | obrigatório |
| `telemetry_traces` | `service_name` | obrigatório |
| `telemetry_traces` | `created_at` | default now() |
| `tpm_execution_alerts` | `id` | PK; default gen_random_uuid() |
| `tpm_execution_alerts` | `execution_id` | obrigatório; FK → maintenance_records.id on delete cascade |
| `tpm_execution_alerts` | `alert_type` | obrigatório |
| `tpm_execution_alerts` | `severity` | default 'warning'::text |
| `tpm_execution_alerts` | `evidence_urls` | default '{}'::text[] |
| `tpm_execution_alerts` | `resolved` | default false |
| `tpm_execution_alerts` | `created_at` | default now() |
| `tpm_execution_alerts` | `is_critical` | default false |
| `tpm_execution_audit_logs` | `id` | PK; default gen_random_uuid() |
| `tpm_execution_audit_logs` | `execution_id` | obrigatório; FK → maintenance_records.id on delete cascade |
| `tpm_execution_audit_logs` | `changed_by` | FK → users.id |
| `tpm_execution_audit_logs` | `field_name` | obrigatório |
| `tpm_execution_audit_logs` | `created_at` | default now() |
| `tpm_execution_parts` | `id` | PK; default gen_random_uuid() |
| `tpm_execution_parts` | `execution_id` | FK → maintenance_records.id on delete cascade |
| `tpm_execution_parts` | `part_name` | obrigatório |
| `tpm_execution_parts` | `quantity` | default 1 |
| `tpm_execution_parts` | `unit` | default 'un'::text |
| `tpm_execution_parts` | `created_at` | default now() |
| `tpm_execution_supplies` | `id` | PK; default gen_random_uuid() |
| `tpm_execution_supplies` | `execution_id` | obrigatório; FK → maintenance_records.id on delete cascade |
| `tpm_execution_supplies` | `name` | obrigatório |
| `tpm_execution_supplies` | `quantity` | obrigatório |
| `tpm_execution_supplies` | `alternative_used` | default false |
| `tpm_execution_supplies` | `created_at` | default now() |
| `tpm_executions` | `id` | PK; default gen_random_uuid() |
| `tpm_executions` | `schedule_id` | FK → maintenance_schedules.id on delete cascade |
| `tpm_executions` | `machine_id` | FK → machines.id on delete cascade |
| `tpm_executions` | `technician_id` | FK → users.id |
| `tpm_executions` | `started_at` | default now() |
| `tpm_executions` | `status` | default 'in_progress'::text |
| `tpm_executions` | `created_at` | default now() |
| `tpm_executions` | `updated_at` | default now() |
| `tpm_executions` | `technical_sheet_id` | FK → technical_sheets.id |
| `tpm_executions` | `adjustment_parameters` | default '{}'::jsonb |
| `tpm_executions` | `quality_checklist_results` | default '[]'::jsonb |
| `tpm_executions` | `failure_risk_detected` | default false |
| `tpm_notification_logs` | `id` | PK; default gen_random_uuid() |
| `tpm_notification_logs` | `machine_id` | FK → machines.id on delete set null |
| `tpm_notification_logs` | `user_id` | FK → users.id on delete set null |
| `tpm_notification_logs` | `channel` | obrigatório |
| `tpm_notification_logs` | `severity` | obrigatório |
| `tpm_notification_logs` | `status` | obrigatório |
| `tpm_notification_logs` | `sent_at` | default now() |
| `tpm_notification_logs` | `retry_attempts` | default 0 |
| `tpm_notification_logs` | `(tabela)` | constraint tpm_notification_logs_status_check CHECK (status = ANY (ARRAY['success'::text, 'failure'::text, 'provider_not_configured'::text])) |
| `tpm_notification_queue` | `id` | PK; default gen_random_uuid() |
| `tpm_notification_queue` | `machine_id` | FK → machines.id on delete cascade |
| `tpm_notification_queue` | `template_id` | FK → tpm_notification_templates_published.id |
| `tpm_notification_queue` | `channel` | obrigatório |
| `tpm_notification_queue` | `severity` | obrigatório |
| `tpm_notification_queue` | `recipient` | obrigatório |
| `tpm_notification_queue` | `payload` | default '{}'::jsonb |
| `tpm_notification_queue` | `status` | default 'pending'::text |
| `tpm_notification_queue` | `retry_count` | default 0 |
| `tpm_notification_queue` | `max_retries` | default 3 |
| `tpm_notification_queue` | `next_retry_at` | default now() |
| `tpm_notification_queue` | `created_at` | default now() |
| `tpm_notification_templates` | `id` | PK; default gen_random_uuid() |
| `tpm_notification_templates` | `channel` | obrigatório |
| `tpm_notification_templates` | `severity` | obrigatório |
| `tpm_notification_templates` | `template_body` | obrigatório |
| `tpm_notification_templates` | `is_active` | default true |
| `tpm_notification_templates` | `created_at` | default now() |
| `tpm_notification_templates` | `updated_at` | default now() |
| `tpm_notification_templates` | `status` | default 'published'::text |
| `tpm_notification_templates` | `(tabela)` | constraint tpm_notification_templates_channel_check CHECK (channel = ANY (ARRAY['email'::text, 'whatsapp'::text, 'push'::text])) |
| `tpm_notification_templates` | `(tabela)` | constraint tpm_notification_templates_severity_check CHECK (severity = ANY (ARRAY['upcoming'::text, 'due'::text, 'overdue'::text, 'critical'::text])) |
| `tpm_notification_templates` | `(tabela)` | constraint tpm_notification_templates_status_check CHECK (status = ANY (ARRAY['draft'::text, 'published'::text])) |
| `tpm_notification_templates_published` | `id` | PK; default gen_random_uuid() |
| `tpm_notification_templates_published` | `template_id` | FK → tpm_notification_templates.id on delete cascade |
| `tpm_notification_templates_published` | `channel` | obrigatório |
| `tpm_notification_templates_published` | `severity` | obrigatório |
| `tpm_notification_templates_published` | `template_body` | obrigatório |
| `tpm_notification_templates_published` | `published_at` | default now() |
| `tpm_parameter_alerts` | `id` | PK; default gen_random_uuid() |
| `tpm_parameter_alerts` | `execution_id` | FK → maintenance_records.id on delete cascade |
| `tpm_parameter_alerts` | `parameter_name` | obrigatório |
| `tpm_parameter_alerts` | `severity` | default 'warning'::text |
| `tpm_parameter_alerts` | `is_resolved` | default false |
| `tpm_parameter_alerts` | `created_at` | default now() |
| `tpm_parameter_alerts` | `risk_level` | default 'medium'::text |
| `tpm_parameter_alerts` | `is_critical` | default false |
| `tpm_severity_configs` | `id` | PK; default gen_random_uuid() |
| `tpm_severity_configs` | `machine_id` | FK → machines.id on delete cascade |
| `tpm_severity_configs` | `severity` | obrigatório |
| `tpm_severity_configs` | `days_threshold` | default 0 |
| `tpm_severity_configs` | `is_enabled` | default true |
| `tpm_severity_configs` | `created_at` | default now() |
| `tpm_severity_configs` | `updated_at` | default now() |
| `tpm_severity_configs` | `(tabela)` | constraint tpm_severity_configs_machine_id_severity_key UNIQUE (machine_id, severity) |
| `tpm_severity_configs` | `(tabela)` | constraint tpm_severity_configs_severity_check CHECK (severity = ANY (ARRAY['upcoming'::text, 'due'::text, 'overdue'::text, 'critical'::text])) |
| `user_devices` | `id` | PK; default gen_random_uuid() |
| `user_devices` | `user_id` | obrigatório |
| `user_devices` | `device_fingerprint` | obrigatório |
| `user_devices` | `device_type` | default 'desktop'::text |
| `user_devices` | `is_trusted` | default false |
| `user_devices` | `first_seen_at` | default now() |
| `user_devices` | `last_seen_at` | default now() |
| `user_devices` | `created_at` | default now() |
| `user_favorites` | `id` | PK; default gen_random_uuid() |
| `user_favorites` | `user_id` | obrigatório; único; FK → users.id on delete cascade |
| `user_favorites` | `favorites` | default '[]'::jsonb |
| `user_favorites` | `created_at` | default now() |
| `user_favorites` | `updated_at` | default now() |
| `user_favorites` | `(tabela)` | constraint user_favorites_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE |
| `user_mfa_settings` | `id` | PK; default gen_random_uuid() |
| `user_mfa_settings` | `user_id` | obrigatório; único; FK → users.id on delete cascade |
| `user_mfa_settings` | `totp_enabled` | default false |
| `user_mfa_settings` | `created_at` | default now() |
| `user_mfa_settings` | `updated_at` | default now() |
| `user_mfa_settings` | `(tabela)` | constraint user_mfa_settings_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE |
| `user_notification_settings` | `id` | PK; default gen_random_uuid() |
| `user_notification_settings` | `user_id` | obrigatório; único; FK → users.id on delete cascade |
| `user_notification_settings` | `email_enabled` | default true |
| `user_notification_settings` | `push_enabled` | default true |
| `user_notification_settings` | `whatsapp_enabled` | default false |
| `user_notification_settings` | `notification_types` | default ARRAY['upcoming'::text |
| `user_notification_settings` | `machine_filters` | default ARRAY[]::uuid[] |
| `user_notification_settings` | `created_at` | default now() |
| `user_notification_settings` | `updated_at` | default now() |
| `user_notification_settings` | `event_configs` | default '{"awaiting_correction": |
| `user_notification_settings` | `(tabela)` | constraint user_notification_settings_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE |
| `user_roles` | `id` | PK; default gen_random_uuid() |
| `user_roles` | `user_id` | obrigatório; FK → profiles.id on delete cascade |
| `user_roles` | `role` | default 'operator'::app_role |
| `user_roles` | `created_at` | default now() |
| `user_roles` | `is_active` | default true |
| `user_roles` | `(tabela)` | constraint user_roles_user_id_role_key UNIQUE (user_id, role) |
| `webhook_deliveries` | `id` | PK; default gen_random_uuid() |
| `webhook_deliveries` | `endpoint_id` | obrigatório; FK → webhook_endpoints.id on delete cascade |
| `webhook_deliveries` | `evento` | obrigatório |
| `webhook_deliveries` | `payload` | obrigatório |
| `webhook_deliveries` | `status` | default 'pendente'::text |
| `webhook_deliveries` | `tentativas` | default 0 |
| `webhook_deliveries` | `proxima_tentativa` | default now() |
| `webhook_deliveries` | `created_at` | default now() |
| `webhook_deliveries` | `(tabela)` | constraint webhook_deliveries_status_check CHECK (status = ANY (ARRAY['pendente'::text, 'tentando'::text, 'entregue'::text, 'falhou'::text])) |
| `webhook_endpoints` | `id` | PK; default gen_random_uuid() |
| `webhook_endpoints` | `nome` | obrigatório |
| `webhook_endpoints` | `url` | obrigatório |
| `webhook_endpoints` | `eventos` | default ARRAY['job.status_changed'::text] |
| `webhook_endpoints` | `ativo` | default true |
| `webhook_endpoints` | `segredo` | default encode(gen_random_bytes(24) |
| `webhook_endpoints` | `criado_por` | default auth.uid() |
| `webhook_endpoints` | `created_at` | default now() |
| `webhook_endpoints` | `updated_at` | default now() |
| `webhook_endpoints` | `(tabela)` | constraint webhook_endpoints_url_check CHECK (url ~* '^https://'::text) |
| `webhook_logs` | `id` | PK; default gen_random_uuid() |
| `webhook_logs` | `source` | obrigatório |
| `webhook_logs` | `event` | obrigatório |
| `webhook_logs` | `created_at` | default now() |

## D. Automações no banco (triggers e funções — regras que rodam sozinhas; banco real, snapshot de 2026-12-24T13:45:21Z)

| Trigger | Quando | Tabela | Executa | Condição |
|---|---|---|---|---|
| update_abc_activities_updated_at | BEFORE UPDATE | `abc_activities` | `update_updated_at_column` |  |
| update_abc_activity_rates_updated_at | BEFORE UPDATE | `abc_activity_rates` | `update_updated_at_column` |  |
| update_abc_cost_pools_updated_at | BEFORE UPDATE | `abc_cost_pools` | `update_updated_at_column` |  |
| trg_normalize_functions_base_url | BEFORE INSERT OR UPDATE | `app_private.runtime_config` | `app_private.normalize_functions_base_url` |  |
| audit_log_no_delete | BEFORE DELETE | `audit_log` | `audit_log_immutable` |  |
| audit_log_no_update | BEFORE UPDATE | `audit_log` | `audit_log_immutable` |  |
| tr_audit_log_hashing | BEFORE INSERT | `audit_log` | `process_audit_log_hashing` |  |
| trg_autonomous_templates_updated_at | BEFORE UPDATE | `autonomous_checklist_templates` | `tg_autonomous_touch_updated_at` |  |
| trg_autonomous_checks_updated_at | BEFORE UPDATE | `autonomous_maintenance_checks` | `tg_autonomous_touch_updated_at` |  |
| update_bitrix24_field_mappings_updated_at | BEFORE UPDATE | `bitrix24_field_mappings` | `update_updated_at_column` |  |
| update_bitrix24_oauth_tokens_updated_at | BEFORE UPDATE | `bitrix24_oauth_tokens` | `update_updated_at_column` |  |
| tr_update_business_config_timestamp | BEFORE UPDATE | `business_config` | `update_updated_at_column` |  |
| trg_sync_fornecedor_componente | AFTER INSERT OR UPDATE OF nome, papeis | `cadastros_espelho` | `sincronizar_fornecedor_componente` |  |
| trg_sync_nome_transportadora | AFTER INSERT OR UPDATE OF nome | `cadastros_espelho` | `sincronizar_nome_transportadora` |  |
| update_cron_p95_daily_updated_at | BEFORE UPDATE | `cron_p95_daily` | `update_updated_at_column` |  |
| update_dashboard_layouts_updated_at | BEFORE UPDATE | `dashboard_layouts` | `update_updated_at_column` |  |
| update_dashboard_presets_updated_at | BEFORE UPDATE | `dashboard_presets` | `update_updated_at_column` |  |
| update_energy_targets_updated_at | BEFORE UPDATE | `energy_targets` | `update_updated_at_column` |  |
| trg_fp_evento_decisao | AFTER UPDATE | `first_piece_approvals` | `fp_evento_primeira_peca` |  |
| trg_fp_evento_registro | AFTER INSERT | `first_piece_approvals` | `fp_evento_primeira_peca` |  |
| trg_fp_validar_decisao | BEFORE UPDATE | `first_piece_approvals` | `fp_validar_decisao_primeira_peca` |  |
| trg_fp_validar_registro | BEFORE INSERT | `first_piece_approvals` | `fp_validar_registro_primeira_peca` |  |
| update_geo_blocking_rules_updated_at | BEFORE UPDATE | `geo_blocking_rules` | `update_updated_at_column` |  |
| tr_calculate_days_of_supply | BEFORE INSERT OR UPDATE | `inventory_items` | `calculate_days_of_supply` |  |
| tr_rollback_inventory_stock | BEFORE DELETE | `inventory_movements` | `rollback_inventory_stock` |  |
| tr_update_inventory_stock | AFTER INSERT | `inventory_movements` | `update_inventory_stock` |  |
| tr_validate_inventory_stock | BEFORE INSERT | `inventory_movements` | `validate_inventory_stock` |  |
| trigger_validate_stock_movement | BEFORE INSERT | `inventory_movements` | `validate_stock_before_movement` |  |
| audit_jobs | AFTER INSERT OR DELETE OR UPDATE | `jobs` | `audit_trigger_func` |  |
| on_job_finished_promote | AFTER UPDATE OF status | `jobs` | `trigger_auto_promotion` | `new.status = 'finished'::text AND old.status <> 'finished'::text` |
| tr_audit_job_status | AFTER UPDATE | `jobs` | `audit_job_status_change` |  |
| trg_fast_evento_gravacao_concluida | AFTER UPDATE | `jobs` | `fast_evento_gravacao_concluida` |  |
| trg_fast_evento_reposicao_criada | AFTER INSERT | `jobs` | `fast_evento_reposicao_criada` |  |
| trg_fp_exigir_aprovacao_para_concluir | BEFORE UPDATE | `jobs` | `fp_exigir_aprovacao_para_concluir` |  |
| trg_job_cancelled_hold_packaging | AFTER UPDATE OF status | `jobs` | `on_job_cancelled_hold_packaging` |  |
| trg_on_job_finished_create_packaging_task | AFTER UPDATE | `jobs` | `on_job_finished_create_packaging_task` |  |
| trg_validar_transicao_status_os | BEFORE UPDATE OF status | `jobs` | `app_private.validar_transicao_status_os` |  |
| trg_validate_job_cancel_reason | BEFORE INSERT OR UPDATE OF status, cancel_reason | `jobs` | `validate_job_cancel_reason` |  |
| trg_validate_job_delete_allowed | BEFORE DELETE | `jobs` | `validate_job_delete_allowed` |  |
| trg_validate_job_external_ref | BEFORE INSERT OR UPDATE | `jobs` | `validate_job_external_ref_imutavel` |  |
| trg_validate_job_rework_depth | BEFORE INSERT OR UPDATE OF parent_job_id | `jobs` | `validate_job_rework_depth` |  |
| trg_validate_job_technical_sheet | BEFORE INSERT OR UPDATE OF technical_sheet_id, technique_id | `jobs` | `validate_job_technical_sheet` |  |
| trg_webhook_job_status | AFTER UPDATE OF status | `jobs` | `notificar_webhook_status_job` |  |
| trigger_check_job_overlap | BEFORE INSERT OR UPDATE | `jobs` | `check_job_overlap` |  |
| trigger_log_job_status_change | AFTER UPDATE | `jobs` | `log_job_status_change` |  |
| update_jobs_updated_at | BEFORE UPDATE | `jobs` | `update_updated_at_column` |  |
| update_login_lockouts_updated_at | BEFORE UPDATE | `login_lockouts` | `update_updated_at_column` |  |
| audit_lot_components | AFTER INSERT OR DELETE OR UPDATE | `lot_components` | `audit_trigger_func` |  |
| trg_lot_movements_performed_by | BEFORE INSERT | `lot_movements` | `trg_lot_movements_performed_by` |  |
| audit_lot_quality_inspections | AFTER INSERT OR DELETE OR UPDATE | `lot_quality_inspections` | `audit_trigger_func` |  |
| update_machine_setting_profiles_updated_at | BEFORE UPDATE | `machine_setting_profiles` | `update_updated_at_column` |  |
| tr_audit_machine_changes | AFTER UPDATE | `machines` | `audit_machine_changes` |  |
| on_maintenance_alert_insert | AFTER INSERT | `maintenance_alerts` | `trigger_send_tpm_email` |  |
| update_maintenance_checklists_updated_at | BEFORE UPDATE | `maintenance_checklists` | `update_updated_at_column` |  |
| tr_maintenance_correction_notification | AFTER UPDATE | `maintenance_records` | `handle_maintenance_correction_notification` |  |
| trg_freeze_tpm_execution_on_approval | AFTER INSERT OR UPDATE OF status | `maintenance_records` | `freeze_tpm_execution_on_approval` |  |
| trg_notify_tpm_email | AFTER UPDATE OF status | `maintenance_records` | `notify_tpm_email` |  |
| trigger_audit_tpm_execution | AFTER UPDATE | `maintenance_records` | `audit_tpm_execution_changes` |  |
| trigger_save_checklist_snapshot | BEFORE UPDATE | `maintenance_records` | `save_tpm_checklist_snapshot` | `old.status = 'in_progress'::text AND (new.status = ANY (ARRAY['completed'::text, 'approved'::text]))` |
| audit_maintenance_schedules | AFTER INSERT OR DELETE OR UPDATE | `maintenance_schedules` | `audit_trigger_func` |  |
| update_maintenance_schedules_updated_at | BEFORE UPDATE | `maintenance_schedules` | `update_updated_at_column` |  |
| update_materials_updated_at | BEFORE UPDATE | `materials` | `update_updated_at_column` |  |
| update_operator_goals_updated_at | BEFORE UPDATE | `operator_goals` | `update_updated_at_column` |  |
| update_operator_skills_updated_at | BEFORE UPDATE | `operator_skills` | `update_updated_at_column` |  |
| trg_pkg_checklist_items_updated_at | BEFORE UPDATE | `packaging_checklist_items` | `update_updated_at_column` |  |
| trg_audit_packaging_defects | AFTER INSERT OR DELETE OR UPDATE | `packaging_defects` | `audit_trigger_func` |  |
| trg_notify_packaging_defect_critical | AFTER INSERT | `packaging_defects` | `notify_packaging_defect_critical` |  |
| trg_packaging_defect_create_rework | AFTER INSERT | `packaging_defects` | `on_packaging_defect_create_rework_job` |  |
| trg_packaging_defects_updated_at | BEFORE UPDATE | `packaging_defects` | `update_updated_at_column` |  |
| trg_packaging_settings_updated_at | BEFORE UPDATE | `packaging_settings` | `update_updated_at_column` |  |
| trg_packaging_sla_overrides_updated_at | BEFORE UPDATE | `packaging_sla_overrides` | `update_updated_at_column` |  |
| trg_audit_packaging_task_checklist | AFTER INSERT OR DELETE OR UPDATE | `packaging_task_checklist` | `audit_trigger_func` |  |
| trg_pkg_task_checklist_updated_at | BEFORE UPDATE | `packaging_task_checklist` | `update_updated_at_column` |  |
| trg_audit_packaging_tasks | AFTER INSERT OR DELETE OR UPDATE | `packaging_tasks` | `audit_trigger_func` |  |
| trg_enforce_pkg_checklist | BEFORE UPDATE | `packaging_tasks` | `enforce_packaging_checklist_before_ship` |  |
| trg_fast_evento_manuseio_concluido | AFTER UPDATE | `packaging_tasks` | `fast_evento_manuseio_concluido` |  |
| trg_notify_packaging_task_created | AFTER INSERT | `packaging_tasks` | `notify_packaging_task_created` |  |
| trg_packaging_ready_create_shipment | AFTER UPDATE | `packaging_tasks` | `on_packaging_ready_create_shipment` |  |
| trg_packaging_tasks_updated_at | BEFORE UPDATE | `packaging_tasks` | `update_updated_at_column` |  |
| trg_validate_packaging_loss_reason | BEFORE INSERT OR UPDATE OF rejected_quantity, received_quantity, loss_reason | `packaging_tasks` | `validate_packaging_loss_reason` |  |
| update_product_categories_updated_at | BEFORE UPDATE | `product_categories` | `update_updated_at_column` |  |
| update_production_inks_updated_at | BEFORE UPDATE | `production_inks` | `update_updated_at_column` |  |
| trg_fast_evento_perda_registrada | AFTER INSERT | `production_losses` | `fast_evento_perda_registrada` |  |
| trg_production_losses_contador | AFTER INSERT | `production_losses` | `production_losses_aplicar_contador` |  |
| trg_production_lots_audit | BEFORE UPDATE | `production_lots` | `trg_production_lots_audit` |  |
| update_production_lots_updated_at | BEFORE UPDATE | `production_lots` | `update_updated_at_column` |  |
| tr_audit_profile_change | AFTER UPDATE | `profiles` | `audit_profile_change` |  |
| update_profiles_updated_at | BEFORE UPDATE | `profiles` | `update_updated_at_column` |  |
| update_push_subscriptions_updated_at | BEFORE UPDATE | `push_subscriptions` | `update_updated_at_column` |  |
| update_report_templates_updated_at | BEFORE UPDATE | `report_templates` | `update_updated_at_column` |  |
| update_role_permissions_updated_at | BEFORE UPDATE | `role_permissions` | `update_updated_at_column` |  |
| security_events_limita_severidade_do_cliente | BEFORE INSERT | `security_events` | `security_events_limita_severidade_do_cliente` |  |
| update_shift_checklist_templates_updated_at | BEFORE UPDATE | `shift_checklist_templates` | `update_updated_at_column` |  |
| trg_shift_handovers_valida_links | BEFORE INSERT OR UPDATE OF context_links | `shift_handovers` | `shift_handovers_valida_links` |  |
| update_shift_handovers_updated_at | BEFORE UPDATE | `shift_handovers` | `update_updated_at_column` |  |
| update_shift_pending_tasks_updated_at | BEFORE UPDATE | `shift_pending_tasks` | `update_updated_at_column` |  |
| audit_shipments_trigger | AFTER INSERT OR DELETE OR UPDATE | `shipments` | `audit_logistics_changes` |  |
| trg_prevent_hold_shipment_update | BEFORE UPDATE | `shipments` | `preventdefault_hold_shipment_update` |  |
| update_shipments_updated_at | BEFORE UPDATE | `shipments` | `update_updated_at_column` |  |
| audit_shipping_providers_trigger | AFTER INSERT OR DELETE OR UPDATE | `shipping_providers` | `audit_logistics_changes` |  |
| update_shipping_providers_updated_at | BEFORE UPDATE | `shipping_providers` | `update_updated_at_column` |  |
| update_spc_control_parameters_updated_at | BEFORE UPDATE | `spc_control_parameters` | `update_updated_at_column` |  |
| enforce_bucket_name_length_trigger | BEFORE INSERT OR UPDATE OF name | `storage.buckets` | `storage.enforce_bucket_name_length` |  |
| enforce_versioning_status_transition | BEFORE UPDATE OF versioning_status | `storage.buckets` | `storage.enforce_versioning_status_transition` |  |
| protect_active_lifecycle_states | BEFORE DELETE | `storage.buckets` | `storage.protect_active_lifecycle_states` |  |
| protect_bucket_control_insert | BEFORE INSERT | `storage.buckets` | `storage.protect_bucket_control_columns` |  |
| protect_bucket_control_update | BEFORE UPDATE OF lifecycle_configuration, lifecycle_configuration_generation | `storage.buckets` | `storage.protect_bucket_control_columns` |  |
| protect_bucket_control_update_role | AFTER UPDATE OF lifecycle_configuration, lifecycle_configuration_generation | `storage.buckets` | `storage.enforce_bucket_lifecycle_service_role` |  |
| protect_buckets_delete | BEFORE DELETE | `storage.buckets` | `storage.protect_delete` |  |
| wake_lifecycle_on_policy_write | AFTER INSERT OR UPDATE OF lifecycle_configuration_generation | `storage.buckets` | `storage.wake_lifecycle_state` |  |
| wake_lifecycle_on_versioning_enable | AFTER UPDATE OF versioning_status | `storage.buckets` | `storage.wake_lifecycle_state` | `new.lifecycle_configuration IS NOT NULL` |
| protect_objects_delete | BEFORE DELETE | `storage.objects` | `storage.protect_delete` |  |
| update_objects_updated_at | BEFORE UPDATE | `storage.objects` | `storage.update_updated_at_column` |  |
| update_technical_conversations_updated_at | BEFORE UPDATE | `technical_conversations` | `update_updated_at_column` |  |
| update_technical_documents_updated_at | BEFORE UPDATE | `technical_documents` | `update_updated_at_column` |  |
| tr_touch_technical_sheet_checklist_progress | BEFORE UPDATE | `technical_sheet_checklist_progress` | `update_updated_at_column` |  |
| on_technical_sheet_save | AFTER INSERT OR UPDATE | `technical_sheets` | `create_technical_sheet_version` |  |
| tr_audit_technical_sheets | AFTER INSERT OR DELETE OR UPDATE | `technical_sheets` | `audit_technical_sheet_changes` |  |
| tr_increment_tech_sheet_version | BEFORE UPDATE | `technical_sheets` | `increment_technical_sheet_version` |  |
| update_technical_sheets_updated_at | BEFORE UPDATE | `technical_sheets` | `update_updated_at_column` |  |
| on_tpm_execution_alert | AFTER INSERT | `tpm_execution_alerts` | `notify_loss_risk` |  |
| set_tpm_executions_updated_at | BEFORE UPDATE | `tpm_executions` | `handle_tpm_updated_at` |  |
| tr_parameter_alert_notification | AFTER INSERT | `tpm_parameter_alerts` | `handle_parameter_alert_notification` |  |
| update_user_favorites_updated_at | BEFORE UPDATE | `user_favorites` | `update_updated_at_column` |  |
| update_user_notification_settings_updated_at | BEFORE UPDATE | `user_notification_settings` | `update_updated_at_column` |  |
| tr_audit_role_changes | AFTER INSERT OR UPDATE | `user_roles` | `log_role_changes` |  |
| trg_log_security_violation | AFTER INSERT OR DELETE OR UPDATE | `user_roles` | `log_security_violation` |  |
| trg_webhook_endpoints_updated | BEFORE UPDATE | `webhook_endpoints` | `tocar_updated_at_webhook` |  |

Erros lançados por funções SQL (`RAISE EXCEPTION` = regra de negócio no banco):

| Função | Mensagem | Origem |
|---|---|---|
| `agendar_sync` | Sem permissao para agendar sincronizacao. | `docs/contexto/supabase/functions/public/agendar_sync__cd67b2894f98f5d9.sql` |
| `agendar_sync` | Horario invalido: % | `docs/contexto/supabase/functions/public/agendar_sync__cd67b2894f98f5d9.sql` |
| `agendar_sync` | Integracao invalida: % | `docs/contexto/supabase/functions/public/agendar_sync__cd67b2894f98f5d9.sql` |
| `agendar_sync` | O agendador do banco (pg_cron) nao esta disponivel neste projeto. | `docs/contexto/supabase/functions/public/agendar_sync__cd67b2894f98f5d9.sql` |
| `agendar_sync` | Endereco das funcoes nao configurado; o sync nao conseguiria ser chamado. | `docs/contexto/supabase/functions/public/agendar_sync__cd67b2894f98f5d9.sql` |
| `anonymize_user` | nao autenticado | `docs/contexto/supabase/functions/public/anonymize_user__3f8eaa7e0f000602.sql` |
| `anonymize_user` | MFA_REQUIRED | `docs/contexto/supabase/functions/public/anonymize_user__3f8eaa7e0f000602.sql` |
| `anonymize_user` | nao e possivel anonimizar o proprio usuario | `docs/contexto/supabase/functions/public/anonymize_user__3f8eaa7e0f000602.sql` |
| `anonymize_user` | sem permissao para anonimizar dados pessoais | `docs/contexto/supabase/functions/public/anonymize_user__3f8eaa7e0f000602.sql` |
| `anonymize_user` | perfil nao encontrado para o usuario informado | `docs/contexto/supabase/functions/public/anonymize_user__3f8eaa7e0f000602.sql` |
| `app_private.validar_transicao_status_os` | Transicao de status invalida: "%" -> "%" (permitidas: %). | `docs/contexto/supabase/functions/app_private/validar_transicao_status_os__12ae32cb1ec02d01.sql` |
| `approve_maintenance_record` | Aprovacao exige sessao autenticada | `docs/contexto/supabase/functions/public/approve_maintenance_record__5db177f44d48f661.sql` |
| `approve_maintenance_record` | Aprovacao de manutencao exige papel de coordenador, gerente ou administrador | `docs/contexto/supabase/functions/public/approve_maintenance_record__5db177f44d48f661.sql` |
| `approve_maintenance_record` | Quem executou a manutencao nao pode aprova-la; peca a aprovacao a outra pessoa | `docs/contexto/supabase/functions/public/approve_maintenance_record__5db177f44d48f661.sql` |
| `approve_maintenance_record` | Registro ja foi processado por outra aprovacao/correcao | `docs/contexto/supabase/functions/public/approve_maintenance_record__5db177f44d48f661.sql` |
| `archive_jobs` | Apenas gerentes e administradores podem arquivar uma OS. | `docs/contexto/supabase/functions/public/archive_jobs__a1e6696f492fc266.sql` |
| `archive_jobs` | Arquivar OS exige sessao com MFA verificado (aal2). | `docs/contexto/supabase/functions/public/archive_jobs__a1e6696f492fc266.sql` |
| `archive_jobs` | OS com embalagem em andamento nao pode ser arquivada. | `docs/contexto/supabase/functions/public/archive_jobs__a1e6696f492fc266.sql` |
| `archive_jobs` | OS com remessa em andamento nao pode ser arquivada. | `docs/contexto/supabase/functions/public/archive_jobs__a1e6696f492fc266.sql` |
| `archive_shipment` | Não autenticado | `docs/contexto/supabase/functions/public/archive_shipment__53ebbe8e9b8470bb.sql` |
| `archive_shipment` | Sem permissão para arquivar envio | `docs/contexto/supabase/functions/public/archive_shipment__53ebbe8e9b8470bb.sql` |
| `archive_shipment` | Envio não encontrado | `docs/contexto/supabase/functions/public/archive_shipment__53ebbe8e9b8470bb.sql` |
| `assign_packaging_task` | Não autenticado | `docs/contexto/supabase/functions/public/assign_packaging_task__6963602e5353aa3a.sql` |
| `assign_packaging_task` | Usuário sem papel ativo | `docs/contexto/supabase/functions/public/assign_packaging_task__6963602e5353aa3a.sql` |
| `assign_packaging_task` | Sem autorização para assumir esta tarefa | `docs/contexto/supabase/functions/public/assign_packaging_task__6963602e5353aa3a.sql` |
| `audit_log_immutable` | audit_log is append-only and cannot be modified or deleted (record %) | `docs/contexto/supabase/functions/public/audit_log_immutable__12ae32cb1ec02d01.sql` |
| `check_job_overlap` | Conflito de agendamento: A maquina % ja possui um job agendado entre % e % nesta data. | `docs/contexto/supabase/functions/public/check_job_overlap__12ae32cb1ec02d01.sql` |
| `check_tpm_schedules_notifications` | permissao_negada: so coordenador, gerente ou admin verifica os prazos de TPM | `docs/contexto/supabase/functions/public/check_tpm_schedules_notifications__12ae32cb1ec02d01.sql` |
| `complete_maintenance_record` | record_id ausente no payload | `docs/contexto/supabase/functions/public/complete_maintenance_record__d2762f2fe9095c6b.sql` |
| `complete_maintenance_record` | Registro de manutenção não encontrado, já concluído ou já aprovado. | `docs/contexto/supabase/functions/public/complete_maintenance_record__d2762f2fe9095c6b.sql` |
| `deactivate_user` | nao autenticado | `docs/contexto/supabase/functions/public/deactivate_user__3f8eaa7e0f000602.sql` |
| `deactivate_user` | MFA_REQUIRED | `docs/contexto/supabase/functions/public/deactivate_user__3f8eaa7e0f000602.sql` |
| `deactivate_user` | nao e possivel desativar o proprio usuario | `docs/contexto/supabase/functions/public/deactivate_user__3f8eaa7e0f000602.sql` |
| `deactivate_user` | sem permissao para desativar um administrador | `docs/contexto/supabase/functions/public/deactivate_user__3f8eaa7e0f000602.sql` |
| `deactivate_user` | sem permissao para desativar usuarios | `docs/contexto/supabase/functions/public/deactivate_user__3f8eaa7e0f000602.sql` |
| `deactivate_user` | usuario nao possui vinculo ativo para desativar | `docs/contexto/supabase/functions/public/deactivate_user__3f8eaa7e0f000602.sql` |
| `dispatch_pending_push` | functions_base_url vazio — push pendente nao despachado | `docs/contexto/supabase/functions/public/dispatch_pending_push__12ae32cb1ec02d01.sql` |
| `dispatch_pending_push` | service_role_key ausente em app_private.runtime_config — push pendente nao despachado | `docs/contexto/supabase/functions/public/dispatch_pending_push__12ae32cb1ec02d01.sql` |
| `enforce_packaging_checklist_before_ship` | Existem % item(ns) obrigatório(s) do checklist de conferência ainda não marcados. Conclua o checklist antes de liberar para envio. | `docs/contexto/supabase/functions/public/enforce_packaging_checklist_before_ship__12ae32cb1ec02d01.sql` |
| `executar_fonte_cadastros` | Acesso negado | `docs/contexto/supabase/functions/public/executar_fonte_cadastros__1fcbf63bb77d7bb4.sql` |
| `export_user_data` | nao autenticado | `docs/contexto/supabase/functions/public/export_user_data__3f8eaa7e0f000602.sql` |
| `export_user_data` | MFA_REQUIRED | `docs/contexto/supabase/functions/public/export_user_data__3f8eaa7e0f000602.sql` |
| `export_user_data` | sem permissao para exportar dados pessoais | `docs/contexto/supabase/functions/public/export_user_data__3f8eaa7e0f000602.sql` |
| `export_user_data` | perfil nao encontrado para o usuario informado | `docs/contexto/supabase/functions/public/export_user_data__3f8eaa7e0f000602.sql` |
| `fp_exigir_aprovacao_para_concluir` | FAST[17]: OS % nao pode ser concluida antes da aprovacao da primeira peca | `docs/contexto/supabase/functions/public/fp_exigir_aprovacao_para_concluir__12ae32cb1ec02d01.sql` |
| `fp_validar_decisao_primeira_peca` | FAST[17]: primeira peca % ja foi decidida | `docs/contexto/supabase/functions/public/fp_validar_decisao_primeira_peca__12ae32cb1ec02d01.sql` |
| `fp_validar_decisao_primeira_peca` | FAST[17]: decisao invalida (%) -- use aprovada ou reprovada | `docs/contexto/supabase/functions/public/fp_validar_decisao_primeira_peca__12ae32cb1ec02d01.sql` |
| `fp_validar_decisao_primeira_peca` | FAST[17]: reprovar a primeira peca exige o motivo | `docs/contexto/supabase/functions/public/fp_validar_decisao_primeira_peca__12ae32cb1ec02d01.sql` |
| `fp_validar_registro_primeira_peca` | FAST[17]: a primeira peca exige pelo menos uma foto | `docs/contexto/supabase/functions/public/fp_validar_registro_primeira_peca__12ae32cb1ec02d01.sql` |
| `fp_validar_registro_primeira_peca` | FAST[17]: OS % nao encontrada | `docs/contexto/supabase/functions/public/fp_validar_registro_primeira_peca__12ae32cb1ec02d01.sql` |
| `fp_validar_registro_primeira_peca` | FAST[17]: OS % ja esta % -- nao aceita nova primeira peca | `docs/contexto/supabase/functions/public/fp_validar_registro_primeira_peca__12ae32cb1ec02d01.sql` |
| `fp_validar_registro_primeira_peca` | FAST[17]: OS % ja tem primeira peca pendente ou aprovada | `docs/contexto/supabase/functions/public/fp_validar_registro_primeira_peca__12ae32cb1ec02d01.sql` |
| `get_cron_health` | Access denied | `docs/contexto/supabase/functions/public/get_cron_health__12ae32cb1ec02d01.sql` |
| `get_finished_jobs_for_evolution` | Apenas gerentes, administradores e coordenadores podem ver a evolucao da producao. | `docs/contexto/supabase/functions/public/get_finished_jobs_for_evolution__96e2d22335c352a6.sql` |
| `get_finished_jobs_for_evolution` | Historico arquivado exige sessao com MFA verificado (aal2). | `docs/contexto/supabase/functions/public/get_finished_jobs_for_evolution__96e2d22335c352a6.sql` |
| `get_system_status_summary` | Access denied | `docs/contexto/supabase/functions/public/get_system_status_summary__12ae32cb1ec02d01.sql` |
| `increment_job_lost_pieces` | nenhuma linha de public.jobs atualizada para o job % (inexistente ou sem permissao de escrita) | `docs/contexto/supabase/functions/public/increment_job_lost_pieces__77e4a0e80d908dca.sql` |
| `list_login_lockouts` | sem permissao para consultar bloqueios de login | `docs/contexto/supabase/functions/public/list_login_lockouts__392a67ea4728569f.sql` |
| `preventdefault_hold_shipment_update` | Envio retido pela embalagem em espera; use update_shipment_status | `docs/contexto/supabase/functions/public/preventdefault_hold_shipment_update__12ae32cb1ec02d01.sql` |
| `process_tpm_notifications_cron` | functions_base_url vazio — notificacao TPM nao disparada | `docs/contexto/supabase/functions/public/process_tpm_notifications_cron__12ae32cb1ec02d01.sql` |
| `process_tpm_notifications_cron` | cron_secret ausente em app_private.runtime_config — notificacao TPM nao disparada | `docs/contexto/supabase/functions/public/process_tpm_notifications_cron__12ae32cb1ec02d01.sql` |
| `record_packaging_defect` | Não autenticado | `docs/contexto/supabase/functions/public/record_packaging_defect__2c05d738693b43c4.sql` |
| `record_packaging_defect` | Quantidade deve ser positiva | `docs/contexto/supabase/functions/public/record_packaging_defect__2c05d738693b43c4.sql` |
| `record_packaging_defect` | Usuário sem papel ativo | `docs/contexto/supabase/functions/public/record_packaging_defect__2c05d738693b43c4.sql` |
| `record_packaging_defect` | Sem autorização para registrar defeito nesta tarefa | `docs/contexto/supabase/functions/public/record_packaging_defect__2c05d738693b43c4.sql` |
| `record_packaging_defect` | Rejeição excede a quantidade recebida (restante: %) | `docs/contexto/supabase/functions/public/record_packaging_defect__2c05d738693b43c4.sql` |
| `record_packaging_defect` | Sem autorização para registrar defeito nesta tarefa | `docs/contexto/supabase/functions/public/record_packaging_defect__2c05d738693b43c4.sql` |
| `record_server_failure` | Email obrigatório | `docs/contexto/supabase/functions/public/record_server_failure__41dae9dd695292bf.sql` |
| `refresh_operator_rankings` | ranking_type invalido: % (esperado daily, weekly ou monthly) | `docs/contexto/supabase/functions/public/refresh_operator_rankings__217ba1462cf32f56.sql` |
| `release_login_lockout` | sem permissao para liberar contas bloqueadas | `docs/contexto/supabase/functions/public/release_login_lockout__1d5042eb17707e16.sql` |
| `remove_operator` | nao autenticado | `docs/contexto/supabase/functions/public/remove_operator__212daca8f458c3f2.sql` |
| `remove_operator` | sem permissao para remover operador | `docs/contexto/supabase/functions/public/remove_operator__212daca8f458c3f2.sql` |
| `remove_operator` | nao e possivel remover o proprio operador | `docs/contexto/supabase/functions/public/remove_operator__212daca8f458c3f2.sql` |
| `remover_agendamento_sync` | Sem permissao para remover agendamento. | `docs/contexto/supabase/functions/public/remover_agendamento_sync__98f55a4e52bb4394.sql` |
| `replace_abc_job_costs` | p_job_id e obrigatorio | `docs/contexto/supabase/functions/public/replace_abc_job_costs__b2a195bdb7fecf7d.sql` |
| `replace_abc_job_costs` | p_costs deve ser um array JSON | `docs/contexto/supabase/functions/public/replace_abc_job_costs__b2a195bdb7fecf7d.sql` |
| `replace_abc_job_costs` | Sem permissao para recalcular o custo deste job | `docs/contexto/supabase/functions/public/replace_abc_job_costs__b2a195bdb7fecf7d.sql` |
| `resgatar_recompensa` | Precisa estar logado para resgatar. | `docs/contexto/supabase/functions/public/resgatar_recompensa__f281414b4a74e77f.sql` |
| `resgatar_recompensa` | Premio nao encontrado. | `docs/contexto/supabase/functions/public/resgatar_recompensa__f281414b4a74e77f.sql` |
| `resgatar_recompensa` | Este premio esta esgotado. | `docs/contexto/supabase/functions/public/resgatar_recompensa__f281414b4a74e77f.sql` |
| `resgatar_recompensa` | Saldo insuficiente. Voce tem % pontos, mas este resgate custa %. | `docs/contexto/supabase/functions/public/resgatar_recompensa__f281414b4a74e77f.sql` |
| `resolve_kpi_alert` | sem permissao para resolver alertas de KPI | `docs/contexto/supabase/functions/public/resolve_kpi_alert__fd9014f885470e4d.sql` |
| `rollback_inventory_stock` | Ajuste não pode ser desfeito: o saldo anterior não foi registrado. Faça um novo ajuste com a quantidade correta. | `docs/contexto/supabase/functions/public/rollback_inventory_stock__12ae32cb1ec02d01.sql` |
| `rollback_inventory_stock` | Tipo de movimento desconhecido: %. | `docs/contexto/supabase/functions/public/rollback_inventory_stock__12ae32cb1ec02d01.sql` |
| `shift_handovers_valida_links` | Link de contexto invalido: use um caminho interno começando com /jobs, /packaging, /machines, /kanban, /shift-handover ou /operators | `docs/contexto/supabase/functions/public/shift_handovers_valida_links__12ae32cb1ec02d01.sql` |
| `transfer_inventory_items` | Sessao expirada. Faca login novamente. | `docs/contexto/supabase/functions/public/transfer_inventory_items__e1648620caa520bb.sql` |
| `transfer_inventory_items` | Seu perfil nao pode transferir itens de estoque. | `docs/contexto/supabase/functions/public/transfer_inventory_items__e1648620caa520bb.sql` |
| `transfer_inventory_items` | Informe o local de destino. | `docs/contexto/supabase/functions/public/transfer_inventory_items__e1648620caa520bb.sql` |
| `transfer_inventory_items` | O local de destino precisa ser diferente do local de origem. | `docs/contexto/supabase/functions/public/transfer_inventory_items__e1648620caa520bb.sql` |
| `update_inventory_stock` | Tipo de movimento desconhecido: %. Use IN, OUT, ADJUST ou TRANSFER. | `docs/contexto/supabase/functions/public/update_inventory_stock__12ae32cb1ec02d01.sql` |
| `update_shipment_status(p_shipment_id uuid, p_status text, p_reason text)` | Não autenticado | `docs/contexto/supabase/functions/public/update_shipment_status__3ff7f4963060ddc6.sql` |
| `update_shipment_status(p_shipment_id uuid, p_status text, p_reason text)` | Sem permissão para alterar envio | `docs/contexto/supabase/functions/public/update_shipment_status__3ff7f4963060ddc6.sql` |
| `update_shipment_status(p_shipment_id uuid, p_status text, p_reason text)` | Envio não encontrado | `docs/contexto/supabase/functions/public/update_shipment_status__3ff7f4963060ddc6.sql` |
| `update_shipment_status(p_shipment_id uuid, p_status text, p_reason text)` | Informe o motivo do cancelamento | `docs/contexto/supabase/functions/public/update_shipment_status__3ff7f4963060ddc6.sql` |
| `validate_inventory_stock` | Estoque insuficiente para o item %: solicitado %, disponível % | `docs/contexto/supabase/functions/public/validate_inventory_stock__12ae32cb1ec02d01.sql` |
| `validate_job_cancel_reason` | cancel_reason é obrigatório ao cancelar um job | `docs/contexto/supabase/functions/public/validate_job_cancel_reason__12ae32cb1ec02d01.sql` |
| `validate_job_delete_allowed` | Nao e possivel excluir a OS %: ela ja tem producao registrada (% pecas produzidas, % pecas perdidas). | `docs/contexto/supabase/functions/public/validate_job_delete_allowed__12ae32cb1ec02d01.sql` |
| `validate_job_delete_allowed` | Nao e possivel excluir a OS %: o status atual (%) so permite exclusao de OS em fila, agendada ou cancelada. | `docs/contexto/supabase/functions/public/validate_job_delete_allowed__12ae32cb1ec02d01.sql` |
| `validate_job_external_ref_imutavel` | external_ref e reservado a integracao externa | `docs/contexto/supabase/functions/public/validate_job_external_ref_imutavel__12ae32cb1ec02d01.sql` |
| `validate_job_external_ref_imutavel` | external_ref e imutavel (chave de idempotencia da integracao) | `docs/contexto/supabase/functions/public/validate_job_external_ref_imutavel__12ae32cb1ec02d01.sql` |
| `validate_job_rework_depth` | Cadeia de rework não pode ter mais de 2 níveis (pai já tem pai) | `docs/contexto/supabase/functions/public/validate_job_rework_depth__12ae32cb1ec02d01.sql` |
| `validate_job_technical_sheet` | Ficha técnica não encontrada. | `docs/contexto/supabase/functions/public/validate_job_technical_sheet__12ae32cb1ec02d01.sql` |
| `validate_job_technical_sheet` | A ficha técnica é de outra técnica (%), não da técnica da OS (%). | `docs/contexto/supabase/functions/public/validate_job_technical_sheet__12ae32cb1ec02d01.sql` |
| `validate_job_technical_sheet` | A ficha técnica está desativada e não pode ser ligada à OS. | `docs/contexto/supabase/functions/public/validate_job_technical_sheet__12ae32cb1ec02d01.sql` |
| `validate_packaging_loss_reason` | loss_reason é obrigatório quando rejeição supera 5%% da quantidade recebida | `docs/contexto/supabase/functions/public/validate_packaging_loss_reason__12ae32cb1ec02d01.sql` |
| `validate_stock_before_movement` | Saldo insuficiente em estoque para o item % | `docs/contexto/supabase/functions/public/validate_stock_before_movement__12ae32cb1ec02d01.sql` |
| `verify_audit_chain` | Access denied | `docs/contexto/supabase/functions/public/verify_audit_chain__150fe0300b13032f.sql` |

## E. Estados, máquinas de estado e transições

### E.1 Colunas de status no banco (banco real, snapshot de 2026-12-24T13:45:21Z)

| Tabela | Coluna | Valores permitidos (enum/CHECK) | Default |
|---|---|---|---|
| `archived_jobs` | `status` | `buffer`, `cancelled`, `delayed`, `finished`, `packaging`, `paused`, `production`, `queue`, `ready`, `rework`, `scheduled` | `queue` |
| `archived_jobs` | `shipping_status` | **livre (sem enum/CHECK)** |  |
| `autonomous_maintenance_checks` | `status` | `abnormalidade`, `concluido` | `concluido` |
| `bitrix24_oauth_states` | `state` | **livre (sem enum/CHECK)** |  |
| `bitrix24_sync_history` | `status` | `error`, `partial`, `success` |  |
| `cron_health_history` | `last_status` | **livre (sem enum/CHECK)** |  |
| `edge_health_history` | `status` | `fail`, `pass`, `warn` |  |
| `first_piece_approvals` | `status` | `aprovada`, `pendente`, `reprovada` | `pendente` |
| `job_status_audit` | `old_status` | **livre (sem enum/CHECK)** |  |
| `job_status_audit` | `new_status` | **livre (sem enum/CHECK)** |  |
| `job_status_history` | `previous_status` | **livre (sem enum/CHECK)** |  |
| `job_status_history` | `new_status` | **livre (sem enum/CHECK)** |  |
| `jobs` | `status` | `buffer`, `cancelled`, `delayed`, `finished`, `packaging`, `paused`, `production`, `queue`, `ready`, `rework`, `scheduled` | `queue` |
| `jobs` | `shipping_status` | **livre (sem enum/CHECK)** |  |
| `login_audit` | `login_status` | **livre (sem enum/CHECK)** |  |
| `maintenance_records` | `status` | **livre (sem enum/CHECK)** | `in_progress` |
| `packaging_tasks` | `status` | `in_triage`, `on_hold`, `packaging`, `pending`, `ready_to_ship` | `pending` |
| `password_reset_requests` | `status` | `approved`, `pending`, `rejected` | `pending` |
| `production_lots` | `status` | **livre (sem enum/CHECK)** | `active` |
| `push_notifications` | `status` | **livre (sem enum/CHECK)** | `pending` |
| `reward_redemptions` | `status` | **livre (sem enum/CHECK)** | `pending` |
| `shift_handovers` | `status` | `cancelled`, `completed`, `open`, `pending_acceptance` | `open` |
| `shift_pending_tasks` | `status` | `cancelled`, `completed`, `in_progress`, `pending` | `pending` |
| `shipments` | `status` | `cancelled`, `delivered`, `in_transit`, `pending`, `returned` | `pending` |
| `technical_documents` | `status` | `approved`, `pending`, `rejected` | `pending` |
| `technical_sheet_steps` | `step_number` | **livre (sem enum/CHECK)** |  |
| `technical_sheets` | `status` | `draft`, `published`, `review_needed` | `draft` |
| `telemetry_traces` | `status` | **livre (sem enum/CHECK)** |  |
| `tpm_executions` | `status` | **livre (sem enum/CHECK)** | `in_progress` |
| `tpm_notification_logs` | `status` | `failure`, `provider_not_configured`, `success` |  |
| `tpm_notification_queue` | `status` | **livre (sem enum/CHECK)** | `pending` |
| `tpm_notification_templates` | `status` | `draft`, `published` | `published` |
| `webhook_deliveries` | `status` | `entregue`, `falhou`, `pendente`, `tentando` | `pendente` |

### E.2 Mapas de transição declarados no código

- **TRANSITIONS** (`src/features/jobs/services/jobStateMachine.ts`):
  ```ts
  queue: ['scheduled', 'ready', 'cancelled'], scheduled: ['ready', 'production', 'queue', 'cancelled'], ready: ['production', 'scheduled', 'queue', 'cancelled'], production: ['paused', 'delayed', 'finished', 'rework', 'cancelled'], paused: ['production', 'cancelled'], delayed: ['production', 'cancelled'], rework: ['production', 'finished', 'cancelled'], finished: [], cancelled: ['queue'],
  ```
- **DEFAULT_TRANSITION_CONFIG** (`src/lib/transitions/index.ts`):
  ```ts
  preset: 'blur-slide', duration: 350, ease: 'easeOut', distance: 30, enabled: true,
  ```
- **VALID_TRANSITIONS** (`src/pages/TraceabilityPage.tsx`):
  ```ts
  active: ['consumed', 'quarantine', 'blocked', 'expired'], quarantine: ['active', 'blocked'], blocked: ['quarantine', 'active'], consumed: [], expired: ['blocked'],
  ```
- **ROUTE_TRANSITIONS** (`src/routes/AppRoutes.tsx`):
  ```ts
  '/kiosk': 'fade', '/track': 'fade', '/auth': 'fade', '/reset-password': 'fade',
  ```

### E.3 Valores de status usados no código (escreve / compara / filtra)

| Campo | Valor | Uso | Onde |
|---|---|---|---|
| `type` | `Aviso` | escreve | `src/components/navigation/GlobalSearchBar.tsx` |
| `type` | `CRITICAL_ERROR` | escreve | `src/lib/logger.ts` |
| `type` | `Calibração` | escreve | `src/components/design-system/hooks/MaintenanceOperatorDemos.tsx` |
| `type` | `Estoque` | escreve | `src/components/navigation/GlobalSearchBar.tsx` |
| `type` | `IN` | compara, escreve | `src/features/inventory/components/inventory-page/InventoryHistoryTable.tsx`<br>`src/features/inventory/hooks/useInventory.ts`<br>`src/hooks/utils/inventoryExport.ts` |
| `type` | `LOT` | compara, escreve | `src/components/qrcode/QRScanner.tsx`<br>`src/components/qrcode/qrPayload.ts`<br>`src/components/traceability/LotQRCode.tsx` |
| `type` | `Lubrificação` | escreve | `src/components/design-system/hooks/MaintenanceOperatorDemos.tsx` |
| `type` | `Máquina` | escreve | `src/components/navigation/GlobalSearchBar.tsx` |
| `type` | `OS` | escreve | `src/components/navigation/GlobalSearchBar.tsx` |
| `type` | `OUT` | compara, filtra | `src/features/inventory/components/inventory-page/AIPredictionValidationModal.tsx`<br>`src/features/inventory/components/inventory-page/InventoryHistoryTable.tsx`<br>`src/features/inventory/hooks/useInventory.ts`<br>`src/features/inventory/utils/curvaAbc.ts`<br>`src/hooks/utils/inventoryExport.ts`<br>… +2 |
| `type` | `Preventiva` | escreve | `src/components/design-system/hooks/MaintenanceOperatorDemos.tsx` |
| `type` | `SYNC_PENDING_ACTIONS` | compara, escreve | `public/sw.js`<br>`src/hooks/useOfflineSync.ts` |
| `type` | `TRANSFER` | compara | `src/features/inventory/components/inventory-page/InventoryHistoryTable.tsx`<br>`src/hooks/utils/inventoryExport.ts` |
| `type` | `alert` | compara | `src/features/notifications/components/NotificationsList.tsx`<br>`src/features/notifications/lib/notificationsListFilter.ts`<br>`src/pages/NotificationsPage.tsx` |
| `type` | `availability` | compara, escreve | `src/features/analytics/components/oee/OEERecommendations.tsx` |
| `type` | `balancing` | compara, escreve | `src/components/planning/AISuggestionDetails.tsx`<br>`src/components/planning/pending-queue/SmartSuggestionsSection.tsx`<br>`src/pages/PendingQueue.tsx` |
| `type` | `basic` | compara | `public/sw.js` |
| `type` | `blob` | escreve | `src/features/maintenance/components/ExecutionDetailsModal.tsx`<br>`src/features/maintenance/components/TPMReports.tsx` |
| `type` | `bottleneck` | compara, escreve | `src/features/notifications/hooks/usePushNotifications.ts`<br>`src/pages/AlertsDashboard.tsx` |
| `type` | `buffer` | escreve | `src/features/notifications/hooks/usePushNotifications.ts` |
| `type` | `category` | compara, escreve | `src/features/analytics/components/oee/OEELossDrilldown.tsx` |
| `type` | `celebration` | compara, escreve | `src/components/feedback/FeedbackProvider.tsx` |
| `type` | `claim` | compara, escreve | `src/lib/kioskClaim.ts` |
| `type` | `column` | compara, escreve | `src/components/kanban/DroppableColumn.tsx`<br>`src/features/jobs/hooks/useKanbanDragDrop.ts` |
| `type` | `complete` | escreve | `src/features/notifications/hooks/usePushNotifications.ts` |
| `type` | `conflict` | escreve | `src/components/dashboard/AlertsWidget.tsx` |
| `type` | `cost` | escreve | `src/components/abc/AIFinancialAdvisor.tsx`<br>`src/features/analytics/components/oee/HyperInsights.tsx` |
| `type` | `critical` | escreve | `src/features/notifications/hooks/useTPMNotifications.ts` |
| `type` | `critical_failure` | escreve | `src/features/notifications/hooks/useMLPredictionNotifications.ts` |
| `type` | `custom` | escreve | `src/features/packaging/types/defectPhotoRef.ts` |
| `type` | `danger` | compara, escreve | `src/features/analytics/components/bi/BIAIInsights.tsx` |
| `type` | `date` | compara, escreve | `src/components/settings/SettingsImportTab.tsx`<br>`src/features/admin/hooks/useDataImport.ts` |
| `type` | `degradation` | escreve | `src/components/design-system/hooks/PredictionHooksDemos.tsx` |
| `type` | `delay` | compara, escreve | `src/features/analytics/components/bi/executive/KPIAlertsTab.tsx`<br>`src/features/analytics/hooks/useKPIs.ts` |
| `type` | `delayed` | escreve | `src/components/dashboard/AlertsWidget.tsx`<br>`src/features/notifications/hooks/usePushNotifications.ts` |
| `type` | `dragenter` | compara | `src/components/documents/DocumentUploadModal.tsx` |
| `type` | `dragleave` | compara | `src/components/documents/DocumentUploadModal.tsx` |
| `type` | `dragover` | compara | `src/components/documents/DocumentUploadModal.tsx` |
| `type` | `due` | escreve | `src/features/notifications/hooks/useTPMNotifications.ts` |
| `type` | `eco` | escreve | `src/features/analytics/components/energy/AIEnergyAdvisor.tsx` |
| `type` | `efficiency` | compara, escreve | `src/components/operators/CreateGoalModal.tsx`<br>`src/components/operators/EditGoalModal.tsx`<br>`src/components/operators/GoalAlertsWidget.tsx`<br>`src/components/operators/GoalsHistoryCard.tsx`<br>`src/components/operators/OperatorGoalsCard.tsx`<br>… +3 |
| `type` | `error` | compara, escreve | `src/components/feedback/FeedbackProvider.tsx`<br>`src/features/notifications/components/ToastWithUndo.tsx`<br>`src/features/packaging/hooks/useSoundFeedback.ts`<br>`src/hooks/useSmartDelayAlerts.ts`<br>`src/hooks/useTechniqueCapacityAlerts.ts`<br>… +2 |
| `type` | `failure` | escreve | `src/components/design-system/hooks/PredictionHooksDemos.tsx` |
| `type` | `failure_risk` | compara | `src/features/analytics/hooks/useMLPredictions.ts`<br>`src/features/notifications/hooks/useMLPredictionNotifications.ts` |
| `type` | `fetch` | escreve | `src/features/production/hooks/usePerformanceMetrics.ts` |
| `type` | `fixed` | compara, escreve | `src/components/design-system/sections/ChangelogSection.tsx` |
| `type` | `forecast` | escreve | `src/components/abc/AIFinancialAdvisor.tsx` |
| `type` | `general` | escreve | `src/features/analytics/components/oee/OEERecommendations.tsx` |
| `type` | `high_risk` | escreve | `src/features/notifications/hooks/useMLPredictionNotifications.ts` |
| `type` | `important` | compara | `src/components/knowledge/TechnicalSheetTab.tsx` |
| `type` | `improved` | compara, escreve | `src/components/design-system/sections/ChangelogSection.tsx` |
| `type` | `info` | escreve | `src/components/abc/AIFinancialAdvisor.tsx`<br>`src/components/feedback/FeedbackProvider.tsx`<br>`src/components/operators/workforceInsights.ts`<br>`src/contexts/NotificationsContext.tsx`<br>`src/features/analytics/components/bi/BIAIInsights.tsx`<br>… +5 |
| `type` | `integer` | compara, escreve | `src/components/settings/SettingsImportTab.tsx`<br>`src/features/admin/components/audit/AuditDataImportTab.tsx`<br>`src/features/admin/hooks/useDataImport.ts` |
| `type` | `inventory` | compara, escreve | `src/components/inventory/QRLabelModal.tsx`<br>`src/components/qrcode/QRScanner.tsx`<br>`src/components/qrcode/qrPayload.ts`<br>`src/features/inventory/components/inventory-page/BatchQRLabelModal.tsx` |
| `type` | `invite` | compara | `src/pages/ResetPasswordPage.tsx` |
| `type` | `job` | compara, escreve | `src/components/kanban/DraggableJobCard.tsx`<br>`src/components/qrcode/qrPayload.ts`<br>`src/features/analytics/components/oee/OEELossDrilldown.tsx`<br>`src/features/jobs/hooks/useKanbanDragDrop.ts` |
| `type` | `jobs` | compara, escreve | `src/pages/AlertsDashboard.tsx` |
| `type` | `jobs_completed` | compara | `src/components/operators/CreateGoalModal.tsx`<br>`src/components/operators/GoalAlertsWidget.tsx`<br>`src/components/operators/OperatorGoalsCard.tsx`<br>`src/components/operators/OperatorGoalsTab.tsx` |
| `type` | `loadBalancing` | compara, escreve | `src/pages/AlertsDashboard.tsx` |
| `type` | `load_balancing` | escreve | `src/features/notifications/components/NotificationIntegrator.tsx` |
| `type` | `loading` | compara, escreve | `src/components/feedback/FeedbackProvider.tsx`<br>`src/features/notifications/components/ToastWithUndo.tsx` |
| `type` | `loss` | compara, escreve | `src/features/analytics/components/bi/executive/KPIAlertsTab.tsx`<br>`src/features/analytics/hooks/useKPIs.ts` |
| `type` | `loss_rate` | compara | `src/components/operators/CreateGoalModal.tsx`<br>`src/components/operators/EditGoalModal.tsx`<br>`src/components/operators/GoalAlertsWidget.tsx`<br>`src/components/operators/GoalsHistoryCard.tsx`<br>`src/components/operators/OperatorGoalsCard.tsx`<br>… +2 |
| `type` | `machine` | escreve | `src/components/calendar/CalendarTimeline.tsx`<br>`src/components/machines/MachineQRDialog.tsx`<br>`src/features/analytics/components/oee/OEERankingGap.tsx` |
| `type` | `maintenance` | compara, escreve | `src/components/design-system/hooks/PredictionHooksDemos.tsx`<br>`src/features/notifications/components/NotificationCard.tsx`<br>`src/features/notifications/components/NotificationsList.tsx`<br>`src/features/notifications/hooks/useTPMNotifications.ts`<br>`src/features/notifications/lib/notificationsListFilter.ts`<br>… +1 |
| `type` | `maintenance-report` | escreve | `src/features/maintenance/components/ExecutionDetailsModal.tsx` |
| `type` | `maintenance_needed` | compara | `src/features/analytics/hooks/useMLPredictions.ts`<br>`src/features/notifications/hooks/useMLPredictionNotifications.ts` |
| `type` | `maintenance_recommendation` | escreve | `src/features/notifications/hooks/useMLPredictionNotifications.ts` |
| `type` | `major` | compara, escreve | `src/components/design-system/sections/ChangelogSection.tsx` |
| `type` | `manual` | escreve | `src/pages/NewJobPage.tsx` |
| `type` | `minor` | compara, escreve | `src/components/design-system/sections/ChangelogSection.tsx` |
| `type` | `ml_prediction` | escreve | `src/features/notifications/hooks/useMLPredictionNotifications.ts` |
| `type` | `new` | compara, escreve | `src/components/design-system/sections/ChangelogSection.tsx` |
| `type` | `new_device` | escreve | `supabase/functions/new-device-alert/index.ts` |
| `type` | `numeric` | compara, escreve | `src/features/admin/components/audit/AuditDataImportTab.tsx`<br>`src/features/admin/hooks/useDataImport.ts` |
| `type` | `occupancy` | escreve | `src/features/analytics/hooks/useKPIs.ts` |
| `type` | `oee-alert` | escreve | `src/features/production/hooks/useOEEAlerts.ts` |
| `type` | `operator_badge` | compara, escreve | `src/components/operators/OperatorQRBadgeDialog.tsx`<br>`src/components/qrcode/QRScanner.tsx`<br>`src/components/qrcode/qrPayload.ts` |
| `type` | `opportunity` | escreve | `src/components/abc/AIFinancialAdvisor.tsx` |
| `type` | `orphaned_technique` | escreve | `src/features/admin/hooks/useOrphanedDataDetection.ts` |
| `type` | `overdue` | escreve | `src/features/notifications/hooks/useTPMNotifications.ts` |
| `type` | `patch` | compara | `src/components/design-system/sections/ChangelogSection.tsx` |
| `type` | `performance` | compara, escreve | `src/features/analytics/components/oee/OEERecommendations.tsx`<br>`src/features/analytics/components/oee/PredictiveAlerts.tsx`<br>`src/features/production/hooks/useOEE.ts` |
| `type` | `performance_degradation` | compara | `src/features/analytics/hooks/useMLPredictions.ts`<br>`src/features/notifications/hooks/useMLPredictionNotifications.ts` |
| `type` | `personal` | compara | `src/features/notifications/components/NotificationsList.tsx`<br>`src/pages/NotificationsPage.tsx` |
| `type` | `pie` | compara | `src/components/loading/SkeletonLibrary.tsx` |
| `type` | `pieces_produced` | compara | `src/components/operators/CreateGoalModal.tsx`<br>`src/components/operators/GoalAlertsWidget.tsx`<br>`src/components/operators/OperatorGoalsCard.tsx`<br>`src/components/operators/OperatorGoalsTab.tsx` |
| `type` | `ping` | compara, escreve | `src/lib/kioskClaim.ts` |
| `type` | `prediction` | compara, escreve | `src/features/notifications/components/NotificationCard.tsx`<br>`src/features/notifications/components/NotificationsList.tsx`<br>`src/features/notifications/lib/notificationsListFilter.ts`<br>`src/pages/NotificationsPage.tsx` |
| `type` | `priority` | compara, escreve | `src/pages/Bitrix24ConfigPage.tsx` |
| `type` | `production_without_machine` | escreve | `src/features/admin/hooks/useOrphanedDataDetection.ts` |
| `type` | `profit` | escreve | `src/components/abc/AIFinancialAdvisor.tsx` |
| `type` | `promise` | compara | `src/features/notifications/components/ToastWithUndo.tsx` |
| `type` | `pull` | compara | `src/components/integrations/Bitrix24SyncHistory.tsx` |
| `type` | `push` | compara | `src/components/integrations/Bitrix24SyncHistory.tsx` |
| `type` | `qr_scan` | compara | `src/lib/offline/replayPendingAction.ts` |
| `type` | `quality` | compara, escreve | `src/features/analytics/components/oee/HyperInsights.tsx`<br>`src/features/analytics/components/oee/OEERecommendations.tsx` |
| `type` | `ranking_fechado` | escreve | `supabase/functions/calculate-rankings/index.ts` |
| `type` | `reason` | compara, escreve | `src/features/analytics/components/oee/OEELossDrilldown.tsx` |
| `type` | `recovery` | compara | `src/pages/ResetPasswordPage.tsx` |
| `type` | `register_production` | compara | `src/lib/offline/replayPendingAction.ts` |
| `type` | `release` | compara, escreve | `src/lib/kioskClaim.ts` |
| `type` | `removed` | compara | `src/components/design-system/sections/ChangelogSection.tsx` |
| `type` | `render` | escreve | `src/features/production/hooks/usePerformanceMetrics.ts` |
| `type` | `sawtooth` | escreve | `src/features/notifications/hooks/useNotificationSounds.ts` |
| `type` | `scan` | compara | `src/features/packaging/hooks/useSoundFeedback.ts` |
| `type` | `scheduled` | escreve | `src/components/dashboard/ActivityFeedWidget.tsx` |
| `type` | `setup` | compara, escreve | `src/components/planning/AISuggestionDetails.tsx`<br>`src/components/planning/pending-queue/SmartSuggestionsSection.tsx`<br>`src/pages/PendingQueue.tsx` |
| `type` | `shift_handover_accepted` | escreve | `src/hooks/shift-handover/useShiftHandoverMutations.ts` |
| `type` | `shift_handover_open` | escreve | `src/hooks/shift-handover/useShiftHandoverMutations.ts` |
| `type` | `shift_handover_pending` | escreve | `src/hooks/shift-handover/useShiftHandoverMutations.ts` |
| `type` | `sine` | escreve | `src/components/qrcode/scanHistorySounds.ts`<br>`src/features/notifications/hooks/useNotificationSounds.ts` |
| `type` | `spring` | escreve | `src/components/digital-twin/CostSimulationCard.tsx`<br>`src/components/feedback/CelebrationMoment.tsx`<br>`src/components/layout/AppSidebar.tsx`<br>`src/components/mobile/PullToRefresh.tsx`<br>`src/components/navigation/MobileNavigation.tsx`<br>… +9 |
| `type` | `square` | escreve | `src/features/notifications/hooks/useNotificationSounds.ts` |
| `type` | `started` | escreve | `src/components/dashboard/ActivityFeedWidget.tsx` |
| `type` | `status` | escreve | `src/features/notifications/hooks/usePushNotifications.ts` |
| `type` | `stuckJobs` | compara, escreve | `src/pages/AlertsDashboard.tsx` |
| `type` | `stuck_jobs` | escreve | `supabase/functions/auto-promote-jobs/index.ts` |
| `type` | `success` | compara, escreve | `src/components/feedback/FeedbackProvider.tsx`<br>`src/components/operators/workforceInsights.ts`<br>`src/features/analytics/components/bi/BIAIInsights.tsx`<br>`src/features/analytics/components/energy/AIEnergyAdvisor.tsx`<br>`src/features/notifications/components/InAppNotificationWatcher.tsx`<br>… +3 |
| `type` | `summary` | compara, escreve | `src/features/notifications/components/NotificationCard.tsx`<br>`src/features/notifications/components/NotificationsList.tsx`<br>`src/pages/NotificationsPage.tsx` |
| `type` | `technique` | compara, escreve | `src/components/calendar/CalendarTimeline.tsx`<br>`src/features/analytics/components/oee/OEERankingGap.tsx`<br>`src/pages/Bitrix24ConfigPage.tsx` |
| `type` | `text` | compara, escreve | `src/components/settings/SettingsImportTab.tsx`<br>`src/features/admin/components/audit/AuditDataImportTab.tsx`<br>`src/features/admin/hooks/useDataImport.ts` |
| `type` | `timeZoneName` | compara | `supabase/functions/_shared/dateBrt.ts` |
| `type` | `timestamp` | compara, escreve | `src/components/settings/SettingsImportTab.tsx`<br>`src/features/admin/components/audit/AuditDataImportTab.tsx`<br>`src/features/admin/hooks/useDataImport.ts` |
| `type` | `tip` | escreve | `src/components/operators/workforceInsights.ts`<br>`src/features/analytics/components/energy/AIEnergyAdvisor.tsx` |
| `type` | `totp` | escreve | `src/features/auth/hooks/useMFA.ts` |
| `type` | `triangle` | escreve | `src/components/qrcode/scanHistorySounds.ts` |
| `type` | `upcoming` | escreve | `src/features/notifications/hooks/useTPMNotifications.ts` |
| `type` | `update_job` | compara, escreve | `src/lib/offline/offlineQueue.ts`<br>`src/lib/offline/replayPendingAction.ts`<br>`src/lib/offlineStorage.ts` |
| `type` | `urgent` | compara | `src/pages/NotificationsPage.tsx` |
| `type` | `uuid` | compara, escreve | `src/components/settings/SettingsImportTab.tsx`<br>`src/features/admin/components/audit/AuditDataImportTab.tsx`<br>`src/features/admin/hooks/useDataImport.ts` |
| `type` | `warn` | compara | `vitest.config.ts` |
| `type` | `warning` | compara, escreve | `src/components/dashboard/AlertsWidget.tsx`<br>`src/components/feedback/FeedbackProvider.tsx`<br>`src/components/knowledge/TechnicalSheetTab.tsx`<br>`src/components/operators/workforceInsights.ts`<br>`src/features/analytics/components/bi/BIAIInsights.tsx`<br>… +8 |
| `type` | `web-vital` | escreve | `src/lib/webVitals.ts` |
| `type` | `webhook` | compara | `src/components/integrations/Bitrix24SyncHistory.tsx` |
| `type` | `window` | escreve | `public/sw.js` |
| `role` | `admin` | compara | `src/components/auth/ProtectedRoute.tsx`<br>`src/components/dashboard/QuickActions.tsx`<br>`src/components/layout/AppSidebar.tsx`<br>`src/components/logistics/ShippingProviderModal.tsx`<br>`src/components/navigation/GlobalSearchBar.tsx`<br>… +5 |
| `role` | `assistant` | compara, escreve | `src/components/assistant/TechnicalAssistant.tsx`<br>`src/components/technical-assistant/ChatArea.tsx`<br>`src/components/technical-assistant/ChatMessage.tsx`<br>`src/lib/assistantReportPdf.ts`<br>`src/pages/TechnicalAssistantPage.tsx` |
| `role` | `button` | escreve | `src/lib/tecladoDeAcao.ts` |
| `role` | `coordinator` | compara, escreve, filtra | `src/components/abc/ABCActivitiesCard.tsx`<br>`src/components/auth/ProtectedRoute.tsx`<br>`src/components/documents/DocumentApprovalPanel.tsx`<br>`src/components/documents/DocumentVersionsDialog.tsx`<br>`src/components/jobs/FirstPieceApprovalTab.tsx`<br>… +23 |
| `role` | `manager` | compara | `src/components/auth/ProtectedRoute.tsx`<br>`src/components/documents/DocumentApprovalPanel.tsx`<br>`src/components/jobs/FirstPieceApprovalTab.tsx`<br>`src/components/jobs/JobTechnicalSheetLink.tsx`<br>`src/components/kanban/KanbanFiltersBar.tsx`<br>… +8 |
| `role` | `operator` | compara, escreve, filtra | `src/components/auth/ProtectedRoute.tsx`<br>`src/components/layout/AppSidebar.tsx`<br>`src/components/layout/OperatorMachinesIndicator.tsx`<br>`src/components/navigation/MobileNavigation.tsx`<br>`src/components/navigation/MobileQuickActions.tsx`<br>… +9 |
| `role` | `owner` | escreve | `src/lib/kioskClaim.ts` |
| `role` | `spectator` | escreve | `src/lib/kioskClaim.ts` |
| `role` | `string` | compara | `supabase/functions/technical-assistant/index.ts` |
| `role` | `system` | escreve | `supabase/functions/ml-predictions/index.ts`<br>`supabase/functions/technical-assistant/index.ts` |
| `role` | `tool` | escreve | `supabase/functions/technical-assistant/index.ts` |
| `role` | `user` | compara, escreve | `src/components/assistant/TechnicalAssistant.tsx`<br>`src/components/technical-assistant/ChatArea.tsx`<br>`src/components/technical-assistant/ChatMessage.tsx`<br>`src/hooks/useTechnicalConversations.ts`<br>`src/pages/TechnicalAssistantPage.tsx`<br>… +2 |
| `tipo` | `abc` | compara | `src/components/reports/ReadyReportsPanel.tsx` |
| `tipo` | `atividade` | compara, escreve | `src/components/abc/ABCCatalogManagerDialog.tsx` |
| `tipo` | `daily` | compara | `supabase/functions/_shared/dateBrt.ts` |
| `tipo` | `diagnostico-tecnico` | escreve | `src/components/technical-assistant/ChatMessage.tsx` |
| `tipo` | `enfileirar` | escreve | `supabase/functions/tpm-notifications/agendamento.ts` |
| `tipo` | `ignorar` | compara, escreve | `supabase/functions/tpm-notifications/agendamento.ts`<br>`supabase/functions/tpm-notifications/index.ts` |
| `tipo` | `imagem` | compara, escreve | `src/components/technical-assistant/FileAnalyzer.tsx`<br>`src/components/technical-assistant/lerDocumento.ts` |
| `tipo` | `manutencao` | escreve | `src/components/autonomous/AutonomousEventLog.tsx` |
| `tipo` | `medida` | compara | `src/features/maintenance/components/AutonomousChecklistForm.tsx`<br>`src/features/maintenance/components/AutonomousChecklistTemplatesManager.tsx`<br>`src/features/maintenance/components/AutonomousMaintenancePanel.tsx`<br>`src/features/maintenance/components/CorrigirRegistroAutonomoDialog.tsx`<br>`src/lib/manutencaoAutonoma.ts` |
| `tipo` | `monthly` | compara | `supabase/functions/send-email-report/relatorio.ts` |
| `tipo` | `oee` | compara | `src/components/reports/ReadyReportsPanel.tsx` |
| `tipo` | `ok_nao_ok` | escreve | `src/features/maintenance/components/AutonomousChecklistTemplatesManager.tsx`<br>`supabase/migrations/20261207170000_g18_manutencao_autonoma.sql` |
| `tipo` | `pdf` | escreve | `src/components/technical-assistant/lerDocumento.ts` |
| `tipo` | `pool` | escreve | `src/components/abc/ABCCatalogManagerDialog.tsx` |
| `tipo` | `sistema` | escreve | `src/components/autonomous/AutonomousEventLog.tsx` |
| `tipo` | `texto` | escreve | `src/components/technical-assistant/lerDocumento.ts` |
| `tipo` | `weekly` | compara | `supabase/functions/_shared/dateBrt.ts`<br>`supabase/functions/send-email-report/relatorio.ts` |
| `status` | `CONNECTING` | escreve | `src/lib/realtimeChannel.ts` |
| `status` | `Cancelado` | escreve | `src/components/design-system/sections/tables/BasicAndStripedTables.tsx`<br>`src/components/design-system/sections/tables/InteractiveTables.tsx` |
| `status` | `Equilibrado` | escreve | `src/features/analytics/components/bi/FuturisticBI.tsx` |
| `status` | `Pago` | compara, escreve | `src/components/design-system/sections/tables/BasicAndStripedTables.tsx`<br>`src/components/design-system/sections/tables/InteractiveTables.tsx` |
| `status` | `Pendente` | compara, escreve | `src/components/design-system/sections/tables/BasicAndStripedTables.tsx`<br>`src/components/design-system/sections/tables/InteractiveTables.tsx` |
| `status` | `SUBSCRIBED` | compara | `src/pages/NotificationsPage.tsx` |
| `status` | `Status` | escreve | `src/features/maintenance/components/ExecutionAuditTrail.tsx`<br>`src/features/maintenance/components/ExecutionRecordView.tsx` |
| `status` | `active` | compara | `src/components/traceability/TraceabilityStatsCards.tsx`<br>`src/pages/OperatorsPage.tsx`<br>`src/pages/TraceabilityPage.tsx` |
| `status` | `all` | compara, escreve | `src/pages/OperatorsPage.tsx` |
| `status` | `approved` | compara, escreve | `src/components/documents/DocumentViewer.tsx`<br>`src/components/documents/DocumentsList.tsx`<br>`src/components/settings/PasswordResetRequests.tsx`<br>`src/features/maintenance/components/ExecutionDetailsModal.tsx`<br>`src/features/maintenance/components/ExecutionRecordView.tsx`<br>… +6 |
| `status` | `aprovada` | compara | `src/features/jobs/hooks/useFirstPieceApproval.ts` |
| `status` | `blocked` | compara | `src/components/traceability/TraceabilityStatsCards.tsx` |
| `status` | `blocked_ip` | escreve | `supabase/functions/check-login-lockout/index.ts` |
| `status` | `cancelled` | compara, escreve, filtra | `src/components/jobs/JobDetailsModal.tsx`<br>`src/components/jobs/JobQuickActions.tsx`<br>`src/components/shift/PendingTasksPanel.tsx`<br>`src/features/inventory/hooks/useLogistics.ts`<br>`src/features/jobs/services/jobsService.ts`<br>… +10 |
| `status` | `completed` | compara, escreve, filtra | `src/components/shift/PendingTasksPanel.tsx`<br>`src/features/maintenance/components/ExecutionDetailsModal.tsx`<br>`src/features/maintenance/components/ExecutionRecordView.tsx`<br>`src/features/maintenance/components/MachineTPMPanel.tsx`<br>`src/features/maintenance/components/MachineTPMTimeline.tsx`<br>… +7 |
| `status` | `concluido` | escreve | `src/hooks/useManutencaoAutonoma.ts`<br>`src/lib/manutencaoAutonoma.ts` |
| `status` | `connected` | compara, escreve | `src/components/integrations/IntegrationHub.tsx`<br>`src/features/analytics/hooks/useRealtimeConnection.ts` |
| `status` | `connecting` | compara | `src/components/dashboard/RealtimeIndicator.tsx` |
| `status` | `correction_requested` | compara, escreve, filtra | `src/features/maintenance/components/ExecutionDetailsModal.tsx`<br>`src/features/maintenance/components/ExecutionRecordView.tsx`<br>`src/features/maintenance/components/TPMExecutionHistory.tsx`<br>`src/features/maintenance/hooks/useTPMApprovalMutations.ts`<br>`src/features/maintenance/hooks/useTPMLifecycleMutations.ts`<br>… +1 |
| `status` | `critical` | compara | `src/components/operator/ProductionTimer.tsx`<br>`src/components/scheduling/CapacityHealthPanel.tsx`<br>`src/hooks/useTechniqueCapacityAlerts.ts` |
| `status` | `degraded` | compara | `supabase/functions/health-monitor/persistencia.ts` |
| `status` | `delayed` | compara, escreve | `src/components/calendar/AgendaView.tsx`<br>`src/components/dashboard/AlertsWidget.tsx`<br>`src/components/design-system/sections/tables/InteractiveTables.tsx`<br>`src/components/jobs/JobQuickActions.tsx`<br>`src/components/kanban/KanbanMetricsBar.tsx`<br>… +20 |
| `status` | `delivered` | compara | `src/components/logistics/EditShipmentModal.tsx`<br>`src/pages/LogisticsPage.tsx` |
| `status` | `disconnected` | escreve | `src/components/integrations/IntegrationHub.tsx` |
| `status` | `draft` | compara, escreve | `src/features/maintenance/components/TPMNotificationTemplates.tsx`<br>`src/hooks/technical-sheets/technicalSheetsTypes.ts` |
| `status` | `duplicate` | compara | `supabase/functions/_shared/zapp-send.ts` |
| `status` | `em_dia` | compara | `src/features/admin/components/monitoring/BackupFreshnessCard.tsx` |
| `status` | `error` | compara | `src/components/error/RouteRetryButton.tsx`<br>`src/components/integrations/Bitrix24SyncHistory.tsx` |
| `status` | `fail` | compara, escreve | `src/features/admin/components/security/SecurityOverviewCard.tsx`<br>`src/features/admin/hooks/useEdgeHealthHistory.ts`<br>`src/features/maintenance/hooks/useTPMLifecycleMutations.ts`<br>`src/lib/simulation.ts`<br>`src/pages/SimulationDashboard.tsx`<br>… +2 |
| `status` | `failed` | compara, escreve | `src/features/maintenance/components/TPMNotificationQueue.tsx`<br>`supabase/functions/check-login-lockout/index.ts`<br>`supabase/functions/tpm-notifications/index.ts` |
| `status` | `falhou` | compara | `src/components/integrations/WebhooksPanel.tsx` |
| `status` | `finished` | compara, escreve, filtra | `src/components/calendar/JobQuickActions.tsx`<br>`src/components/design-system/sections/tables/InteractiveTables.tsx`<br>`src/components/jobs/JobDetailsModal.tsx`<br>`src/components/jobs/JobQuickActions.tsx`<br>`src/components/jobs/JobTraceabilityTab.tsx`<br>… +41 |
| `status` | `fulfilled` | compara | `src/features/auth/components/AuthProvider.tsx`<br>`src/hooks/abc/useABCMutations.ts`<br>`supabase/functions/send-email-report/index.ts` |
| `status` | `good` | escreve | `src/components/operator/ProductionTimer.tsx` |
| `status` | `healthy` | escreve | `src/components/settings/useSystemStatus.ts` |
| `status` | `idle` | compara, escreve | `src/components/dashboard/LiveMachineStatusPanel.tsx`<br>`src/features/production/hooks/useMachineStatusHub.ts` |
| `status` | `in_progress` | compara, escreve, filtra | `src/components/technical-assistant/ChatArea.tsx`<br>`src/features/maintenance/components/ExecutionDetailsModal.tsx`<br>`src/features/maintenance/components/MachineTPMTimeline.tsx`<br>`src/features/maintenance/components/TPMExecutionHistory.tsx`<br>`src/features/maintenance/hooks/types.ts`<br>… +2 |
| `status` | `in_transit` | compara | `src/pages/LogisticsPage.tsx` |
| `status` | `in_triage` | compara, escreve | `src/features/packaging/components/PackagingStatsCards.tsx`<br>`src/features/packaging/components/PackagingTaskDetail.tsx`<br>`src/features/packaging/hooks/usePackagingSettings.ts`<br>`src/pages/PackagingDashboard.tsx`<br>`src/pages/PackagingKioskPage.tsx` |
| `status` | `inactive` | compara | `src/pages/OperatorsPage.tsx` |
| `status` | `logged_only` | escreve | `supabase/functions/webhook-handler/index.ts` |
| `status` | `na` | compara, escreve | `src/features/maintenance/components/AutonomousChecklistForm.tsx`<br>`src/features/maintenance/components/CorrigirRegistroAutonomoDialog.tsx`<br>`src/lib/manutencaoAutonoma.ts` |
| `status` | `nao_ok` | compara, escreve | `src/features/maintenance/components/AutonomousChecklistForm.tsx`<br>`src/features/maintenance/components/AutonomousMaintenancePanel.tsx`<br>`src/features/maintenance/components/CorrigirRegistroAutonomoDialog.tsx`<br>`src/features/maintenance/hooks/useAutonomousMaintenance.ts`<br>`src/lib/manutencaoAutonoma.ts` |
| `status` | `no_subscription` | escreve | `supabase/functions/send-push-notification/index.ts` |
| `status` | `normal` | escreve | `src/hooks/useTechniqueCapacityAlerts.ts` |
| `status` | `ok` | compara, escreve | `src/features/maintenance/components/AutonomousChecklistForm.tsx`<br>`src/features/maintenance/components/CorrigirRegistroAutonomoDialog.tsx`<br>`src/features/maintenance/hooks/useAutonomousMaintenance.ts`<br>`src/lib/manutencaoAutonoma.ts`<br>`supabase/migrations/20261207170000_g18_manutencao_autonoma.sql` |
| `status` | `on_hold` | compara | `src/features/packaging/components/PackagingTaskDetail.tsx`<br>`src/features/packaging/hooks/usePackagingSettings.ts`<br>`src/pages/PackagingDashboard.tsx` |
| `status` | `open` | compara, escreve, filtra | `src/components/shift/HandoverDetailsModal.tsx`<br>`src/components/shift/OccurrencesPanel.tsx`<br>`src/hooks/shift-handover/shiftHandoverTypes.ts`<br>`src/pages/ShiftHandoverPage.tsx` |
| `status` | `overdue` | compara, escreve | `src/components/design-system/hooks/MaintenanceOperatorDemos.tsx` |
| `status` | `packaging` | compara, escreve | `src/features/packaging/components/PackagingStatsCards.tsx`<br>`src/features/packaging/components/PackagingTaskDetail.tsx`<br>`src/features/packaging/hooks/usePackagingSettings.ts`<br>`src/features/packaging/services/packagingService.ts`<br>`src/pages/PackagingDashboard.tsx`<br>… +1 |
| `status` | `partial` | compara, escreve | `src/components/integrations/Bitrix24SyncHistory.tsx`<br>`supabase/functions/webhook-handler/index.ts` |
| `status` | `pass` | compara, escreve | `src/components/settings/SettingsBackupTab.tsx`<br>`src/components/settings/SettingsGeneralTab.tsx`<br>`src/features/admin/components/security/SecurityOverviewCard.tsx`<br>`src/features/maintenance/components/MaintenanceExecutionModal.tsx`<br>`src/features/maintenance/hooks/types.ts`<br>… +5 |
| `status` | `paused` | compara, escreve | `src/components/calendar/JobQuickActions.tsx`<br>`src/components/dashboard/LiveMachineStatusPanel.tsx`<br>`src/components/dashboard/ResumeCard.tsx`<br>`src/components/jobs/JobDetailsModal.tsx`<br>`src/components/jobs/JobQuickActions.tsx`<br>… +10 |
| `status` | `pendente` | compara, escreve, filtra | `src/components/integrations/WebhooksPanel.tsx`<br>`src/components/jobs/FirstPieceApprovalTab.tsx`<br>`src/features/jobs/hooks/useFirstPieceApproval.ts`<br>`supabase/functions/webhook-dispatch/index.ts` |
| `status` | `pending` | compara, escreve, filtra | `src/components/dashboard/ShiftHandoverWidget.tsx`<br>`src/components/documents/DocumentApprovalPanel.tsx`<br>`src/components/documents/DocumentViewer.tsx`<br>`src/components/logistics/CreateShipmentModal.tsx`<br>`src/components/settings/PasswordResetRequests.tsx`<br>… +23 |
| `status` | `pending_acceptance` | compara, escreve | `src/components/shift/HandoverDetailsModal.tsx`<br>`src/hooks/shift-handover/useShiftHandoverMutations.ts`<br>`src/pages/ShiftHandoverPage.tsx` |
| `status` | `processing` | compara | `src/features/maintenance/components/TPMNotificationQueue.tsx` |
| `status` | `producing` | compara | `src/components/dashboard/LiveMachineStatusPanel.tsx` |
| `status` | `production` | compara, escreve, filtra | `src/components/calendar/AgendaView.tsx`<br>`src/components/calendar/JobQuickActions.tsx`<br>`src/components/dashboard/LiveMachineStatusPanel.tsx`<br>`src/components/dashboard/ResumeCard.tsx`<br>`src/components/design-system/sections/tables/InteractiveTables.tsx`<br>… +39 |
| `status` | `provider_not_configured` | compara, escreve | `src/features/maintenance/components/TPMNotificationLogs.tsx`<br>`supabase/functions/send-push-notification/index.ts` |
| `status` | `published` | compara, escreve, filtra | `src/components/knowledge/KnowledgeStatusBadge.tsx`<br>`src/components/knowledge/TechnicalSheetHeader.tsx`<br>`src/components/knowledge/TechnicalSheetViewer.tsx`<br>`src/features/jobs/hooks/useJobInventoryCheck.ts`<br>`src/features/maintenance/components/TPMNotificationTemplates.tsx` |
| `status` | `quarantine` | compara | `src/components/traceability/TraceabilityStatsCards.tsx` |
| `status` | `queue` | compara, escreve, filtra | `src/components/design-system/sections/tables/InteractiveTables.tsx`<br>`src/components/jobs/JobQuickActions.tsx`<br>`src/features/admin/hooks/useBIExport.ts`<br>`src/features/analytics/components/bi/FuturisticBI.tsx`<br>`src/features/jobs/hooks/useDuplicateJob.ts`<br>… +9 |
| `status` | `read` | compara, escreve, filtra | `src/features/notifications/hooks/useNotifications.ts` |
| `status` | `ready` | compara, escreve, filtra | `src/components/dashboard/AlertsWidget.tsx`<br>`src/components/dashboard/BufferPromotionStatus.tsx`<br>`src/components/design-system/sections/tables/InteractiveTables.tsx`<br>`src/components/jobs/JobQuickActions.tsx`<br>`src/components/kiosk/KioskMode.tsx`<br>… +8 |
| `status` | `ready_to_ship` | compara, escreve | `src/features/packaging/components/PackagingStatsCards.tsx`<br>`src/features/packaging/components/PackagingTaskDetail.tsx`<br>`src/features/packaging/hooks/usePackagingQuality.ts`<br>`src/features/packaging/hooks/usePackagingSettings.ts`<br>`src/features/packaging/hooks/usePackagingThroughput.ts`<br>… +3 |
| `status` | `rejected` | compara, escreve | `src/components/documents/DocumentsList.tsx`<br>`src/components/settings/PasswordResetRequests.tsx`<br>`src/hooks/abc/useABCMutations.ts`<br>`src/hooks/useDocuments.ts`<br>`src/pages/KanbanBoard.tsx`<br>… +2 |
| `status` | `reprovada` | compara | `src/components/jobs/FirstPieceApprovalTab.tsx` |
| `status` | `returned` | compara | `src/pages/LogisticsPage.tsx` |
| `status` | `review_needed` | compara | `src/components/knowledge/KnowledgeStatusBadge.tsx` |
| `status` | `rework` | compara, escreve | `src/components/jobs/JobQuickActions.tsx`<br>`src/features/jobs/hooks/useSchedulingData.ts`<br>`src/features/production/hooks/useOperatorDashboardData.ts`<br>`src/hooks/useAlertCount.ts`<br>`src/pages/AlertsDashboard.tsx`<br>… +3 |
| `status` | `scheduled` | compara, escreve | `src/components/calendar/QuickJobDrawer.tsx`<br>`src/components/design-system/hooks/MaintenanceOperatorDemos.tsx`<br>`src/components/jobs/JobQuickActions.tsx`<br>`src/components/kanban/DraggableJobCard.tsx`<br>`src/features/admin/components/audit/AuditEntryCard.tsx`<br>… +7 |
| `status` | `sending` | escreve, filtra | `supabase/functions/send-push-notification/index.ts` |
| `status` | `sent` | compara, escreve | `src/features/maintenance/components/TPMNotificationQueue.tsx`<br>`supabase/functions/cron-alert-email/index.ts`<br>`supabase/functions/send-email-report/index.ts`<br>`supabase/functions/tpm-notifications/queueProcessor.ts` |
| `status` | `string` | compara | `src/features/analytics/hooks/useBottleneckPrediction.ts`<br>`src/features/analytics/hooks/useKPIs.ts`<br>`src/features/analytics/hooks/useLoadBalancing.ts`<br>`src/features/jobs/hooks/useSmartSequencing.ts` |
| `status` | `success` | compara, escreve | `src/components/integrations/Bitrix24SyncHistory.tsx`<br>`src/features/maintenance/components/TPMNotificationLogs.tsx`<br>`supabase/functions/bitrix24-sync/index.ts`<br>`supabase/functions/check-login-lockout/index.ts`<br>`supabase/functions/tpm-notifications/queueProcessor.ts` |
| `status` | `unread` | escreve | `src/features/notifications/hooks/useNotifications.ts` |
| `status` | `upcoming` | compara, escreve | `src/components/design-system/hooks/MaintenanceOperatorDemos.tsx` |
| `status` | `verified` | compara, escreve | `src/components/settings/TwoFactorSetup.tsx`<br>`src/features/admin/components/security/MFASettings.tsx`<br>`src/features/auth/hooks/useAuthenticatorAssuranceLevel.ts`<br>`src/features/auth/hooks/useMFA.ts` |
| `status` | `warn` | compara, escreve | `src/components/settings/SettingsGeneralTab.tsx`<br>`src/features/admin/components/security/SecurityOverviewCard.tsx`<br>`supabase/functions/health-monitor/persistencia.ts` |
| `status` | `warning` | compara | `src/components/operator/ProductionTimer.tsx`<br>`src/components/scheduling/CapacityHealthPanel.tsx`<br>`src/hooks/useTechniqueCapacityAlerts.ts` |
| `state` | `closed` | escreve | `src/lib/circuitBreaker.ts` |
| `state` | `connected` | compara, escreve | `src/components/settings/SettingsBackupTab.tsx`<br>`src/components/settings/useSystemStatus.ts` |
| `state` | `disconnected` | escreve | `src/components/settings/useSystemStatus.ts` |
| `state` | `error` | compara | `src/components/design-system/hooks/PredictionHooksDemos.tsx` |
| `state` | `half_open` | compara | `src/lib/circuitBreaker.ts` |
| `state` | `idle` | compara | `src/components/design-system/hooks/PredictionHooksDemos.tsx` |
| `state` | `installed` | compara | `src/hooks/useServiceWorkerUpdate.ts` |
| `state` | `loading` | compara | `src/components/design-system/hooks/PredictionHooksDemos.tsx` |
| `state` | `open` | compara | `src/lib/circuitBreaker.ts` |
| `state` | `retrying` | compara | `src/components/design-system/hooks/PredictionHooksDemos.tsx` |
| `state` | `success` | compara | `src/components/design-system/hooks/PredictionHooksDemos.tsx` |
| `state` | `suspended` | compara | `src/components/layout/QuickFavoritesBar.tsx`<br>`src/features/notifications/hooks/useNotificationSounds.ts`<br>`src/lib/soundFeedback.ts` |
| `state` | `unknown` | escreve | `src/components/settings/SettingsBackupTab.tsx`<br>`src/components/settings/useSystemStatus.ts` |
| `login_status` | `failed` | filtra | `src/features/admin/hooks/useMonitoringData.ts` |
| `sheet_status` | `draft` | escreve | `src/integrations/supabase/types.ts` |

### E.4 Enums e listas de valores

| Nome | Valores | Onde |
|---|---|---|
| app_role | `coordinator`, `operator`, `manager`, `admin` | banco |
| sheet_status | `draft`, `published`, `review_needed` | banco |
| skill_level | `basic`, `advanced`, `expert` | banco |
| ActivityType | create \| update \| delete \| view \| login \| logout \| settings \| error \| success \| warning | `src/components/activity/activityLogTypes.ts` |
| CalendarGroupBy | machine \| technique | `src/components/calendar/types.ts` |
| OrigemCadastro | singu_empresas \| singu_contatos \| promo_produtos \| dp_colaboradores | `src/components/integrations/CadastrosEspelhoPanel.tsx` |
| ViewMode | expanded \| compact | `src/components/kanban/KanbanFiltersBar.tsx` |
| SwimlanesMode | none \| technique \| machine | `src/components/kanban/KanbanFiltersBar.tsx` |
| CommandCategory | navigation \| actions \| settings \| recent \| contextual \| jobs \| search | `src/components/navigation/CommandPaletteCommands.tsx` |
| InsightType | success \| warning \| info \| tip | `src/components/operators/workforceInsights.ts` |
| QrPayloadKind | operator_badge \| inventory \| lot \| job_id \| job_order \| invalid | `src/components/qrcode/qrPayload.ts` |
| OPCOES_TIMEOUT_SESSAO | 15, 30, 60, 120 | `src/components/settings/SessionSecurityCard.tsx` |
| CheckStatus | pass \| warn \| fail | `src/components/settings/useSystemStatus.ts` |
| HistoryPeriodPreset | today \| 7d \| 30d \| all \| custom | `src/features/admin/components/audit/HistoryPeriodFilter.tsx` |
| ExportFormat | csv \| json | `src/features/admin/hooks/useDataExport.ts` |
| ImportColumnType | text \| numeric \| integer \| uuid \| date \| timestamp | `src/features/admin/hooks/useDataImport.ts` |
| GeoBlockingMode | blocklist \| allowlist | `src/features/admin/hooks/useGeoBlocking.ts` |
| MonitoringWindow | 1h \| 24h \| 7d | `src/features/admin/hooks/useMonitoringData.ts` |
| AUDIT_LOG_ENTITY_TYPES | 'jobs', 'lot_components', 'lot_quality_inspections', 'packaging_tasks', 'packaging_task_checklist', 'packaging_defects', 'shipments', 'shipping_providers', 'user_role', | `src/features/admin/lib/auditEntities.ts` |
| TomInsight | alerta \| ok \| info | `src/features/admin/lib/insightsAuditoria.ts` |
| CAMPOS_CRITICOS | 'unit_cost', 'cost', 'price', 'valor', 'custo_unitario', 'preco' | `src/features/admin/lib/insightsAuditoria.ts` |
| BackupFreshnessStatus | em_dia \| atrasado \| sem_execucao | `src/features/analytics/hooks/useBackupFreshness.ts` |
| KPIPeriod | day \| week \| month \| year \| all | `src/features/analytics/hooks/useKPIs.ts` |
| ConnectionStatus | connecting \| connected \| disconnected \| error | `src/features/analytics/hooks/useRealtimeConnection.ts` |
| AuthErrorKind | geo-blocked \| ip-blocked \| lockout \| credentials | `src/features/auth/services/classificarErroLogin.ts` |
| AppRole | coordinator \| operator \| manager \| admin | `src/features/auth/types/auth.types.ts` |
| InventoryCategory | ink \| screen \| solvent \| consumable \| other | `src/features/inventory/hooks/useInventory.ts` |
| INVENTORY_CATEGORIES | { value: 'ink', label: 'Tintas' }, { value: 'screen', label: 'Telas' }, { value: 'solvent', label: 'Solventes' }, { value: 'consumable', label: 'Consumíveis' }, { value: 'other', label: 'Outros' }, | `src/features/inventory/types/inventory.schema.ts` |
| ClasseAbc | A \| B \| C | `src/features/inventory/utils/curvaAbc.ts` |
| JOBS_TRUNCATION_QUERY_KEY | 'jobs-truncation' | `src/features/jobs/hooks/useJobsTruncation.ts` |
| SortField | orderNumber \| client \| scheduledDate \| priority \| quantity \| created_at | `src/features/jobs/lib/pending-queue.ts` |
| SortDirection | asc \| desc | `src/features/jobs/lib/pending-queue.ts` |
| TipoRelatorioOs | job-report \| quality-report | `src/features/jobs/lib/relatorioPdf.ts` |
| KANBAN_COLUMN_STATUSES | 'queue', 'ready', 'scheduled', 'production', 'finished', 'paused', 'delayed', 'rework', | `src/features/jobs/types/kanbanColumns.ts` |
| LOT_STATUSES | 'active', 'quarantine', 'consumed', 'expired' | `src/features/jobs/types/lot.schema.ts` |
| StatusRegistroAutonomo | concluido \| abnormalidade | `src/features/maintenance/hooks/useAutonomousMaintenance.ts` |
| SensorSource | manual \| sensor \| simulado | `src/features/maintenance/hooks/useSensorReadings.ts` |
| FonteLeitura | manual \| sensor \| simulado | `src/features/maintenance/hooks/useTelemetriaMaquinas.ts` |
| StatusMonitor | ok \| atencao \| alerta \| sem-dados | `src/features/maintenance/lib/monitoramentoAtivo.ts` |
| SEVERIDADES_TPM | 'upcoming', 'due', 'overdue', 'critical' | `src/features/maintenance/lib/severidadeTpm.ts` |
| CANAIS_TESTE_TPM | 'email', 'whatsapp' | `src/features/notifications/hooks/useTpmNotificationTest.ts` |
| SlaScope | client+technique \| client \| technique \| global | `src/features/packaging/hooks/resolveEffectiveSlaSettings.ts` |
| SlaLevel | ok \| warning \| overdue | `src/features/packaging/hooks/usePackagingSettings.ts` |
| DELAY_CATEGORIES | { value: 'atraso_producao', label: 'Atraso vindo da produção' }, { value: 'fila_manuseio', label: 'Fila no setor de manuseio' }, { value: 'retrabalho', label: 'Retrabalho / defeito' }, { value: 'falta_material', label: 'Falta de material de embalagem' }, { value: 'falta_operador', label: 'Falta de o … | `src/features/packaging/types/packaging.schema.ts` |
| DowntimeType | setup \| maintenance \| breakdown \| idle \| other | `src/features/production/hooks/useMachineDowntime.ts` |
| GoalType | efficiency \| jobs_completed \| pieces_produced \| loss_rate | `src/features/production/hooks/useOperatorGoals.ts` |
| SkillLevel | basic \| advanced \| expert | `src/features/production/hooks/useOperatorSkills.ts` |
| HapticPattern | light \| medium \| heavy \| selection \| success \| warning \| error | `src/hooks/use-haptic-feedback.tsx` |
| SwipeDirection | left \| right \| up \| down | `src/hooks/use-swipe-gesture.tsx` |
| AvaliacaoResposta | up \| down | `src/hooks/useTechnicalMessageFeedback.ts` |
| INK_TYPES | 'vinilica_brilhante', 'vinilica_fosca', 'vinilica_metalica', 'epoxi', 'uv', 'hidrocolor', 'plastisol', 'plasicolor', 'colorpaper', | `src/hooks/technical-sheets/productionParams.ts` |
| SQUEEGEE_TYPES | 'madeira', 'aluminio' | `src/hooks/technical-sheets/productionParams.ts` |
| SQUEEGEE_EDGES | 'reto', 'chanfrado' | `src/hooks/technical-sheets/productionParams.ts` |
| PRODUCTION_INKS_KEY | 'production-inks' | `src/hooks/technical-sheets/useProductionLibrary.ts` |
| MACHINE_PROFILES_KEY | 'machine-setting-profiles' | `src/hooks/technical-sheets/useProductionLibrary.ts` |
| SheetCatalogKind | materials \| product-categories | `src/hooks/technical-sheets/useSheetCatalogMutations.ts` |
| ErroBalanca | sem-suporte \| cancelado \| sem-leitura | `src/lib/balanca.ts` |
| CircuitState | closed \| open \| half_open | `src/lib/circuitBreaker.ts` |
| EscopoDeDados | notifications \| maintenance-alerts-history \| ml-predictions-history \| push-notifications-history \| packaging-overdue | `src/lib/crossTabSync.ts` |
| ErrorSeverity | info \| warning \| error \| critical | `src/lib/errorHandling.ts` |
| LogLevel | debug \| info \| warn \| error \| critical | `src/lib/logger.ts` |
| StatusItem | ok \| nao_ok \| na | `src/lib/manutencaoAutonoma.ts` |
| StatusRegistro | concluido \| abnormalidade | `src/lib/manutencaoAutonoma.ts` |
| TipoItem | ok_nao_ok \| medida | `src/lib/manutencaoAutonoma.ts` |
| NavBackVia | button \| swipe \| hotkey \| breadcrumb \| mobile-header | `src/lib/navTelemetry.ts` |
| OeeComponent | availability \| performance \| quality | `src/lib/oeeScenario.ts` |
| SimulationSource | bitrix24 \| stripe \| system \| unknown \| iot \| energy | `src/lib/simulation.ts` |
| ReplayResult | success \| retry \| conflict | `src/lib/offline/offlineQueue.ts` |
| TransitionPreset | fade \| slide \| zoom \| flip \| parallax \| blur-slide \| none | `src/lib/transitions/index.ts` |
| TransitionEase | linear \| easeIn \| easeOut \| easeInOut \| spring | `src/lib/transitions/index.ts` |
| NavDirection | forward \| backward \| up \| down | `src/lib/transitions/index.ts` |
| RouteRole | coordinator \| manager \| operator \| admin | `src/routes/routePaths.ts` |
| JobPriority | low \| medium \| high \| urgent | `src/types/job.ts` |
| UserRole | coordinator \| operator \| manager | `src/types/scheduling.ts` |
| TechniqueId | silk-textile \| silk-vinyl-flat \| silk-vinyl-rotative \| silk-decal \| fiber-laser \| laser-co2 \| laser-uv \| tampo \| hot-stamp \| thermal-press \| sublimation-mug \| decal-oven \| dtf-uv-application \| dtf-textile \| dtf-uv \| cut-media | `src/types/scheduling.ts` |
| ViewMode | daily \| weekly \| kanban \| list \| occupancy \| alerts | `src/types/scheduling.ts` |
| AppRole | admin \| manager \| coordinator \| operator | `supabase/functions/_shared/auth.ts` |
| Aal | aal1 \| aal2 | `supabase/functions/_shared/auth.ts` |
| STATUS_ENCERRADOS | "finished", "cancelled" | `supabase/functions/_shared/capacidadeProducao.ts` |
| CheckStatus | pass \| warn \| fail | `supabase/functions/_shared/checkStatus.ts` |
| ERP_JOB_STATUS | "queue", "ready", "scheduled", "production", "finished", "paused", "cancelled", "delayed", "rework" | `supabase/functions/_shared/contracts.ts` |
| TipoDePeriodo | daily \| weekly \| monthly | `supabase/functions/_shared/dateBrt.ts` |
| RegistroAlerta | confirmado \| aviso_no_app \| nada | `supabase/functions/_shared/emailDelivery.ts` |
| LogLevel | debug \| info \| warn \| error | `supabase/functions/_shared/logger.ts` |
| RateGuardBucket | memory-global \| memory-ip \| per-ip \| global | `supabase/functions/_shared/publicRateGuard.ts` |
| SeveridadeDeConsulta | normal \| slow \| very_slow \| error | `supabase/functions/_shared/queryTelemetryRules.ts` |
| STATUS_DE_JOB | "queue", "ready", "scheduled", "production", "finished", "cancelled" | `supabase/functions/bitrix24-sync/schemas.ts` |
| TipoRelatorio | daily \| weekly \| monthly \| custom | `supabase/functions/send-email-report/relatorio.ts` |
| SeveridadeTpm | overdue \| warning \| info | `supabase/functions/tpm-notifications/agendamento.ts` |

## F. Validações de entrada

### F.1 Schemas Zod

- **activityFormSchema** (`src/components/abc/ABCActivitiesCard.tsx`, z.object):
  ```ts
  { name: z.string().trim().min(2, 'Dê um nome com pelo menos 2 letras').max(120, 'No máximo 120 caracteres'), cost_driver: z.enum(['machine_hours', 'setup_count', 'quantity', 'labor_hours'], { error: 'Escolha o direcionador de custo', }), technique_id: z.string(), description: z.string().trim().max(500, 'No máximo 500 caracteres'), }
  ```
- **quickJobSchema** (`src/components/calendar/quickJobSchema.ts`, z.object):
  ```ts
  { order_number: z.string().trim().min(1, 'OS obrigatória').max(60, 'OS com mais de 60 caracteres'), client: z.string().trim().min(1, 'Cliente obrigatório').max(120, 'Cliente com mais de 120 caracteres'), product: z.string().trim().min(1, 'Produto obrigatório').max(120, 'Produto com mais de 120 caracteres'), quantity: z .string() .trim() .regex(/^\d+$/, 'Quantidade deve ser um número inteiro') .refine((v) => Number(v) > 0, 'Quantidade deve ser maior que zero') .refine((v) => Number(v) <= 100_000, 'Quantidade acima do limite'), technique_id: z.string().min(1, 'Técnica obrigatória').max(64), machine_id: z.string().min(1, 'Máquina obrigatória').max(64), start_time: z.string().regex(/^\d{2}:\d{2}$/, 'Horário inválido').max(5), end_time: z.string().regex(/^\d{2}:\d{2}$/, 'Horário inválido').max(5), }
  ```
  - Regras cruzadas (refine): “Quantidade deve ser maior que zero” · “Quantidade acima do limite”
- **jobEditSchema** (`src/components/jobs/JobDetailsModal.tsx`, derivado de `jobEditFieldsSchema`, encadeia pick):
  ```ts
  jobEditFieldsSchema.pick({ order_number: true, client: true, product: true, gravure_color: true, notes: true, priority: true, quantity: true, })
  ```
- **parsed** (`src/contexts/UserPreferencesContext.tsx`, derivado de `settingsSchema`, encadeia partial, safeParse):
  ```ts
  settingsSchema.partial().safeParse(raw)
  ```
- **formSchema** (`src/features/admin/components/security/ChangePasswordCard.tsx`, z.object, encadeia refine):
  ```ts
  { password: newPasswordSchema(), confirmPassword: z.string(), }
  ```
  - Regras cruzadas (refine): “As senhas não coincidem”
- **cronHealthRowSchema** (`src/features/admin/hooks/useCronHealth.ts`, z.object):
  ```ts
  { jobid: z.number(), jobname: z.string().nullable(), schedule: z.string().nullable(), active: z.boolean().nullable(), last_status: z.string().nullable(), last_run: z.string().nullable(), last_duration_ms: z.number().nullable(), consecutive_failures: z.number().nullable(), last_error: z.string().nullable(), }
  ```
- **parsed** (`src/features/admin/hooks/useCronHealth.ts`, z.array):
  ```ts
  cronHealthRowSchema
  ```
- **cronHealthHistoryRowSchema** (`src/features/admin/hooks/useCronHealthHistory.ts`, z.object):
  ```ts
  { id: z.string(), jobid: z.number(), jobname: z.string().nullable(), consecutive_failures: z.number().nullable(), last_status: z.string().nullable(), last_duration_ms: z.number().nullable(), captured_at: z.string(), is_stale: z.boolean().nullable().optional(), expected_interval_minutes: z.number().nullable().optional(), }
  ```
- **parsed** (`src/features/admin/hooks/useCronHealthHistory.ts`, z.array):
  ```ts
  cronHealthHistoryRowSchema
  ```
- **cronP95DailyRowSchema** (`src/features/admin/hooks/useCronP95Daily.ts`, z.object):
  ```ts
  { day: z.string(), jobid: z.number(), jobname: z.string().nullable(), samples: z.number(), p95_ms: z.number().nullable(), avg_ms: z.number().nullable(), max_ms: z.number().nullable(), failure_rate_pct: z.coerce.number(), }
  ```
- **parsed** (`src/features/admin/hooks/useCronP95Daily.ts`, z.array):
  ```ts
  cronP95DailyRowSchema
  ```
- **cspReportSchema** (`src/features/admin/hooks/useCspViolationReports.ts`, z.object):
  ```ts
  { id: z.string(), document_uri: z.string().nullish(), violated_directive: z.string().nullish(), effective_directive: z.string().nullish(), blocked_uri: z.string().nullish(), source_file: z.string().nullish(), line_number: z.number().nullish(), disposition: z.string().nullish(), created_at: z.string(), }
  ```
- **parsed** (`src/features/admin/hooks/useCspViolationReports.ts`, z.array):
  ```ts
  cspReportSchema
  ```
- **edgeCheckStatusSchema** (`src/features/admin/hooks/useEdgeHealthHistory.ts`, z.enum):
  ```ts
  ["pass", "warn", "fail"]
  ```
- **edgeCheckSchema** (`src/features/admin/hooks/useEdgeHealthHistory.ts`, z.object):
  ```ts
  { status: z.unknown().optional(), time: z.string().optional(), observedUnit: z.string().nullish(), observedValue: z.number().nullish(), }
  ```
- **edgeHealthRowSchema** (`src/features/admin/hooks/useEdgeHealthHistory.ts`, z.object):
  ```ts
  { id: z.string(), status: z.unknown(), checks: z.record(z.string(), edgeCheckSchema).nullish(), latency_ms: z.number().nullish(), source: z.string(), captured_at: z.string(), }
  ```
- **parsed** (`src/features/admin/hooks/useEdgeHealthHistory.ts`, z.array):
  ```ts
  edgeHealthRowSchema
  ```
- **systemMetricsSnapshotSchema** (`src/features/admin/hooks/useSystemMetrics.ts`, z.object):
  ```ts
  { id: z.string(), collected_at: z.string(), metrics: z.record(z.string(), z.unknown()).default({}), }
  ```
- **parsed** (`src/features/admin/hooks/useSystemMetrics.ts`, z.array):
  ```ts
  systemMetricsSnapshotSchema
  ```
- **overallStatusSchema** (`src/features/admin/hooks/useSystemStatusSummary.ts`, z.enum):
  ```ts
  ["operational", "degraded", "outage", "unknown"]
  ```
- **systemStatusSummarySchema** (`src/features/admin/hooks/useSystemStatusSummary.ts`, z.object):
  ```ts
  { total_jobs: z.number(), healthy_jobs: z.number(), failing_jobs: z.number(), stale_jobs: z.number(), last_capture: z.string().nullable(), edge_status: overallStatusSchema.nullable().default("unknown"), edge_last_check: z.string().nullable().default(null), }
  ```
- **parsed** (`src/features/admin/hooks/useSystemStatusSummary.ts`, z.array):
  ```ts
  systemStatusSummarySchema
  ```
- **inventoryCategorySchema** (`src/features/inventory/types/inventory.schema.ts`, z.enum):
  ```ts
  ['ink', 'screen', 'solvent', 'consumable', 'other']
  ```
- **inventoryItemFormSchema** (`src/features/inventory/types/inventory.schema.ts`, z.object):
  ```ts
  { name: z.string().trim().min(2, 'Dê um nome com pelo menos 2 letras').max(120, 'No máximo 120 caracteres'), category: inventoryCategorySchema, unit: z.string().trim().min(1, 'Informe a unidade (ex.: kg, L, un)').max(16, 'No máximo 16 caracteres'), min_stock_level: z .number({ error: 'Informe um número' }) .min(0, 'O mínimo não pode ser negativo') .max(1_000_000, 'Valor acima do limite'), price_per_unit: z .number({ error: 'Informe um número' }) .min(0, 'O preço não pode ser negativo') .max(1_000_000, 'Valor acima do limite'), location: z.string().trim().max(80, 'No máximo 80 caracteres').optional().or(z.literal('')), specification: z.string().trim().max(500, 'No máximo 500 caracteres').optional().or(z.literal('')), }
  ```
- **jobStatusSchema** (`src/features/jobs/types/job.schema.ts`, z.enum):
  ```ts
  Object.values(JOB_STATUSES) as [JobStatusCanonico, ...JobStatusCanonico[]],
  ```
- **jobPrioritySchema** (`src/features/jobs/types/job.schema.ts`, z.enum):
  ```ts
  ['low', 'medium', 'high', 'urgent']
  ```
- **uuidDoBanco** (`src/features/jobs/types/job.schema.ts`, z.string):
  ```ts
  
  ```
- **jobCamposBase** (`src/features/jobs/types/job.schema.ts`, z.object):
  ```ts
  { id: uuidDoBanco, order_number: z.string().min(1, 'Número do pedido é obrigatório').max(100, 'Número do pedido muito longo'), client: z.string().min(1, 'Cliente é obrigatório').max(200, 'Nome do cliente muito longo'), product: z.string().min(1, 'Produto é obrigatório').max(200, 'Nome do produto muito longo'), quantity: z.number().int().positive('Quantidade deve ser positiva').max(1_000_000, 'Quantidade muito alta'), technique_id: z.string().min(1, 'Técnica é obrigatória'), machine_id: uuidDoBanco.nullable().optional(), priority: jobPrioritySchema.catch('medium'), status: jobStatusSchema.catch('queue'), estimated_duration: z.number().positive().max(43_200, 'Duração estimada não pode exceder 30 dias').default(60), scheduled_date: z.string().nullable().optional(), start_time: z.string().nullable().optional(), end_time: z.string().nullable().optional(), notes: z.string().max(2000, 'Observações muito longas').nullable().optional(), cancel_reason: z.string().max(2000, 'Motivo do cancelamento muito longo').nullable().optional(), gravure_color: z.string().max(50, 'Cor muito longa').nullable().optional(), produced_quantity: z.coerce.number().nullable().optional(), lost_pieces: z.coerce.number().nullable().optional(), }
  ```
- **jobQuantityFromInput** (`src/features/jobs/types/job.schema.ts`, z.string, encadeia refine):
  ```ts
  
  ```
  - Regras cruzadas (refine): “Quantidade deve ser maior que zero” · “Quantidade muito alta”
- **jobFormSchema** (`src/features/jobs/types/job.schema.ts`, derivado de `jobCamposBase`, encadeia extend, omit):
  ```ts
  jobCamposBase.omit({ id: true, status: true, produced_quantity: true, lost_pieces: true }).extend({ quantity: z.coerce.number().int().positive('Quantidade deve ser positiva').max(1_000_000, 'Quantidade muito alta'), estimated_duration: z.coerce.number().positive('Duração estimada deve ser positiva').max(43_200, 'Duração estimada não pode exceder 30 dias').default(60), })
  ```
- **jobFormFieldsSchema** (`src/features/jobs/types/job.schema.ts`, derivado de `jobFormSchema`, encadeia extend, omit):
  ```ts
  jobFormSchema .omit({ quantity: true, notes: true, gravure_color: true, machine_id: true }) .extend({ quantity: jobQuantityFromInput, notes: z.string().max(2000, 'Observações muito longas').default(''), gravure_color: z.string().max(50, 'Cor muito longa').default(''), machine_id: uuidDoBanco.or(z.literal('')).default(''), })
  ```
- **jobEditFieldsSchema** (`src/features/jobs/types/job.schema.ts`, derivado de `jobFormFieldsSchema`, encadeia extend, omit):
  ```ts
  jobFormFieldsSchema .omit({ quantity: true, machine_id: true, start_time: true, end_time: true }) .extend({ quantity: z.number().int().positive('Quantidade deve ser positiva').max(1_000_000, 'Quantidade muito alta'), })
  ```
- **lotSchema** (`src/features/jobs/types/lot.schema.ts`, z.object):
  ```ts
  { id: z.string().uuid(), lot_number: z.string().min(1, 'Número do lote é obrigatório').max(100, 'Número do lote muito longo'), job_id: z.string().uuid('Job é obrigatório').nullable(), product_name: z.string().min(1, 'Produto é obrigatório').max(200, 'Nome do produto muito longo'), quantity: z.number().int().positive('Quantidade deve ser positiva').max(1_000_000, 'Quantidade muito alta'), status: z.enum(LOT_STATUSES).default('active'), notes: z.string().max(2000, 'Observações muito longas').nullable().optional(), }
  ```
- **lotFormSchema** (`src/features/jobs/types/lot.schema.ts`, derivado de `lotSchema`, encadeia omit):
  ```ts
  lotSchema.omit({ id: true, status: true })
  ```
- **registroExecucaoSchema** (`src/features/maintenance/components/MaintenanceExecutionModal.tsx`, derivado de `maintenanceSchema`, encadeia pick):
  ```ts
  maintenanceSchema.pick({ notes: true, downtime_minutes: true, total_cost: true, })
  ```
- **defectPhotoRefSchema** (`src/features/packaging/types/defectPhotoRef.ts`, z.string, encadeia refine):
  ```ts
  
  ```
- **packagingTaskStatusSchema** (`src/features/packaging/types/packaging.schema.ts`, z.enum):
  ```ts
  [ 'pending', 'in_triage', 'packaging', 'ready_to_ship', 'on_hold', ]
  ```
- **packagingDefectTypeSchema** (`src/features/packaging/types/packaging.schema.ts`, z.enum):
  ```ts
  [ 'print_misalignment', 'color_deviation', 'scratch', 'contamination', 'wrong_material', 'dimensional', 'other', ]
  ```
- **packagingDefectSeveritySchema** (`src/features/packaging/types/packaging.schema.ts`, z.enum):
  ```ts
  ['minor', 'major', 'critical']
  ```
- **packagingDefectDecisionSchema** (`src/features/packaging/types/packaging.schema.ts`, z.enum):
  ```ts
  ['rework', 'discard', 'accept_with_note']
  ```
- **packagingTaskSchema** (`src/features/packaging/types/packaging.schema.ts`, z.object):
  ```ts
  { id: z.string().uuid(), job_id: z.string().uuid(), status: packagingTaskStatusSchema, assigned_to: z.string().uuid().nullable(), received_quantity: z.number().int().nonnegative(), approved_quantity: z.number().int().nonnegative(), rejected_quantity: z.number().int().nonnegative(), package_type: z.string().nullable(), packages_count: z.number().int().nonnegative().nullable(), total_weight_kg: z.number().nonnegative().nullable(), started_at: z.string().nullable(), completed_at: z.string().nullable(), notes: z.string().max(2000).nullable(), created_at: z.string(), updated_at: z.string(), }
  ```
- **packagingRegisterFormSchema** (`src/features/packaging/types/packaging.schema.ts`, z.object, encadeia superRefine):
  ```ts
  { package_type: z.string().min(1, 'Selecione o tipo de embalagem'), packages_count: z.coerce .number() .int() .positive('Informe o número de pacotes') .max(MAX_PACKAGES_COUNT, `No máximo ${MAX_PACKAGES_COUNT} pacotes por tarefa`), total_weight_kg: z.coerce.number().nonnegative('Peso deve ser positivo').optional(), approved_quantity: z.coerce.number().int().nonnegative(), notes: z.string().max(2000).optional(), }
  ```
  - Regras cruzadas (refine): “Cada pacote passaria de ${MAX_WEIGHT_PER_PACKAGE_KG} kg (${perPackage.toFixed(1)} kg). Divida em mais pacotes.”
- **defectTriageFormSchema** (`src/features/packaging/types/packaging.schema.ts`, z.object, encadeia superRefine):
  ```ts
  { quantity: z.coerce.number().int().positive('Quantidade deve ser positiva'), defect_type: packagingDefectTypeSchema, severity: packagingDefectSeveritySchema, decision: packagingDefectDecisionSchema, photo_url: z.string().url().optional().or(z.literal('')), notes: z.string().max(1000).optional(), loss_reason: z.string().max(500).optional(), }
  ```
  - Regras cruzadas (refine): “Observação obrigatória ao aceitar com nota”
- **delayReasonSchema** (`src/features/packaging/types/packaging.schema.ts`, z.object):
  ```ts
  { delay_category: z.enum(DELAY_CATEGORIES.map(c => c.value) as [DelayCategory, ...DelayCategory[]]), delay_reason: z.string().min(3, 'Descreva o motivo com pelo menos 3 caracteres').max(500), }
  ```
- **machineSchema** (`src/features/production/types/machine.schema.ts`, z.object):
  ```ts
  { id: z.string().uuid(), name: z.string().min(2, 'Informe o nome da máquina (mínimo 2 letras).').max(100, 'Nome muito longo'), code: z .string() .regex(/^[A-Z0-9][A-Z0-9_-]{1,19}$/, 'Use de 2 a 20 caracteres: letras, números, hífen ou sublinhado.'), technique_id: z.string().min(1, 'Escolha a técnica que a máquina executa.'), is_active: z.boolean().default(true), }
  ```
- **machineFormSchema** (`src/features/production/types/machine.schema.ts`, derivado de `machineSchema`, encadeia omit):
  ```ts
  machineSchema.omit({ id: true })
  ```
- **maintenanceSchema** (`src/features/production/types/maintenance.schema.ts`, z.object):
  ```ts
  { id: z.string().uuid(), machine_id: z.string().uuid('Máquina é obrigatória'), maintenance_type_id: z.string().uuid('Tipo de manutenção é obrigatório'), schedule_id: z.string().uuid(), status: z.enum(['pending', 'in_progress', 'completed', 'cancelled']).default('pending'), notes: z.string().max(5000, 'Observações muito longas').nullable().optional(), performed_by_name: z.string().max(150, 'Nome muito longo').nullable().optional(), downtime_minutes: z.number().int('Tempo de parada deve ser um número inteiro de minutos').nonnegative('Tempo de parada não pode ser negativo').max(43_200, 'Tempo de parada não pode exceder 30 dias').nullable().optional(), total_cost: z.number().nonnegative('Custo total não pode ser negativo').max(1_000_000, 'Custo inválido').nullable().optional(), }
  ```
- **maintenanceFormSchema** (`src/features/production/types/maintenance.schema.ts`, derivado de `maintenanceSchema`, encadeia omit):
  ```ts
  maintenanceSchema.omit({ id: true, status: true })
  ```
- **operatorSchema** (`src/features/production/types/operator.schema.ts`, z.object):
  ```ts
  { id: z.string().uuid(), name: z.string().min(2, 'Nome deve ter pelo menos 2 caracteres').max(100, 'Nome muito longo'), email: z.string().email('Email inválido').max(254, 'Email muito longo'), role: z.enum(['operator', 'coordinator', 'manager']), is_active: z.boolean().default(true), phone: z.string().regex(/^[\d\s\-()+]{0,20}$/, 'Telefone inválido').nullable().optional(), badge_number: z.string().max(20, 'Número de crachá muito longo').nullable().optional(), }
  ```
- **operatorEditSchema** (`src/features/production/types/operator.schema.ts`, z.object):
  ```ts
  { full_name: z .string() .min(1, 'Nome é obrigatório') .min(3, 'Nome deve ter pelo menos 3 caracteres') .max(100, 'Nome muito longo'), phone: z .string() .regex(/^(\(?[0-9]{2}\)?[\s.-]?[0-9]{4,5}[\s.-]?[0-9]{4})?$/, 'Formato inválido. Use: (11) 99999-9999'), }
  ```
- **operatorFormSchema** (`src/features/production/types/operator.schema.ts`, derivado de `operatorSchema`, encadeia omit):
  ```ts
  operatorSchema.omit({ id: true })
  ```
- **widgetConfigSchema** (`src/hooks/useDashboardLayout.ts`, z.object):
  ```ts
  { id: z.string(), title: z.string(), section: z.enum(['main', 'sidebar', 'efficiency', 'bottom']), visible: z.boolean(), order: z.number(), }
  ```
- **layoutSchema** (`src/hooks/useDashboardLayout.ts`, z.array):
  ```ts
  widgetConfigSchema
  ```
- **sheetParamsSchema** (`src/hooks/technical-sheets/productionParams.ts`, z.object):
  ```ts
  { gifts_product_id: texto(64), ink_id: uuidOuNulo, machine_setting_profile_id: uuidOuNulo, screen_size: z.preprocess( (v) => { const limpo = vazioParaNulo(v); return typeof limpo === 'string' ? limpo.trim().toLowerCase().replace(/\s+/g, '') : limpo ?? null; }, z.string().regex(/^[0-9]{1,3}x[0-9]{1,3}$/, 'Use largura x altura em cm, ex.: 20x30').nullable(), ), screen_mesh_count: numero(10, 200, true), squeegee_type: opcao(SQUEEGEE_TYPES), squeegee_length_cm: numero(0.1, 200), squeegee_shore: numero(40, 100, true), squeegee_edge: opcao(SQUEEGEE_EDGES), coats: numero(1, 10, true), uv_conveyor_speed_level: numero(1, 10, true), uv_conveyor_temperature_c: numero(0, 300), flash_cure_temperature_c: numero(0, 300), }
  ```
- **inkSchema** (`src/hooks/technical-sheets/productionParams.ts`, z.object):
  ```ts
  { ink_type: z.enum(INK_TYPES, { error: 'Escolha o tipo de tinta' }), brand: z.string().trim().min(1, 'Informe a marca').max(80), name: z.string().trim().min(1, 'Informe a linha/cor').max(120), notes: texto(2000), }
  ```
- **machineProfileSchema** (`src/hooks/technical-sheets/productionParams.ts`, z.object):
  ```ts
  { name: z.string().trim().min(1, 'Informe o nome').max(120), technique_id: z.string().min(1, 'Escolha a técnica'), machine_id: uuidOuNulo, laser_power_percent: numero(0.01, 100), laser_speed_mm_s: numero(0.01, 999999), laser_frequency_khz: numero(0.01, 99999), laser_passes: numero(1, 50, true), laser_focus_offset_mm: numero(-50, 50), config_file_ref: texto(300), notes: texto(2000), }
  ```
- **uuidSchema** (`src/lib/validation.ts`, z.string):
  ```ts
  
  ```
- **paginationSchema** (`src/lib/validation.ts`, z.object):
  ```ts
  { page: z.number().int().min(1).default(1), pageSize: z.number().int().min(1).max(100).default(20), }
  ```
- **dateRangeSchema** (`src/lib/validation.ts`, z.object, encadeia refine):
  ```ts
  { start: z.string().datetime(), end: z.string().datetime(), }
  ```
  - Regras cruzadas (refine): “Data inicial deve ser anterior à data final”
- **auditActionSchema** (`src/lib/schemas/auditLog.ts`, z.union):
  ```ts
  [ z.enum(['INSERT', 'UPDATE', 'DELETE']), z.literal('status_change'), z.string() ]
  ```
- **auditLogEntrySchema** (`src/lib/schemas/auditLog.ts`, z.object):
  ```ts
  { id: z.string().uuid(), entity_type: z.string(), entity_id: z.string(), action: auditActionSchema, actor_id: z.string().uuid().nullable(), actor_email: z.string().nullable(), old_values: z.unknown().nullable(), new_values: z.unknown().nullable(), changed_fields: z.array(z.string()).nullable(), hash: z.string().nullable(), previous_hash: z.string().nullable(), metadata: z.unknown().nullable(), created_at: z.string(), }
  ```
- **auditChainVerificationSchema** (`src/lib/schemas/auditLog.ts`, z.object):
  ```ts
  { total_records: z.coerce.number(), verified: z.coerce.number(), broken: z.coerce.number(), first_broken_id: z.string().uuid().nullable(), }
  ```
- **auditFiltersSchema** (`src/lib/schemas/auditLog.ts`, z.object):
  ```ts
  { entityType: z.string().optional(), entityId: z.string().optional(), actorId: z.string().uuid().optional(), action: auditActionSchema.optional(), fromDate: z.string().optional(), toDate: z.string().optional(), limit: z.number().int().positive().max(500).default(100), }
  ```
- **loginSchema** (`src/pages/AuthPage.tsx`, z.object):
  ```ts
  { email: z.string().email(t('auth.invalidEmail')), password: z.string().min(6, t('auth.passwordMinLength', { min: 6 })) }
  ```
- **jobSchema** (`src/pages/NewJobPage.tsx`, derivado de `jobFormFieldsSchema`, encadeia extend):
  ```ts
  jobFormFieldsSchema.extend({ start_time: z.string().max(5).default(''), end_time: z.string().max(5).default(''), })
  ```
- **passwordSchema** (`src/pages/ResetPasswordPage.tsx`, z.object, encadeia refine):
  ```ts
  { password: newPasswordSchema(t), confirmPassword: z.string(), }
  ```
- **settingsSchema** (`src/schemas/settingsSchema.ts`, z.object):
  ```ts
  { language: z.enum(['pt-BR', 'en-US', 'es-ES']).default('pt-BR'), dateFormat: z.string().default('dd/MM/yyyy'), timeFormat: z.enum(['12h', '24h']).default('24h'), notificationsEnabled: z.boolean().default(true), soundEnabled: z.boolean().default(true), hapticEnabled: z.boolean().default(true), shortcutsEnabled: z.boolean().default(true), highContrastEnabled: z.boolean().default(false), compactMode: z.boolean().default(false), fontScale: z.enum(['padrao', 'grande', 'maior']).default('padrao'), autoTheme: z.boolean().default(false), sessionTimeout: z.number().int().min(5).max(120).default(30), }
  ```
- **ErrorResponseSchema** (`supabase/functions/_shared/contracts.ts`, z.object):
  ```ts
  { error: z.string(), message: z.string().optional(), details: z.any().optional(), }
  ```
- **WebhookSourceSchema** (`supabase/functions/_shared/contracts.ts`, z.enum):
  ```ts
  ["bitrix24", "stripe", "external_system"]
  ```
- **WebhookPayloadSchema** (`supabase/functions/_shared/contracts.ts`, z.object):
  ```ts
  { source: WebhookSourceSchema, event: z.string(), data: z.record(z.string(), z.any()), timestamp: z.string().datetime().optional(), }
  ```
- **WebhookResponseSchema** (`supabase/functions/_shared/contracts.ts`, z.object):
  ```ts
  { processed: z.boolean(), source: WebhookSourceSchema.optional(), event: z.string().optional(), timestamp: z.string().datetime(), details: z.any().optional(), }
  ```
- **dataIsoSchema** (`supabase/functions/_shared/contracts.ts`, z.string, encadeia refine):
  ```ts
  
  ```
  - Regras cruzadas (refine): “Data inexistente no calendario”
- **ERPJobRequestSchema** (`supabase/functions/_shared/contracts.ts`, z.object):
  ```ts
  { order_number: z.string().min(1).max(ERP_TEXTO_CURTO), client: z.string().min(1).max(ERP_TEXTO_LONGO), product: z.string().min(1).max(ERP_TEXTO_LONGO), quantity: z.number().positive().finite().max(1_000_000), technique_id: z.string().min(1).max(ERP_TEXTO_CURTO), priority: z.enum(["low", "medium", "high", "urgent"]).default("medium"), scheduled_date: dataIsoSchema.optional(), machine_id: z.string().uuid().optional(), notes: z.string().max(ERP_OBSERVACAO_MAX).optional(), external_ref: z.string().min(1).max(200).optional(), }
  ```
- **ERPJobResponseSchema** (`supabase/functions/_shared/contracts.ts`, z.object):
  ```ts
  { id: z.string().uuid(), order_number: z.string(), client: z.string(), product: z.string(), quantity: z.number().nonnegative(), status: z.string(), created_at: z.string(), }
  ```
- **ERPJobPatchSchema** (`supabase/functions/_shared/contracts.ts`, z.object):
  ```ts
  { status: z.enum(ERP_JOB_STATUS).optional(), machine_id: z.string().uuid().optional(), scheduled_date: dataIsoSchema.optional(), notes: z.string().max(ERP_OBSERVACAO_MAX).optional(), priority: z.enum(["low", "medium", "high", "urgent"]).optional(), produced_quantity: z.number().nonnegative().finite().max(1_000_000).optional(), lost_pieces: z.number().nonnegative().finite().max(1_000_000).optional(), cancel_reason: z.string().trim().max(2000).optional(), }
  ```
- **ERPLotRequestSchema** (`supabase/functions/_shared/contracts.ts`, z.object):
  ```ts
  { job_id: z.string().uuid(), lot_number: z.string().min(1).max(ERP_TEXTO_CURTO), quantity: z.number().positive().finite().max(1_000_000), product_name: z.string().min(1).max(ERP_TEXTO_LONGO).optional(), notes: z.string().max(ERP_OBSERVACAO_MAX).optional(), }
  ```
- **ERPListResponseSchema** (`supabase/functions/_shared/contracts.ts`, z.object):
  ```ts
  { data: z.array(z.any()), total: z.number().nonnegative(), limit: z.number().positive(), offset: z.number().nonnegative(), }
  ```
- **bitrix24DataSchema** (`supabase/functions/_shared/validation.ts`, z.object):
  ```ts
  { id: z.union([z.string(), z.number()]), title: z.string().optional(), status: z.string().optional(), }
  ```
- **stripeDataSchema** (`supabase/functions/_shared/validation.ts`, z.object):
  ```ts
  { id: z.string(), object: z.string().optional(), }
  ```
- **mlPredictionPayloadSchema** (`supabase/functions/_shared/validation.ts`, z.object):
  ```ts
  { action: z.enum(["batch_analyze", "single_machine"]).default("batch_analyze"), machine_id: z.string().uuid().optional(), machine_ids: z.array(z.string().uuid()).max(10).optional(), }
  ```
- **approvePasswordResetSchema** (`supabase/functions/_shared/validation.ts`, z.object):
  ```ts
  { requestId: z.string().uuid("ID da solicitação inválido"), action: z.enum(["approve", "reject"]), rejectionReason: z.string().optional(), redirectUrl: z.string().url().optional(), }
  ```
- **lockoutRequestSchema** (`supabase/functions/_shared/validation.ts`, z.object):
  ```ts
  { email: z.string().email("E-mail inválido"), action: z.enum(["check", "record_success", "record_server_failure"]), password: z.string().min(1).max(1024).optional(), }
  ```
- **validateIPRequestSchema** (`supabase/functions/_shared/validation.ts`, z.object):
  ```ts
  { user_id: z.string().uuid().optional(), user_email: z.string().email("E-mail inválido"), user_agent: z.string().optional(), action: z.enum([ "login_attempt", "login_success", "login_failed", "mfa_required", "mfa_failed", "mfa_success", ]), failure_reason: z.string().optional(), }
  ```
- **tpmAlertWebhookSchema** (`supabase/functions/_shared/validation.ts`, z.object):
  ```ts
  { event_type: z.string().optional(), schema: z.string().optional(), table: z.string().optional(), record: z.object({ machine_id: z.string().optional().nullable(), alert_type: z.string().optional().nullable(), message: z.string().optional().nullable(), severity: z.string().optional().nullable(), created_at: z.string().optional().nullable(), }).passthrough().optional().nullable(), old_record: z.record(z.string(), z.unknown()).optional().nullable(), }
  ```
- **tpmExecutionAlertWebhookSchema** (`supabase/functions/_shared/validation.ts`, z.object):
  ```ts
  { event_type: z.string().optional(), schema: z.string().optional(), table: z.string().optional(), record: z.object({ id: z.string().optional().nullable(), execution_id: z.string().optional().nullable(), parameter_name: z.string().optional().nullable(), actual_value: z.string().optional().nullable(), expected_range: z.string().optional().nullable(), description: z.string().optional().nullable(), severity: z.string().optional().nullable(), created_at: z.string().optional().nullable(), evidence_urls: z.array(z.string()).optional().nullable(), }).passthrough().optional().nullable(), old_record: z.record(z.string(), z.unknown()).optional().nullable(), }
  ```
- **updateOperatorSchema** (`supabase/functions/_shared/validation.ts`, z.object):
  ```ts
  { operator_id: z.string().uuid('ID do operador inválido'), full_name: z.string().trim().min(1, 'Nome é obrigatório').max(120, 'Nome muito longo'), phone: z.string().trim().max(30, 'Telefone muito longo').optional().nullable(), }
  ```
- **createOperatorSchema** (`supabase/functions/_shared/validation.ts`, z.object):
  ```ts
  { email: z .string({ error: 'Email é obrigatório' }) .trim() .max(254, 'Email muito longo') .regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Formato de email inválido'), password: z .string({ error: 'Senha é obrigatória' }) .min(8, 'A senha deve ter no mínimo 8 caracteres') .max(72, 'A senha deve ter no máximo 72 caracteres') .regex(/[a-z]/, 'A senha deve conter letra minúscula, maiúscula e número') .regex(/[A-Z]/, 'A senha deve conter letra minúscula, maiúscula e número') .regex(/[0-9]/, 'A senha deve conter letra minúscula, maiúscula e número'), full_name: z .string({ error: 'Nome é obrigatório' }) .trim() .min(1, 'Nome é obrigatório') .max(120, 'Nome muito longo'), phone: z.string().trim().max(30, 'Telefone muito longo').optional().nullable(), }
  ```
- **pushNotificationPayloadSchema** (`supabase/functions/_shared/validation.ts`, z.object):
  ```ts
  { user_id: z.string().uuid('user_id inválido').optional(), title: z.string().trim().min(1, 'Título é obrigatório').max(120, 'Título muito longo'), body: z.string().trim().min(1, 'Mensagem é obrigatória').max(500, 'Mensagem muito longa'), icon: z.string().trim().max(500, 'Ícone muito longo').optional(), data: z.record(z.string(), z.unknown()) .refine((d) => JSON.stringify(d).length <= 2048, 'data muito grande (máx. 2 KB)') .optional(), broadcast: z.boolean().optional(), }
  ```
  - Regras cruzadas (refine): “data muito grande (máx. 2 KB)”
- **uuidSchema** (`supabase/functions/bitrix24-sync/schemas.ts`, z.string):
  ```ts
  
  ```
- **PushBodySchema** (`supabase/functions/bitrix24-sync/schemas.ts`, z.object):
  ```ts
  { jobId: uuidSchema, status: z.enum(STATUS_DE_JOB), }
  ```
- **PullQuerySchema** (`supabase/functions/bitrix24-sync/schemas.ts`, z.object):
  ```ts
  { categoryId: z.string().trim().min(1).max(64).optional(), }
  ```
- **HistoryQuerySchema** (`supabase/functions/bitrix24-sync/schemas.ts`, z.object):
  ```ts
  { limit: z.coerce.number().int().min(1).max(200).default(20), }
  ```
- **SaveMappingBodySchema** (`supabase/functions/bitrix24-sync/schemas.ts`, z.object):
  ```ts
  { mapping_type: z.string().trim().min(1).max(64), source_key: z.string().trim().min(1).max(128), target_key: z.string().trim().min(1).max(128), priority: z.coerce.number().int().min(0).max(1000).default(0), }
  ```
- **DeleteMappingBodySchema** (`supabase/functions/bitrix24-sync/schemas.ts`, z.object, encadeia refine):
  ```ts
  { id: z.string().trim().min(1).max(64).optional(), mapping_type: z.string().trim().min(1).max(64).optional(), source_key: z.string().trim().min(1).max(128).optional(), target_key: z.string().trim().min(1).max(128).optional(), }
  ```
  - Regras cruzadas (refine): “Missing id or (mapping_type, source_key, target_key)”
- **BitrixWebhookPayloadSchema** (`supabase/functions/bitrix24-sync/schemas.ts`, z.object):
  ```ts
  { event: z.string().trim().min(1).max(64), data: z.record(z.string(), z.any()).optional(), }
  ```
- **cspReportSchema** (`supabase/functions/csp-report/index.ts`, z.object):
  ```ts
  { "csp-report": z.object({ "document-uri": z.string().max(2048).optional(), referrer: z.string().max(2048).optional(), "violated-directive": z.string().max(512).optional(), "effective-directive": z.string().max(512).optional(), "original-policy": z.string().max(4096).optional(), "blocked-uri": z.union([z.string().max(2048), z.number()]).optional(), "source-file": z.string().max(2048).optional(), "line-number": z.number().optional(), "column-number": z.number().optional(), "status-code": z.number().optional(), disposition: z.enum(["enforce", "report", "reporting"]).optional(), "script-sample": z.string().max(1024).optional(), }), }
  ```

### F.2 react-hook-form (register/rules)

_nenhum item encontrado_

### F.3 Restrições em inputs HTML (required/min/max/pattern)

| Campo | Restrições | Arquivo |
|---|---|---|
| `abc-pool-orcamento` | type=number, step=0.01 | `src/components/abc/ABCCatalogManagerDialog.tsx` |
| `login-email` | type=email | `src/components/auth/AuthLoginForm.tsx` |
| `signup-email` | type=email | `src/components/auth/AuthSignupForm.tsx` |
| `mfa-code` | pattern=[0-9]*, max | `src/components/auth/MFALoginVerification.tsx` |
| `form-email` | type=email | `src/components/design-system/sections/forms/FormsCompleteExample.tsx` |
| `form-phone` | type=tel | `src/components/design-system/sections/forms/FormsCompleteExample.tsx` |
| `input-disabled` | disabled, disabled | `src/components/design-system/sections/forms/FormsTextInputs.tsx` |
| `input-email` | type=email | `src/components/design-system/sections/forms/FormsTextInputs.tsx` |
| `input-password` | type=password | `src/components/design-system/sections/forms/FormsTextInputs.tsx` |
| `input-number` | type=number | `src/components/design-system/sections/forms/FormsTextInputs.tsx` |
| `input-date` | type=date | `src/components/design-system/sections/forms/FormsTextInputs.tsx` |
| `textarea-disabled` | disabled, disabled | `src/components/design-system/sections/forms/FormsTextInputs.tsx` |
| `modal-email` | type=email | `src/components/design-system/sections/modals/DialogExamples.tsx` |
| `sheet-email` | type=email | `src/components/design-system/sections/modals/SheetExamples.tsx` |
| `whatif-reducao` | type=number, min=0, max=100, step=1 | `src/components/digital-twin/CostSimulationCard.tsx` |
| `whatif-receita` | type=number, min=0, step=1 | `src/components/digital-twin/CostSimulationCard.tsx` |
| `arquivadas-de` | type=date | `src/components/jobs/ArchivedJobsTab.tsx` |
| `arquivadas-ate` | type=date | `src/components/jobs/ArchivedJobsTab.tsx` |
| `loss-quantity` | type=number, min=1, step=1 | `src/components/jobs/JobLossesTab.tsx` |
| `high` | type=number | `src/components/kanban/KanbanAIAdvisor.tsx` |
| `medium` | type=number | `src/components/kanban/KanbanAIAdvisor.tsx` |
| `kiosk-exit-pin` | type=password | `src/components/kiosk/KioskExitDialog.tsx` |
| `freight` | type=number, step=0.01 | `src/components/logistics/CreateShipmentModal.tsx` |
| `insurance` | type=number, step=0.01 | `src/components/logistics/CreateShipmentModal.tsx` |
| `tax` | type=number, step=0.01 | `src/components/logistics/CreateShipmentModal.tsx` |
| `delivery-date` | type=date | `src/components/logistics/EditShipmentModal.tsx` |
| `freight-edit` | type=number, step=0.01 | `src/components/logistics/EditShipmentModal.tsx` |
| `insurance` | type=number, step=0.01 | `src/components/logistics/EditShipmentModal.tsx` |
| `tax` | type=number, step=0.01 | `src/components/logistics/EditShipmentModal.tsx` |
| `failure-date` | type=date | `src/components/ml/MLPredictionAccuracyPanel.tsx` |
| `produced` | type=number, min=0, max=job.quantity * 3 | `src/components/operator/ProductionRegistrationModal.tsx` |
| `lost` | type=number, min=0, max=job.quantity | `src/components/operator/ProductionRegistrationModal.tsx` |
| `email` | type=email | `src/components/operators/CreateOperatorModal.tsx` |
| `edit-goal-target` | type=number, step=isPercent ? , min=0, max=isPercent ?  | `src/components/operators/EditGoalModal.tsx` |
| `edit-goal-start` | type=date | `src/components/operators/EditGoalModal.tsx` |
| `edit-goal-end` | type=date | `src/components/operators/EditGoalModal.tsx` |
| `import-file` | accept=.csv,text/csv | `src/components/settings/SettingsImportTab.tsx` |
| `name` | required | `src/components/settings/TechniqueManagement.tsx` |
| `short_name` | required | `src/components/settings/TechniqueManagement.tsx` |
| `color` | required | `src/components/settings/TechniqueManagement.tsx` |
| `setup_time` | type=number, required | `src/components/settings/TechniqueManagement.tsx` |
| `low_threshold` | type=number, min=0, max=100, step=1 | `src/components/settings/TechniqueManagement.tsx` |
| `medium_threshold` | type=number, min=0, max=100, step=1 | `src/components/settings/TechniqueManagement.tsx` |
| `high_threshold` | type=number, min=0, max=100, step=1 | `src/components/settings/TechniqueManagement.tsx` |
| `verify-code` | pattern=[0-9]*, max | `src/components/settings/TwoFactorSetup.tsx` |
| `disable-code` | pattern=[0-9]*, max | `src/components/settings/TwoFactorSetup.tsx` |
| `file-upload` | accept=ACCEPT_ANEXO | `src/components/technical-assistant/FileAnalyzer.tsx` |
| `password` | type=password | `src/components/traceability/ElectronicSignatureDialog.tsx` |
| `lot-quantity` | type=number, min=1 | `src/components/traceability/LotDetailsModal.tsx` |
| `lot-production-date` | type=date | `src/components/traceability/LotDetailsModal.tsx` |
| `lot-expiration-date` | type=date | `src/components/traceability/LotDetailsModal.tsx` |
| `business-config-jornada-inicio` | disabled=somenteLeitura | `src/features/admin/components/BusinessConfigCard.tsx` |
| `business-config-jornada-fim` | disabled=somenteLeitura | `src/features/admin/components/BusinessConfigCard.tsx` |
| `import-file` | accept=.csv,text/csv, disabled=isImporting | `src/features/admin/components/audit/AuditDataImportTab.tsx` |
| `from-date` | type=datetime-local | `src/features/admin/components/audit/AuditFilters.tsx` |
| `to-date` | type=datetime-local | `src/features/admin/components/audit/AuditFilters.tsx` |
| `erp-api-key-nome` | max | `src/features/admin/components/integrations/ErpApiKeysPanel.tsx` |
| `webhook-de` | type=date, disabled=!podeLer | `src/features/admin/components/integrations/WebhookLogsPanel.tsx` |
| `webhook-ate` | type=date, disabled=!podeLer | `src/features/admin/components/integrations/WebhookLogsPanel.tsx` |
| `expires` | type=number, min=1 | `src/features/admin/components/security/BlockedIPsPanel.tsx` |
| `max_requests` | max, type=number, min=1, max | `src/features/admin/components/security/RateLimitSettings.tsx` |
| `window` | type=number, min=1 | `src/features/admin/components/security/RateLimitSettings.tsx` |
| `block` | type=number, min=1 | `src/features/admin/components/security/RateLimitSettings.tsx` |
| `kpi-target-value` | type=number, min=0, max=100, step=0.1 | `src/features/analytics/components/bi/executive/KPIOverviewTab.tsx` |
| `field.name` | type=number, min=0, step=0.01 | `src/features/inventory/components/inventory-page/InventoryItemFormModal.tsx` |
| `field.name` | type=number, min=0, step=0.01 | `src/features/inventory/components/inventory-page/InventoryItemFormModal.tsx` |
| `tipo-manutencao-intervalo` | type=number, min=1 | `src/features/maintenance/components/MaintenanceTypesManagerDialog.tsx` |
| `quantity` | type=number, min=1 | `src/features/packaging/components/DefectTriageForm.tsx` |
| `defect-photo` | accept=image/*, disabled=uploading | `src/features/packaging/components/DefectTriageForm.tsx` |
| `chkitem-order` | type=number, min=0, step=1 | `src/features/packaging/components/PackagingChecklistItemsManager.tsx` |
| `cfg-triage` | type=number, min=0.1, step=0.5, disabled=!canManage | `src/features/packaging/components/PackagingGeneralSettingsCard.tsx` |
| `cfg-pack` | type=number, min=0.1, step=0.5, disabled=!canManage | `src/features/packaging/components/PackagingGeneralSettingsCard.tsx` |
| `cfg-total` | type=number, min=0.1, step=1, disabled=!canManage | `src/features/packaging/components/PackagingGeneralSettingsCard.tsx` |
| `cfg-warn` | type=number, min=10, max=99, step=5, disabled=!canManage | `src/features/packaging/components/PackagingGeneralSettingsCard.tsx` |
| `cfg-novo-tipo` | disabled=!canManage | `src/features/packaging/components/PackagingGeneralSettingsCard.tsx` |
| `packages_count` | type=number, min=1 | `src/features/packaging/components/PackagingRegisterForm.tsx` |
| `total_weight_kg` | type=number, step=0.01, min=0 | `src/features/packaging/components/PackagingRegisterForm.tsx` |
| `approved_quantity` | type=number, min=0, max=received | `src/features/packaging/components/PackagingRegisterForm.tsx` |
| `ovr-triage` | type=number, min=0.1, step=0.5 | `src/features/packaging/components/PackagingSlaOverridesManager.tsx` |
| `ovr-pack` | type=number, min=0.1, step=0.5 | `src/features/packaging/components/PackagingSlaOverridesManager.tsx` |
| `ovr-total` | type=number, min=0.1, step=1 | `src/features/packaging/components/PackagingSlaOverridesManager.tsx` |
| `ovr-warn` | type=number, min=10, max=99, step=5 | `src/features/packaging/components/PackagingSlaOverridesManager.tsx` |
| `forgot-email` | type=email | `src/pages/AuthPage.tsx` |
| `kpi-target-completion` | type=number | `src/pages/KPIDashboard.tsx` |
| `kpi-target-occupancy` | type=number | `src/pages/KPIDashboard.tsx` |
| `kpi-target-loss` | type=number | `src/pages/KPIDashboard.tsx` |
| `quantity` | type=number, min=1, max=1000000 | `src/pages/NewJobPage.tsx` |

## G. Fórmulas e derivações (como valores são calculados)

### G.1 Colunas calculadas no banco

| Tabela | Coluna | Expressão |
|---|---|---|
| `jobs` | `priority_rank` | `CASE priority WHEN 'urgent'::text THEN 0 WHEN 'high'::text THEN 1 WHEN 'medium'::text THEN 2 WHEN 'low'::text THEN 3 ELSE 4 END` |

### G.2 Views (consultas derivadas)

_nenhum item encontrado_

### G.3 Funções de cálculo/decisão no código

- **aplicarEvento(jsonStr: string)** — `src/components/assistant/TechnicalAssistant.tsx`
  ```
  try { const parsed = JSON.parse(jsonStr); const content = parsed.choices?.[0]?.delta?.content as string | undefined; if (!content) return; contentChunks.push(content); const assistantContent = contentChunks.join(""); setMessages(prev => { const last = prev[prev.length - 1]; if (last?.role === "assistant") { return prev.map((m, i) => i === prev.length - 1 ? { ...m, content: assistantContent } : m ); } return [...prev, { role: "assistant", content: assistantContent }]; }); } catch { }
  ```
- **applySuggestion()** — `src/components/dashboard/AlertScheduleModal.tsx`
  ```
  if (suggestion) { setSelectedMachineId(suggestion.machineId); setStartTime(suggestion.time); toast.success('Sugestão aplicada!'); }
  ```
- **apply(job: string)** — `src/components/design-system/hooks/EfficiencyHooksDemos.tsx`
  ```
  setApplying(job); setTimeout(() => { setApplying(null); setApplied(prev => [...prev, job]); }, 800);
  ```
- **FeedbackSection()** — `src/components/design-system/sections/FeedbackSection.tsx`
  ```
  return ( <div className="space-y-6"> { } <Card className="card-interactive card-shine"> <CardHeader> <CardTitle className="flex items-center gap-2"> <AlertCircle className="h-5 w-5 text-primary" /> Alert </CardTitle> <CardDescription>Componentes de alerta para mensagens importantes</CardDescription> </CardHeader> <CardContent className="space-y-4"> { } <div className="space-y-2"> <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">Variante Default</h3> <Alert> <I …
  ```
- **FeedbackToast({ type, title, message, isVisible, onClose, duration = 4000, action }: FeedbackToastProps)** — `src/components/feedback/FeedbackProvider.tsx`
  ```
  const Icon = iconMap[type]; useEffect(() => { if (isVisible && type !== 'loading') { const timer = setTimeout(onClose, duration); return () => clearTimeout(timer); } }, [isVisible, duration, onClose, type]); return ( <AnimatePresence> {isVisible && ( <motion.div initial={{ opacity: 0, y: 50, scale: 0.95 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 20, scale: 0.95 }} transition={{ duration: 0.2 }} className="fixed bottom-6 right-6 z-[100] max-w-sm" > <div className="bg-card …
  ```
- **FeedbackProvider({ children }: FeedbackProviderProps)** — `src/components/feedback/FeedbackProvider.tsx`
  ```
  const [feedback, setFeedback] = useState<FeedbackOptions | null>(null); const [isVisible, setIsVisible] = useState(false); const showFeedback = useCallback((options: FeedbackOptions) => { setFeedback(options); setIsVisible(true); }, []); const hideFeedback = useCallback(() => { setIsVisible(false); setTimeout(() => setFeedback(null), 300); }, []); const showSuccess = useCallback((title: string, message?: string) => { showFeedback({ type: 'success', title, message }); }, [showFeedback]); const sh …
  ```
- **urlValida(()** — `src/components/integrations/WebhooksPanel.tsx`
  ```
  const t = url.trim(); if (!t) return false; try { return new URL(t).protocol === "https:"; } catch { return false; }
  ```
- **validateLocation(loc: string)** — `src/components/inventory/WarehouseMap.tsx`
  ```
  const normalizado = loc.trim().toUpperCase(); if (normalizado === '') return false; return /^[A-D][1-4]$/.test(normalizado) || locaisForaDaGrade.includes(normalizado);
  ```
- **formatarValor(value: unknown)** — `src/components/knowledge/TechnicalSheetHistoryTab.tsx`
  ```
  if (value === null || value === undefined || value === '') return '—'; if (typeof value === 'boolean') return value ? 'Sim' : 'Não'; if (typeof value === 'object') return JSON.stringify(value); return String(value);
  ```
- **ShippingProviderModal(props: ShippingProviderModalProps)** — `src/components/logistics/ShippingProviderModal.tsx`
  ```
  return <ShippingProviderForm key={props.provider?.id ?? 'novo'} {...props} />;
  ```
- **ShippingProviderForm({ open, onOpenChange, provider }: ShippingProviderModalProps)** — `src/components/logistics/ShippingProviderModal.tsx`
  ```
  const { saveProvider } = useLogistics(); const { role } = useAuth(); const canManage = role === 'admin' || role === 'manager'; const [name, setName] = useState(provider?.name ?? ''); const [contactInfo, setContactInfo] = useState(provider?.contact_info ?? ''); const [isActive, setIsActive] = useState(provider?.is_active ?? true); const transportadoras = useQuery({ queryKey: ['cadastros-espelho', 'transportadoras'], queryFn: async () => { const { data, error } = await supabase.rpc('buscar_cadastr …
  ```
- **validar(input: MachineInput)** — `src/components/machines/MachineFormDialog.tsx`
  ```
  const resultado = machineFormSchema.safeParse(input); if (resultado.success) { setErros({}); return true; } const novos: typeof erros = {}; for (const problema of resultado.error.issues) { const campo = problema.path[0]; if (campo === 'name') novos.name ??= problema.message; if (campo === 'code') novos.code ??= problema.message; if (campo === 'technique_id') novos.technique ??= problema.message; } setErros(novos); return false;
  ```
- **calcular()** — `src/components/navigation/TopProgressBar.tsx`
  ```
  const carregandoInicial = queryClient .getQueryCache() .getAll() .some( (query) => query.state.fetchStatus === 'fetching' && query.state.dataUpdatedAt === 0 ); if (carregandoInicial) { ligouEm.current = Date.now(); if (timerRef.current) { clearTimeout(timerRef.current); timerRef.current = null; } setLoading(true); return; } const decorrido = ligouEm.current ? Date.now() - ligouEm.current : TEMPO_MINIMO_MS; const restante = Math.max(0, TEMPO_MINIMO_MS - decorrido); if (timerRef.current) clearTime …
  ```
- **validateForm()** — `src/components/operators/CreateOperatorModal.tsx`
  ```
  const newErrors: FormErrors = {}; if (!formData.full_name.trim()) { newErrors.full_name = 'Nome é obrigatório'; } else if (formData.full_name.trim().length < 3) { newErrors.full_name = 'Nome deve ter pelo menos 3 caracteres'; } if (!formData.email.trim()) { newErrors.email = 'Email é obrigatório'; } else if (!EMAIL_REGEX.test(formData.email)) { newErrors.email = 'Formato de email inválido'; } if (!formData.password) { newErrors.[REDACTED]; } else { const parsed = newPasswordSchema().safeParse(fo …
  ```
- **validateForm()** — `src/components/operators/EditOperatorModal.tsx`
  ```
  const resultado = operatorEditSchema.safeParse({ full_name: formData.full_name.trim(), phone: formData.phone.replace(/\s/g, ''), }); if (resultado.success) { setErrors({}); return true; } const newErrors: FormErrors = {}; for (const problema of resultado.error.issues) { const campo = problema.path[0]; if (campo === 'full_name') newErrors.full_name ??= problema.message; if (campo === 'phone') newErrors.phone ??= problema.message; } setErrors(newErrors); return false;
  ```
- **calculateLinearRegression(data: { x: number; y: number }[])** — `src/components/operators/EvolutionChart.tsx`
  ```
  const n = data.length; if (n < 2) return { slope: 0, intercept: 0 }; const sumX = data.reduce((sum, d) => sum + d.x, 0); const sumY = data.reduce((sum, d) => sum + d.y, 0); const sumXY = data.reduce((sum, d) => sum + d.x * d.y, 0); const sumXX = data.reduce((sum, d) => sum + d.x * d.x, 0); const slope = (n * sumXY - sumX * sumY) / (n * sumXX - sumX * sumX); const intercept = (sumY - slope * sumX) / n; return { slope, intercept };
  ```
- **valorCelula(valor: unknown)** — `src/components/reports/ReadyReportsPanel.tsx`
  ```
  if (valor === null || valor === undefined || valor === '') return '—'; if (typeof valor === 'object') return JSON.stringify(valor); return String(valor);
  ```
- **PricePerPieceCard()** — `src/components/settings/PricePerPieceCard.tsx`
  ```
  const { getConfig, updateConfig, isUpdating } = useBusinessConfig(); const salvo = (() => { const n = Number(getConfig('price_per_piece', PADRAO)); return Number.isFinite(n) && n > 0 ? n : PADRAO; })(); const [editado, setEditado] = useState<string | null>(null); const valor = editado ?? formatarNumero(salvo, 2); const salvar = async () => { const numero = Number(valor.replace(',', '.')); if (!Number.isFinite(numero) || numero <= 0) { toast({ title: 'Valor inválido', description: 'Informe um pre …
  ```
- **invalidate()** — `src/components/shift/ChecklistTemplatesManager.tsx`
  ```
  queryClient.invalidateQueries({ queryKey: ['checklist-templates'] }); queryClient.invalidateQueries({ queryKey: ['checklist-templates-all'] });
  ```
- **generateLotNumber()** — `src/components/traceability/CreateLotModal.tsx`
  ```
  const date = format(new Date(), 'yyyyMMdd'); const random = Math.random().toString(36).substring(2, 6).toUpperCase(); return `LOT-${date}-${random}`;
  ```
- **generateQrValue(lot: ProductionLot)** — `src/components/traceability/LotLabelPrint.tsx`
  ```
  return `LOT:${lot.lot_number}`;
  ```
- **aplicarDuracaoPorTipo()** — `src/components/ui/sonner.tsx`
  ```
  if (patchAplicado) return; patchAplicado = true; (Object.keys(DURACAO_POR_TIPO) as TipoDeAviso[]).forEach((tipo) => { const original = toast[tipo] as unknown as (mensagem: unknown, opcoes?: { duration?: number }) => unknown; if (typeof original !== "function") return; (toast as unknown as Record<string, unknown>)[tipo] = (mensagem: unknown, opcoes?: { duration?: number }) => original(mensagem, opcoesComDuracao(tipo, opcoes)); });
  ```
- **valorAtual(p: NumericParam)** — `src/features/admin/components/BusinessConfigCard.tsx`
  ```
  const n = Number(getConfig(p.key, p.fallback)); return Number.isFinite(n) ? n : p.fallback;
  ```
- **valorExibido(chave: string, atual: string)** — `src/features/admin/components/BusinessConfigCard.tsx`
  ```
  
  ```
- **computePeriodRange(preset: HistoryPeriodPreset, range?: DateRange)** — `src/features/admin/components/audit/HistoryPeriodFilter.tsx`
  ```
  fromDate?: string; toDate?: string
  ```
- **gerar()** — `src/features/admin/components/integrations/ErpApiKeysPanel.tsx`
  ```
  const apelido = nome.trim(); if (apelido.length === 0) { toast.error('Dê um nome para identificar quem vai usar a chave'); return; } const chave = await create.mutateAsync(apelido).catch(() => null); if (chave) { setChaveGerada(chave); setNome(''); }
  ```
- **computeDrift(p95Series: Array<number | null>)** — `src/features/admin/hooks/useCronP95Daily.ts`
  ```
  const valid = p95Series.filter((v): v is number => typeof v === "number"); if (valid.length < 4) return null; const latest = valid[valid.length - 1]; const baseline = median(valid.slice(0, -1)); if (baseline === null || baseline <= 0) return null; return Math.round(((latest - baseline) / baseline) * 100);
  ```
- **podeExportarNoServidor(tabela: string, formato: ExportFormat = 'csv')** — `src/features/admin/hooks/useDataExport.ts`
  ```
  return formato === 'csv' && TABELAS_EXPORTAVEIS_NO_SERVIDOR.has(tabela);
  ```
- **convertToCSV(data: Record<string, unknown>[], columns?: string[])** — `src/features/admin/hooks/useDataExport.ts`
  ```
  if (data.length === 0) return ''; const keys = columns ?? Object.keys(data[0]); const header = keys.join(','); const rows = data.map(row => keys.map(key => { const value = row[key]; if (value === null || value === undefined) return ''; const str = sanitizeCsvCell(String(value)); if (str.includes(',') || str.includes('"') || str.includes('\n')) { return `"${str.replace(/"/g, '""')}"`; } return str; }).join(',') ); return [header, ...rows].join('\n');
  ```
- **convertCell(raw: string, type: ImportColumnType)** — `src/features/admin/hooks/useDataImport.ts`
  ```
  value: ImportCellValue
  ```
- **valido(s)** — `src/features/admin/hooks/useDataImport.ts`
  ```
  row: number; cells: string[]; record: Record<string, ImportCellValue>
  ```
- **generateErpApiKey()** — `src/features/admin/hooks/useErpApiKeys.ts`
  ```
  const bytes = new Uint8Array(24); crypto.getRandomValues(bytes); const aleatorio = Array.from(bytes) .map((byte) => byte.toString(16).padStart(2, '0')) .join(''); return `fgv_live_${aleatorio}`;
  ```
- **calcularInsights(dados: OEEData | null | undefined)** — `src/features/analytics/components/oee/HyperInsights.tsx`
  ```
  const insights: HyperInsight[] = []; const maquinas: MachineOEE[] = dados?.byMachine ?? []; if (maquinas.length === 0) return insights; const ordenadas = [...maquinas].sort((a, b) => a.oee - b.oee); const pior = ordenadas[0]; const melhor = ordenadas[ordenadas.length - 1]; const media = maquinas.reduce((soma, m) => soma + m.oee, 0) / maquinas.length; if (ordenadas.length > 1 && melhor.oee - pior.oee >= 1) { insights.push({ id: "gap-maquina", type: "efficiency", title: `${melhor.machineName} roda …
  ```
- **calculateChange(current: number, previous: number)** — `src/features/analytics/hooks/useExecutiveDashboard.ts`
  ```
  if (previous === 0) return current > 0 ? 100 : 0; return ((current - previous) / previous) * 100;
  ```
- **maisAderente(candidata: MetricaSaudeMaquina, atual: MetricaSaudeMaquina)** — `src/features/analytics/hooks/useExecutiveDashboard.ts`
  ```
  if (cobre(candidata) !== cobre(atual)) return cobre(candidata); if (distancia(candidata) !== distancia(atual)) return distancia(candidata) < distancia(atual); return new Date(candidata.calculated_at).getTime() > new Date(atual.calculated_at).getTime();
  ```
- **calculateDailyTrend(jobs: Job[], prevJobs: Job[], dateRange: DateRange)** — `src/features/analytics/hooks/useExecutiveDashboard.ts`
  ```
  const days: Record<string, { produced: number; target: number; prevProduced: number }> = {}; const duration = differenceInDays(dateRange.end, dateRange.start) + 1; let current = new Date(dateRange.start); while (current <= dateRange.end) { const dateStr = format(current, 'dd/MM'); days[dateStr] = { produced: 0, target: 0, prevProduced: 0 }; current = subDays(current, -1); } jobs.forEach(job => { const date = format(new Date(job.created_at), 'dd/MM'); if (days[date]) { days[date].produced += job. …
  ```
- **calculateEfficiencyTrend(jobs: Job[], prevJobs: Job[], dateRange: DateRange)** — `src/features/analytics/hooks/useExecutiveDashboard.ts`
  ```
  const days: Record<string, { produced: number; target: number; prevProduced: number; prevTarget: number }> = {}; const duration = differenceInDays(dateRange.end, dateRange.start) + 1; let current = new Date(dateRange.start); while (current <= dateRange.end) { const dateStr = format(current, 'dd/MM'); days[dateStr] = { produced: 0, target: 0, prevProduced: 0, prevTarget: 0 }; current = subDays(current, -1); } jobs.forEach(job => { const date = format(new Date(job.created_at), 'dd/MM'); if (days[d …
  ```
- **calcularAgregadosDeManutencao(registros: RegistroManutencao[])** — `src/features/analytics/hooks/useExecutiveDashboard.ts`
  ```
  const encerradas = registros.filter(r => STATUS_MANUTENCAO_CONCLUIDA.includes(r.status)); const paradas = encerradas .map(r => r.downtime_minutes) .filter((minutos): minutos is number => minutos !== null && minutos !== undefined); return { concluidas: encerradas.length, pendentes: registros.filter(r => STATUS_MANUTENCAO_PENDENTE.includes(r.status)).length, downtimeMedio: paradas.length > 0 ? paradas.reduce((soma, minutos) => soma + minutos, 0) / paradas.length : 0, };
  ```
- **calcularCicloMedio(completedJobs: Job[])** — `src/features/analytics/hooks/useExecutiveDashboard.ts`
  ```
  const ciclos = completedJobs .filter(j => j.actual_start_time && j.actual_end_time) .map(j => Math.max(0, differenceInMinutes(new Date(j.actual_end_time as string), new Date(j.actual_start_time as string)))); return ciclos.length > 0 ? ciclos.reduce((soma, minutos) => soma + minutos, 0) / ciclos.length : 0;
  ```
- **calculateTopOperators(completedJobs: Job[], profiles: Profile[])** — `src/features/analytics/hooks/useExecutiveDashboard.ts`
  ```
  const operatorStats: Record<string, { produced: number; jobs: number; planned: number }> = {}; completedJobs.forEach(job => { const key = job.operator_id; if (!key) return; if (!operatorStats[key]) operatorStats[key] = { produced: 0, jobs: 0, planned: 0 }; operatorStats[key].produced += job.produced_quantity || 0; operatorStats[key].planned += job.quantity || 0; operatorStats[key].jobs += 1; }); return Object.entries(operatorStats) .sort(([, a], [, b]) => b.produced - a.produced) .slice(0, 5) .m …
  ```
- **pricePerPiece(()** — `src/features/analytics/hooks/useKPIs.ts`
  ```
  const n = Number(getConfig('price_per_piece', 2.5)); return Number.isFinite(n) && n > 0 ? n : 2.5;
  ```
- **calculateStats(jobList: DbJob[])** — `src/features/analytics/hooks/useKPIs.ts`
  ```
  const total = jobList.length; const completed = jobList.filter(j => j.status === 'finished').length; const rate = total > 0 ? (completed / total) * 100 : 0; const totalPcs = jobList.reduce((sum: number, j: DbJob) => sum + sanitizeNumber(j.quantity), 0); const lostPcs = jobList.reduce((sum: number, j: DbJob) => sum + sanitizeNumber(j.lost_pieces), 0); const prodPcs = jobList.reduce((sum: number, j: DbJob) => sum + sanitizeNumber(j.produced_quantity ?? 0), 0); const lRate = (prodPcs + lostPcs) > 0 …
  ```
- **calculateEstimatedTime(params: { quantity: number; techniqueSetupTime: number; baseTimePerPiece?: number; colorCount?: number; complexityFactor)** — `src/features/analytics/hooks/useKPIs.ts`
  ```
  const { quantity, techniqueSetupTime, baseTimePerPiece = 30, colorCount = 1, complexityFactor = 1, sizeMultiplier = 1 } = params; const productionTimeSeconds = quantity * baseTimePerPiece * complexityFactor * sizeMultiplier; const colorAdjustment = 1 + (colorCount - 1) * 0.15; const totalMinutes = techniqueSetupTime + (productionTimeSeconds * colorAdjustment / 60); return Math.ceil(totalMinutes);
  ```
- **calculateCapabilityIndices(measurements: SPCMeasurement[], usl: number, lsl: number)** — `src/features/analytics/hooks/useSPC.ts`
  ```
  cp: number; cpk: number; mean: number; stdDev: number; performance: string
  ```
- **calcularCurvaAbc(items: InventoryItem[], movements: readonly MovimentoParaAbc[], options: { dias?: number; agora?: Date } = {},)** — `src/features/inventory/utils/curvaAbc.ts`
  ```
  const dias = options.dias ?? 90; const agora = options.agora ?? new Date(); const inicio = new Date(agora.getTime() - dias * 24 * 60 * 60 * 1000).getTime(); const consumoPorItem = new Map<string, number>(); for (const m of movements) { if (m.type !== 'OUT' || !m.item_id || !m.created_at) continue; const quando = new Date(m.created_at).getTime(); if (Number.isNaN(quando) || quando < inicio) continue; const qtd = Number(m.quantity) || 0; if (qtd <= 0) continue; consumoPorItem.set(m.item_id, (consu …
  ```
- **calculateSetupSavings(currentSequence: DbJob[], optimizedSequence: DbJob[], setupTime: number)** — `src/features/jobs/hooks/useSmartSequencing.ts`
  ```
  const countColorChanges = (jobs: DbJob[]): number => { let changes = 0; for (let i = 1; i < jobs.length; i++) { if (normalizeColor(jobs[i].gravure_color) !== normalizeColor(jobs[i - 1].gravure_color)) { changes++; } } return changes; }; const currentChanges = countColorChanges(currentSequence); const optimizedChanges = countColorChanges(optimizedSequence); return (currentChanges - optimizedChanges) * setupTime;
  ```
- **calculateSetupSavings(currentChanges: number, optimizedChanges: number, setupTime: number)** — `src/features/jobs/hooks/useSmartSequencingWithActions.ts`
  ```
  return (currentChanges - optimizedChanges) * setupTime;
  ```
- **generateTimeSlots(startHour: number, jobs: DbJob[])** — `src/features/jobs/hooks/useSmartSequencingWithActions.ts`
  ```
  jobId: string; startTime: string; endTime: string
  ```
- **canTransition(from: JobStatus, to: JobStatus)** — `src/features/jobs/services/jobStateMachine.ts`
  ```
  return TRANSITIONS[from]?.includes(to) ?? false;
  ```
- **generatePDF()** — `src/features/maintenance/components/TPMReports.tsx`
  ```
  setIsGenerating(true); try { const filteredRecords = getFilteredRecords(); const [{ default: jsPDF }, { default: autoTable }] = await Promise.all([ import('jspdf'), import('jspdf-autotable'), ]); const doc = new jsPDF(); const machineName = selectedMachineId === 'all' ? 'Todas as Máquinas' : machines.find(m => m.id === selectedMachineId)?.name; doc.setFontSize(18); doc.text('Relatório de Manutenção TPM', 14, 22); doc.setFontSize(11); doc.setTextColor(100); doc.text(`Máquina: ${machineName}`, 14, …
  ```
- **generateExcel()** — `src/features/maintenance/components/TPMReports.tsx`
  ```
  setIsGenerating(true); try { const filteredRecords = getFilteredRecords(); let performanceData = []; if (selectedMachineId !== 'all') { const m = metrics.find(metric => metric.machineId === selectedMachineId); if (m) { performanceData.push({ 'Máquina': m.machineName, 'MTBF (h)': m.mtbf, 'MTTR (min)': m.mttr, 'Disponibilidade (%)': m.availability, 'Total Falhas': m.totalFailures }); } } else { performanceData = metrics.map(m => ({ 'Máquina': m.machineName, 'MTBF (h)': m.mtbf, 'MTTR (min)': m.mttr …
  ```
- **generateZIP()** — `src/features/maintenance/components/TPMReports.tsx`
  ```
  setIsGenerating(true); try { const filteredRecords = getFilteredRecords(); const zip = new JSZip(); const photosFolder = zip.folder("evidencias_fotograficas"); const headers = ['Data', 'Máquina', 'Tipo', 'Técnico', 'Status', 'Downtime', 'Custo', 'Notas']; const rows = filteredRecords.map(r => [ format(new Date(r.started_at), 'dd/MM/yyyy HH:mm'), r.machine?.name || 'N/A', r.maintenance_type_id, r.performed_by_name || 'N/A', r.status, r.downtime_minutes, r.total_cost, r.notes || '' ]); const csvCo …
  ```
- **valor(v: number | null | undefined, casas: number, unidade: string)** — `src/features/maintenance/components/VirtualSensorPanel.tsx`
  ```
  
  ```
- **invalidarLista()** — `src/features/maintenance/hooks/useMaintenanceTypesMutations.ts`
  ```
  
  ```
- **invalidate()** — `src/features/maintenance/hooks/useSensorReadings.ts`
  ```
  queryClient.invalidateQueries({ queryKey: [CHAVE_BASE] });
  ```
- **invalidarAvisos()** — `src/features/notifications/hooks/useNotifications.ts`
  ```
  queryClient.invalidateQueries({ queryKey: ['notifications'] }); queryClient.invalidateQueries({ queryKey: ['maintenance-alerts-history'] }); queryClient.invalidateQueries({ queryKey: ['ml-predictions-history'] }); queryClient.invalidateQueries({ queryKey: ['push-notifications-history'] }); publicarAtualizacao([ 'notifications', 'maintenance-alerts-history', 'ml-predictions-history', 'push-notifications-history', ]);
  ```
- **invalidate()** — `src/features/packaging/hooks/usePackagingTask.ts`
  ```
  queryClient.invalidateQueries({ queryKey: ['packaging-tasks'] }); queryClient.invalidateQueries({ queryKey: ['packaging-task', taskId] }); queryClient.invalidateQueries({ queryKey: ['packaging-task-defects', taskId] }); queryClient.invalidateQueries({ queryKey: ['packaging-audit-timeline', taskId] });
  ```
- **calculateReliabilityScore(mtbf: number | null, mttr: number | null, availability: number)** — `src/features/production/hooks/useMTBFMTTR.ts`
  ```
  if (mtbf === null || mttr === null) return 'moderate'; if (availability >= 98 && mtbf >= 500 && mttr <= 60) return 'excellent'; if (availability >= 95 && mtbf >= 300 && mttr <= 90) return 'good'; if (availability >= 90 && mtbf >= 150 && mttr <= 120) return 'moderate'; if (availability >= 80 && mtbf >= 50 && mttr <= 180) return 'poor'; return 'critical';
  ```
- **calculateMetrics(jobList: typeof jobs, machineDays: number = 1, plannedMinPerDay: number)** — `src/features/production/hooks/useOEE.ts`
  ```
  let actual = 0, estimated = 0, produced = 0, lost = 0; for (const job of jobList) { if (isValidDate(job.actual_start_time) && isValidDate(job.actual_end_time)) { try { const start = parseISO(asStr(job.actual_start_time)); const end = parseISO(asStr(job.actual_end_time)); actual += differenceInMinutes(end, start); } catch { } } estimated += sanitizeNumber(job.estimated_duration || 60); produced += sanitizeNumber(job.produced_quantity ?? 0); lost += sanitizeNumber(job.lost_pieces); } const planned …
  ```
- **calculateGoalProgress(goal: OperatorGoal, currentValue: number)** — `src/features/production/hooks/useOperatorGoals.ts`
  ```
  let progress_percentage: number; let is_achieved: boolean; if (goal.goal_type === 'loss_rate') { if (goal.target_value > 0) { if (currentValue <= goal.target_value) { const bonusRange = 25; progress_percentage = 75 + bonusRange * (1 - currentValue / goal.target_value); } else { progress_percentage = Math.max(0, 75 * (1 - (currentValue - goal.target_value) / goal.target_value)); } } else { progress_percentage = currentValue === 0 ? 100 : 0; } is_achieved = currentValue <= goal.target_value; } els …
  ```
- **niveisDeConsumiveis(consumables: ConsumableLike[], estoque: StockItemLike[],)** — `src/features/production/lib/studioConsumables.ts`
  ```
  const porId = new Map(estoque.map((i) => [i.id, i])); const porNome = new Map(estoque.map((i) => [normalizarNome(i.name), i])); const vistos = new Set<string>(); const result: StudioConsumableLevel[] = []; for (const c of consumables) { const item = (c.id ? porId.get(c.id) : undefined) ?? (c.name ? porNome.get(normalizarNome(c.name)) : undefined); if (!item || vistos.has(item.id)) continue; vistos.add(item.id); const atual = Number(item.current_stock ?? 0); const minimo = Number(item.min_stock_l …
  ```
- **calculateRealOEE(jobs: DbJob[])** — `src/features/production/services/oeeCalculations.ts`
  ```
  let totalActualMinutes = 0; let totalEstimatedMinutes = 0; let totalProducedPieces = 0; let totalLostPieces = 0; const finishedJobs = jobs.filter(j => j.status === 'finished'); for (const job of finishedJobs) { if (isValidDate(job.actual_start_time) && isValidDate(job.actual_end_time)) { try { const start = parseISO((job.actual_start_time ?? "")); const end = parseISO((job.actual_end_time ?? "")); totalActualMinutes += sanitizeNumber(differenceInMinutes(end, start)); } catch { } } totalEstimated …
  ```
- **generateFingerprint()** — `src/hooks/useDeviceDetection.ts`
  ```
  const components = [ navigator.userAgent, navigator.language, screen.width, screen.height, screen.colorDepth, new Date().getTimezoneOffset(), navigator.hardwareConcurrency || 'unknown', navigator.platform || 'unknown', ]; const str = components.join('|'); let hash = 0; for (let i = 0; i < str.length; i++) { const char = str.charCodeAt(i); hash = ((hash << 5) - hash) + char; hash = hash & hash; } return Math.abs(hash).toString(36);
  ```
- **calculateRankingsLocally(periodStart: Date, periodEnd: Date, period: string)** — `src/hooks/useGamification.ts`
  ```
  const jobsQuery = supabase .from('jobs') .select('*') .eq('status', 'finished') .gte('actual_end_time', periodStart.toISOString()) .lte('actual_end_time', periodEnd.toISOString()) .order('id'); const jobs = await fetchAllRows((o, l) => jobsQuery.range(o, o + l - 1)); const { data: assignments } = await supabase .from('operator_machines') .select('operator_id, machine_id'); const { data: profiles } = await supabase.from('profiles').select('id, full_name, avatar_url'); const machineToOperator: Rec …
  ```
- **calculateLevelInfo(points: number)** — `src/hooks/useGamification.ts`
  ```
  const level = Math.floor(points / 1000) + 1; const xp_progress = points % 1000; const xp_target = 1000; return { level, xp_progress, xp_target };
  ```
- **invalidarRegistrosAutonomos(queryClient: QueryClient)** — `src/hooks/useManutencaoAutonoma.ts`
  ```
  queryClient.invalidateQueries({ queryKey: ['registros-autonomos'] }); queryClient.invalidateQueries({ queryKey: ['abnormalidades-autonomas'] }); queryClient.invalidateQueries({ queryKey: ['autonomous-maintenance-checks'] });
  ```
- **invalidarModelos(queryClient: ReturnType<typeof useQueryClient>)** — `src/hooks/useManutencaoAutonoma.ts`
  ```
  queryClient.invalidateQueries({ queryKey: ['modelos-checklist-gestao'] }); queryClient.invalidateQueries({ queryKey: ['checklists-autonomos'] });
  ```
- **aplicarMeta(chave: string, valor: string)** — `src/hooks/usePageTitle.ts`
  ```
  const atributo = chave.startsWith('og:') || chave.startsWith('twitter:') ? 'property' : 'name'; let elemento = document.head.querySelector<HTMLMetaElement>(`meta[${atributo}="${chave}"]`); if (!elemento) { elemento = document.createElement('meta'); elemento.setAttribute(atributo, chave); document.head.appendChild(elemento); } elemento.setAttribute('content', valor);
  ```
- **totalSize(rows: { start: number; size: number }[])** — `src/hooks/useVirtualRows.ts`
  ```
  if (rows.length === 0) return 0; const last = rows[rows.length - 1]; return last.start + last.size;
  ```
- **invalidarAtividades()** — `src/hooks/abc/useABCActivityMutations.ts`
  ```
  queryClient.invalidateQueries({ queryKey: ['abc-activities'] });
  ```
- **invalidarAtividades()** — `src/hooks/abc/useABCCatalogMutations.ts`
  ```
  void queryClient.invalidateQueries({ queryKey: ['abc-activities'] });
  ```
- **invalidarPools()** — `src/hooks/abc/useABCCatalogMutations.ts`
  ```
  void queryClient.invalidateQueries({ queryKey: ['abc-cost-pools'] });
  ```
- **horaValida(valor: unknown)** — `src/hooks/shift-handover/shiftSchedule.ts`
  ```
  return typeof valor === 'number' && Number.isInteger(valor) && valor >= 0 && valor <= 23;
  ```
- **invalidate()** — `src/hooks/technical-sheets/useSheetCatalogMutations.ts`
  ```
  queryClient.invalidateQueries({ queryKey: [kind] }); queryClient.invalidateQueries({ queryKey: ['technical-sheets'] });
  ```
- **aplicarIdiomaNoHtml(idioma: string)** — `src/i18n/index.ts`
  ```
  if (typeof document === 'undefined') return; document.documentElement.lang = idioma || 'pt-BR';
  ```
- **podeAcessarRota(destino: DestinoDeVoz, role: string | null)** — `src/lib/comandosDeVoz.ts`
  ```
  if (!destino.allowedRoles || destino.allowedRoles.length === 0) return true; return Boolean(role && destino.allowedRoles.includes(role as RouteRole));
  ```
- **validateFileMagicBytes(file: File, allowedMimeTypes: string[] = ['image/jpeg', 'image/png', 'image/webp'])** — `src/lib/file-validation.ts`
  ```
  isValid: boolean, error?: string
  ```
- **podeComprimir(file: File)** — `src/lib/imageCompression.ts`
  ```
  if (!COMPRIMIVEL.test(file.type)) return false; return typeof document !== 'undefined' && typeof createImageBitmap === 'function';
  ```
- **validarRespostas(itens: readonly ItemChecklist[], respostas: readonly RespostaItem[],)** — `src/lib/manutencaoAutonoma.ts`
  ```
  const porItem = new Map(respostas.map((r) => [r.item_id, r])); const erros: string[] = []; for (const item of itens) { const resposta = porItem.get(item.id); if (!item.obrigatorio) continue; if (!resposta || resposta.status === 'na') { erros.push( item.tipo === 'medida' ? `Informe a medida de "${item.label}".` : `Responda "${item.label}".`, ); continue; } if (item.tipo === 'medida' && resposta.valor === null) { erros.push(`Informe a medida de "${item.label}".`); } } return erros;
  ```
- **validarModelo(nome: string, rascunhos: readonly RascunhoItem[])** — `src/lib/manutencaoAutonoma.ts`
  ```
  const erros: string[] = []; if (nome.trim() === '') erros.push('Dê um nome ao modelo de checklist.'); const itens = montarItensDoModelo(rascunhos); if (itens.length === 0) erros.push('Inclua pelo menos um item com descrição.'); for (const item of itens) { if (item.tipo === 'medida' && item.min !== null && item.max !== null && item.min > item.max) { erros.push(`A faixa de "${item.label}" está invertida: o mínimo é maior que o máximo.`); } } return erros;
  ```
- **generateProductivityReport(data: ProductivityReportData)** — `src/lib/productivityReport.ts`
  ```
  const doc = new jsPDF(); const pageWidth = doc.internal.pageSize.getWidth(); const pageHeight = doc.internal.pageSize.getHeight(); const margin = 20; let yPosition = margin; const checkPageBreak = (requiredSpace: number) => { if (yPosition + requiredSpace > pageHeight - margin) { doc.addPage(); yPosition = margin; return true; } return false; }; doc.setFillColor(30, 30, 30); doc.rect(0, 0, pageWidth, 40, 'F'); doc.setTextColor(255, 255, 255); doc.setFontSize(22); doc.setFont('helvetica', 'bold') …
  ```
- **calculateRetryDelay(attemptIndex: number)** — `src/lib/queryConfig.ts`
  ```
  const delay = Math.min( RETRY_CONFIG.baseDelay * Math.pow(2, attemptIndex), RETRY_CONFIG.maxDelay ); const jitter = delay * 0.25 * (Math.random() * 2 - 1); return Math.round(delay + jitter);
  ```
- **shouldRetry(error: unknown)** — `src/lib/queryConfig.ts`
  ```
  if (isAppErrorLike(error) && !error.retryable) { return false; } if (error instanceof Error) { const code = (error as Error & { code?: string }).code; if (code && NO_RETRY_POSTGREST_CODES.has(code)) { return false; } const message = error.message.toLowerCase(); if (message.includes('network') || message.includes('fetch')) { return true; } if (message.includes('timeout') || message.includes('408')) { return true; } if (message.includes('rate limit') || message.includes('429') || message.includes( …
  ```
- **calculateRange(page: number, pageSize: number)** — `src/lib/queryConfig.ts`
  ```
  from: number; to: number
  ```
- **computeDelay(attempt: number, options: Required<RetryOptions>)** — `src/lib/retryWithBackoff.ts`
  ```
  const exponentialDelay = options.baseDelay * Math.pow(options.factor, attempt); const cappedDelay = Math.min(exponentialDelay, options.maxDelay); if (options.jitter) { return Math.floor(Math.random() * cappedDelay); } return cappedDelay;
  ```
- **generateFuzzPayload(basePayload: MutablePayload)** — `src/lib/simulation.ts`
  ```
  const mutations: Array<(p: MutablePayload) => SimulationPayload> = [ (p) => { delete p.source; return p; }, (p) => { p.source = 123; return p; }, (p) => { p.event = null; return p; }, (p) => { p.data = { invalid: "structure" }; return p; }, (p) => { p.injection = "'; DROP TABLE machines; --"; return p; }, (p) => { p.overflow = "X".repeat(50000); return p; }, () => "{ malformed_json: true ", (p) => { p.nested_loop = { a: { b: { c: { d: { e: "deep" } } } } }; return p; }, ]; const mutation = mutat …
  ```
- **generateScenarios(count: number = 10)** — `src/lib/simulation.ts`
  ```
  const baseScenarios = SCENARIOS; const scenarios: SimulationScenario[] = []; for (let i = 0; i < count; i++) { const base = baseScenarios[i % baseScenarios.length]; const isFuzz = Math.random() > 0.3; if (isFuzz) { const basePayload: MutablePayload = { source: base.source, event: base.event, data: { id: i, ts: new Date().toISOString() }, meta: { iteration: i, correlation_id: crypto.randomUUID() }, }; scenarios.push({ ...base, id: `fuzz-${i}-${Date.now()}`, baseId: base.id, name: `Stress Attack V …
  ```
- **configurarValidacaoEmPortugues()** — `src/lib/zodPtBr.ts`
  ```
  z.config(z.locales.ptBR());
  ```
- **aplicarRealocacao(item: InventoryItem, destino: string)** — `src/pages/InventoryPage.tsx`
  ```
  setAplicandoRealocacao(item.id); try { await updateItem({ id: item.id, form: { name: item.name, category: (KATEGORIAS_VALIDAS.includes(item.category) ? item.category : 'other') as InventoryItemFormData['category'], unit: item.unit, min_stock_level: item.min_stock_level, price_per_unit: item.price_per_unit, specification: item.specification ?? undefined, location: destino, }, }); toast.success(`${item.name} movido para ${destino}`); } catch { } finally { setAplicandoRealocacao(null); }
  ```
- **podeCorrigir(registro: RegistroAutonomo)** — `src/pages/ManutencaoAutonomaPage.tsx`
  ```
  
  ```
- **applyPreset(preset: DashboardPreset)** — `src/pages/OEEDashboard.tsx`
  ```
  const p = preset as unknown as OEEPreset; if (p.filters.period) setPeriod(p.filters.period); if (p.filters.machineId) setMachineId(p.filters.machineId); if (p.filters.techniqueId) setTechniqueId(p.filters.techniqueId); if (p.filters.shift) setShift(p.filters.shift); if (p.filters.simValues) { setSimValues(p.filters.simValues); setShowSimulator(true); } toast.success(`Filtro "${p.name}" aplicado`);
  ```
- **aplicarEvento(jsonStr: string)** — `src/pages/TechnicalAssistantPage.tsx`
  ```
  try { const parsed = JSON.parse(jsonStr); const content = parsed.choices?.[0]?.delta?.content; if (!content) return; assistantContent += content; setLocalMessages(prev => { const last = prev[prev.length - 1]; if (last?.role === "assistant" && last.id.startsWith('temp-')) { return [...prev.slice(0, -1), { ...last, content: assistantContent }]; } return [...prev, { id: 'temp-assistant-' + Date.now(), conversation_id: selectedConversationId ?? '', role: "assistant", content: assistantContent, creat …
  ```
- **arredondar(valor: number, casas: number)** — `supabase/functions/_shared/capacidadeProducao.ts`
  ```
  const fator = 10 ** casas; return Math.round(valor * fator) / fator;
  ```
- **computeStockCoverage({ currentStock, consumedInWindow, windowDays, }: StockCoverageInput)** — `supabase/functions/_shared/inventoryIntelligence.ts`
  ```
  const dias = windowDays > 0 ? windowDays : 30; const consumo = Number.isFinite(consumedInWindow) && consumedInWindow > 0 ? consumedInWindow : 0; const dailyUsageAvg = consumo / dias; if (dailyUsageAvg <= 0) { return { dailyUsageAvg: 0, daysOfSupply: null }; } const saldo = Number(currentStock ?? 0); const diasCobertura = Number.isFinite(saldo) ? Math.max(0, saldo) / dailyUsageAvg : 0; return { dailyUsageAvg, daysOfSupply: Math.round(diasCobertura * 10) / 10 };
  ```
- **validarCorpoDeTelemetria(body: unknown)** — `supabase/functions/_shared/queryTelemetryRules.ts`
  ```
  if (!body || typeof body !== "object") { return { ok: false, erro: "corpo invalido" }; } const b = body as Record<string, unknown>; const operation = typeof b.operation === "string" ? b.operation.toUpperCase() : ""; if (!OPERACOES.has(operation)) { return { ok: false, erro: "operation invalida" }; } const duration = Number(b.duration_ms); if (!Number.isFinite(duration) || duration < 0 || duration > LIMITE_DE_DURACAO_MS) { return { ok: false, erro: "duration_ms invalida" }; } const tabela = typeo …
  ```
- **validateWebhookData(source: string, data: unknown)** — `supabase/functions/_shared/validation.ts`
  ```
  if (source === "bitrix24") { const parsed = bitrix24DataSchema.safeParse(data); return parsed.success ? { success: true } : falhaNoDados(parsed.error); } if (source === "stripe") { const parsed = stripeDataSchema.safeParse(data); return parsed.success ? { success: true } : falhaNoDados(parsed.error); } return { success: true };
  ```
- **generateOAuthState(supabase: any)** — `supabase/functions/bitrix24-sync/index.ts`
  ```
  const ts = Date.now().toString(); const nonce = crypto.randomUUID(); const keyMat = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'); if (!keyMat) throw new Error('SUPABASE_SERVICE_ROLE_KEY is not set'); const enc = new TextEncoder(); const key = await crypto.subtle.importKey('raw', enc.encode(keyMat), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']); const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(`${ts}.${nonce}`))); const sigHex = Array.from(sig).map(b => b.toString(16 …
  ```
- **validateApiKey(req: Request, supabase: any)** — `supabase/functions/erp-api/index.ts`
  ```
  const authHeader = req.headers.get('authorization'); const apiKey = req.headers.get('x-api-key'); if (authHeader?.startsWith('Bearer ')) { const token = authHeader.slice(7); const { data: { user }, error } = await supabase.auth.getUser(token); if (!error && user) { const { data: roleRows } = await supabase .from('user_roles') .select('role') .eq('user_id', user.id) .eq('is_active', true); const roles = (roleRows ?? []).map((r: { role: string }) => r.role); if (roles.some((role: string) => ['coor …
  ```
- **validateBridgeRequest(body: any)** — `supabase/functions/external-db-bridge/policy.ts`
  ```
  valid: boolean; error?: string; data?: { action: string; table?: string; rpc?: string; params?: Record<string, unknown>; };
  ```
- **validateColumns(columns: unknown)** — `supabase/functions/external-db-bridge/telemetry.ts`
  ```
  if (!columns || columns === "*") return "*"; if (typeof columns !== "string") return null; const trimmed = columns.trim(); if (!COLUMNS_PATTERN.test(trimmed)) return null; return trimmed;
  ```
- **generateJobReport(data: unknown, _options: unknown)** — `supabase/functions/pdf-generator/index.ts`
  ```
  const d = (data ?? {}) as Record<string, unknown>; const num = (v: unknown) => (v === null || v === undefined || v === '' ? 'N/A' : sanitizeText(v)); let content = `RELATORIO DE JOB / ORDEM DE SERVICO\n`; content += `===================================\n\n`; content += `Gerado em: ${formatSaoPaulo(new Date().toISOString())}\n\n`; content += `IDENTIFICACAO\n`; content += `-------------\n`; content += `ID: ${num(d.id)}\n`; content += `OS: ${num(d.order_number)}\n`; content += `Cliente: ${num(d.cli …
  ```
- **generateQualityReport(data: unknown, _options: unknown)** — `supabase/functions/pdf-generator/index.ts`
  ```
  const d = (data ?? {}) as Record<string, unknown>; const num = (v: unknown) => (v === null || v === undefined || v === '' ? 'N/A' : sanitizeText(v)); const itens = Array.isArray(d.checklist) ? d.checklist : []; let content = `RELATORIO DE QUALIDADE\n`; content += `======================\n\n`; content += `Gerado em: ${formatSaoPaulo(new Date().toISOString())}\n\n`; content += `Periodo: ${num(d.period_start)} ate ${num(d.period_end)}\n`; content += `JOB: ${num(d.job_order_number) || num(d.order_nu …
  ```
- **generateMaintenanceReport(data: any, _options: any)** — `supabase/functions/pdf-generator/index.ts`
  ```
  const { execution, machine, technical_sheet, supplies, alerts } = data; let content = `ORDEM DE SERVIÇO TÉCNICA - TPM\n`; content += `====================================\n\n`; content += `ID Execução: ${sanitizeText(execution?.id) || 'N/A'}\n`; content += `Data: ${formatSaoPaulo(execution?.completed_at || execution?.started_at)}\n`; content += `Operador: ${sanitizeText(execution?.performed_by_name) || 'N/A'}\n\n`; content += `DADOS DA MÁQUINA E SERVIÇO\n`; content += `-------------------------- …
  ```
- **emailValido(valor: string)** — `supabase/functions/tpm-notifications/queueProcessor.ts`
  ```
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(valor) && valor.length <= 254;
  ```

### G.4 Percentuais e multiplicadores no código

| Trecho | Arquivo |
|---|---|
| `const radius = innerRadius + (outerRadius - innerRadius) * 0.5;` | `src/components/abc/ABCCostBreakdownChart.tsx` |
| `transition={{ delay: idx * 0.1 }}` | `src/components/abc/AIFinancialAdvisor.tsx` |
| `transition={{ delay: index * 0.03 }}` | `src/components/activity/ActivityLog.tsx` |
| `transition={{ delay: index * 0.05, duration: 0.2 }}` | `src/components/calendar/AgendaView.tsx` |
| `// A carga a redistribuir sai do excesso real das maquinas acima de 85%.` | `src/components/calendar/OptimizationAssistant.tsx` |
| `{bottlenecks.length} máquina(s) operando acima de 85% de capacidade. Risco de atraso em cascata.` | `src/components/calendar/OptimizationAssistant.tsx` |
| `} else if (data.totalTime > data.limit * 0.7) {` | `src/components/dashboard/AlertsWidget.tsx` |
| `<TableCell>10-20%</TableCell>` | `src/components/design-system/sections/ColorsSection.tsx` |
| `<TableCell>100%</TableCell>` | `src/components/design-system/sections/ColorsSection.tsx` |
| `<TableCell>120%</TableCell>` | `src/components/design-system/sections/ColorsSection.tsx` |
| `<TableCell>150%</TableCell>` | `src/components/design-system/sections/ColorsSection.tsx` |
| `hsl(var(--primary) / 0.1) 0%,` | `src/components/design-system/sections/ColorsSection.tsx` |
| `hsl(var(--primary) / 0.2) 100%` | `src/components/design-system/sections/ColorsSection.tsx` |
| `hsl(var(--primary)) 0%,` | `src/components/design-system/sections/ColorsSection.tsx` |
| `hsl(var(--primary)) 100%` | `src/components/design-system/sections/ColorsSection.tsx` |
| `hsl(var(--primary-glow)) 100%` | `src/components/design-system/sections/ColorsSection.tsx` |
| `animationDelay: `${i * 0.2}s`,` | `src/components/design-system/sections/OverviewSection.tsx` |
| `const bounceProgress = progress >= 0.8 ? 1 + Math.sin((progress - 0.8) * 5 * Math.PI) * 0.1 * (1 - progress) * 5 : eased;` | `src/components/design-system/sections/OverviewSection.tsx` |
| `<span>100%</span>` | `src/components/design-system/sections/ProgressSection.tsx` |
| `<span>65%</span>` | `src/components/design-system/sections/ProgressSection.tsx` |
| `<span>75%</span>` | `src/components/design-system/sections/ProgressSection.tsx` |
| `<span>95%</span>` | `src/components/design-system/sections/ProgressSection.tsx` |
| `--background: 220 20% 97%; /* Fundo light mode */` | `src/components/design-system/sections/ThemeToggleSection.tsx` |
| `--background: 222 47% 8%; /* Fundo dark mode */` | `src/components/design-system/sections/ThemeToggleSection.tsx` |
| `--foreground: 220 20% 95%; /* Texto dark mode */` | `src/components/design-system/sections/ThemeToggleSection.tsx` |
| `--foreground: 222 47% 12%; /* Texto light mode */` | `src/components/design-system/sections/ThemeToggleSection.tsx` |
| `--primary: 222 47% 50%; /* Cor primária (lua) */` | `src/components/design-system/sections/ThemeToggleSection.tsx` |
| `--warning: 38 92% 50%; /* Cor de warning (sol) */` | `src/components/design-system/sections/ThemeToggleSection.tsx` |
| `0% { clip-path: circle(0% at center); }` | `src/components/design-system/sections/ThemeToggleSection.tsx` |
| `0%, 100% { filter: drop-shadow(0 0 4px hsl(var(--warning) / 0.4)); }` | `src/components/design-system/sections/ThemeToggleSection.tsx` |
| `100% { clip-path: circle(150% at center); }` | `src/components/design-system/sections/ThemeToggleSection.tsx` |
| `50% { filter: drop-shadow(0 0 12px hsl(var(--warning) / 0.8)); }` | `src/components/design-system/sections/ThemeToggleSection.tsx` |
| `51% { transform-origin: right; }` | `src/components/design-system/sections/ThemeToggleSection.tsx` |
| `hsl(220 20% 97% / 0.5) 100%` | `src/components/design-system/sections/ThemeToggleSection.tsx` |
| `hsl(222 47% 8% / 0.4) 100%` | `src/components/design-system/sections/ThemeToggleSection.tsx` |
| `hsl(var(--primary) / 0.15) 0%,` | `src/components/design-system/sections/ThemeToggleSection.tsx` |
| `hsl(var(--warning) / 0.2) 0%,` | `src/components/design-system/sections/ThemeToggleSection.tsx` |
| `angle: (Math.PI * 2 / 40) * i + (Math.random() - 0.5) * 0.8,` | `src/components/design-system/sections/overview/OverviewStatCard.tsx` |
| `duration: 0.8 + Math.random() * 0.8,` | `src/components/design-system/sections/overview/OverviewStatCard.tsx` |
| `gainNode.gain.exponentialRampToValueAtTime(0.001, now + i * 0.04 + 0.2);` | `src/components/design-system/sections/overview/OverviewStatCard.tsx` |
| `gainNode.gain.linearRampToValueAtTime(0.15, now + i * 0.04 + 0.02);` | `src/components/design-system/sections/overview/OverviewStatCard.tsx` |
| `gainNode.gain.setValueAtTime(0, now + i * 0.04);` | `src/components/design-system/sections/overview/OverviewStatCard.tsx` |
| `oscillator.frequency.setValueAtTime(freq, now + i * 0.04);` | `src/components/design-system/sections/overview/OverviewStatCard.tsx` |
| `oscillator.start(now + i * 0.04);` | `src/components/design-system/sections/overview/OverviewStatCard.tsx` |
| `oscillator.stop(now + i * 0.04 + 0.25);` | `src/components/design-system/sections/overview/OverviewStatCard.tsx` |
| `sparkle.frequency.setValueAtTime(2000 + Math.random() * 2000, now + i * 0.05);` | `src/components/design-system/sections/overview/OverviewStatCard.tsx` |
| `sparkle.start(now + i * 0.05);` | `src/components/design-system/sections/overview/OverviewStatCard.tsx` |
| `sparkle.stop(now + i * 0.05 + 0.2);` | `src/components/design-system/sections/overview/OverviewStatCard.tsx` |
| `sparkleGain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.05 + 0.15);` | `src/components/design-system/sections/overview/OverviewStatCard.tsx` |
| `sparkleGain.gain.linearRampToValueAtTime(0.05, now + i * 0.05 + 0.01);` | `src/components/design-system/sections/overview/OverviewStatCard.tsx` |
| `sparkleGain.gain.setValueAtTime(0, now + i * 0.05);` | `src/components/design-system/sections/overview/OverviewStatCard.tsx` |
| `const randomScale = 0.5 + Math.random() * 0.5;` | `src/components/feedback/CelebrationMoment.tsx` |
| `delay={i * 0.02}` | `src/components/feedback/CelebrationMoment.tsx` |
| `: totalEstimatedTime > columnLimit * 0.7` | `src/components/kanban/DroppableColumn.tsx` |
| `Risco de Gargalo: {totalEstimatedTime > columnLimit ? "Crítico" : totalEstimatedTime > columnLimit * 0.7 ? "Moderado" : "Baixo"}` | `src/components/kanban/DroppableColumn.tsx` |
| `totalEstimatedTime > columnLimit * 0.7 ? "bg-orange-500" : "bg-success"` | `src/components/kanban/DroppableColumn.tsx` |
| `totalEstimatedTime > columnLimit * 0.7 ? "border-orange-500 text-orange-500 bg-orange-500/10" :` | `src/components/kanban/DroppableColumn.tsx` |
| `totalEstimatedTime > columnLimit * 0.7 ? "text-orange-500" : "text-success"` | `src/components/kanban/DroppableColumn.tsx` |
| `{totalEstimatedTime > columnLimit ? "GARGALO" : totalEstimatedTime > columnLimit * 0.7 ? "ATENÇÃO" : "ESTÁVEL"}` | `src/components/kanban/DroppableColumn.tsx` |
| `// Tolerância de 5% da quantidade: variação pequena não é atraso.` | `src/components/kiosk/kioskIndicators.ts` |
| `const tolerancia = quantity * 0.05;` | `src/components/kiosk/kioskIndicators.ts` |
| `delay: i * 0.15,` | `src/components/loading/LoadingSpinner.tsx` |
| `transition={{ delay: i * 0.01 }}` | `src/components/machines/FactoryHeatmap.tsx` |
| `transition={{ delay: index * 0.03 }}` | `src/components/machines/MachineCard.tsx` |
| `// calculateRealOEE devolve 100% em tudo quando não há job finalizado (é o` | `src/components/machines/MachineDetailsModal.tsx` |
| `transition={{ delay: index * 0.05 }}` | `src/components/navigation/GlobalSearch.tsx` |
| `transition={{ delay: index * 0.03, duration: 0.2 }}` | `src/components/navigation/MobileNavigation.tsx` |
| `100% atingidas` | `src/components/operators/GoalsHistoryCard.tsx` |
| `Garantia de cumprimento do prazo (Deadline) com margem de segurança de 20%.` | `src/components/planning/LoadBalancingPanel.tsx` |
| `// A.3.24: era : 85 — com nenhuma OS concluída o painel mostrava 85% de` | `src/components/planning/PlanningEfficiencyDashboard.tsx` |
| `currentTime += duration * 0.9;` | `src/components/qrcode/scanHistorySounds.ts` |
| `transition={{ delay: idx * 0.05 }}` | `src/components/scheduling/CapacityHealthPanel.tsx` |
| `transition={{ delay: idx * 0.1 }}` | `src/components/scheduling/StuckJobsPanel.tsx` |
| `transition={{ delay: idx * 0.05 }}` | `src/components/traceability/LotGenealogyView.tsx` |
| `delay: Math.random() * 0.5,` | `src/components/ui/celebration.tsx` |
| `// A.18.106: scope="col" é o caso de 100% das tabelas do sistema; quem precisar` | `src/components/ui/table.tsx` |
| `transition={{ delay: idx * 0.1 }}` | `src/features/admin/components/audit/AuditAIAdvisor.tsx` |
| `v === null ? "bg-muted" : v >= max * 0.8 ? "bg-warning" : "bg-primary/60",` | `src/features/admin/components/monitoring/CronP95TrendCard.tsx` |
| `// O corte de 15% era numero inventado; o sistema nao tem curva de` | `src/features/analytics/components/bi/BIAIInsights.tsx` |
| `// O ganho de 22% era numero inventado. O sistema nao mede tempo de setup` | `src/features/analytics/components/bi/BIAIInsights.tsx` |
| `transition={{ delay: index * 0.15 }}` | `src/features/analytics/components/bi/BIAIInsights.tsx` |
| `<CardDescription>Últimos 14 dias • Meta: 85%</CardDescription>` | `src/features/analytics/components/bi/BINormalView.tsx` |
| `// Target reduction: 50% reduction in losses` | `src/features/analytics/components/bi/BIPredictiveROI.tsx` |
| `const potentialSaving = currentLossCost * 0.5;` | `src/features/analytics/components/bi/BIPredictiveROI.tsx` |
| `{/* A.9.40: os 8% e os 42 dias vinham do nada. Agora o texto é` | `src/features/analytics/components/bi/BIPredictiveROI.tsx` |
| `// por isso mostrava 100% para OS sem nenhum registro (etapa 071).` | `src/features/analytics/components/bi/FuturisticBI.tsx` |
| `// Teto de 100% so para as metas percentuais; a meta de perda idem.` | `src/features/analytics/components/bi/executive/KPIOverviewTab.tsx` |
| `isso, em vez de reservar 90% de confiança fictícia. */}` | `src/features/analytics/components/bi/executive/KPIOverviewTab.tsx` |
| `description: `Ajustar a demanda de pico para abaixo de ${(stats.peakDemand * 0.9).toFixed(1)} kW tira a operação da faixa de cobrança de ultrapassagem; o descon …` | `src/features/analytics/components/energy/AIEnergyAdvisor.tsx` |
| `transition={{ delay: idx * 0.1 }}` | `src/features/analytics/components/energy/AIEnergyAdvisor.tsx` |
| `// A.9.64/A.9.84: os dois primeiros cartões traziam números fixos (15% acima` | `src/features/analytics/components/executive/ExecutiveNorthStar.tsx` |
| `// da média, ganho de até 4,2%, pico em 48h) sem cálculo nenhum. Agora leem` | `src/features/analytics/components/executive/ExecutiveNorthStar.tsx` |
| `recommendation: `Considere redistribuir ${scheduledJobs.length - Math.floor(scheduledJobs.length * 0.7)} jobs para outras datas ou técnicas alternativas`` | `src/features/analytics/hooks/useBottleneckPrediction.ts` |
| `// Nota de energia (0-100): fator de potência 40%, pico de demanda 30%,` | `src/features/analytics/hooks/useEnergy.ts` |
| `// tendência de custo 30%. O pico perde nota quando passa de 5x a média` | `src/features/analytics/hooks/useEnergy.ts` |
| `// grava NULL justamente para nao confundir ausencia de dado com 0% real.` | `src/features/analytics/hooks/useExecutiveDashboard.ts` |
| `// A.9.79/A.9.82: a confiança era 0.9 - i*0.05 (um relógio, não um dado).` | `src/features/analytics/hooks/useKPIs.ts` |
| `// período tem apontamento. Dia sem base de dados vale 0, não 90%.` | `src/features/analytics/hooks/useKPIs.ts` |
| `confidence: Number((confiancaBase / (1 + i * 0.1)).toFixed(3)),` | `src/features/analytics/hooks/useKPIs.ts` |
| `const colorAdjustment = 1 + (colorCount - 1) * 0.15;` | `src/features/analytics/hooks/useKPIs.ts` |
| `if (m.jobCount > 0 && (85 - (m.lossRate * 2)) < targets.occupancyRate * 0.7) {` | `src/features/analytics/hooks/useKPIs.ts` |
| `if (totalJobs > 0 && delayedJobs > totalJobs * 0.1) {` | `src/features/analytics/hooks/useKPIs.ts` |
| `severity: delayedJobs > totalJobs * 0.2 ? 'high' : 'medium',` | `src/features/analytics/hooks/useKPIs.ts` |
| `isUnbalanced: boolean; // > 30% difference between min/max` | `src/features/analytics/types/index.ts` |
| `* Cortes clássicos de Pareto: A até 80% do valor acumulado, B até 95%, C o` | `src/features/inventory/utils/curvaAbc.ts` |
| `// A.9.89: dia sem tempo apurado nao vira 100% de eficiencia. O dia continua` | `src/features/jobs/hooks/useSchedulingData.ts` |
| `// Sem peça contada não existe índice: 0% inventaria uma perda que não houve.` | `src/features/jobs/lib/relatorioPdf.ts` |
| `// A.9.107: buffer = folga restante (100% - ocupacao). Acima de` | `src/features/notifications/hooks/useEfficiencyNotifications.ts` |
| `: `hsl(var(--destructive) / ${0.15 + intensity * 0.85})`;` | `src/features/packaging/components/PackagingSlaHeatmap.tsx` |
| `// ordered" — falling back to job.quantity fabricated 100% output with` | `src/features/production/hooks/useOEE.ts` |
| `// para não enganar o dashboard (100% OEE sem dados é falso positivo crítico).` | `src/features/production/hooks/useOEE.ts` |
| `// DROP DETECTION: If OEE drops more than 10% compared to last check within the same session` | `src/features/production/hooks/useOEEAlerts.ts` |
| `// Don't alert on 0% if the machine had no jobs at all in this period` | `src/features/production/hooks/useOEEAlerts.ts` |
| `const efficiencyScore = jobsCompleted > 0 ? (lossScore * 0.6 + timeScore * 0.4) : 0;` | `src/features/production/hooks/useOperatorEvolution.ts` |
| `// Met the goal: show granular progress (0% loss = 100%, at target = 75% baseline)` | `src/features/production/hooks/useOperatorGoals.ts` |
| `const bonusRange = 25; // 25% extra for being better than target` | `src/features/production/hooks/useOperatorGoals.ts` |
| `: 100 + timeDeviation * 50 // Full penalty for being slower (-50 per 100% slower)` | `src/features/production/hooks/useOperatorProductivity.ts` |
| `? 100 - timeDeviation * 25 // Gentle penalty for being faster (only -25 per 100% faster)` | `src/features/production/hooks/useOperatorProductivity.ts` |
| `const efficiencyScore = (lossScore * 0.6 + timeScore * 0.4); // 60% weight on quality, 40% on time` | `src/features/production/hooks/useOperatorProductivity.ts` |
| `const lossScore = Math.max(0, 100 - lossRate * 5); // -5 points per 1% loss` | `src/features/production/hooks/useOperatorProductivity.ts` |
| `// Sem mínimo definido, o "cheio" é o próprio estoque atual: mostra 100%` | `src/features/production/lib/studioConsumables.ts` |
| `// "fully produced as ordered" (fabricates 100% output / zero loss).` | `src/features/production/services/oeeCalculations.ts` |
| `const resistedDistance = distance * 0.5;` | `src/hooks/use-pull-to-refresh.tsx` |
| `* - Jobs in production exceeding 100% of estimated time (critical - auto-marks as delayed)` | `src/hooks/useSmartDelayAlerts.ts` |
| `* - Jobs in production exceeding 80% of estimated time (warning)` | `src/hooks/useSmartDelayAlerts.ts` |
| `// Critical at 100% — auto-mark as delayed` | `src/hooks/useSmartDelayAlerts.ts` |
| `* O `VoiceButton` respondia com números inventados ("8 jobs", "92% de` | `src/lib/comandosDeVoz.ts` |
| `* A meta e limitada entre o valor atual do componente e 100%, entao o cenario` | `src/lib/oeeScenario.ts` |
| `const jitter = delay * 0.25 * (Math.random() * 2 - 1);` | `src/lib/queryConfig.ts` |
| `// Etapa 068: sem dado a tela afirmava 92,4% e o veredito "Excelente". Agora a` | `src/pages/DigitalTwin.tsx` |
| `// e voltava a 85% a cada recarregamento. A meta de OEE da empresa ja existe` | `src/pages/ExecutiveDashboard.tsx` |
| `ProgressMilestone anuncia 25/50/75/100% da meta de XP. */}` | `src/pages/GamificationPage.tsx` |
| `transition={{ delay: 0.2 + index * 0.1 }}` | `src/pages/InstallAppPage.tsx` |
| `// registrada aparecia como 100% de eficiencia. Usa a definicao unica` | `src/pages/KPIDashboard.tsx` |
| `? `hsl(var(--primary) / ${0.06 + ratio * 0.28})`` | `src/pages/MonthlyCalendar.tsx` |
| `transition={{ delay: index * 0.05 }}` | `src/pages/NotFound.tsx` |
| `p95Latency: results.length > 0 ? results.sort((a, b) => a.latency - b.latency)[Math.floor(results.length * 0.95)]?.latency : 0,` | `src/pages/SimulationDashboard.tsx` |
| `// Quality Master achievement (>99% quality)` | `supabase/functions/calculate-rankings/index.ts` |
| `// confianca precisa refletir isso. 60% parecia medição de modelo.` | `supabase/functions/ml-predictions/index.ts` |

## H. Parâmetros de negócio (constantes, prazos, limites)

### H.1 Constantes

| Constante | Valor | Arquivo |
|---|---|---|
| `CANDIDATOS` | `'[class*="` | `src/components/a11y/ScrollableRegionFocusGuard.tsx` |
| `MARCA` | `'data-scroll-focus-guard'` | `src/components/a11y/ScrollableRegionFocusGuard.tsx` |
| `SEM_TECNICA` | `'none'` | `src/components/abc/ABCActivitiesCard.tsx` |
| `SEM_TECNICA` | `'none'` | `src/components/abc/ABCCatalogManagerDialog.tsx` |
| `INTERVALO_ATUALIZACAO_MS` | `60000` | `src/components/autonomous/AutonomousEventLog.tsx` |
| `JANELA_ERROS_MS` | `30` | `src/components/autonomous/AutonomousEventLog.tsx` |
| `LIMITE_EVENTOS` | `5` | `src/components/autonomous/AutonomousEventLog.tsx` |
| `PAGE_SIZE` | `100` | `src/components/chat/QuickChat.tsx` |
| `WORK_WINDOW_START` | `7` | `src/components/dashboard/AlertScheduleModal.tsx` |
| `WORK_WINDOW_END` | `20` | `src/components/dashboard/AlertScheduleModal.tsx` |
| `LIMITE` | `4` | `src/components/digital-twin/MaintenanceAlertsPanel.tsx` |
| `LIMITE_DIAS_URGENTE` | `7` | `src/components/digital-twin/SupplyChainPanel.tsx` |
| `EVENTO_PADRAO` | `"job.status_changed"` | `src/components/integrations/WebhooksPanel.tsx` |
| `NENHUM` | `'__nenhum__'` | `src/components/knowledge/ProductionLibraryDialog.tsx` |
| `NENHUM` | `'__nenhum__'` | `src/components/knowledge/SheetProductionParamsDialog.tsx` |
| `BUCKET` | `'technical-documents'` | `src/components/knowledge/TechnicalSheetVisualReference.tsx` |
| `BUCKET` | `'technical-documents'` | `src/components/knowledge/editor/ReferenceImageField.tsx` |
| `SLOT_MINUTES` | `120` | `src/components/machines/FactoryHeatmap.tsx` |
| `JANELA_TENDENCIA_HORAS` | `24` | `src/components/ml/riskTrend.ts` |
| `MAX_VISIBLE_ITEMS` | `4` | `src/components/navigation/Breadcrumbs.tsx` |
| `LABEL_MAX_CHARS` | `22` | `src/components/navigation/Breadcrumbs.tsx` |
| `DIALOG_SELECTOR` | `'[role="` | `src/components/navigation/DialogHistoryGuard.tsx` |
| `MAX_RECENT` | `5` | `src/components/navigation/GlobalSearchBar.tsx` |
| `MAX_JOBS` | `5` | `src/components/navigation/GlobalSearchBar.tsx` |
| `MAX_MACHINES` | `3` | `src/components/navigation/GlobalSearchBar.tsx` |
| `MAX_ITEMS` | `3` | `src/components/navigation/GlobalSearchBar.tsx` |
| `MAX_ENTRIES` | `30` | `src/components/navigation/ScrollRestoration.tsx` |
| `TEMPO_MINIMO_MS` | `350` | `src/components/navigation/TopProgressBar.tsx` |
| `MAX_FOTOS` | `6` | `src/components/operator/FirstPieceModal.tsx` |
| `FORECAST_DAYS` | `7` | `src/components/operators/EvolutionChart.tsx` |
| `PADRAO` | `2.5` | `src/components/settings/PricePerPieceCard.tsx` |
| `SEM_MAPEAMENTO` | `'__nenhum__'` | `src/components/settings/SettingsImportTab.tsx` |
| `CAMADAS_ABERTAS` | `'[role="` | `src/components/shortcuts/KeyboardShortcuts.tsx` |
| `LIMITE_DOCUMENTO` | `20000` | `src/components/technical-assistant/lerDocumento.ts` |
| `REAUTH_VALIDITY_MINUTES` | `5` | `src/contexts/ReauthContext.tsx` |
| `LIMITE_ENTRADAS_ANALISADAS` | `100` | `src/features/admin/components/audit/AuditAIAdvisor.tsx` |
| `UNMAPPED` | `'__ignorar__'` | `src/features/admin/components/audit/AuditDataImportPanel.tsx` |
| `IGNORE_VALUE` | `'__ignorar__'` | `src/features/admin/components/audit/AuditDataImportTab.tsx` |
| `OPT_OUT_FLAG` | `"cron_alerts_off"` | `src/features/admin/components/monitoring/CronEmailPreferenceCard.tsx` |
| `VISIBLE_ROWS` | `12` | `src/features/admin/components/security/CspViolationsPanel.tsx` |
| `CONTEXT` | `'useAuditSideModules'` | `src/features/admin/hooks/useAuditSideModules.ts` |
| `CONTEXT` | `'useAuditTrail'` | `src/features/admin/hooks/useAuditTrail.ts` |
| `MAX_RETRIES` | `3` | `src/features/admin/hooks/useBitrix24Sync.ts` |
| `RETRY_DELAY_MS` | `1000` | `src/features/admin/hooks/useBitrix24Sync.ts` |
| `CRON_FAILURE_ALERT_THRESHOLD` | `3` | `src/features/admin/hooks/useCronHealth.ts` |
| `MIN_SAMPLES` | `3` | `src/features/admin/hooks/useCronHealthHistory.ts` |
| `MAX_EXPORT_ROWS` | `10000` | `src/features/admin/hooks/useDataExport.ts` |
| `COLUNA_ERRO_REENVIO` | `'erro_importacao'` | `src/features/admin/hooks/useDataImport.ts` |
| `METRICS_STALE_AFTER_MINUTES` | `30` | `src/features/admin/hooks/useSystemMetrics.ts` |
| `MAX_VERSIONS` | `50` | `src/features/admin/hooks/useVersionHistory.ts` |
| `WEBHOOK_LOGS_POR_PAGINA` | `20` | `src/features/admin/hooks/useWebhookLogs.ts` |
| `WEBHOOK_LOGS_SELECT` | `'id,source,event,payload,status_code,error_message,created_at'` | `src/features/admin/hooks/useWebhookLogs.ts` |
| `DAYS_AHEAD` | `14` | `src/features/analytics/hooks/useBottleneckPrediction.ts` |
| `ENERGY_PEAK_KW_DEFAULT` | `100` | `src/features/analytics/hooks/useEnergy.ts` |
| `CARBON_FACTOR_DEFAULT` | `0.088` | `src/features/analytics/hooks/useEnergy.ts` |
| `DAILY_CAPACITY_MINUTES` | `11` | `src/features/analytics/hooks/useLoadBalancingWithActions.ts` |
| `EFICIENCIA_NAO_MEDIDA` | `'--'` | `src/features/analytics/lib/biJobEfficiency.ts` |
| `AUTH_BOOT_TIMEOUT_MS` | `8000` | `src/features/auth/components/AuthProvider.tsx` |
| `USER_DATA_TIMEOUT_MS` | `6000` | `src/features/auth/components/AuthProvider.tsx` |
| `ACTIVITY_TIMEOUT_MINUTES` | `60` | `src/features/auth/components/AuthProvider.tsx` |
| `REFRESH_INTERVAL_MINUTES` | `30` | `src/features/auth/components/AuthProvider.tsx` |
| `PAGE_SIZE` | `50` | `src/features/inventory/components/inventory-page/InventoryHistoryTable.tsx` |
| `CURVA_ABC_LIMITE_A` | `80` | `src/features/inventory/utils/curvaAbc.ts` |
| `CURVA_ABC_LIMITE_B` | `95` | `src/features/inventory/utils/curvaAbc.ts` |
| `DIAS_SEM_CONSUMO` | `999` | `src/features/inventory/utils/diasDeEstoque.ts` |
| `LIMITE` | `200` | `src/features/jobs/hooks/useArchivedJobs.ts` |
| `CHAIN_COLUMNS` | `'id, order_number, status, rework_reason, created_at'` | `src/features/jobs/hooks/useJobReworkChain.ts` |
| `JOBS_REALTIME_COALESCE_MS` | `300` | `src/features/jobs/hooks/useJobs.ts` |
| `WARNING_HOURS` | `8` | `src/features/jobs/hooks/useStuckJobsDetection.ts` |
| `CRITICAL_HOURS` | `24` | `src/features/jobs/hooks/useStuckJobsDetection.ts` |
| `JOBS_LIST_LIMIT` | `1000` | `src/features/jobs/services/jobsService.ts` |
| `LOGISTICS_AUDIT_LIMIT` | `200` | `src/features/logistics/hooks/useLogisticsAuditTrail.ts` |
| `TURNO_QUALQUER` | `'qualquer'` | `src/features/maintenance/components/AutonomousChecklistTemplatesManager.tsx` |
| `GLOBAL_TECHNIQUE_VALUE` | `'__global__'` | `src/features/maintenance/components/ChecklistManager.tsx` |
| `CHAVE_BASE` | `'maintenance-sensor-readings'` | `src/features/maintenance/hooks/useSensorReadings.ts` |
| `LOTE_ML` | `10` | `src/features/maintenance/hooks/useTPMAlertMutations.ts` |
| `MAX_LOTES_ML` | `10` | `src/features/maintenance/hooks/useTPMAlertMutations.ts` |
| `DRAFT_MAX_AGE_DAYS` | `14` | `src/features/maintenance/lib/executionDraft.ts` |
| `DIAS_METRICA_VENCIDA` | `7` | `src/features/maintenance/lib/monitoramentoAtivo.ts` |
| `MTBF_CURTO_DIAS` | `30` | `src/features/maintenance/lib/monitoramentoAtivo.ts` |
| `OEE_MINIMO` | `60` | `src/features/maintenance/lib/monitoramentoAtivo.ts` |
| `ROTULO_SEVERIDADE_DESCONHECIDA` | `'Desconhecida'` | `src/features/maintenance/lib/severidadeTpm.ts` |
| `DAILY_SUMMARY_HOUR` | `8` | `src/features/notifications/hooks/useDailySummaryNotifications.ts` |
| `MARCADOR_INTERNO` | `'cron_email_sent'` | `src/features/notifications/hooks/useNotifications.ts` |
| `NOTIFIED_PUSH_IDS_LIMIT` | `200` | `src/features/notifications/hooks/useNotifications.ts` |
| `NONE_TECH` | `'__none__'` | `src/features/packaging/components/PackagingSlaOverridesManager.tsx` |
| `MAX_DEFECT_PHOTO_BYTES` | `10` | `src/features/packaging/services/packagingService.ts` |
| `PACKAGING_QUEUE_LIMIT` | `1000` | `src/features/packaging/services/packagingService.ts` |
| `DEFECT_PHOTO_REF_MESSAGE` | `'Foto inválida: anexe o arquivo novamente.'` | `src/features/packaging/types/defectPhotoRef.ts` |
| `MAX_PACKAGES_COUNT` | `500` | `src/features/packaging/types/packaging.schema.ts` |
| `MAX_WEIGHT_PER_PACKAGE_KG` | `30` | `src/features/packaging/types/packaging.schema.ts` |
| `SP_TIMEZONE` | `'America/Sao_Paulo'` | `src/features/production/hooks/useOEE.ts` |
| `CONTEXT` | `'useOEEAlerts'` | `src/features/production/hooks/useOEEAlerts.ts` |
| `LAST_SEEN_LIMIT` | `200` | `src/features/production/hooks/useOperatorPresence.ts` |
| `PLANNED_MINUTES_PER_DAY` | `11` | `src/features/production/services/oeeCalculations.ts` |
| `PARAM_ORIGEM` | `'origem'` | `src/hooks/scannerReturnPath.ts` |
| `MOBILE_BREAKPOINT` | `768` | `src/hooks/use-device.tsx` |
| `TABLET_BREAKPOINT` | `1024` | `src/hooks/use-device.tsx` |
| `RESIZE_THROTTLE_MS` | `150` | `src/hooks/use-device.tsx` |
| `MODAL_PUSHED_STATE` | `'modalPushed'` | `src/hooks/use-modal-param.ts` |
| `LIMITE_REGISTROS` | `50` | `src/hooks/useManutencaoAutonoma.ts` |
| `MARCA_INICIO` | `'rota:inicio'` | `src/hooks/useMetricasDeRota.ts` |
| `MAX_FAVORITES` | `6` | `src/hooks/useQuickFavorites.ts` |
| `BATCH_SIZE` | `5` | `src/hooks/abc/useABCMutations.ts` |
| `TABELA` | `'technical_sheet_checklist_progress'` | `src/hooks/technical-sheets/useChecklistProgress.ts` |
| `FK_VIOLATION` | `'23503'` | `src/hooks/technical-sheets/useSheetCatalogMutations.ts` |
| `BAUD_RATE` | `9600` | `src/lib/balanca.ts` |
| `ESPERA_MS` | `6000` | `src/lib/balanca.ts` |
| `MAX_TRACKED` | `500` | `src/lib/crashReporting.ts` |
| `NOME_DO_CANAL` | `'fastgrava-dados'` | `src/lib/crossTabSync.ts` |
| `NOME_DO_CANAL_SESSAO` | `'fastgrava-sessao'` | `src/lib/crossTabSync.ts` |
| `DOCUMENT_MAX_BYTES` | `20` | `src/lib/documentFileLimits.ts` |
| `DUPLICATE_WINDOW_MS` | `10` | `src/lib/errorMonitoring.ts` |
| `HAPTIC_PREFERENCE_EVENT` | `'user-preferences-changed'` | `src/lib/hapticFeedback.ts` |
| `MAX_ATTEMPTS` | `3` | `src/lib/lazyWithRetry.ts` |
| `RELOAD_FLAG` | `'lazy-chunk-reload-attempted'` | `src/lib/lazyWithRetry.ts` |
| `RELOAD_FLAG_TTL_MS` | `60` | `src/lib/lazyWithRetry.ts` |
| `OFFLINE_WAIT_MS` | `10` | `src/lib/lazyWithRetry.ts` |
| `MAX_HISTORY` | `50` | `src/lib/logger.ts` |
| `ALERT_THROTTLE_MS` | `5` | `src/lib/logger.ts` |
| `ALERT_MAX_POR_JANELA` | `10` | `src/lib/logger.ts` |
| `MAX_QUEUE` | `100` | `src/lib/logger.ts` |
| `FLUSH_DEBOUNCE_MS` | `2000` | `src/lib/logger.ts` |
| `FLUSH_AT_SIZE` | `25` | `src/lib/logger.ts` |
| `DEDUP_WINDOW_MS` | `60` | `src/lib/logger.ts` |
| `MAX_STACK` | `60` | `src/lib/navHistory.ts` |
| `NAV_STACK_STATE` | `'__fgNavStack'` | `src/lib/navHistory.ts` |
| `AMOSTRA` | `0.1` | `src/lib/navTelemetry.ts` |
| `JANELA_RAGE_MS` | `1000` | `src/lib/navTelemetry.ts` |
| `DISTANCIA_RAGE_PX` | `24` | `src/lib/navTelemetry.ts` |
| `INTERVALO_MINIMO_ENTRE_ALERTAS_MS` | `5000` | `src/lib/navTelemetry.ts` |
| `NAVIGATION_EVENT` | `'app:navigate'` | `src/lib/navigation.ts` |
| `DB_VERSION` | `1` | `src/lib/offlineStorage.ts` |
| `CHAVE` | `'app:gesto-voltar:v1'` | `src/lib/preferencia-gesto-voltar.ts` |
| `EVENTO` | `'app:gesto-voltar:alterado'` | `src/lib/preferencia-gesto-voltar.ts` |
| `AUTO_REFRESH_INTERVAL_MS` | `60` | `src/lib/queryConfig.ts` |
| `DEFAULT_PAGE_SIZE` | `50` | `src/lib/queryConfig.ts` |
| `MAX_PAGE_SIZE` | `200` | `src/lib/queryConfig.ts` |
| `INTERVALO_MINIMO_POR_ASSINATURA_MS` | `60` | `src/lib/queryTelemetry.ts` |
| `MAXIMO_POR_SESSAO` | `50` | `src/lib/queryTelemetry.ts` |
| `SELECT_SEM_OPCAO` | `'__nenhum__'` | `src/lib/selectSentinels.ts` |
| `APP_SETTINGS_CHANGED_EVENT` | `'app-settings-changed'` | `src/lib/visualNotifications.ts` |
| `MAX_RETRIES` | `3` | `src/lib/offline/offlineQueue.ts` |
| `QUARANTINE_TTL_MS` | `24` | `src/lib/offline/offlineQueue.ts` |
| `RETRY_BACKOFF_BASE_MS` | `3000` | `src/lib/offline/offlineQueue.ts` |
| `START_HOUR` | `7` | `src/pages/DailyCalendar.tsx` |
| `END_HOUR` | `21` | `src/pages/DailyCalendar.tsx` |
| `MARCADOR_INTERNO` | `'cron_email_sent'` | `src/pages/NotificationsPage.tsx` |
| `JANELA_SEGUNDOS` | `5` | `supabase/functions/_shared/authHookSignature.ts` |
| `NOME_SEM_TECNICA` | `"Sem tecnica"` | `supabase/functions/_shared/capacidadeProducao.ts` |
| `ERP_TEXTO_CURTO` | `120` | `supabase/functions/_shared/contracts.ts` |
| `ERP_TEXTO_LONGO` | `2000` | `supabase/functions/_shared/contracts.ts` |
| `ERP_OBSERVACAO_MAX` | `5000` | `supabase/functions/_shared/contracts.ts` |
| `DEFAULT_ALLOWED_METHODS` | `"GET, POST, PATCH, PUT, DELETE, OPTIONS"` | `supabase/functions/_shared/cors.ts` |
| `FUSO_BRASIL` | `"America/Sao_Paulo"` | `supabase/functions/_shared/dateBrt.ts` |
| `MOTIVO_SEM_CREDENCIAL` | `"RESEND_API_KEY ausente"` | `supabase/functions/_shared/emailDelivery.ts` |
| `REQUEST_ID_HEADER` | `"x-request-id"` | `supabase/functions/_shared/logger.ts` |
| `OPERATIONAL_TIMEZONE` | `"America/Sao_Paulo"` | `supabase/functions/_shared/operationalDay.ts` |
| `LIMITE_LENTA_MS` | `3000` | `supabase/functions/_shared/queryTelemetryRules.ts` |
| `LIMITE_MUITO_LENTA_MS` | `8000` | `supabase/functions/_shared/queryTelemetryRules.ts` |
| `LIMITE_DE_DURACAO_MS` | `600000` | `supabase/functions/_shared/queryTelemetryRules.ts` |
| `TAMANHO_MAXIMO_DE_MENSAGEM` | `500` | `supabase/functions/_shared/queryTelemetryRules.ts` |
| `SETTINGS_TTL_MS` | `60` | `supabase/functions/_shared/rateLimit.ts` |
| `LIMITE_TEXTO_WHATSAPP` | `4096` | `supabase/functions/_shared/zapp-send.ts` |
| `PROJETO_NO_ZAPP` | `"fast_gravacoes"` | `supabase/functions/_shared/zapp-send.ts` |
| `POR_PAGINA` | `200` | `supabase/functions/admin-reset-mfa/index.ts` |
| `STUCK_DEDUPE_HOURS` | `6` | `supabase/functions/auto-promote-jobs/index.ts` |
| `DEFAULT_BUFFER_TARGET` | `3` | `supabase/functions/auto-promote-jobs/index.ts` |
| `PAGE_SIZE` | `5000` | `supabase/functions/backup-scheduler/index.ts` |
| `MAX_PAGES` | `20` | `supabase/functions/backup-scheduler/index.ts` |
| `RATE_PER_IP_MAX` | `120` | `supabase/functions/bitrix24-sync/index.ts` |
| `CACHE_TTL_MS` | `60` | `supabase/functions/bitrix24-sync/index.ts` |
| `BITRIX_MAX_PAGES` | `40` | `supabase/functions/bitrix24-sync/pagination.ts` |
| `BITRIX_PAGE_DELAY_MS` | `250` | `supabase/functions/bitrix24-sync/pagination.ts` |
| `MAX_FAILED_ATTEMPTS` | `5` | `supabase/functions/check-login-lockout/index.ts` |
| `DEDUPE_HOURS` | `6` | `supabase/functions/cron-alert-email/index.ts` |
| `STALE_DEDUPE_HOURS` | `12` | `supabase/functions/cron-alert-email/index.ts` |
| `FROM` | `"Fast Gravações <alertas@resend.dev>"` | `supabase/functions/cron-alert-email/index.ts` |
| `FAILURE_THRESHOLD` | `3` | `supabase/functions/cron-alert-email/rotinas.ts` |
| `MAX_BODY_BYTES` | `16` | `supabase/functions/csp-report/index.ts` |
| `INBOUND_WINDOW_MS` | `60` | `supabase/functions/csp-report/index.ts` |
| `SP_TIMEZONE` | `'America/Sao_Paulo'` | `supabase/functions/daily-maintenance-summary/index.ts` |
| `EXPORT_ROW_LIMIT` | `20000` | `supabase/functions/excel-export/index.ts` |
| `BRIDGE_MAX_LIMIT` | `1000` | `supabase/functions/external-db-bridge/policy.ts` |
| `BRIDGE_DEFAULT_LIMIT` | `100` | `supabase/functions/external-db-bridge/policy.ts` |
| `BRIDGE_MAX_ROWS` | `500` | `supabase/functions/external-db-bridge/policy.ts` |
| `EVENTO_DEGRADACAO` | `"HEALTH_DEGRADED"` | `supabase/functions/health-monitor/persistencia.ts` |
| `MAX_BYTES` | `12` | `supabase/functions/image-optimizer/index.ts` |
| `MAX_BATCH_SIZE` | `10` | `supabase/functions/ml-predictions/index.ts` |
| `TELEMETRIA_MAX_POR_JANELA` | `60` | `supabase/functions/query-telemetry/acesso.ts` |
| `TELEMETRIA_JANELA_SEGUNDOS` | `60` | `supabase/functions/query-telemetry/acesso.ts` |
| `MAX_DESTINATARIOS` | `25` | `supabase/functions/send-email-report/index.ts` |
| `LOTE_DESPACHO` | `50` | `supabase/functions/send-push-notification/index.ts` |
| `JANELA_DESPACHO_MS` | `2` | `supabase/functions/send-push-notification/index.ts` |
| `PRAZO_RECUPERACAO_MS` | `10` | `supabase/functions/send-push-notification/index.ts` |
| `MAX_MESSAGES` | `40` | `supabase/functions/technical-assistant/index.ts` |
| `MAX_MESSAGE_CHARS` | `8000` | `supabase/functions/technical-assistant/index.ts` |
| `MAX_CUSTOM_KNOWLEDGE_CHARS` | `20000` | `supabase/functions/technical-assistant/index.ts` |
| `RATE_LIMIT_MAX` | `30` | `supabase/functions/technical-assistant/index.ts` |
| `RATE_LIMIT_WINDOW_SECONDS` | `3600` | `supabase/functions/technical-assistant/index.ts` |
| `NOTIFICACAO_ANTECEDENCIA_HORAS` | `48` | `supabase/functions/tpm-notifications/agendamento.ts` |
| `TETO_TENTATIVAS_PADRAO` | `3` | `supabase/functions/tpm-notifications/index.ts` |
| `JANELA_DEDUPE_MS` | `24` | `supabase/functions/tpm-notifications/index.ts` |
| `REMETENTE` | `'52 STUDIOS DE GRAVACAO TPM <notifications@resend.dev>'` | `supabase/functions/tpm-notifications/queueProcessor.ts` |
| `MAX_ENTREGAS_POR_RODADA` | `25` | `supabase/functions/webhook-dispatch/index.ts` |
| `TIMEOUT_MS` | `8000` | `supabase/functions/webhook-dispatch/index.ts` |

### H.2 Prazos, expirações e janelas de tempo

| Trecho | Arquivo |
|---|---|
| `timeout: 120_000,` | `playwright.config.ts` |
| `assertiveTimeoutRef.current = setTimeout(() => setAssertiveMessage(''), 1000);` | `src/components/accessibility/AccessibilityProvider.tsx` |
| `politeTimeoutRef.current = setTimeout(() => setPoliteMessage(''), 1000);` | `src/components/accessibility/AccessibilityProvider.tsx` |
| `setTimeout(() => setMessage(""), 1000);` | `src/components/accessibility/hooks.ts` |
| `const JANELA_ERROS_MS = 30 * 60 * 1000;` | `src/components/autonomous/AutonomousEventLog.tsx` |
| `const endTime = addMinutes(startTime, 60);` | `src/components/calendar/QuickJobDrawer.tsx` |
| `const days = eachDayOfInterval({ start: subDays(today, 13), end: today });` | `src/components/dashboard/EfficiencyAlertTrendChart.tsx` |
| `const days = eachDayOfInterval({ start: subDays(today, 29), end: today });` | `src/components/dashboard/OEELoadTrendWidget.tsx` |
| `<Button size="sm" variant="outline" onClick={() => { setGenerating(true); setTimeout(() => setGenerating(false), 1500); }} disabled={generating}>` | `src/components/design-system/hooks/PredictionHooksDemos.tsx` |
| `new Promise((resolve) => setTimeout(resolve, 2000)),` | `src/components/design-system/sections/FeedbackSection.tsx` |
| `const simulateLoading = () => { setIsLoading(true); setTimeout(() => setIsLoading(false), 2000); };` | `src/components/design-system/sections/loading/ButtonLoadingSection.tsx` |
| `setTimeout(() => setter(false), 1800);` | `src/components/design-system/sections/loading/LoadersSection.tsx` |
| `setTimeout(() => setConfetti(prev => prev.filter(p => p.id < id \|\| p.id >= id + 40)), 1600);` | `src/components/design-system/sections/overview/OverviewStatCard.tsx` |
| `const date = startOfDay(subDays(new Date(), 13 - i));` | `src/components/integrations/Bitrix24SyncHistory.tsx` |
| `const limit = period === 'all' ? null : new Date().getTime() - Number(period) * 24 * 60 * 60 * 1000;` | `src/components/ml/MLPredictionAccuracyPanel.tsx` |
| `const limite = agora - JANELA_TENDENCIA_HORAS * 60 * 60 * 1000;` | `src/components/ml/riskTrend.ts` |
| `window.setTimeout(() => setCopiado(false), 2000);` | `src/components/navigation/CopyViewLinkButton.tsx` |
| `const timer = setTimeout(() => setShowTour(true), 1000);` | `src/components/onboarding/OnboardingTour.tsx` |
| `const timer = setTimeout(() => { setContextTip(FLOW_TIPS[pathname] ?? FLOW_TIPS[ROLE_FALLBACK_TIP[role ?? '']] ?? null); setRun(true); }, 2000);` | `src/components/onboarding/SystemOnboarding.tsx` |
| `end = endOfMonth(addMonths(now, 1));` | `src/components/operators/CreateGoalModal.tsx` |
| `end = endOfMonth(addMonths(now, 2));` | `src/components/operators/CreateGoalModal.tsx` |
| `start = startOfMonth(addMonths(now, 1));` | `src/components/operators/CreateGoalModal.tsx` |
| `highlightTimeoutRef.current = window.setTimeout(() => { setNewScanIdsRef.current(prev => { const u = new Set(prev); u.delete(newScan.id); return u; }); }, 3000) …` | `src/components/qrcode/ScanHistory.tsx` |
| `const inicioPeriodo = format(subDays(new Date(), 30), 'yyyy-MM-dd');` | `src/components/reports/ReadyReportsPanel.tsx` |
| `: subMonths(hoje, 1);` | `src/components/reports/ReportSourcePanel.tsx` |
| `<Button variant="ghost" size="sm" className="w-full h-7 text-[11px] uppercase font-bold text-muted-foreground hover:text-primary" onClick={() => { onDateRangeCh …` | `src/components/reports/ReportSourcePanel.tsx` |
| `? subDays(hoje, 1)` | `src/components/reports/ReportSourcePanel.tsx` |
| `? subWeeks(hoje, 1)` | `src/components/reports/ReportSourcePanel.tsx` |
| `onDateRangeChange({ from: subDays(new Date(), 7), to: new Date() });` | `src/components/reports/ReportSourcePanel.tsx` |
| `sequenceTimeout.current = setTimeout(() => { setKeySequence([]); }, 1000);` | `src/components/shortcuts/KeyboardShortcuts.tsx` |
| `setTimeout(() => setCopied(false), 2000);` | `src/components/technical-assistant/ChatMessage.tsx` |
| `setTimeout(() => setShared(false), 2000);` | `src/components/technical-assistant/ChatMessage.tsx` |
| `setTimeout(() => setCopied(false), 2000);` | `src/components/technical-assistant/TechnicalArtifacts.tsx` |
| `setTimeout(() => setCopied(false), 2000);` | `src/components/ui/code-block.tsx` |
| `onClick={() => setDate({ from: subDays(new Date(), 30), to: new Date() })}` | `src/components/ui/date-range-picker.tsx` |
| `onClick={() => setDate({ from: subDays(new Date(), 7), to: new Date() })}` | `src/components/ui/date-range-picker.tsx` |
| `const timer = setTimeout(() => setShowFeedback(false), 3000);` | `src/components/voice/VoiceCommands.tsx` |
| `SESSION_EXPIRE: 30 * 60 * 1000, // 30 min` | `src/constants/index.ts` |
| `SESSION_WARNING: 25 * 60 * 1000, // 25 min` | `src/constants/index.ts` |
| `staleTime: 5 * 60 * 1000,` | `src/contexts/FeatureFlagsContext.tsx` |
| `}, 5 * 60 * 1000);` | `src/contexts/OfflineSyncContext.tsx` |
| `const isRecent = new Date(device.last_seen_at).getTime() > Date.now() - 5 * 60 * 1000; // 5 min` | `src/features/admin/components/security/ActiveDevicesPanel.tsx` |
| `: new Date(Date.now() + parseInt(expiresHours, 10) * 60 * 60 * 1000).toISOString();` | `src/features/admin/components/security/BlockedIPsPanel.tsx` |
| `const isRecent = new Date(alert.created_at).getTime() > Date.now() - 24 * 60 * 60 * 1000;` | `src/features/admin/components/security/SecurityAlertsPanel.tsx` |
| `case "1h": return 5 * 60 * 1000; // 5 min` | `src/features/admin/components/telemetry/TelemetryCharts.tsx` |
| `case "24h": return 60 * 60 * 1000; // 1 hora` | `src/features/admin/components/telemetry/TelemetryCharts.tsx` |
| `case "6h": return 30 * 60 * 1000; // 30 min` | `src/features/admin/components/telemetry/TelemetryCharts.tsx` |
| `default: return 6 * 60 * 60 * 1000; // 6 horas (7d/custom)` | `src/features/admin/components/telemetry/TelemetryCharts.tsx` |
| `const dateRange = { start: subDays(new Date(), 30), end: new Date(), label: 'Últimos 30 dias' };` | `src/features/admin/hooks/useBIExport.ts` |
| `staleTime: 10 * 60 * 1000, // 10 minutes` | `src/features/admin/hooks/useBusinessConfig.ts` |
| `const cutoff = Date.now() - 24 * 60 * 60 * 1000;` | `src/features/admin/hooks/useCronHealthHistory.ts` |
| `const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();` | `src/features/admin/hooks/useCronHealthHistory.ts` |
| `const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000)` | `src/features/admin/hooks/useCronP95Daily.ts` |
| `staleTime: 5 * 60 * 1000,` | `src/features/admin/hooks/useDashboardSettings.ts` |
| `staleTime: 5 * 60 * 1000, // 5 minutes` | `src/features/admin/hooks/useFeatureFlags.ts` |
| `staleTime: 5 * 60 * 1000,` | `src/features/analytics/hooks/useBackupFreshness.ts` |
| `const days = Math.max(1, Math.ceil((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)));` | `src/features/analytics/hooks/useEnergy.ts` |
| `const prevEnd = endOfMonth(subMonths(start, 1));` | `src/features/analytics/hooks/useEnergy.ts` |
| `const prevStart = startOfMonth(subMonths(start, 1));` | `src/features/analytics/hooks/useEnergy.ts` |
| `{ label: 'Hoje', start: subDays(now, 0), end: now },` | `src/features/analytics/hooks/useExecutiveDashboard.ts` |
| `{ label: 'Mês Passado', start: startOfMonth(subMonths(now, 1)), end: endOfMonth(subMonths(now, 1)) },` | `src/features/analytics/hooks/useExecutiveDashboard.ts` |
| `const diffDays = (now.getTime() - jobDate.getTime()) / (1000 * 60 * 60 * 24);` | `src/features/analytics/hooks/useKPIs.ts` |
| `reconnectTimerRef.current = setTimeout(() => { setStatus('connecting'); }, 5000);` | `src/features/analytics/hooks/useRealtimeConnection.ts` |
| `const diffHours = (new Date(expiresAt * 1000).getTime() - new Date().getTime()) / (1000 * 60 * 60);` | `src/features/auth/components/AuthProvider.tsx` |
| `if (dateFilter === '24h') cutoff = subDays(now, 1);` | `src/features/inventory/components/inventory-page/InventoryHistoryTable.tsx` |
| `if (dateFilter === '30d') cutoff = subDays(now, 30);` | `src/features/inventory/components/inventory-page/InventoryHistoryTable.tsx` |
| `if (dateFilter === '7d') cutoff = subDays(now, 7);` | `src/features/inventory/components/inventory-page/InventoryHistoryTable.tsx` |
| `const last24h = subDays(now, 1);` | `src/features/inventory/hooks/useInventory.ts` |
| `const inicio = new Date(agora.getTime() - dias * 24 * 60 * 60 * 1000).getTime();` | `src/features/inventory/utils/curvaAbc.ts` |
| `const interval = setInterval(() => { void checkEscalation(); }, 5 * 60 * 1000);` | `src/features/jobs/hooks/usePriorityEscalation.ts` |
| `const hoursInProduction = elapsedMs / (1000 * 60 * 60);` | `src/features/jobs/hooks/useStuckJobsDetection.ts` |
| `const stuckThreshold = subHours(now, 4);` | `src/features/jobs/lib/pending-queue.ts` |
| `const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();` | `src/features/jobs/services/jobsService.ts` |
| `onClick={() => setCurrentMonth(addMonths(currentMonth, 1))}` | `src/features/maintenance/components/TPMCalendar.tsx` |
| `onClick={() => setCurrentMonth(subMonths(currentMonth, 1))}` | `src/features/maintenance/components/TPMCalendar.tsx` |
| `setTimeout(() => queryClient.invalidateQueries({ queryKey: ['tpm-notification-queue'] }), 6000);` | `src/features/maintenance/components/TPMNotificationQueue.tsx` |
| `staleTime: 5 * 60 * 1000,` | `src/features/maintenance/hooks/useAutonomousMaintenance.ts` |
| `setTimeout(() => setCopied(false), 2000);` | `src/features/notifications/components/ToastWithUndo.tsx` |
| `const initialTimeout = setTimeout(() => { showDailySummaryNotification(); }, 3000);` | `src/features/notifications/hooks/useDailySummaryNotifications.ts` |
| `}, 30 * 60 * 1000);` | `src/features/notifications/hooks/useDailySummaryNotifications.ts` |
| `const daysRemaining = Math.max(0, Math.ceil((endDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)));` | `src/features/notifications/hooks/useGoalAlerts.ts` |
| `const timeout = setTimeout(() => { hasInitialized.current = true; showNotifications(); }, 3000);` | `src/features/notifications/hooks/useGoalAlerts.ts` |
| `}, 5 * 60 * 1000);` | `src/features/notifications/hooks/useMLPredictionNotifications.ts` |
| `}, 5 * 60 * 1000);` | `src/features/notifications/hooks/useTPMNotifications.ts` |
| `const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();` | `src/features/packaging/hooks/usePackagingQuality.ts` |
| `const elapsed = (now - new Date(refIso).getTime()) / (1000 * 60 * 60);` | `src/features/packaging/hooks/usePackagingSettings.ts` |
| `const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();` | `src/features/packaging/hooks/usePackagingSlaHeatmap.ts` |
| `const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();` | `src/features/packaging/hooks/usePackagingThroughput.ts` |
| `staleTime: 5 * 60 * 1000,` | `src/features/production/hooks/useOEE.ts` |
| `const throttleMs = 4 * 60 * 60 * 1000;` | `src/features/production/hooks/useOEEAlerts.ts` |
| `highlightTimer = window.setTimeout(() => { el.classList.remove('deeplink-focus-highlight'); if (highlighted === el) highlighted = null; }, 2400);` | `src/hooks/use-deeplink-focus.ts` |
| `action: () => cbs().onDateChange(addDays(current(), 1)),` | `src/hooks/useCalendarHotkeys.ts` |
| `action: () => cbs().onDateChange(addWeeks(current(), 1)),` | `src/hooks/useCalendarHotkeys.ts` |
| `action: () => cbs().onDateChange(subDays(current(), 1)),` | `src/hooks/useCalendarHotkeys.ts` |
| `action: () => cbs().onDateChange(subWeeks(current(), 1)),` | `src/hooks/useCalendarHotkeys.ts` |
| `timeoutMs = 3 * 60 * 1000,` | `src/hooks/useIdleTimeout.ts` |
| `const timeoutId = setTimeout(() => controller.abort(), 5000);` | `src/hooks/useNetworkStatus.tsx` |
| `const timer = setTimeout(() => setShowReconnected(false), 3000);` | `src/hooks/useNetworkStatus.tsx` |
| `setTimeout(() => setIsRetrying(false), 2000);` | `src/hooks/useNetworkStatus.tsx` |
| `const interval = setInterval(checkDelays, 2 * 60 * 1000); // every 2 min` | `src/hooks/useSmartDelayAlerts.ts` |
| `? (new Date(job.actual_end_time).getTime() - new Date(job.actual_start_time).getTime()) / (1000 * 60 * 60)` | `src/hooks/abc/useABCMutations.ts` |
| `export const ALERT_THROTTLE_MS = 5 * 60 * 1000;` | `src/lib/logger.ts` |
| `}, { timeout: 2000 });` | `src/lib/prefetch.ts` |
| `STATIC: 15 * 60 * 1000, // 15 minutes for static data (techniques, machines)` | `src/lib/queryConfig.ts` |
| `USER: 5 * 60 * 1000, // 5 minutes for user data` | `src/lib/queryConfig.ts` |
| `gcTime: 10 * 60 * 1000, // 10 minutes garbage collection` | `src/lib/queryConfig.ts` |
| `export const QUARANTINE_TTL_MS = 24 * 60 * 60 * 1000;` | `src/lib/offline/offlineQueue.ts` |
| `const threshold = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();` | `src/pages/AdminTelemetriaPage.tsx` |
| `const [customRange, setCustomRange] = useState<DateRange>({ from: subDays(new Date(), 30), to: new Date() });` | `src/pages/BIDashboard.tsx` |
| `const [customRange2, setCustomRange2] = useState<DateRange>({ from: subDays(new Date(), 60), to: subDays(new Date(), 31) });` | `src/pages/BIDashboard.tsx` |
| `const endDate = subDays(dateRange.from, 1);` | `src/pages/BIDashboard.tsx` |
| `try { return isWithinInterval(parseISO(j.created_at), { start: startOfDay(halfPeriod), end: endOfDay(subDays(dateRange.from, 1)) }); }` | `src/pages/BIDashboard.tsx` |
| `onNext={() => setSelectedDate(addDays(selectedDate, 1))}` | `src/pages/DailyCalendar.tsx` |
| `onPrev={() => setSelectedDate(subDays(selectedDate, 1))}` | `src/pages/DailyCalendar.tsx` |
| `<Button variant="outline" onClick={() => setDateRange({ start: startOfMonth(subMonths(dateRange.start, 1)), end: endOfMonth(subMonths(dateRange.start, 1)) })}>M …` | `src/pages/EnergyDashboard.tsx` |
| `gcTime: 10 * 60 * 1000,` | `src/pages/ExecutiveDashboard.tsx` |
| `staleTime: 5 * 60 * 1000,` | `src/pages/ExecutiveDashboard.tsx` |
| `const { isIdle, retomar } = useIdleTimeout({ timeoutMs: 3 * 60 * 1000, onIdle: () => setSaidaAberta(false) });` | `src/pages/KioskPage.tsx` |
| `d = addDays(d, 1);` | `src/pages/MonthlyCalendar.tsx` |
| `onNext={() => setSelectedDate(addMonths(selectedDate, 1))}` | `src/pages/MonthlyCalendar.tsx` |
| `onPrev={() => setSelectedDate(subMonths(selectedDate, 1))}` | `src/pages/MonthlyCalendar.tsx` |
| `const stuckThreshold = subHours(now, 4);` | `src/pages/PendingQueue.tsx` |
| `from: subDays(new Date(), 30),` | `src/pages/ReportBuilderPage.tsx` |
| `setTimeout(() => navigate('/auth'), 2000);` | `src/pages/ResetPasswordPage.tsx` |
| `startDate: format(new Date(Date.now() - 7 * 24 * 60 * 60 * 1000), 'yyyy-MM-dd')` | `src/pages/ShiftHandoverPage.tsx` |
| `gcTime: 10 * 60 * 1000,` | `src/pages/TechnicalKnowledgeBase.tsx` |
| `staleTime: 5 * 60 * 1000,` | `src/pages/TechnicalKnowledgeBase.tsx` |
| `onNext={() => setSelectedDate(addWeeks(selectedDate, 1))}` | `src/pages/WeeklyCalendar.tsx` |
| `onPrev={() => setSelectedDate(subWeeks(selectedDate, 1))}` | `src/pages/WeeklyCalendar.tsx` |
| `('a1111111-1111-1111-1111-000000000001'::uuid, 'PED-2026-0741', 'Adidas Brasil', 'Camiseta Dry Fit', 500, 'serigrafia', v_ser1, v_today - 25, '09:00', '13:30', …` | `supabase/seed.sql` |
| `('a1111111-1111-1111-1111-000000000001'::uuid, 'production','finished', NULL, now() - interval '25 days' + interval '4 hours 30 minutes'),` | `supabase/seed.sql` |
| `('a1111111-1111-1111-1111-000000000001'::uuid, 'queue', 'scheduled', NULL, now() - interval '26 days'),` | `supabase/seed.sql` |
| `('a1111111-1111-1111-1111-000000000001'::uuid, 'scheduled','production',NULL, now() - interval '25 days'),` | `supabase/seed.sql` |
| `('a1111111-1111-1111-1111-000000000002'::uuid, 'PED-2026-0742', 'Nike Brasil', 'Short Esportivo', 300, 'sublimacao', v_sub1, v_today - 22, '08:00', '12:00', 240 …` | `supabase/seed.sql` |
| `('a1111111-1111-1111-1111-000000000002'::uuid, 'production','finished', NULL, now() - interval '22 days' + interval '4 hours'),` | `supabase/seed.sql` |
| `('a1111111-1111-1111-1111-000000000002'::uuid, 'queue', 'scheduled', NULL, now() - interval '23 days'),` | `supabase/seed.sql` |
| `('a1111111-1111-1111-1111-000000000002'::uuid, 'scheduled','production',NULL, now() - interval '22 days'),` | `supabase/seed.sql` |
| `('a1111111-1111-1111-1111-000000000003'::uuid, 'PED-2026-0743', 'Coca-Cola FEMSA', 'Garrafa Térmica 600ml', 1000, 'laser', v_lsr1, v_today - 18, '07:30', '15:30 …` | `supabase/seed.sql` |
| `('a1111111-1111-1111-1111-000000000004'::uuid, 'PED-2026-0744', 'Renner', 'Bolsa de Praia Algodão', 200, 'flexo', v_flx1, v_today - 14, '09:00', '11:30', 150, ' …` | `supabase/seed.sql` |
| `('a1111111-1111-1111-1111-000000000005'::uuid, 'PED-2026-0745', 'Hering', 'Camiseta Básica', 800, 'serigrafia', v_ser2, v_today - 7, '08:00', '17:00', 540, 'fin …` | `supabase/seed.sql` |
| `('a1111111-1111-1111-1111-000000000006'::uuid, 'PED-2026-0751', 'Natura', 'Frasco 50ml Cosmético', 400, 'tampografia', v_tam1, v_today, '07:00', '11:30', 270, ' …` | `supabase/seed.sql` |
| `('a1111111-1111-1111-1111-000000000006'::uuid, 'queue', 'production',NULL, now() - interval '5 hours')` | `supabase/seed.sql` |
| `('a1111111-1111-1111-1111-000000000007'::uuid, 'PED-2026-0752', 'Vivo', 'Caneca Cerâmica 350ml', 600, 'sublimacao', v_sub1, v_today, '09:00', '14:00', 300, 'pro …` | `supabase/seed.sql` |
| `('a1111111-1111-1111-1111-000000000008'::uuid, 'PED-2026-0753', 'Magazine Luiza', 'Sacola Ecológica', 350, 'uv', v_uv1, v_today, '10:00', '13:00', 180, 'product …` | `supabase/seed.sql` |
| `('b0000001-0000-0000-0000-000000000001'::uuid, NULL, 'IN', 10.0, 'Compra mensal', NULL, now() - interval '20 days'),` | `supabase/seed.sql` |
| `('b0000001-0000-0000-0000-000000000002'::uuid, NULL, 'IN', 15.0, 'Reposição estoque', NULL, now() - interval '18 days'),` | `supabase/seed.sql` |
| `('b0000001-0000-0000-0000-000000000003'::uuid, NULL, 'OUT', 2.5, 'Pedido PED-2026-0742', 'a1111111-1111-1111-1111-000000000002'::uuid, now() - interval '22 days …` | `supabase/seed.sql` |
| `('b0000001-0000-0000-0000-000000000004'::uuid, NULL, 'OUT', 0.5, 'Pedido PED-2026-0751', 'a1111111-1111-1111-1111-000000000006'::uuid, now() - interval '5 hours …` | `supabase/seed.sql` |
| `('b0000001-0000-0000-0000-000000000005'::uuid, NULL, 'OUT', 20.0, 'Pedido PED-2026-0741', 'a1111111-1111-1111-1111-000000000001'::uuid, now() - interval '25 day …` | `supabase/seed.sql` |
| `const corte = new Date(agora.getTime() - janelaDias * 24 * 60 * 60 * 1000);` | `supabase/functions/_shared/capacidadeProducao.ts` |
| `const fourHoursAgo = new Date(Date.now() - 4 * 60 * 60 * 1000).toISOString()` | `supabase/functions/auto-promote-jobs/index.ts` |
| `const since = new Date(now.getTime() - STUCK_DEDUPE_HOURS * 60 * 60 * 1000).toISOString()` | `supabase/functions/auto-promote-jobs/index.ts` |
| `.lt('created_at', new Date(Date.now() - 15 * 60 * 1000).toISOString());` | `supabase/functions/bitrix24-sync/index.ts` |
| `const TOKEN_REFRESH_BUFFER_MS = 5 * 60 * 1000;` | `supabase/functions/bitrix24-sync/index.ts` |
| `if (isNaN(tsNum) \|\| Date.now() - tsNum > 15 * 60 * 1000) return false;` | `supabase/functions/bitrix24-sync/index.ts` |
| `const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);` | `supabase/functions/cleanup-security-logs/index.ts` |
| `const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);` | `supabase/functions/cleanup-security-logs/index.ts` |
| `const dedupeSince = new Date(Date.now() - DEDUPE_HOURS * 60 * 60 * 1000).toISOString();` | `supabase/functions/cron-alert-email/index.ts` |
| `const since = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString();` | `supabase/functions/cron-alert-email/index.ts` |
| `const staleSince = new Date(Date.now() - STALE_DEDUPE_HOURS * 60 * 60 * 1000).toISOString();` | `supabase/functions/cron-alert-email/index.ts` |
| `const sixMonthsAgo = new Date(Date.now() - 180 * 24 * 60 * 60 * 1000).toISOString();` | `supabase/functions/cron-cleanup/index.ts` |
| `const corte = new Date(Date.now() - janelaDias * 24 * 60 * 60 * 1000).toISOString();` | `supabase/functions/erp-api/index.ts` |
| `? Math.max(...overdueSchedules.map((s: any) => Math.floor((Date.now() - new Date(s.next_due_at).getTime()) / (1000 * 60 * 60 * 24))))` | `supabase/functions/ml-predictions/index.ts` |
| `const target = new Date(Date.now() + prediction.predicted_days_to_failure * 24 * 60 * 60 * 1000);` | `supabase/functions/ml-predictions/index.ts` |
| `const JANELA_DESPACHO_MS = 2 * 24 * 60 * 60 * 1000;` | `supabase/functions/send-push-notification/index.ts` |
| `const PRAZO_RECUPERACAO_MS = 10 * 60 * 1000;` | `supabase/functions/send-push-notification/index.ts` |
| `exp: now + 12 * 60 * 60, // 12 hours` | `supabase/functions/send-push-notification/index.ts` |
| `export const JANELA_DEDUPE_MS = 24 * 60 * 60 * 1000` | `supabase/functions/tpm-notifications/index.ts` |
| `expires_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT (now() + interval '7 days')` | `supabase/migrations/20251214173607_56d7abd2-222a-4c11-9fe0-b42c21db4c23.sql` |
| `expires_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT (now() + interval '24 hours'),` | `supabase/migrations/20251231115823_134f6d49-9ed4-4404-947d-31003dae8914.sql` |
| `window_end TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT (now() + interval '1 minute'),` | `supabase/migrations/20251231115823_134f6d49-9ed4-4404-947d-31003dae8914.sql` |
| `expires_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT (now() + interval '5 minutes'),` | `supabase/migrations/20251231124514_6ce7bbb6-1f8a-4853-ba6a-e980b3841640.sql` |
| `(started_at < now() - interval '2 hours' AND completed_at IS NULL)` | `supabase/migrations/20260802113515_15352d5c-bbea-4170-9300-d918db96318b.sql` |
| `(updated_at < now() - interval '30 minutes')` | `supabase/migrations/20260802113515_15352d5c-bbea-4170-9300-d918db96318b.sql` |
| `AND updated_at < now() - interval '30 minutes';` | `supabase/migrations/20261108000001_business_rules_ddl.sql` |
| `$cron$SELECT public.archive_finished_jobs(now() - interval '180 days')$cron$` | `supabase/migrations/20261128130000_f038_arquivar_os_concluida.sql` |
| `v_janela interval := interval '24 hours';` | `supabase/migrations/20261203280000_f024_pedido_senha_por_rpc.sql` |
| `AND created_at >= now() - interval '10 minutes'` | `supabase/migrations/20261203290000_f025_rastreio_sem_varredura.sql` |
| `OR (ms.next_due_at >= date_trunc('day', p_now) AND ms.next_due_at < date_trunc('day', p_now) + interval '1 day')` | `supabase/migrations/20261204090000_f132_alimenta_fila_tpm.sql` |
| `$cmd$DELETE FROM public.backup_logs WHERE created_at < now() - interval '30 days'; DELETE FROM storage.objects WHERE bucket_id = 'backups' AND created_at < now( …` | `supabase/migrations/20261207160000_g17_backup_de_verdade.sql` |
| `WHEN now() - v_last > interval '2 days' THEN 'atrasado'` | `supabase/migrations/20261207160000_g17_backup_de_verdade.sql` |
| `WHERE created_at < now() - interval '30 days';` | `supabase/migrations/20261207160000_g17_backup_de_verdade.sql` |
| `delete from public.audit_log where created_at < now() - interval '12 months';` | `supabase/migrations/20261207210000_a477_retencao_de_quatro_tabelas.sql` |
| `delete from public.edge_health_history where captured_at < now() - interval '30 days';` | `supabase/migrations/20261207210000_a477_retencao_de_quatro_tabelas.sql` |
| `delete from public.error_logs where created_at < now() - interval '30 days';` | `supabase/migrations/20261207210000_a477_retencao_de_quatro_tabelas.sql` |
| `delete from public.geo_blocking_logs where created_at < now() - interval '60 days';` | `supabase/migrations/20261207210000_a477_retencao_de_quatro_tabelas.sql` |
| `delete from public.login_audit where created_at < now() - interval '90 days';` | `supabase/migrations/20261207210000_a477_retencao_de_quatro_tabelas.sql` |
| `delete from public.machine_health_metrics where calculated_at < now() - interval '12 months';` | `supabase/migrations/20261207210000_a477_retencao_de_quatro_tabelas.sql` |
| `delete from public.query_telemetry where created_at < now() - interval '14 days';` | `supabase/migrations/20261207210000_a477_retencao_de_quatro_tabelas.sql` |
| `delete from public.rate_limit_logs where created_at < now() - interval '7 days';` | `supabase/migrations/20261207210000_a477_retencao_de_quatro_tabelas.sql` |
| `delete from public.security_events where created_at < now() - interval '180 days';` | `supabase/migrations/20261207210000_a477_retencao_de_quatro_tabelas.sql` |
| `delete from public.telemetry_traces where created_at < now() - interval '14 days';` | `supabase/migrations/20261207210000_a477_retencao_de_quatro_tabelas.sql` |
| `delete from public.webhook_logs where created_at < now() - interval '30 days';` | `supabase/migrations/20261207210000_a477_retencao_de_quatro_tabelas.sql` |
| `where created_at < now() - interval '60 days'` | `supabase/migrations/20261207210000_a477_retencao_de_quatro_tabelas.sql` |
| `where created_at < now() - interval '90 days'` | `supabase/migrations/20261207210000_a477_retencao_de_quatro_tabelas.sql` |
| `AND created_at > now() - interval '2 days'` | `supabase/migrations/20261209164000_g18_despacha_push_pendente.sql` |
| `OR (status = 'sending' AND sent_at < now() - interval '10 minutes')` | `supabase/migrations/20261209164000_g18_despacha_push_pendente.sql` |
| `WHERE end_time < now() - interval '30 days'` | `supabase/migrations/20261214152000_a2003_poda_job_run_details.sql` |

### H.3 Limites de paginação

| Limite | Arquivo |
|---|---|
| 100 | `src/components/chat/QuickChat.tsx` |
| 20 | `src/components/dashboard/ActivityFeedWidget.tsx` |
| 20 | `src/components/integrations/WebhooksPanel.tsx` |
| 2 | `src/components/qrcode/QRScanner.tsx` |
| 100 | `src/components/settings/LoginAuditLog.tsx` |
| 50 | `src/components/settings/PasswordResetRequests.tsx` |
| 1 | `src/components/settings/useSystemStatus.ts` |
| 1 | `src/components/shift/OccurrencesPanel.tsx` |
| 50 | `src/features/admin/components/audit/TechnicalSheetAuditSection.tsx` |
| 200 | `src/features/admin/components/security/RlsTestResultsPanel.tsx` |
| 20 | `src/features/admin/components/security/SecurityAlertsPanel.tsx` |
| 2000 | `src/features/admin/hooks/useCronHealthHistory.ts` |
| 5000 | `src/features/admin/hooks/useCronP95Daily.ts` |
| 10 | `src/features/admin/hooks/useDetailedAuditTrail.ts` |
| 20 | `src/features/admin/hooks/useDetailedAuditTrail.ts` |
| 1 | `src/features/admin/hooks/useGeoBlocking.ts` |
| 1000 | `src/features/admin/hooks/useMonitoringData.ts` |
| 200 | `src/features/admin/hooks/useMonitoringData.ts` |
| 500 | `src/features/admin/hooks/useWebhookLogs.ts` |
| 50 | `src/features/admin/services/integrationsService.ts` |
| 1 | `src/features/analytics/hooks/useBackupFreshness.ts` |
| 10 | `src/features/analytics/hooks/useEnergy.ts` |
| 50 | `src/features/analytics/hooks/useEnergy.ts` |
| 20 | `src/features/analytics/hooks/useKPIAlerts.ts` |
| 200 | `src/features/analytics/hooks/useMLPredictions.ts` |
| 1 | `src/features/analytics/hooks/useSPC.ts` |
| 100 | `src/features/analytics/hooks/useSPC.ts` |
| 25 | `src/features/analytics/hooks/useSPC.ts` |
| 1 | `src/features/auth/components/AuthProvider.tsx` |
| 500 | `src/features/inventory/hooks/useLogistics.ts` |
| 1 | `src/features/jobs/hooks/useJobInventoryCheck.ts` |
| 1 | `src/features/jobs/hooks/usePreProductionChecklist.ts` |
| 100 | `src/features/maintenance/components/ExecutionAuditTrail.tsx` |
| 1 | `src/features/maintenance/components/MonitoramentoAtivoCard.tsx` |
| 1 | `src/features/maintenance/components/PredictiveHealthCard.tsx` |
| 50 | `src/features/maintenance/components/TPMNotificationQueue.tsx` |
| 1 | `src/features/maintenance/hooks/useSaudeManutencao.ts` |
| 10000 | `src/features/maintenance/hooks/useTPMAlertMutations.ts` |
| 200 | `src/features/maintenance/hooks/useTPMData.ts` |
| 500 | `src/features/maintenance/hooks/useTelemetriaMaquinas.ts` |
| 1 | `src/features/notifications/hooks/usePushNotifications.ts` |
| 200 | `src/features/packaging/hooks/usePackagingAuditTimeline.ts` |
| 1 | `src/features/packaging/hooks/usePackagingSettings.ts` |
| 2000 | `src/features/production/hooks/useMachineStatusHub.ts` |
| 1 | `src/features/production/services/machinesService.ts` |
| 50 | `src/hooks/useGamification.ts` |
| 100 | `src/hooks/useOfflineSync.ts` |
| 200 | `src/hooks/abc/useABCData.ts` |
| 200 | `src/pages/AdminTelemetriaPage.tsx` |
| 500 | `src/pages/AdminTelemetriaPage.tsx` |
| 100 | `src/pages/NotificationsPage.tsx` |
| 30 | `src/pages/NotificationsPage.tsx` |
| 10 | `src/pages/ReportBuilderPage.tsx` |
| 500 | `supabase/functions/auto-promote-jobs/index.ts` |
| 1 | `supabase/functions/bitrix24-sync/index.ts` |
| 1 | `supabase/functions/calculate-rankings/index.ts` |
| 1 | `supabase/functions/check-login-lockout/index.ts` |
| 1000 | `supabase/functions/cron-alert-email/index.ts` |
| 500 | `supabase/functions/cron-alert-email/index.ts` |
| 1000 | `supabase/functions/erp-api/index.ts` |
| 5000 | `supabase/functions/erp-api/index.ts` |
| 200 | `supabase/functions/ml-predictions/index.ts` |
| 500 | `supabase/functions/ml-predictions/index.ts` |
| 1 | `supabase/functions/query-telemetry/index.ts` |
| 10 | `supabase/functions/send-email-report/index.ts` |
| 1 | `supabase/functions/send-tpm-email/index.ts` |
| 1 | `supabase/functions/tpm-notifications/index.ts` |
| 10 | `supabase/functions/tpm-notifications/index.ts` |

## I. Regras implícitas em mensagens de erro/validação

| Mensagem | Arquivo |
|---|---|
| ,     renotify: true,     requireInteraction: true,     data: data.data,     actions: [       {         action:  | `public/sw.js` |
| falha fixture | `scripts/automation.unit.mjs` |
| ❌ ${label} está sem  | `scripts/bundle-diff.mjs` |
| ❌ ${label} não é um object JSON válido (esperado bundle-report.json). | `scripts/bundle-diff.mjs` |
| ❌ ${label} tem entrada inválida em files[${i}] (faltam  | `scripts/bundle-diff.mjs` |
| ❌ ${label} tem gzipKb inválido em files[${i}] ( | `scripts/bundle-diff.mjs` |
| ❌ ${label} tem totals.${k} inválido (arquivo corrompido ou relatório antigo). | `scripts/bundle-diff.mjs` |
| ❌ Relatório ${label} não encontrado: ${path} | `scripts/bundle-diff.mjs` |
| ❌ Relatório ${label} não é JSON válido (${path}): ${err.message} | `scripts/bundle-diff.mjs` |
| bundle-budget.json precisa ser um objeto JSON. | `scripts/bundle-report.mjs` |
| bundle-budget.json:  | `scripts/bundle-report.mjs` |
| bundle-budget.json: ${key}[ | `scripts/bundle-report.mjs` |
| não foi possível carregar o pacote  | `scripts/check-any-baseline.mjs` |
| eslint não devolveu JSON: ${(res.stderr ??  | `scripts/check-unused-baseline.mjs` |
| GRAPHIFY_PYTHON (${explicitly}) não tem graphify ${config.version} instalado  | `scripts/graphify.mjs` |
| GRAPHIFY_PYTHON não pôde ser executado (${explicitly}): ${probe.error.message} | `scripts/graphify.mjs` |
| UPDATE de status falhou (${error.code} ${error.message}).  | `scripts/job-triggers.mjs` |
| esperava a recusa do gatilho (FG001) ao excluir OS com produção, recebi  | `scripts/job-triggers.mjs` |
| não consegui criar a OS de teste ${orderNumber}: ${error.code} ${error.message} | `scripts/job-triggers.mjs` |
| não consegui ler job_status_history: ${erroHistorico.message} | `scripts/job-triggers.mjs` |
| o banco deixou excluir a OS ${ORDEM_PRODUCAO}, que tem produção registrada —  | `scripts/job-triggers.mjs` |
| o banco recusou excluir uma OS em fila sem produção (${error.code} ${error.message}) —  | `scripts/job-triggers.mjs` |
| o status mudou para  | `scripts/job-triggers.mjs` |
| ${msg}: esperado ${JSON.stringify(b)} obtido ${JSON.stringify(a)} | `scripts/ai-context/cenarios.mjs` |
| /><Tabs role={ | `scripts/ai-context/gerar.unit.mjs` |
| --commit exige --apply | `scripts/autofix/run.mjs` |
| --only aceita unused ou eslint | `scripts/autofix/run.mjs` |
| ESLint encontrou erros em ${invalid.length} arquivo(s) | `scripts/autofix/run.mjs` |
| ESLint indisponível (exit ${r.status}): ${r.stderr} | `scripts/autofix/run.mjs` |
| ESLint não retornou JSON válido | `scripts/autofix/run.mjs` |
| ESLint retornou relatório vazio, inválido ou erro fatal | `scripts/autofix/run.mjs` |
| HEAD mudou durante a execução | `scripts/autofix/run.mjs` |
| Vitest falhou ao carregar uma suíte | `scripts/autofix/run.mjs` |
| Vitest falhou sem teste identificado | `scripts/autofix/run.mjs` |
| Vitest indisponível (exit ${r.status}) | `scripts/autofix/run.mjs` |
| Vitest não gerou relatório válido | `scripts/autofix/run.mjs` |
| Vitest não mediu testes | `scripts/autofix/run.mjs` |
| alvo não autorizado: ${change.file} | `scripts/autofix/run.mjs` |
| autofix recusa symlink: ${relative(ROOT, cursor)} | `scripts/autofix/run.mjs` |
| baseline any ausente; não será criada implicitamente | `scripts/autofix/run.mjs` |
| branch de correção já existe; reutilização recusada | `scripts/autofix/run.mjs` |
| ferramenta ${p} falhou: ${r.error?.message \|\| r.signal} | `scripts/autofix/run.mjs` |
| gate any falhou: ${r.stdout}${r.stderr} | `scripts/autofix/run.mjs` |
| git ${a[0]} falhou: ${r.stderr \|\| r.error?.message \|\| r.status} | `scripts/autofix/run.mjs` |
| testes regrediram; alterações serão revertidas | `scripts/autofix/run.mjs` |
| tsconfig.app.json ausente | `scripts/autofix/run.mjs` |
| typecheck falhou em ${cfg}:\n${r.stdout}${r.stderr} | `scripts/autofix/run.mjs` |
| índice Git contém alterações; execução não pode incorporar staging de terceiros | `scripts/autofix/run.mjs` |
| autofix recusa symlink: ${relative(root, cursor)} | `scripts/autofix/unused.mjs` |
| ${metodo} ${caminho} -> ${r.status} | `scripts/ci/actions-kpi.mjs` |
| GitHub API ${resp.status} | `scripts/ci/aguardar-backend.mjs` |
| PR sem headRefName | `scripts/ci/branch-podaveis.mjs` |
| a lista de PRs abertas não é um array | `scripts/ci/branch-podaveis.mjs` |
| a lista de PRs abertas veio cheia (${dados.length} >= limite ${limite}); pode haver PR que não veio | `scripts/ci/branch-podaveis.mjs` |
| argumento inválido: ${chave} | `scripts/ci/branch-podaveis.mjs` |
| falta --${obrigatorio} | `scripts/ci/branch-podaveis.mjs` |
| GitHub API ${method} ${path} → ${res.status}: ${text} | `scripts/ci/github-settings-guard.mjs` |
| Aresta sem endpoint no grafo exportado. | `scripts/graphify/corpus.py` |
| Artefato inconsistente: graph.json. Execute graph:build. | `scripts/graphify/corpus.py` |
| Direção das relações perdida. | `scripts/graphify/corpus.py` |
| Grafo desatualizado. Execute npm run graph:build para este perfil. | `scripts/graphify/corpus.py` |
| Grafo vazio; saída anterior preservada. | `scripts/graphify/corpus.py` |
| IDs de nós duplicados. | `scripts/graphify/corpus.py` |
| manifest.json fora do formato esperado. Execute npm run graph:build. | `scripts/graphify/corpus.py` |
| Arquivos mudaram durante a extração. Execute novamente. | `scripts/graphify/pipeline.py` |
| Exportação recusada. | `scripts/graphify/pipeline.py` |
| Extração vazia; saída anterior preservada. | `scripts/graphify/pipeline.py` |
| Nenhum arquivo elegível; saída anterior preservada. | `scripts/graphify/pipeline.py` |
| Exceção de ratchet exige metric, reason, responsible e expires_on. | `scripts/graphify/quality.py` |
| Modo de ratchet deve ser report ou enforce. | `scripts/graphify/quality.py` |
| Budget deve estar entre 100 e 10000 tokens estimados. | `scripts/graphify/run.py` |
| Parser SQL ausente. Execute npm run graph:install. | `scripts/graphify/run.py` |
| Ratchet encontrou regressão sem exceção válida. | `scripts/graphify/run.py` |
| diff exige --baseline CAMINHO_PARA_graph.json. | `scripts/graphify/run.py` |
| ratchet só existe para o perfil all (a baseline é do snapshot completo). | `scripts/graphify/run.py` |
| --entrada exige o caminho do arquivo com a resposta do banco.sql | `scripts/inventario/gerar-banco.mjs` |
| Management API ${caminho} respondeu HTTP ${res.status} | `scripts/inventario/gerar-banco.mjs` |
| SUPABASE_PROJECT_REF=${ref} nao e o banco oficial (${PROJETO_OFICIAL}). | `scripts/inventario/gerar-banco.mjs` |
| a resposta nao parece ser do banco oficial: ${comuns} tabelas em comum com types.ts  | `scripts/inventario/gerar-banco.mjs` |
| a resposta nao parece ser do banco oficial: ledger com ${registros} registros e maior versao ${max};  | `scripts/inventario/gerar-banco.mjs` |
| a resposta nao traz resumo.ledger_versao_max/ledger_registros; rode o banco.sql atual. | `scripts/inventario/gerar-banco.mjs` |
| a saida tem algo com cara de credencial; nada foi gravado. Revise banco.sql. | `scripts/inventario/gerar-banco.mjs` |
| entrada sem as chaves: ${faltando.join( | `scripts/inventario/gerar-banco.mjs` |
| entrada sem tabelas | `scripts/inventario/gerar-banco.mjs` |
| format_version ${dado.format_version} desconhecido (esperado 1) | `scripts/inventario/gerar-banco.mjs` |
| sem --entrada e sem SUPABASE_ACCESS_TOKEN: nada para ler (veja o cabecalho do script). | `scripts/inventario/gerar-banco.mjs` |
| src/integrations/supabase/types.ts sem o bloco  | `scripts/inventario/gerar-banco.mjs` |
| src/integrations/supabase/types.ts: bloco  | `scripts/inventario/gerar-banco.mjs` |
| ripgrep (rg) falhou com exit ${status}; o inventário não foi gerado. | `scripts/inventario/gerar-repo.mjs` |
| ripgrep (rg) não encontrado; o inventário não pode ser gerado com segurança. | `scripts/inventario/gerar-repo.mjs` |
| ${ROTAS_REL}: nao achei um bloco <Routes>...</Routes> bem formado; rotas.json nao pode ser gerado com seguranca. | `scripts/inventario/gerar-rotas.mjs` |
| failed | `scripts/maintenance/lib.mjs` |
| missing_dependencies | `scripts/maintenance/lib.mjs` |
| skipped_busy | `scripts/maintenance/lib.mjs` |
| formatter fixture failed | `scripts/maintenance/maintenance.unit.mjs` |
| processo auxiliar saiu antes de sinalizar ready (code=${code}, signal=${signal}): ${detail} | `scripts/maintenance/maintenance.unit.mjs` |
| blocked_network_sandbox | `scripts/maintenance/run.mjs` |
| pending_patch | `scripts/maintenance/run.mjs` |
| Falha ao autenticar com {secret} | `scripts/regras_negocio/test_generate.py` |
| findings inválido | `scripts/rotina/rotina.mjs` |
| resposta inesperada da API: edge function sem slug | `scripts/supabase_snapshot/snapshot.py` |
| O teste offline não permite consultas ao banco | `scripts/supabase_snapshot/test_snapshot.py` |
| banco indisponível na fixture | `scripts/supabase_snapshot/test_snapshot.py` |
| catálogo indisponível na fixture | `scripts/supabase_snapshot/test_snapshot.py` |
| permission denied for schema auth | `scripts/supabase_snapshot/test_snapshot.py` |
| relation  | `scripts/supabase_snapshot/test_snapshot.py` |
| statement timeout simulado | `scripts/supabase_snapshot/test_snapshot.py` |
| view removida depois da consulta ao catálogo | `scripts/supabase_snapshot/test_snapshot.py` |
| view sem permissão na fixture | `scripts/supabase_snapshot/test_snapshot.py` |
| Informe uma taxa por unidade válida (zero ou maior). | `src/components/abc/ABCActivityRatesCard.tsx` |
| Selecione o pool de custo antes de salvar a taxa. | `src/components/abc/ABCActivityRatesCard.tsx` |
|  aria-live= | `src/components/accessibility/AccessibilityProvider.tsx` |
| Créditos esgotados. Contate o administrador. | `src/components/assistant/TechnicalAssistant.tsx` |
| Falha ao conectar com o assistente | `src/components/assistant/TechnicalAssistant.tsx` |
| Limite de requisições excedido. Aguarde um momento. | `src/components/assistant/TechnicalAssistant.tsx` |
| Digite o código de 6 dígitos | `src/components/auth/MFALoginVerification.tsx` |
|          aria-labelledby= | `src/components/auth/ProtectedRoute.tsx` |
| Acesso restrito | `src/components/auth/ProtectedRoute.tsx` |
| Configuração de MFA obrigatória | `src/components/auth/ProtectedRoute.tsx` |
| ${failed} OS não puderam ser movidas | `src/components/calendar/ConflictResolutionPanel.tsx` |
| Nenhum horário livre no dia | `src/components/calendar/ConflictResolutionPanel.tsx` |
| Não foi possível otimizar os conflitos | `src/components/calendar/ConflictResolutionPanel.tsx` |
| Conflito de agendamento: máquina já possui job neste horário. | `src/components/calendar/QuickJobDrawer.tsx` |
| Erro ao agendar job | `src/components/calendar/QuickJobDrawer.tsx` |
| Não foi possível enviar a mensagem | `src/components/chat/QuickChat.tsx` |
| A OS passaria da meia-noite; escolha um inicio mais cedo ou divida a producao | `src/components/dashboard/AlertScheduleModal.tsx` |
| Selecione uma data | `src/components/dashboard/AlertScheduleModal.tsx` |
| Dashboard element not found | `src/components/dashboard/DashboardExport.tsx` |
| Erro ao exportar dashboard | `src/components/dashboard/DashboardExport.tsx` |
| Erro ao resolver | `src/components/dashboard/EfficiencyAlertHistoryWidget.tsx` |
| ; import { AlertCircle, Wrench, Users } from  | `src/components/design-system/hooks/MaintenanceOperatorDemos.tsx` |
| ; import { AlertCircle, Brain, Loader2, RefreshCw, Play, CheckCircle } from  | `src/components/design-system/hooks/PredictionHooksDemos.tsx` |
| ; import { Skeleton } from  | `src/components/design-system/sections/FeedbackSection.tsx` |
| Atenção! | `src/components/design-system/sections/FeedbackSection.tsx` |
| Não foi possível registrar a leitura de telemetria. | `src/components/digital-twin/FactoryFloorMap.tsx` |
|                className= | `src/components/digital-twin/SupplyChainPanel.tsx` |
|  className= | `src/components/documents/DocumentUploadModal.tsx` |
| useFeedback must be used within a FeedbackProvider | `src/components/feedback/FeedbackProvider.tsx` |
| A integração não devolveu a lista de sincronizações. | `src/components/integrations/Bitrix24SyncHistory.tsx` |
| ; import { sanitizeUrl } from  | `src/components/integrations/Bitrix24SyncPanel.tsx` |
| Espelho atualizado com ${ok} registro(s). ${falhas.length} origem(ns) não responderam:  | `src/components/integrations/CadastrosEspelhoPanel.tsx` |
| Não foi possível disparar a sincronização. | `src/components/integrations/SyncSchedulePanel.tsx` |
| Não foi possível remover o agendamento. | `src/components/integrations/SyncSchedulePanel.tsx` |
| Não foi possível alterar o webhook. | `src/components/integrations/WebhooksPanel.tsx` |
| Não foi possível remover o webhook. | `src/components/integrations/WebhooksPanel.tsx` |
| Localização inválida. Use o formato Corredor (A-D) + Nível (1-4). Ex: A2 | `src/components/inventory/WarehouseMap.tsx` |
| Não existem itens nesta posição para transferir | `src/components/inventory/WarehouseMap.tsx` |
| O destino não pode ser igual à origem | `src/components/inventory/WarehouseMap.tsx` |
| Seu perfil não pode transferir itens de estoque | `src/components/inventory/WarehouseMap.tsx` |
| Informe o motivo do cancelamento. | `src/components/jobs/JobDetailsModal.tsx` |
| O motivo do cancelamento deve ter no máximo 2000 caracteres. | `src/components/jobs/JobDetailsModal.tsx` |
|  className= | `src/components/jobs/JobStatusAuditLegacy.tsx` |
|  className= | `src/components/jobs/JobTechnicalSheetLink.tsx` |
| >                 {erro}               </p>             )}           </div>         )}          <DialogFooter>           <Button variant= | `src/components/kiosk/KioskExitDialog.tsx` |
|  className= | `src/components/knowledge/ProductionLibraryDialog.tsx` |
|  className= | `src/components/knowledge/SheetCatalogManagerDialog.tsx` |
|  className= | `src/components/knowledge/SheetProductionParamsDialog.tsx` |
|  className= | `src/components/knowledge/SheetProductionParamsView.tsx` |
| Preencha a técnica e o título | `src/components/knowledge/TechnicalSheetEditor.tsx` |
| Erro ao gerar PDF | `src/components/knowledge/TechnicalSheetViewer.tsx` |
| Não foi possível copiar | `src/components/navigation/CopyViewLinkButton.tsx` |
| , icon: AlertTriangle, label:  | `src/components/navigation/MobileQuickActions.tsx` |
| Você está offline | `src/components/offline/NetworkStatusToaster.tsx` |
| Arquivo inválido: ${original.name}. ${validacao.error} | `src/components/operator/FirstPieceModal.tsx` |
| Erro ao enviar foto: ${original.name} | `src/components/operator/FirstPieceModal.tsx` |
| Erro ao remover foto do servidor | `src/components/operator/FirstPieceModal.tsx` |
| Fotografe a primeira peça antes de enviar para aprovação. | `src/components/operator/FirstPieceModal.tsx` |
| Máximo de ${MAX_FOTOS} fotos por peça. | `src/components/operator/FirstPieceModal.tsx` |
| Erro ao salvar checklist | `src/components/operator/PreProductionChecklist.tsx` |
| Arquivo inválido: ${file.name}. ${validation.error} | `src/components/operator/ProductionRegistrationModal.tsx` |
| Erro ao enviar foto: ${original.name} | `src/components/operator/ProductionRegistrationModal.tsx` |
| Erro ao enviar fotos | `src/components/operator/ProductionRegistrationModal.tsx` |
| Erro ao remover foto do servidor | `src/components/operator/ProductionRegistrationModal.tsx` |
| Job não pode ser finalizado no estado atual:  | `src/components/operator/ProductionRegistrationModal.tsx` |
| Observações excedem o limite de 2000 caracteres | `src/components/operator/ProductionRegistrationModal.tsx` |
| Quantidade produzida muito alta (máximo ${(job.quantity * 3).toLocaleString()}) | `src/components/operator/ProductionRegistrationModal.tsx` |
| Quantidades não podem ser negativas | `src/components/operator/ProductionRegistrationModal.tsx` |
| Erro ao reequilibrar carga | `src/components/planning/LoadBalancingPanel.tsx` |
| Automação não ativada: canal de e-mail sem provedor configurado | `src/components/reports/ReportSourcePanel.tsx` |
| Automação não ativada: nenhum e-mail foi entregue | `src/components/reports/ReportSourcePanel.tsx` |
| Faça login novamente para ativar a automação | `src/components/reports/ReportSourcePanel.tsx` |
| Não foi possível ativar a automação | `src/components/reports/ReportSourcePanel.tsx` |
| Erro ao atualizar status | `src/components/settings/IPAllowlist.tsx` |
| Erro ao remover IP | `src/components/settings/IPAllowlist.tsx` |
| Formato de IP inválido. Use: xxx.xxx.xxx.xxx ou xxx.xxx.xxx.xxx/xx | `src/components/settings/IPAllowlist.tsx` |
| Valor inválido | `src/components/settings/PricePerPieceCard.tsx` |
| O limite de atenção precisa ser menor que o crítico | `src/components/settings/SettingsGeneralTab.tsx` |
| ; import { Upload, FileDown, CheckCircle2, AlertTriangle, Loader2 } from  | `src/components/settings/SettingsImportTab.tsx` |
| Horários encadeados | `src/components/settings/ShiftScheduleCard.tsx` |
| Nenhuma técnica foi excluída. ${semPermissao}. | `src/components/settings/TechniqueManagement.tsx` |
| Nenhuma técnica foi salva. ${semPermissao}. | `src/components/settings/TechniqueManagement.tsx` |
| Técnica em uso por máquinas, jobs, fichas técnicas ou checklists. Remova os vínculos antes de excluir. | `src/components/settings/TechniqueManagement.tsx` |
| ; import { toast } from  | `src/components/settings/TwoFactorSetup.tsx` |
| Digite um código de 6 dígitos | `src/components/settings/TwoFactorSetup.tsx` |
| Digite um código válido | `src/components/settings/TwoFactorSetup.tsx` |
| A senha precisa de 8 caracteres, com minúscula, maiúscula e número | `src/components/settings/UserManagement.tsx` |
| Aguarde o carregamento dos vínculos antes de salvar. | `src/components/settings/UserManagement.tsx` |
| Digite ANONIMIZAR para confirmar. | `src/components/settings/UserManagement.tsx` |
| Digite REDEFINIR para confirmar. | `src/components/settings/UserManagement.tsx` |
| Erro ao atualizar usuário | `src/components/settings/UserManagement.tsx` |
| Erro ao redefinir MFA: ${error.message} | `src/components/settings/UserManagement.tsx` |
| Nao foi possivel alterar o perfil: a permissao permite editar apenas seus proprios dados. | `src/components/settings/UserManagement.tsx` |
| Não foi possível criar o acesso: ${error.message} | `src/components/settings/UserManagement.tsx` |
| Papel recusado: sem permissao para atribuir este papel. | `src/components/settings/UserManagement.tsx` |
| Por favor, insira o nome do novo usuário | `src/components/settings/UserManagement.tsx` |
| Por favor, insira um email | `src/components/settings/UserManagement.tsx` |
| Selecione um papel antes de salvar. | `src/components/settings/UserManagement.tsx` |
| Troca de papel recusada: verifique a permissao ou tente novamente. | `src/components/settings/UserManagement.tsx` |
| Resposta inesperada do health-check | `src/components/settings/useSystemStatus.ts` |
| Erro ao gerar relatório PDF | `src/components/shift/AutoShiftSummary.tsx` |
| Adicione pelo menos um item ao checklist | `src/components/shift/ChecklistTemplatesManager.tsx` |
| Nome do template é obrigatório | `src/components/shift/ChecklistTemplatesManager.tsx` |
| Cole o endereço interno da tela (começa com /jobs, /packaging, /machines...) | `src/components/shift/CreateHandoverModal.tsx` |
| Erro ao enviar foto: ${r.nome} | `src/components/shift/OccurrencesPanel.tsx` |
| useKeyboardShortcuts must be used within KeyboardShortcutsProvider | `src/components/shortcuts/KeyboardShortcuts.tsx` |
| Este navegador não tem reconhecimento de voz. Use Chrome ou Edge. | `src/components/technical-assistant/ChatArea.tsx` |
| Não foi possível copiar — o navegador bloqueou a área de transferência. | `src/components/technical-assistant/ChatArea.tsx` |
| Não foi possível gerar o PDF. | `src/components/technical-assistant/ChatArea.tsx` |
| Não foi possível iniciar o microfone. | `src/components/technical-assistant/ChatArea.tsx` |
| Não foi possível ouvir o microfone. | `src/components/technical-assistant/ChatArea.tsx` |
| Permissão de microfone negada. | `src/components/technical-assistant/ChatArea.tsx` |
| Nao foi possivel anotar os parametros na OS. Tente de novo. | `src/components/technical-assistant/ChatMessage.tsx` |
| Não foi possível compartilhar | `src/components/technical-assistant/ChatMessage.tsx` |
| Tipo de arquivo nao suportado: ${nome} | `src/components/technical-assistant/lerDocumento.ts` |
| , {         body: {           event_type:  | `src/components/traceability/ElectronicSignatureDialog.tsx` |
| O motivo da alteração é obrigatório para auditoria | `src/components/traceability/ElectronicSignatureDialog.tsx` |
| Senha de assinatura é obrigatória | `src/components/traceability/ElectronicSignatureDialog.tsx` |
| Senha incorreta | `src/components/traceability/ElectronicSignatureDialog.tsx` |
| Usuário não encontrado | `src/components/traceability/ElectronicSignatureDialog.tsx` |
| A quantidade do lote deve ser maior que zero | `src/components/traceability/LotDetailsModal.tsx` |
| A validade não pode ser anterior à data de produção | `src/components/traceability/LotDetailsModal.tsx` |
| Informe a quantidade produzida em números | `src/components/traceability/LotDetailsModal.tsx` |
| Já foram produzidas ${lot.produced_quantity} un — a quantidade do lote não pode ser menor | `src/components/traceability/LotDetailsModal.tsx` |
| O lote tem ${lot.quantity} unidades — a produção não pode passar disso | `src/components/traceability/LotDetailsModal.tsx` |
| O número do lote é obrigatório | `src/components/traceability/LotDetailsModal.tsx` |
| O produto é obrigatório | `src/components/traceability/LotDetailsModal.tsx` |
| Erro ao enviar foto: ${r.nome} | `src/components/traceability/LotInspectionsTab.tsx` |
| Erro ao enviar fotos | `src/components/traceability/LotInspectionsTab.tsx` |
| Pop-up bloqueado. Permita pop-ups para imprimir. | `src/components/traceability/LotLabelPrint.tsx` |
|  className={cn(alertVariants({ variant }), className)} {...props} /> )); Alert.displayName =  | `src/components/ui/alert.tsx` |
| useCelebration must be used within a CelebrationProvider | `src/components/ui/celebration.tsx` |
| useChart must be used within a <ChartContainer /> | `src/components/ui/chart.tsx` |
| useFormField should be used within <FormField> | `src/components/ui/form.tsx` |
| Erro no reconhecimento de voz | `src/components/voice/VoiceCommands.tsx` |
| useConfirmation must be used within ConfirmationProvider | `src/contexts/ConfirmationContext.tsx` |
| useFeatureFlags must be used within FeatureFlagsProvider | `src/contexts/FeatureFlagsContext.tsx` |
| useNotificationsContext must be used within NotificationsProvider | `src/contexts/NotificationsContext.tsx` |
| useOfflineSyncContext must be used within OfflineSyncProvider | `src/contexts/OfflineSyncContext.tsx` |
| usePermissionsContext must be used within PermissionsProvider | `src/contexts/PermissionsContext.tsx` |
| Digite sua senha | `src/contexts/ReauthContext.tsx` |
| Senha incorreta | `src/contexts/ReauthContext.tsx` |
| Usuário não encontrado | `src/contexts/ReauthContext.tsx` |
| useReauth must be used within ReauthProvider | `src/contexts/ReauthContext.tsx` |
| useUserPreferences must be used within UserPreferencesProvider | `src/contexts/UserPreferencesContext.tsx` |
| useWebSocketContext must be used within WebSocketProvider | `src/contexts/WebSocketContext.tsx` |
| ${p.label}: informe um número entre ${p.min} e ${p.max}. | `src/features/admin/components/BusinessConfigCard.tsx` |
| Jornada: informe horários no formato HH:MM. | `src/features/admin/components/BusinessConfigCard.tsx` |
| Jornada: o fim precisa ser depois do início. | `src/features/admin/components/BusinessConfigCard.tsx` |
| ; import { AlertTriangle, CheckCircle2, FileUp, RotateCcw, Upload } from  | `src/features/admin/components/audit/AuditDataImportPanel.tsx` |
| Não foi possível ler o arquivo CSV selecionado. | `src/features/admin/components/audit/AuditDataImportTab.tsx` |
| O arquivo não tem linhas de dados além do cabeçalho. | `src/features/admin/components/audit/AuditDataImportTab.tsx` |
| Dê um nome para identificar quem vai usar a chave | `src/features/admin/components/integrations/ErpApiKeysPanel.tsx` |
| Não foi possível copiar — selecione o texto e copie manualmente | `src/features/admin/components/integrations/ErpApiKeysPanel.tsx` |
| ; import { Skeleton } from  | `src/features/admin/components/monitoring/CronHealthCard.tsx` |
| ; import { Skeleton } from  | `src/features/admin/components/monitoring/SystemMetricsCard.tsx` |
| >{errors.confirmPassword}</p>             )}           </div>           <Button type= | `src/features/admin/components/security/ChangePasswordCard.tsx` |
| >{errors.password}</p>             )}           </div>           <div className= | `src/features/admin/components/security/ChangePasswordCard.tsx` |
| Não foi possível alterar a senha | `src/features/admin/components/security/ChangePasswordCard.tsx` |
| ; import {   Globe,   Plus,   Trash2,   ShieldCheck,   ShieldOff,   AlertTriangle,   History,   MapPin } from  | `src/features/admin/components/security/GeoBlockingSettings.tsx` |
| Marque como permitido ao menos um país da lista (ou cadastre um) antes de ligar a lista branca: sem isso ninguém entra no sistema. | `src/features/admin/components/security/GeoBlockingSettings.tsx` |
| O código deve ter 6 dígitos | `src/features/admin/components/security/MFAEnroll.tsx` |
| Preencha o título e a mensagem do comunicado | `src/features/admin/components/security/PushNotificationSettings.tsx` |
| Nenhum alerta foi atualizado. Recarregue a página e tente novamente. | `src/features/admin/components/security/SecurityAlertsPanel.tsx` |
| Falha ao gerar exportação. | `src/features/admin/hooks/useBIExport.ts` |
| Nenhum dado encontrado para exportar. | `src/features/admin/hooks/useBIExport.ts` |
| Erro ao limpar tokens | `src/features/admin/hooks/useBitrix24Sync.ts` |
| Erro ao verificar OAuth | `src/features/admin/hooks/useBitrix24Sync.ts` |
| Erro de conexão | `src/features/admin/hooks/useBitrix24Sync.ts` |
| Erro na sincronização | `src/features/admin/hooks/useBitrix24Sync.ts` |
| Token expirado | `src/features/admin/hooks/useBitrix24Sync.ts` |
| Nenhuma configuração foi gravada: apenas gestores podem alterar os parâmetros de negócio. | `src/features/admin/hooks/useBusinessConfig.ts` |
| Sessão expirada. Faça login novamente. | `src/features/admin/hooks/useBusinessConfig.ts` |
| Not authenticated | `src/features/admin/hooks/useDashboardPresets.ts` |
| Erro na exportação de auditoria | `src/features/admin/hooks/useDataExport.ts` |
| Exportação limitada a ${MAX_EXPORT_ROWS.toLocaleString( | `src/features/admin/hooks/useDataExport.ts` |
| Exportação limitada a 10.000 registros. Pode haver dados adicionais não exportados. | `src/features/admin/hooks/useDataExport.ts` |
| ${result.imported} importados, ${result.failed} falharam — baixe o CSV das linhas que  | `src/features/admin/hooks/useDataImport.ts` |
| Nenhum arquivo carregado | `src/features/admin/hooks/useDataImport.ts` |
| Nenhum arquivo selecionado | `src/features/admin/hooks/useDataImport.ts` |
| Nenhuma coluna mapeada | `src/features/admin/hooks/useDataImport.ts` |
| Nenhuma chave foi criada. Verifique sua permissão (papel manager ou admin). | `src/features/admin/hooks/useErpApiKeys.ts` |
| Nenhuma chave foi revogada. Verifique sua permissão (papel manager ou admin). | `src/features/admin/hooks/useErpApiKeys.ts` |
| Não foi possível criar a chave:  | `src/features/admin/hooks/useErpApiKeys.ts` |
| Não foi possível revogar a chave:  | `src/features/admin/hooks/useErpApiKeys.ts` |
| Nao foi possivel alterar a flag | `src/features/admin/hooks/useFeatureFlags.ts` |
| Nao foi possivel cadastrar a flag | `src/features/admin/hooks/useFeatureFlags.ts` |
| País já está na lista | `src/features/admin/hooks/useGeoBlocking.ts` |
| Não foi possível liberar o bloqueio:  | `src/features/admin/hooks/useLoginLockouts.ts` |
| registro de bloqueio nao encontrado | `src/features/admin/hooks/useLoginLockouts.ts` |
| Alerta de Segurança: ${event.event_type} | `src/features/admin/hooks/useSecurityEvents.ts` |
| … +499 linhas — lista completa em `context.json` | |

## J. Controle de acesso no código (checagens de perfil/permissão)

| Valor comparado | Arquivo |
|---|---|
| `coordinator` | `src/components/abc/ABCActivitiesCard.tsx` |
| `assistant` | `src/components/assistant/TechnicalAssistant.tsx` |
| `user` | `src/components/assistant/TechnicalAssistant.tsx` |
| `admin` | `src/components/auth/ProtectedRoute.tsx` |
| `coordinator` | `src/components/auth/ProtectedRoute.tsx` |
| `manager` | `src/components/auth/ProtectedRoute.tsx` |
| `null` | `src/components/auth/ProtectedRoute.tsx` |
| `operator` | `src/components/auth/ProtectedRoute.tsx` |
| `admin` | `src/components/dashboard/QuickActions.tsx` |
| `null` | `src/components/dashboard/QuickActions.tsx` |
| `role` | `src/components/dashboard/QuickActions.tsx` |
| `coordinator` | `src/components/documents/DocumentApprovalPanel.tsx` |
| `manager` | `src/components/documents/DocumentApprovalPanel.tsx` |
| `coordinator` | `src/components/documents/DocumentVersionsDialog.tsx` |
| `coordinator` | `src/components/jobs/FirstPieceApprovalTab.tsx` |
| `manager` | `src/components/jobs/FirstPieceApprovalTab.tsx` |
| `coordinator` | `src/components/jobs/JobTechnicalSheetLink.tsx` |
| `manager` | `src/components/jobs/JobTechnicalSheetLink.tsx` |
| `coordinator` | `src/components/kanban/KanbanFiltersBar.tsx` |
| `manager` | `src/components/kanban/KanbanFiltersBar.tsx` |
| `coordinator` | `src/components/knowledge/SheetProductionParamsCard.tsx` |
| `coordinator` | `src/components/knowledge/TechnicalSheetHeader.tsx` |
| `coordinator` | `src/components/knowledge/TechnicalSheetVersionsTab.tsx` |
| `coordinator` | `src/components/knowledge/editor/EditorBasicInfo.tsx` |
| `admin` | `src/components/layout/AppSidebar.tsx` |
| `coordinator` | `src/components/layout/AppSidebar.tsx` |
| `manager` | `src/components/layout/AppSidebar.tsx` |
| `operator` | `src/components/layout/AppSidebar.tsx` |
| `operator` | `src/components/layout/OperatorMachinesIndicator.tsx` |
| `admin` | `src/components/logistics/ShippingProviderModal.tsx` |
| `manager` | `src/components/logistics/ShippingProviderModal.tsx` |
| `denied` | `src/components/ml/MLNotificationSettings.tsx` |
| `granted` | `src/components/ml/MLNotificationSettings.tsx` |
| `admin` | `src/components/navigation/GlobalSearchBar.tsx` |
| `null` | `src/components/navigation/GlobalSearchBar.tsx` |
| `manager` | `src/components/navigation/MobileQuickActions.tsx` |
| `operator` | `src/components/navigation/MobileQuickActions.tsx` |
| `coordinator` | `src/components/operators/OperatorGoalsTab.tsx` |
| `coordinator` | `src/components/settings/TechniqueManagement.tsx` |
| `operator` | `src/components/settings/UserManagement.tsx` |
| `coordinator` | `src/components/shift/HandoverDetailsModal.tsx` |
| `assistant` | `src/components/technical-assistant/ChatArea.tsx` |
| `user` | `src/components/technical-assistant/ChatArea.tsx` |
| `assistant` | `src/components/technical-assistant/ChatMessage.tsx` |
| `user` | `src/components/technical-assistant/ChatMessage.tsx` |
| `coordinator` | `src/components/traceability/LotComponentsTab.tsx` |
| `manager` | `src/components/traceability/LotComponentsTab.tsx` |
| `coordinator` | `src/features/admin/components/security/PermissionManager.tsx` |
| `perm` | `src/features/admin/components/security/PermissionManager.tsx` |
| `selectedRole` | `src/features/admin/components/security/PermissionManager.tsx` |
| `admin` | `src/features/admin/components/security/PermissionMatrix.tsx` |
| `denied` | `src/features/admin/components/security/PushNotificationSettings.tsx` |
| `coordinator` | `src/features/admin/hooks/useMfaStatus.ts` |
| `manager` | `src/features/admin/hooks/useMfaStatus.ts` |
| `coordinator` | `src/features/analytics/components/bi/executive/PersistedKPIAlerts.tsx` |
| `operator` | `src/features/analytics/components/bi/executive/PersistedKPIAlerts.tsx` |
| `admin` | `src/features/auth/components/AuthProvider.tsx` |
| `coordinator` | `src/features/auth/components/AuthProvider.tsx` |
| `manager` | `src/features/auth/components/AuthProvider.tsx` |
| `operator` | `src/features/auth/components/AuthProvider.tsx` |
| `admin` | `src/features/auth/hooks/useRBAC.tsx` |
| `p` | `src/features/auth/hooks/useRBAC.tsx` |
| `role` | `src/features/auth/hooks/useRBAC.tsx` |
| `target` | `src/features/auth/hooks/useRBAC.tsx` |
| `admin` | `src/features/auth/hooks/useRolePermissions.ts` |
| `permissionStr` | `src/features/auth/hooks/useRolePermissions.ts` |
| `coordinator` | `src/features/maintenance/components/MaintenanceTypesManagerDialog.tsx` |
| `granted` | `src/features/maintenance/components/TPMNotificationSettings.tsx` |
| `granted` | `src/features/notifications/components/DailySummaryCard.tsx` |
| `denied` | `src/features/notifications/components/PushNotificationPrompt.tsx` |
| `granted` | `src/features/notifications/hooks/useDailySummaryNotifications.ts` |
| `granted` | `src/features/notifications/hooks/useMLPredictionNotifications.ts` |
| `granted` | `src/features/notifications/hooks/usePushNotifications.ts` |
| `granted` | `src/features/notifications/hooks/usePushSubscription.ts` |
| `granted` | `src/features/notifications/hooks/useTPMNotifications.ts` |
| `granted` | `src/features/notifications/hooks/useWebPushNotifications.ts` |
| `coordinator` | `src/features/production/hooks/useOperatorMachines.ts` |
| `coordinator` | `src/features/production/hooks/useOperatorSkills.ts` |
| `coordinator` | `src/hooks/abc/useABCActivityMutations.ts` |
| `assistant` | `src/lib/assistantReportPdf.ts` |
| `admin` | `src/pages/LogisticsPage.tsx` |
| `manager` | `src/pages/LogisticsPage.tsx` |
| `coordinator` | `src/pages/MLPredictionsDashboard.tsx` |
| `granted` | `src/pages/NotificationsPage.tsx` |
| `assistant` | `src/pages/TechnicalAssistantPage.tsx` |
| `coordinator` | `src/pages/TechnicalKnowledgeBase.tsx` |
| `admin` | `supabase/functions/external-db-bridge/policy.ts` |
| `string` | `supabase/functions/technical-assistant/index.ts` |
| `user` | `supabase/functions/technical-assistant/index.ts` |
| `g` | `supabase/migrations/20261019140000_validation_hardening.sql` |
| `admin` | `supabase/migrations/20261122120000_f010_rpc_record_defect_atomic.sql` |
| `coordinator` | `supabase/migrations/20261122120000_f010_rpc_record_defect_atomic.sql` |
| `manager` | `supabase/migrations/20261122120000_f010_rpc_record_defect_atomic.sql` |
| `operator` | `supabase/migrations/20261122120000_f010_rpc_record_defect_atomic.sql` |
| `admin` | `supabase/migrations/20261122150000_f010_v3_shipment_hold_e_qtde.sql` |
| `coordinator` | `supabase/migrations/20261122150000_f010_v3_shipment_hold_e_qtde.sql` |
| `manager` | `supabase/migrations/20261122150000_f010_v3_shipment_hold_e_qtde.sql` |
| `operator` | `supabase/migrations/20261122150000_f010_v3_shipment_hold_e_qtde.sql` |
| `g` | `supabase/migrations/20261127120000_isolate_public_has_role.sql` |
| `admin` | `supabase/migrations/20261204010500_jobs_external_ref_imutavel.sql` |
| `admin` | `supabase/migrations/20261205130000_165_desativar_usuario_de_verdade.sql` |
| `coordinator` | `supabase/migrations/20261205130000_165_desativar_usuario_de_verdade.sql` |
| `manager` | `supabase/migrations/20261205130000_165_desativar_usuario_de_verdade.sql` |
| `admin` | `supabase/migrations/20261205143000_165_desativar_usuario_de_verdade.sql` |
| `coordinator` | `supabase/migrations/20261205143000_165_desativar_usuario_de_verdade.sql` |
| `manager` | `supabase/migrations/20261205143000_165_desativar_usuario_de_verdade.sql` |
| `admin` | `supabase/migrations/20261205170000_f123_motivo_cancelamento_envio.sql` |
| `coordinator` | `supabase/migrations/20261205170000_f123_motivo_cancelamento_envio.sql` |
| `manager` | `supabase/migrations/20261205170000_f123_motivo_cancelamento_envio.sql` |
| `admin` | `supabase/migrations/20261205180000_f159_arquivar_envio.sql` |
| `coordinator` | `supabase/migrations/20261205180000_f159_arquivar_envio.sql` |
| `manager` | `supabase/migrations/20261205180000_f159_arquivar_envio.sql` |
| `admin` | `supabase/migrations/20261206181000_g11_aprovador_precisa_papel_e_nao_aprova_a_propria.sql` |
| `coordinator` | `supabase/migrations/20261206181000_g11_aprovador_precisa_papel_e_nao_aprova_a_propria.sql` |
| `manager` | `supabase/migrations/20261206181000_g11_aprovador_precisa_papel_e_nao_aprova_a_propria.sql` |
| `admin` | `supabase/migrations/20261208020000_a826_remover_operador_transacional.sql` |
| `coordinator` | `supabase/migrations/20261208020000_a826_remover_operador_transacional.sql` |
| `manager` | `supabase/migrations/20261208020000_a826_remover_operador_transacional.sql` |
| `admin` | `supabase/migrations/20261208030000_a1742_anonimizar_usuario.sql` |
| `admin` | `supabase/migrations/20261209010000_jobs_external_ref_imutavel.sql` |
| `admin` | `supabase/migrations/20261209172000_n60_exportar_dados_do_titular.sql` |

## K. Testes como especificação (4780 testes em 673 arquivos — nomes completos em `context.json`)

| Arquivo | Testes | Exemplos do que o sistema DEVE fazer |
|---|---|---|
| `supabase/functions/external-db-bridge/index.test.ts` | 80 | CS-001: error always returns  · CS-002: error with high duration still returns  · CS-003: 0ms no error = normal · CS-004: 1ms = normal … |
| `src/test/jobStateMachine.test.ts` | 77 | canTransition · queue · allows queue → scheduled · allows queue → ready … |
| `src/lib/manutencaoAutonoma.test.ts` | 46 | lerItensDoTemplate · normaliza o jsonb do modelo com os padrões documentados na coluna · descarta item sem id ou sem label, que não daria para responder · aceita items ausente ou com formato inesperado sem quebrar a tela … |
| `src/test/queryConfig.test.ts` | 46 | calculateRetryDelay · returns a positive number for each attempt index · respects the max delay cap · generally increases with attempt index (exponential growth) … |
| `src/lib/offlineStorage.test.ts` | 42 | offlineStorage · generic CRUD against an object store · put/get round-trips a record · get returns undefined for a key that was never stored … |
| `src/test/erpApiContracts.test.ts` | 41 | ERP Job Create — valid payloads · priority=%s → valid · without priority (uses default) → valid · with optional machine_id → valid … |
| `src/test/errorHandling.test.ts` | 41 | categorizeError · returns UNKNOWN_ERROR for null/undefined · returns NETWORK_ERROR for network errors · returns TIMEOUT for timeout errors … |
| `src/test/bitrix24Pagination.test.ts` | 37 | fetchAllBitrixPages · importa todas as paginas, nao so a primeira (120 negocios em 3 paginas) · reenvia em start o deslocamento que a API devolveu em next · uma unica pagina faz uma unica chamada … |
| `src/test/webhookSimulation.test.ts` | 35 | Webhook — valid combinations (happy path) · source=%s event=%s → 200 · Webhook — data field variations · data=%s → 200 … |
| `scripts/bundle.test.mjs` | 33 | remove hash Vite de 8 chars · remove hash Vite de 16 chars (configuravel) · nao come o nome quando o chunk tem multiplos dash segments · aceita hash com  … |
| `src/features/inventory/hooks/useInventory.test.ts` | 33 | useInventoryMovements · não consulta quando não há usuário autenticado · busca todas as movimentações ordenadas por data quando nenhum item é informado · filtra movimentações por item_id quando um itemId é informado … |
| `scripts/autofix.test.mjs` | 30 | getter na desestruturação permanece avaliado e entra na fila manual · iterador e valor padrão de desestruturação ficam na fila manual · incremento, coerção e nome computado não são tratados como puros · inicializador que é chamada fica na fila manual: a chamada pode ter efeito … |
| `src/test/offlineStorage.test.ts` | 29 | sanitize - additional edge cases · sanitizeUrl · allows https URLs · allows http URLs … |
| `src/test/utils.test.ts` | 29 | merges class strings · removes falsy values · resolves Tailwind conflicts (last class wins) · handles conditional classes via object syntax … |
| `src/test/jobsService.test.ts` | 28 | jobsService.getAll · returns an array of jobs on success · preserves cancel_reason of a cancelled job for the details panel · throws when Supabase returns an error … |
| `src/test/authFlow.test.ts` | 27 | AuthService · signIn · calls supabase.auth.signInWithPassword with correct credentials · throws when Supabase returns an error … |
| `src/test/webhookFuzz.test.ts` | 27 | Fuzz — webhook string injections in event field · Fuzz — webhook malformed source injections · Fuzz — webhook deeply nested / circular-like data · deeply nested object in data field → accepted … |
| `src/features/admin/hooks/useDataImport.test.ts` | 26 | buildImportRecord — conversão por tipo da coluna de destino · numeric: converte para número, aceitando decimal com vírgula do CSV pt-BR · numeric: recusa a linha quando o valor não é número · numeric vazio: fica FORA do registro, nunca vira string vazia … |
| `src/features/auth/components/AuthProvider.test.tsx` | 26 | AuthContext · should initialize with loading state · should sign in successfully · falha de login registra evento de seguranca (A.16.75) … |
| `src/lib/logger.test.ts` | 25 | logger persistence · batches multiple events into a single insert after the debounce window · collapses repeated identical events into one row with an occurrence counter · keeps one row per component and level, and normalizes ids and numbers in the key … |
| `src/test/exportRegression.test.ts` | 25 | inventoryExport — regressão de formato · gera cabeçalho canônico exato · mapeia tipos IN/OUT/TRANSFER/ADJUST para labels em pt-BR · faz fallback para full_name quando display_name está ausente … |
| `src/test/sanitize.test.ts` | 24 | escapeHtml · escapes & < >  · leaves safe strings unchanged · stripTags … |
| `src/features/inventory/hooks/useTraceability.test.ts` | 23 | useProductionLots · busca lotes de produção com o job vinculado, mais recentes primeiro · useLotComponents / useLotMovements / useLotInspections · useLotComponents não consulta quando lotId é null e retorna array vazio … |
| `src/features/packaging/services/packagingService.test.ts` | 21 | packagingService.uploadDefectPhoto · recusa executavel renomeado para .jpg sem tocar no storage · nome com ../ não escapa da pasta da tarefa (AT.104) · aceita imagem com assinatura PNG e devolve o caminho do objeto … |
| `src/features/packaging/types/packaging.schema.test.ts` | 21 | defectTriageFormSchema · aceita o apontamento minimo · recusa quantidade zero, negativa ou fracionada · converte quantidade que vem como texto do formulario … |
| `src/test/loadStress.test.ts` | 21 | Load — RateLimiter (10 000 requests) · correctly tracks allowed vs throttled across 10k requests · multiple limiters in parallel do not interfere · completes 10k tryAcquire calls in < 50ms … |
| `src/features/jobs/services/jobsService.test.ts` | 20 | jobsService · deve chamar select ao buscar todos os jobs · deve criar um novo job com sucesso · deve lidar com erros na busca de jobs … |
| `src/hooks/useOfflineSync.test.ts` | 20 | useOfflineSync · should queue actions when offline · should sync actions when coming back online · drains a queue hydrated from localStorage on cold mount while online … |
| `src/features/jobs/services/jobStateMachine.test.ts` | 19 | jobStateMachine · canTransition · permite fluxo padrão: queue → scheduled → ready → production → finished · bloqueia transições ilegais críticas … |
| `src/test/externalDbBridgePolicy.test.ts` | 19 | external-db-bridge: allowlist de tabelas · nao traz %s de volta para ALLOWED_TABLES · recusa qualquer acao sobre %s · recusa %s, que nao esta na allowlist, mesmo para admin … |
| `supabase/functions/_shared/auth.test.ts` | 19 | jsonOk: envelope {ok:true,data,meta.requestId} · jsonError: envelope {ok:false,error{code,message},meta} · requireRole: sucesso quando papel está na allowlist · requireRole: 403 FORBIDDEN com papéis exigidos em details … |
| `supabase/functions/_shared/validation.test.ts` | 19 | updateOperatorSchema aceita o corpo que a tela de edicao envia · updateOperatorSchema recusa id que nao e uuid · updateOperatorSchema recusa nome vazio ou so espaco · updateOperatorSchema recusa nome e telefone absurdamente longos … |
| `supabase/functions/_shared/zapp-send.test.ts` | 19 | telefone: normaliza formatos livres e recusa o que não é número · destinos: telefone e grupo nas três formas do contrato · canal: desligado sem as duas variáveis · texto do aviso: assunto na primeira linha e teto do WhatsApp … |
| `src/features/admin/hooks/useCspViolationReports.test.ts` | 18 | cspDirective · prefere a diretiva efetiva e cai na violada · usa  · cspDirectiveLabel … |
| `src/lib/pdfExport.test.ts` | 18 | pdfExport · exportExecutiveDashboardPDF · renders one autoTable section per KPI group present in the data · skips the Top Operadores/Técnica/Performance sections when those arrays are empty … |
| `src/test/exportSimulation.test.ts` | 18 | inventoryExport — simulação de cenários · não lança erro em 300 movimentos aleatórios com dados sujos · retorna silenciosamente com array vazio · retorna silenciosamente com null/undefined … |
| `src/test/rateLimiterAdvanced.test.ts` | 18 | RateLimiter — advanced scenarios · basic token consumption · allows requests up to maxTokens · rejects when tokens are exhausted … |
| `src/components/jobs/JobDetailsModal.cancel.test.tsx` | 17 | JobDetailsModal - cancelamento de OS · shows the cancel reason of a cancelled job · keeps the confirmation disabled while the reason is empty · sends the trimmed reason and closes the dialog on confirmation … |
| `src/components/navigation/GlobalSearchBar.test.tsx` | 17 | GlobalSearchBar — busca global do cabecalho · mostra esqueleto enquanto as leituras nao terminam · mostra esqueleto enquanto o papel nao esta resolvido · com as duas leituras falhando oferece nova tentativa nas duas … |
| `src/pages/PendingQueue.test.tsx` | 17 | PendingQueue - estado de erro da fila (etapa 260) · mostra bloco de erro com ação de tentar novamente no lugar da fila · depois da nova tentativa bem-sucedida a fila volta na mesma montagem · sem erro e sem jobs mantém o estado vazio legítimo, não o de erro … |
| `scripts/rls-regression.test.mjs` | 16 | sonda de auditoria: gatilho quebrado (42703) reprova o gate · sonda de auditoria: RAISE de funcao (P0001) e CHECK (23514) tambem reprovam · sonda de auditoria: sem erro, o passo passa · sonda de auditoria: erro de rede nao passa como verde nem como falha do gatilho … |
| `src/components/technical-assistant/parameterLimits.test.ts` | 16 | normalizacao de nomes de parametro · remove acento e caixa · mapeia sinonimos para as chaves de settings_ranges · nao inventa chave para parametro sem faixa cadastrada … |
| `src/features/auth/hooks/useRBAC.test.tsx` | 16 | useRBAC - permissoes do banco (F-007) · usa permissoes do banco como fonte primaria · faz fallback para o mapa estatico quando a consulta falha · banco autoritativo: permissao presente no mapa estatico mas ausente no banco e negada (revogacao F-007) … |
| `src/test/apoioCelular.test.tsx` | 16 | busca global no cabecalho · o MainLayout monta a barra de busca · a barra respeita o papel antes de oferecer resultado · o resultado leva para a tela do item com ?focus= … |
| `src/test/queryTelemetry.test.ts` | 16 | descreverRequisicaoRest · extrai tabela e método de uma consulta REST · reconhece chamada de RPC · ignora URLs que não são do PostgREST … |
| `supabase/functions/_shared/emailDelivery.test.ts` | 16 | classifyResendSend: id presente conta como enviado · classifyResendSend: erro do provedor não conta como enviado · classifyResendSend: sem id e sem erro não conta como enviado · classifyResendSend: resposta ausente não conta como enviado … |
| `scripts/check-any-baseline.test.mjs` | 15 | conta todo any em posição de tipo · não conta a palavra fora de posição de tipo · linhas reportadas são 1-based e na ordem do arquivo · seleção de arquivos … |
| `src/components/dashboard/AlertScheduleModal.test.tsx` | 15 | AlertScheduleModal - quais status ocupam a maquina (etapas 052 e 053) · nao avisa conflito para OS concluida, que o banco libera desde a etapa 053 · nao avisa conflito para OS cancelada, que o banco libera · avisa do conflito com OS em producao, comportamento que ja existia … |
| `src/components/layout/sidebar/sidebarNavConfig.test.ts` | 15 | entradas de menu das telas acessíveis só por URL (etapa 099) · %s tem item de menu · %s não aparece para papel que a rota barra · sidebarDeveRecolher … |
| `src/features/inventory/components/inventory-page/InventoryItemFormModal.test.tsx` | 15 | InventoryItemFormModal (etapa 280) · nao pede saldo: o campo de estoque atual nao existe no formulario · envia o cadastro e fecha o modal · nao envia sem nome e mostra a mensagem do campo … |
| `src/features/inventory/services/traceabilityService.test.ts` | 15 | TraceabilityService · getLots · busca todos os lotes ordenados por data de criação quando nenhum jobId é informado · filtra lotes por job_id quando informado … |
| `src/features/jobs/hooks/useJobReworkChain.test.tsx` | 15 | parseReworkReason · separa defeito, severidade e obs do motivo gravado pelo trigger · devolve o motivo inteiro quando foi escrito à mão, sem os rótulos · mantém a observação inteira quando o operador usa  … |
| `src/features/jobs/hooks/useSchedulingConflicts.test.tsx` | 15 | useSchedulingConflicts · retorna lista vazia enquanto jobs ou machines ainda não carregaram · não aponta conflito quando só há um job na máquina/data · detecta sobreposição de horário entre dois jobs na mesma máquina e data … |
| `src/features/jobs/services/scheduling.test.ts` | 15 | findNextAvailableSlot · retorna o início do expediente quando não há jobs existentes · encontra um espaço antes do primeiro job quando ele é grande o suficiente · pula para depois do job quando o espaço antes dele é pequeno demais … |
| `src/lib/calendarExports.test.ts` | 15 | calendarExports · exportElementToPdf · captures the element and saves a landscape PDF when width > height · uses portrait orientation when height >= width … |
| `src/lib/imageCompression.test.ts` | 15 | podeComprimir (etapa 183) · sem createImageBitmap no ambiente, nada e comprimido · aceita imagem e recusa PDF, Word e tipo vazio · compressImage (etapa 183) … |
| `src/lib/storageUrl.test.ts` | 15 | parseStoragePath · le o caminho de uma URL assinada do Storage · reconhece o balde no caminho cru gravado como  · usa o balde informado quando o caminho e  … |
| `src/test/auditTriggersMigrations.test.ts` | 15 | gatilhos de auditoria de OS (estado vigente das migrations) · audit_log guarda old_data/new_data — old_values/new_values nunca existiram · nenhuma funcao de nenhuma migration grava em audit_log usando coluna inexistente · nenhuma funcao de nenhuma migration grava action fora de audit_log_action_check … |
| `src/test/validation.test.ts` | 15 | safeParse · returns success:true with parsed data for valid input · returns success:false with ZodError for invalid input · captures missing required fields … |
| `supabase/functions/send-email-report/index.test.ts` | 15 | normalizarRelatorio: usa os totais somados pelo banco, nao o tamanho da lista lida · normalizarRelatorio: bigint que chega como string ainda soma como numero · normalizarRelatorio: campo ausente no stats da RPC vira 0, nao undefined · normalizarRelatorio: periodo sem OS (RPC devolve null) nao quebra o e-mail … |
| `tests/e2e/navigation.spec.ts` | 15 | Botão Voltar · volta uma entrada do histórico interno · deep-link sem histórico interno cai no fallback (home, não sai do app) · Alt+B navega para trás … |
| `src/features/inventory/hooks/useLogistics.test.ts` | 14 | useLogistics · busca todas as transportadoras, ordenadas por nome (F-169) · busca envios com transportadora e job vinculados, mais recentes primeiro · cria um envio removendo campos de relação (provider/job) antes de inserir e sincroniza o job vinculado … |
| `src/features/maintenance/hooks/useTPMLifecycleMutations.test.ts` | 14 | updateSchedule (etapa 282) · reagendar para o futuro encerra os alertas pendentes, menos o preditivo · data no passado nao encerra alerta nenhum · falha quando a policy esconde a linha (sem erro e sem linha) … |
| `src/features/packaging/types/defectPhotoRef.test.ts` | 14 | defectPhotoRefSchema · aceita o caminho que o upload devolve · aceita URL legada http(s) · aceita vazio (foto opcional) … |
| `src/pages/InventoryPage.test.tsx` | 14 | InventoryPage - Skeletons e Estabilidade · deve exibir skeletons enquanto os itens do estoque estão carregando · deve manter o layout estável durante a transição de carregamento · deve filtrar itens corretamente … |
| `scripts/audit-gate.test.mjs` | 13 | advisory isento passa · source renumerado pelo npm com a mesma GHSA continua isento · GHSA em caixa diferente na URL continua isenta · GHSA nova em pacote isento reprova … |
| `src/components/navigation/routeHierarchy.test.ts` | 13 | routeParent (A.18.143) · encontra o grupo do menu lateral · ignora query string e hash · rotas administrativas ficam sob Administração … |
| `src/components/reports/ReportSourcePanel.test.tsx` | 13 | ReportSourcePanel — compartilhamento de template · autor marca o proprio template como compartilhado · template compartilhado do autor mostra o aviso e permite desmarcar · template compartilhado de outra pessoa diz de quem e e nao vira renomear/excluir … |
| `src/features/admin/hooks/useSystemStatusSummary.test.ts` | 13 | deriveCronStatus · retorna  · retorna  · retorna  … |
| `src/hooks/useLiveAnnounce.test.tsx` | 13 | rotuloDeAnuncio · junta o titulo com o detalhe quando os dois existem · nao repete dois-pontos soltos quando falta o detalhe · colapsa espacos e quebras de linha … |
| `src/lib/oeeExport.test.ts` | 13 | oeeExport · pdf · renders the header row via doc.autoTable with a grid theme · writes an unsanitized (raw) machineName into the PDF body, unlike the CSV path … |
| `src/test/circuitBreakerAdvanced.test.ts` | 13 | CircuitBreaker — advanced scenarios · stays CLOSED on success · opens after failureThreshold consecutive failures · throws CircuitOpenError when circuit is OPEN … |
| `src/test/externalDbBridgeTelemetry.test.ts` | 13 | classifySeverity — faixas de severidade da consulta · erro vence a duração, em qualquer faixa · %ims sem erro = %s · duração negativa não vira faixa alta … |
| `src/test/internalRoutinesContracts.test.ts` | 13 | toCheckStatus · traduz o vocabulario do health-check para o CHECK da tabela · aceita o vocabulario antigo e tolera caixa/espacos · trata valor desconhecido ou ausente como fail, nunca como pass … |
| `tests/e2e/auth.spec.ts` | 13 | Auth Flow - Login/Logout · should login successfully with valid credentials · should show error with invalid credentials · should logout successfully … |
| `src/components/digital-twin/FactoryFloorMap.test.tsx` | 12 | progressoDaOp · calcula o avanço real da OP · devolve null quando a meta de peças não foi informada · nunca passa de 100 nem fica negativo … |
| `src/components/documents/DocumentApprovalPanel.test.tsx` | 12 | DocumentApprovalPanel — fila de aprovação · aprovar chama a mutation com o id do documento · só lista o que está pendente · rejeitar exige motivo e envia o motivo digitado … |
| `src/components/settings/UserManagement.test.tsx` | 12 | UserManagement · desativar acesso chama deactivate_user em vez de deletar o perfil · N60: exportar dados do titular chama export_user_data e baixa o JSON · N60: falha do servidor na exportacao mostra erro e nao baixa nada … |
| `src/features/admin/components/security/GeoBlockingSettings.test.tsx` | 12 | GeoBlockingSettings - modo da lista · mostra o modo gravado no banco e o efeito da lista negra · mostra o modo lista branca quando é o gravado, com o efeito dito em português · grava o modo escolhido pelo dono … |
| `src/features/admin/hooks/useEdgeHealthHistory.test.ts` | 12 | toEdgeStatus · aceita os dois vocabularios (banco e health-check) · trata valor desconhecido como falha em vez de otimismo · formatObserved … |
| `src/features/admin/lib/insightsAuditoria.test.ts` | 12 | concentracaoDeAlteracoes · aponta o ator que assinou mais entradas e sua participação · devolve null sem entradas em vez de inventar autor · coberturaDeIdentidade … |
| `src/features/jobs/types/job.schema.test.ts` | 12 | jobSchema · valida a OS com a técnica textual usada no banco · recusa OS sem técnica · preserva as relações e os timestamps que a consulta traz … |
| `src/features/maintenance/components/AutonomousChecklistTemplatesManager.test.tsx` | 12 | AutonomousChecklistTemplatesManager · operador não vê o cadastro, como as policies de INSERT/UPDATE exigem · máquina sem modelo mostra o estado vazio, não uma lista falsa · enquanto carrega não afirma que a máquina está sem modelo … |
| `src/lib/comandosDeVoz.test.ts` | 12 | comandosDeVoz · normaliza acento, caixa e pontuacao da fala · resolve pelo apelido falado · nao casa sigla dentro de outra palavra … |
| `src/test/bitrix24ProviderConfigurado.test.ts` | 12 | getAuthorizationUrl · devolve string vazia sem BITRIX24_DOMAIN · devolve string vazia sem BITRIX24_CLIENT_ID · nunca devolve URL com  … |
| `supabase/functions/_shared/cors.test.ts` | 12 | ALLOWED_ORIGINS: sem APP_URL, a origem preferida e o dominio que responde · ALLOWED_ORIGINS: APP_URL configurado continua na frente da lista · pickAllowedOrigin: retorna o próprio origin quando está na allowlist · pickAllowedOrigin: origin fora da allowlist cai para o primeiro permitido, nunca * … |
| `src/components/knowledge/TechnicalSheetVersionsTab.test.tsx` | 11 | TechnicalSheetVersionsTab · mostra a versão numerada com autor e data · abre o conteúdo da versão e mostra só o campo que mudou · esconde o restaurar de %s, que a policy de escrita barra … |
| `src/components/settings/SettingsStatusTabs.test.tsx` | 11 | SettingsGeneralTab — status real · mostra verificacao quando desatualizado · mostra o resultado real do health-check · nunca afirma conexao quando o health-check falha … |
| `src/components/technical-assistant/TechnicalTelemetryPanel.test.tsx` | 11 | TechnicalTelemetryPanel — saúde real da manutenção · não exibe infraestrutura inventada · mostra as contagens reais e a data da última manutenção · alerta crítico tem prioridade sobre preventiva atrasada … |
| `src/features/notifications/hooks/useNotifications.test.ts` | 11 | useNotifications · should fetch and transform notifications correctly · should handle unread count · nao mostra avisos da conta anterior ao trocar de sessao … |
| `src/lib/utils.test.ts` | 11 | merges tailwind classes and dedupes conflicts · safeParseInt · parses common integer strings · returns fallback for invalid/empty input … |
| `src/pages/AuthPage.mfaBlocked.test.tsx` | 11 | AuthPage: 2FA sem desafio possivel (etapa 032) · mostra saida explicita em vez de navegar quando nao ha fator TOTP verificado · mostra saida explicita quando a consulta de fatores falha · tentar novamente reconsulta pelo hook compartilhado … |
| `src/test/edgeFunctionsConfig.test.ts` | 11 | supabase/config.toml — nenhuma function sem entrada · as 3 functions que o audit apontou agora tem secao com verify_jwt = true · toda pasta de function tem secao [functions.x] com verify_jwt explicito · cada uma das 3 secoes novas vem com comentario explicando a escolha … |
| `src/test/navMetrics.test.ts` | 11 | A.23.19 — sequência de voltas (usuário preso) · emite nav.back.streak exatamente na terceira volta seguida · pageview zera a sequência, então voltas depois de navegar não contam como presas · sem DSN não emite evento nem breadcrumb, mas a sequência continua contando … |
| `src/test/retryBackoffAdvanced.test.ts` | 11 | retryWithBackoff — advanced scenarios · returns immediately on first success · retries up to maxRetries times then throws · stops retrying when isRetryable returns false … |
| `src/test/retryWithBackoff.test.ts` | 11 | retryWithBackoff · resolves immediately on first success · retries after failure and eventually succeeds · throws after exhausting all retries … |
| `supabase/functions/_shared/publicRateGuard.test.ts` | 11 | furo 1 ANTES: 300 requisições forjadas passam todas e gravam 300 linhas · furo 1 DEPOIS: o IP do ingress colapsa os 300 buckets em um e o teto corta na 121ª · getClientIp ignora o primeiro IP do XFF e cai em x-real-ip · furo 2 ANTES: 300 requisições do mesmo IP = 300 RPCs (uma ida ao banco por requisição) … |
| `scripts/ci/check-auth-reset-config.test.mjs` | 10 | check-auth-reset-config (etapa 297) · le site_url e a lista de enderecos extras da secao [auth] · le array multilinha de additional_redirect_urls · passa quando a allowlist so existe no array multilinha … |
| `src/components/abc/ABCCatalogManagerDialog.test.tsx` | 10 | ABCCatalogManagerDialog · cria atividade com nome e direcionador escolhidos na tela · não grava atividade sem direcionador, que o cálculo lançaria como quantidade 1 · carrega a atividade no formulário para renomear e salva com o id … |
| `src/components/qrcode/qrPayload.test.ts` | 10 | parseQrPayload · reconhece o cracha de operador gerado por OperatorQRBadgeDialog · reconhece a etiqueta de estoque do QRLabelModal · reconhece a etiqueta de lote gerada pelo LotQRCode … |
| `src/components/shortcuts/KeyboardShortcuts.atalhos.test.tsx` | 10 | KeyboardShortcuts — atalho registrado pela tela (A.8.40) · a tecla registrada dispara a acao · KeyboardShortcuts — Esc fecha a camada aberta (A.18.91/A.18b.1) · Esc dispensa o dialog aberto em vez de nao fazer nada … |
| `src/components/technical-assistant/jobMentions.test.ts` | 10 | extrairMencoesDeOS · encontra a OS citada por numero, com e sem o simbolo # · ignora numero que nao corresponde a nenhuma OS aberta · deduplica quando a mesma OS aparece varias vezes e aceita zero a esquerda … |
| `src/features/admin/components/audit/AuditDataImportTab.test.tsx` | 10 | AuditDataImportTab · usa o hook preso a uma tabela da whitelist e mostra o estado vazio · oferece apenas as tabelas auditadas como destino · lê o arquivo escolhido chamando parseFile do hook … |
| `src/features/jobs/hooks/useSchedulingData.test.tsx` | 10 | useSchedulingData · mantém as consultas desabilitadas quando não há usuário autenticado · carrega jobs, técnicas, máquinas e perfis quando autenticado · propaga erro do jobsService através de error … |
| `src/features/maintenance/components/CorrigirRegistroAutonomoDialog.test.tsx` | 10 | CorrigirRegistroAutonomoDialog · corrigir o item marcado errado grava as respostas e encerra a abnormalidade do registro · marcar um item como não OK devolve o registro para abnormalidade · medida corrigida para fora da faixa do modelo vira abnormalidade, não  … |
| `src/features/packaging/components/PackagingTaskDetail.test.tsx` | 10 | PackagingTaskDetail — liberar tarefa em espera · coordenador vê a liberação em tarefa on_hold com responsável e envia a observação · operador não vê a liberação e continua esperando o coordenador · em on_hold o formulário de embalagem não destrava a tarefa sem registro … |
| `src/features/production/types/schemas.test.ts` | 10 | machineFormSchema · aceita technique_id em texto, como a coluna do banco · recusa codigo fora do padrao e tecnica em branco · operatorEditSchema … |
| `src/hooks/technical-sheets/productionParams.test.ts` | 10 | sheetParamsSchema · campo vazio vira nulo (limpar parametro grava NULL, nao string vazia) · aceita virgula decimal, normaliza a tela e converte numeros · recusa os mesmos valores que o CHECK do banco … |
| `src/hooks/technical-sheets/useSheetCatalogMutations.test.ts` | 10 | catálogo da ficha técnica: material e categoria de produto · cadastra material novo e invalida a lista [ · cadastra categoria de produto nova e invalida [ · renomeia e não confirma gravação quando a RLS devolve 0 linhas sem erro … |
| `src/hooks/technical-sheets/useTechnicalSheetVersions.test.tsx` | 10 | useTechnicalSheetVersions · lista as versões da ficha com autor resolvido fora do embed · propaga erro de leitura em vez de devolver lista vazia · não consulta sem ficha selecionada … |
| `src/lib/storage.test.ts` | 10 | evidencia gravada no banco (etapa 021) · le o caminho cru gravado pelos registros novos · recupera balde e caminho de uma URL assinada antiga · pede assinatura nova para o caminho gravado … |
| `tests/e2e/jobs.spec.ts` | 10 | Jobs — CRUD and state transitions · calendar page loads with job blocks · quick job drawer opens and closes · job priority filter changes visible jobs … |
| `tests/e2e/packaging.spec.ts` | 10 | Packaging — Acesso anônimo · redireciona para /auth ao acessar /packaging sem sessão · sub-rota inexistente de /packaging sem sessão não expõe conteúdo protegido · Packaging — Abertura via sidebar … |
| `src/components/dashboard/DashboardExport.test.tsx` | 9 | DashboardExport — bibliotecas pesadas fora do carregamento inicial · nao carrega html2canvas nem jspdf ao renderizar · carrega html2canvas so no clique e ainda gera a imagem · carrega jspdf so no clique e ainda salva o PDF … |
| `src/components/navigation/CommandPaletteCommands.test.ts` | 9 | paleta de comandos por papel (etapa 098) · operador não vê telas administrativas na busca rápida · coordenador vê as telas de gestão · sem papel carregado a lista não é truncada (a rota continua sendo a autoridade) … |
| `src/features/admin/components/monitoring/SystemMetricsCard.test.tsx` | 9 | SystemMetricsCard · mostra as contagens do coletor quando o snapshot está fresco · usa traço em vez de zero quando o coletor não conseguiu contar · alerta quando o snapshot mais recente é anterior ao intervalo do coletor … |
| `src/features/admin/hooks/useCronP95Daily.test.ts` | 9 | median · retorna null para amostra vazia · calcula mediana ímpar e par · computeDrift … |
| `src/features/admin/hooks/useErpApiKeys.test.ts` | 9 | useErpApiKeys · gera chave com prefixo e 48 caracteres hexadecimais, sempre diferente · calcula SHA-256 hexadecimal igual ao hashKey da edge function erp-api · lista as chaves e conta apenas as ativas … |
| `src/features/admin/hooks/useSystemMetrics.test.ts` | 9 | useSystemMetrics · busca uma vez na montagem, sem refetch extra do primeiro render · pede nova consulta ao mudar o refreshKey mesmo com o cache preenchido · volta para a tela com o cache preenchido e o primeiro clique ainda consulta … |
| `src/features/auth/services/authService.test.ts` | 9 | AuthService.resetPassword — nao existe de proposito · o servico nao expoe envio direto de e-mail de redefinicao · AuthService.recordLoginAttempt — etapa 058 · manda a senha junto da falha: e a prova de que a tentativa foi real … |
| `src/features/inventory/hooks/useTraceability.componenteInspecao.test.ts` | 9 | useTraceabilityMutations — corrigir e excluir componente e inspeção · updateComponent falha quando nenhuma linha é alterada e não confirma sucesso · updateComponent grava sem enviar lot_id como coluna e confirma com a linha alterada · deleteComponent falha quando nenhuma linha é excluída … |
| `src/features/inventory/types/inventory.schema.test.ts` | 9 | inventoryItemFormSchema (etapa 280) · aceita um cadastro completo · aceita os opcionais vazios · recusa nome com menos de 2 letras e unidade vazia … |
| `src/features/jobs/hooks/useFirstPieceApproval.test.ts` | 9 | usePrimeiraPeca (FAST[17]) · peça pendente é a vigente e não libera a produção · só a peça aprovada libera o fechamento da produção · peça reprovada não é vigente: o operador precisa registrar outra … |
| `src/features/jobs/lib/relatorioPdf.test.ts` | 9 | dadosRelatorioOs · entrega os campos que a edge de relatório consome · dadosRelatorioQualidade · calcula a taxa de qualidade e traduz o checklist … |
| `src/features/notifications/components/VisualToasters.test.tsx` | 9 | areVisualNotificationsEnabled · respeita o opt-out gravado em app-settings-<uid> · fica ligado quando a preferência está ligada, ausente ou corrompida · não lê a chave de outro usuário nem sem identificador … |
| `src/features/packaging/hooks/usePackagingSettings.test.ts` | 9 | computeSla (embalagem) · tarefa aguardando conta o SLA de triagem a partir da criação · entra em aviso ao passar do limite configurado e atrasa em 100% · em embalagem usa o SLA de embalagem e a data de início, não a de criação … |
| `src/features/production/hooks/useProductionLosses.operador.test.tsx` | 9 | useProductionLosses - autoria da perda · grava a perda com o operador logado · resolve o nome do operador em consulta separada · mantem a lista e avisa quando a consulta de perfis falha … |
| `src/hooks/__tests__/useAlertLimits.test.ts` | 9 | normalizarLimites · descarta valores nao numericos e aceita string numerica · devolve objeto vazio para nulo, array ou primitivo · useAlertLimits … |
| `src/lib/excelExport.test.ts` | 9 | excelExport · builds the 3 documented sheets in order: Resumo, Tendência de Produção, Performance Máquinas · Resumo sheet contains the KPI rows with formatted percentages · Tendência de Produção sheet header + one row per productionTrend entry … |
| `src/lib/__tests__/paginacaoKeyset.test.ts` | 9 | cursorDaUltimaPagina · devolve o cursor do ultimo item quando a pagina esta cheia · devolve undefined quando a pagina veio incompleta (fim da lista) · devolve undefined para lista vazia ou limite invalido … |
| `src/test/circuitBreaker.test.ts` | 9 | CircuitBreaker · starts in closed state · opens after failureThreshold failures · throws CircuitOpenError immediately when open … |
| `src/test/dateUtils.test.ts` | 9 | parseDateOnly · parses a date-only string at local midnight (no UTC shift) · keeps the calendar day stable regardless of timezone offset · delegates full timestamps to new Date() … |
| `src/test/inventoryIntelligence.test.ts` | 9 | computeStockCoverage · divide o saldo pelo consumo medio diario da janela · sem consumo no periodo o prazo e null, nao zero · saldo zero com consumo da cobertura zero … |
| `src/test/oeeCalculations.test.ts` | 9 | calculateRealOEE · returns 100% quality when no jobs · calculates standard metrics correctly · floors goodPieces at 0 when lost > produced (data quality issue) … |
| `src/test/recuperacaoSenha.test.ts` | 9 | fluxo de recuperação de senha (etapa 297) · a rota /reset-password está registrada · o pedido de recuperação entra pela solicitação aprovada pelo gestor · existe tela que consome o token da recuperação … |
| `supabase/functions/_shared/authHookSignature.test.ts` | 9 | aceita assinatura valida dentro da janela · aceita segredo sem o prefixo v1,whsec_ · rejeita corpo alterado depois da assinatura · rejeita assinatura feita com outro segredo … |
| `tests/e2e/accessibility.spec.ts` | 9 | Acessibilidade - Sweep axe-core WCAG 2.2 AA · rota ${route} não deve apresentar violações críticas · TraceabilityPage - regiao rolavel alcancavel por teclado · /traceability nao deve ter regiao rolavel inacessivel por teclado … |
| `scripts/ci/check-claude-md-integrity.test.mjs` | 8 | estado íntegro passa, com e sem base explícita, e de qualquer cwd · AGENTS.md ausente ou sem seção obrigatória reprova · wipe do conjunto ou de um arquivo reprova · doc apagado ou esvaziado reprova, inclusive com espaço, acento e .MD no nome … |
| `scripts/ci/check-realtime-publication.test.mjs` | 8 | check-realtime-publication (etapa 298) · acha as tabelas que o app assina de verdade · passa quando todas as assinaturas estao publicadas · reprova assinatura sem publicacao (a falha de 26 de 27 mortas) … |
| `src/components/digital-twin/SupplyChainPanel.test.tsx` | 8 | SupplyChainPanel — estoque crítico · avisa quando a leitura do estoque falha, sem fingir cadeia saudável · ordena pelo déficit contra o mínimo, não pelo estoque absoluto · não exibe fornecedor, ETA nem percentual inventados … |
| `src/components/integrations/Bitrix24SyncPanel.test.tsx` | 8 | Bitrix24SyncPanel sem configuração · mostra  · desabilita testar, importar e reautorizar · não anuncia sincronização automática em nenhum estado … |
| `src/components/integrations/SyncSchedulePanel.test.tsx` | 8 | SyncSchedulePanel — sistemas que dao para agendar · oferece o espelho de cadastros · nao oferece mais o nome legado  · agenda o espelho com a integracao que a funcao do banco aceita … |
| `src/components/kiosk/kioskIndicators.test.ts` | 8 | ritmoDaOs · sem quantidade, prazo ou início não afirma nada · data inválida não vira  · metade do tempo com metade das peças está no ritmo … |
| `src/components/navigation/favoritesStorage.test.ts` | 8 | favoritesStorage · separa a lista por usuario · grava e le apenas a lista do usuario informado · migra a chave antiga sem dono na primeira leitura … |
| `src/components/settings/TwoFactorSetup.espelho.test.tsx` | 8 | TwoFactorSetup — espelho em user_mfa_settings · nao diz  · avisa tambem quando o PostgREST devolve erro na gravacao do espelho · confirma sucesso quando o espelho grava de fato … |
| `src/features/analytics/hooks/useEnergyEscrita.test.ts` | 8 | useEnergy: escrita em energia confirma as linhas afetadas (A.9.10) · corrigir leitura grava e aceita quando o PostgREST devolve a linha · corrigir leitura falha quando nenhuma linha e alterada · excluir leitura falha quando nenhuma linha e removida … |
| `src/features/analytics/hooks/useSPCAlertas.test.ts` | 8 | useSPCMutations.addMeasurement — alerta de ponto fora de controle · avisa na tela quando o alerta de ponto fora de controle nao pode ser gravado · avisa fora de controle quando o alerta e gravado · useSPCMutations.acknowledgeAlert … |
| `src/features/auth/hooks/useAuthenticatorAssuranceLevel.test.tsx` | 8 | useAuthenticatorAssuranceLevel - decisao compartilhada de 2FA (etapa 032) · expoe o fator TOTP verificado que a tela de login sabe desafiar · sem TOTP verificado nao ha fator desafiavel, mas a conta tem fator · erro em listFactors nao vira  … |
| `src/features/jobs/services/jobsService.concorrencia.test.ts` | 8 | jobsService.update — concorrência otimista (etapa 237) · sem marca de versão grava como antes: nenhum filtro por updated_at e nenhum carimbo · com marca de versão filtra por ela e carimba a marca nova · nenhuma linha gravada com a OS ainda existindo = conflito, não sucesso … |
| `src/features/maintenance/components/MaintenanceTypesManagerDialog.test.tsx` | 8 | cadastro de tipo de manutencao no agendamento TPM · coordenador cria um tipo novo pelo modal de agendamento e a lista e invalidada · edicao mantem o id e so muda nome, descricao, intervalo e cor · excluir exige confirmacao antes de apagar … |
| `src/features/maintenance/components/TPMParameterAlerts.test.tsx` | 8 | TPMParameterAlerts — baixa com motivo, evidência e risco · mostra o nível de risco do desvio · risco ausente no banco aparece como não classificado, não como baixo · não grava a baixa sem motivo escrito … |
| `src/features/notifications/hooks/useTPMNotifications.test.ts` | 8 | useTPMNotifications.sendTestNotification · pede o envio de teste real pela ponte autenticada, com canal e destinatários · whatsapp sem provedor falha explícito em vez de fingir envio · sucesso real do provedor marca o teste como entregue … |
| `src/features/packaging/components/PackagingChecklistItemsManager.test.tsx` | 8 | PackagingChecklistItemsManager · não envia item sem texto e avisa o usuário · cria item obrigatório e ativo com o texto digitado · edita o item existente ao clicar na linha, mandando o id … |
| `src/hooks/use-modal-param.test.tsx` | 8 | useModalParam · abre o modal quando a URL traz ?modal=<name> · está fechado sem o param ou com outro nome · setOpen(true) escreve o param e setOpen(false) remove … |
| `src/hooks/use-smart-back.test.tsx` | 8 | useSmartBack · reporta canGoBack=false em deep-link (primeira entrada  · vai para o fallback quando não há entrada interna · usa fallbackTo customizado quando não há entrada interna … |
| `src/hooks/useJobDeepLink.test.tsx` | 8 | useJobDeepLink (A.18.125) · abre a OS indicada na URL · ignora id sem modal=job e id inexistente · escreve e apaga os parametros na URL … |
| `src/hooks/abc/useABCCatalogMutations.test.ts` | 8 | useABCCatalogMutations · cria atividade ativa com o direcionador escolhido · renomeia e troca o direcionador da atividade escolhida · desativa atividade por is_active em vez de apagar o histórico de custo … |
| `src/lib/balanca.test.ts` | 8 | extrairPeso · le o formato Toledo com kg e espacos · le o formato Filizola com virgula decimal · ignora o zero de estabilidade e pega o primeiro peso valido … |
| `src/lib/fetchAllRows.test.ts` | 8 | fetchAllRows (por offset) · junta todas as paginas e para na pagina incompleta · respeita maxRows sem pedir pagina alem do teto · propaga o erro da consulta em vez de devolver lista parcial … |
| `src/lib/spcExport.test.ts` | 8 | spcExport · renders parameter details, capability indices and measurement history when capability is provided · skips the capability section entirely when capability is null · flags out-of-control measurements with the  … |
| `src/pages/NewJobPage.steps.test.tsx` | 8 | NewJobPage - etapas (A.18.131, A.18.132) · bloqueia o avanco e anuncia o primeiro erro · leva o foco ao primeiro campo invalido · nao deixa pular para etapa ainda nao validada … |
| `src/test/bitrix24SyncWriteErrors.test.ts` | 8 | bitrix24-sync nao conta gravacao falhada como sincronizada · pull: insert com erro vai para errors, nao para synced · pull: update com erro vai para errors, nao para synced · pull: um negocio invalido nao interrompe a importacao dos outros … |
| `src/test/cspReportEnvelope.test.ts` | 8 | csp-report/index.ts — nenhuma resposta de erro fora do envelope · importa e usa o helper jsonError de _shared/auth.ts · nao sobrou nenhum JSON.stringify({ error: ... }) na function · nenhuma resposta de erro e montada a mao (new Response com status >= 400) … |
| `src/test/i18nRuntime.test.ts` | 8 | i18n runtime (i18next 27 / react-i18next 18) · resolve traducao padrao pt-BR · interpola variaveis · troca de idioma em runtime … |
| `src/test/routePathMaps.test.ts` | 8 | mapas com chave de rota · so usam caminhos registrados em AppRoutes.tsx · a checagem reprova um mapa com rota inexistente · menus e rotas apontam para o que existe (etapa 299) … |
| `supabase/functions/_shared/bitrixWebhookAuth.test.ts` | 8 | aceita o segredo correto no cabeçalho · recusa chamada sem segredo com 401 · recusa segredo errado no cabeçalho com 401 · aceita o segredo correto em ?token= — único canal do webhook do Bitrix … |
| `supabase/functions/_shared/capacidadeProducao.test.ts` | 8 | fila soma as unidades pendentes por tecnica, nunca negativo · capacidade usa o historico de jobs finalizados: unidades por dia com producao · dias de fila arredonda para cima e zera quando nao ha fila · historico fora da janela nao conta e deixa a tecnica em estimativa … |
| `supabase/functions/_shared/cronAuth.test.ts` | 8 | aceita header x-cron-secret correto · aceita Authorization: Bearer com o segredo · rejeita segredo incorreto com 401 e CORS · rejeita ausência total de credencial quando o segredo existe … |
| `supabase/functions/admin-reset-mfa/index.test.ts` | 8 | admin em aal2 reseta o MFA de outro usuario · coordinator e manager tambem resetam · operator nao reseta (403 PAPEL_INSUFICIENTE) · sem papel nenhum nao reseta … |
| `supabase/functions/external-db-bridge/policy.test.ts` | 8 | tabelas que definem quem e admin e a trilha de auditoria ficam fora · escrita pelo bridge nao e liberada a papel diferente de administrador · leitura continua liberada ao manager · limit e offset sao normalizados para a faixa segura … |
| `supabase/functions/tpm-notifications/agendamento.test.ts` | 8 | severidadeDoPrazo: sem prazo nao notifica · severidadeDoPrazo: prazo vencido e overdue · severidadeDoPrazo: dentro da antecedencia e warning · severidadeDoPrazo: fora da antecedencia nao notifica … |
| `scripts/ci/check-npm-pins.test.mjs` | 7 | extrai versao cravada e ignora range · extrai pacote com escopo e versao pre-release · lock e secao npm sao lidos por versao, nao por specifier · versao cravada fora da faixa do package.json vira problema (defeito da CI de 05/12) … |
| `scripts/ci/session-start.test.mjs` | 7 | fora da nuvem não faz nada · primeira sessão: declara async, instala, constrói e carimba o commit · grafo já carimbado e árvore limpa: nada a fazer · edição não commitada invalida a marca: reconstrói … |
| `src/components/a11y/ScrollableRegionFocusGuard.test.tsx` | 7 | ScrollableRegionFocusGuard · torna a regiao rolavel alcancavel por teclado quando ela transborda · nao adiciona parada de Tab quando existe filho focavel na lista · nao sobrescreve um tabIndex definido pelo componente … |
| `src/components/auth/ProtectedRoute.adminBypass.test.tsx` | 7 | ProtectedRoute — bypass de admin e ausencia de flash · admin entra em rota que lista so outro papel · admin entra mesmo quando a permissao exigida seria negada pelo RBAC · o mesmo caso para coordinator (sem o bypass) cai na tela de acesso negado … |
| `src/components/calendar/CalendarTimeline.test.tsx` | 7 | ordem de desenho dos cartoes na linha do tempo (etapa 053) · desenha a OS concluida por baixo da OS ativa que ocupa o mesmo horario · nao eleva no hover a OS concluida, para ela nao roubar o clique da OS ativa · Otimizar Agenda (IA) — A.18b.41 … |
| `src/components/calendar/OptimizationAssistant.test.tsx` | 7 | OptimizationAssistant · aplica o rebalanceamento de verdade ao clicar na sugestao · mostra o estado de carregando e bloqueia o clique durante a aplicacao · nao oferece botao quando nao existe redistribuicao aplicavel … |
| `src/components/calendar/quickJobSchema.test.ts` | 7 | quickJobSchema · aceita um job rápido completo e apara espaços · recusa quantidade não numérica (que virava NaN no insert) · recusa quantidade zero … |
| `src/components/documents/DocumentVersionsDialog.test.tsx` | 7 | DocumentVersionsDialog — histórico de versões · lista a versão atual e as anteriores · falha de leitura não é lida como  · mostra carregando e, sem histórico, diz que está na primeira versão … |
| `src/components/jobs/JobTechnicalSheetLink.test.tsx` | 7 | JobTechnicalSheetLink — a OS abre a ficha com os parametros (RB-081) · mostra a ficha ligada com tinta da biblioteca, tela, rodo, demaos e flash cure · sem ficha ligada diz isso; operador nao ve o controle de ligar · useLinkJobTechnicalSheet … |
| `src/components/knowledge/editor/EditorStepsSection.test.tsx` | 7 | EditorStepsSection — edição de passo · corrigir o texto de um passo chama a mutation com o id e preserva o step_number · sai do modo de edição depois de salvar · cancelar descarta a edição sem chamar a mutation … |
| `src/components/ml/riskTrend.test.ts` | 7 | calcularTendenciaRisco (A.4.84) · sem histórico não afirma tendência · histórico antigo (fora da janela de 24h) é ignorado · risco subiu em relação à última rodada … |
| `src/components/navigation/MobileNavigation.voltar.test.tsx` | 7 | barra inferior mobile — Voltar sempre disponível · fica visível em tela interna mesmo com a página rolada · mantém o auto-esconder onde não existe Voltar (home) · voltando a rolar para cima a barra reaparece na home … |
| `src/components/operator/PreProductionChecklist.test.tsx` | 7 | PreProductionChecklist · rascunho grava completed_at nulo, nao libera a OS e avisa que e so progresso · confirmar com os quatro itens grava completed_at e libera a OS · rascunho ja gravado volta com os itens marcados … |
| `src/components/operators/OperatorGoalsTab.test.tsx` | 7 | OperatorGoalsTab — corrigir e remover meta · coordenador vê o lápis e a lixeira em cada meta · remover pede confirmação antes de apagar · cancelar a confirmação não apaga nada … |
| `src/components/scheduling/StuckJobsPanel.test.tsx` | 7 | StuckJobsPanel — o botao  · nao renderiza nada quando nao ha OS parada · comeca com o modal fechado e sem OS escolhida · clicar em  … |
| `src/components/technical-assistant/ChatArea.test.tsx` | 7 | ChatArea — barra de ações (etapa 084) · sem mensagens, o botão de copiar fica desabilitado · o microfone e o  · sem suporte do navegador, o microfone avisa em vez de sumir … |
| `src/components/technical-assistant/ChatMessage.safety.test.tsx` | 7 | ChatMessage — alerta de valor acima da referencia · nao alerta apenas porque o texto cita 800 mm/s · alerta quando o texto traz valor acima da referencia citada · nao alerta quando o valor esta dentro da referencia … |
| `src/components/technical-assistant/diagnosticParameters.test.ts` | 7 | extrairParametros · extrai pares nome/valor/unidade de uma resposta do assistente · ignora linhas sem unidade conhecida e texto corrido · mantém apenas a última ocorrência de um parâmetro repetido … |
| `src/features/admin/components/integrations/ErpApiKeysPanel.test.tsx` | 7 | ErpApiKeysPanel · mostra o estado vazio quando nao ha chave · traduz a negativa de RLS em mensagem de permissao · lista as chaves e revoga somente depois da confirmacao … |
| `src/features/admin/hooks/useRateLimitLogs.test.ts` | 7 | isBlockedIPActive · conta permanente e validade no futuro como bloqueio ativo · não conta validade vencida, ausente nem IP já desbloqueado · useBlockedIPs … |
| `src/features/analytics/components/executive/ExecutiveNorthStar.test.tsx` | 7 | ExecutiveNorthStar · aponta a técnica com mais OS e compara o OEE medido das máquinas · não inventa números: sem OEE medido, o card de comparação não aparece · não promete tempo de ciclo quando nenhuma OS tem início e fim … |
| `src/features/analytics/hooks/useExecutiveDashboard.kpis.test.ts` | 7 | useExecutiveDashboard — KPIs de manutenção e ciclo · agrega manutenções concluídas, pendentes e downtime dos registros carregados · calcula o ciclo médio pelos tempos reais dos jobs concluídos · zera os agregados sem mentir quando não há registro no período … |
| `src/features/auth/services/classificarErroLogin.test.ts` | 7 | classificarErroLogin (Etapa 255) · erro comum de credencial nao e bloqueio · conta bloqueada depois de 5 tentativas informa o prazo · sem remainingMinutes cai para lockoutMinutes, e sem nenhum fica 0 … |
| `src/features/jobs/hooks/useDragDrop.test.ts` | 7 | horarios livres ao arrastar uma OS (etapa 053) · ignora OS concluida na maquina de destino, no calendario do dia · ignora OS concluida na maquina de destino, no calendario da semana · continua empurrando a OS para depois de uma OS que ainda produz, no calendario do dia … |
| `src/features/jobs/services/kanbanWipLimits.test.ts` | 7 | kanbanWipLimits · aceita a entrada enquanto a coluna esta abaixo do limite · barra a entrada quando a coluna ja esta no limite · nao conta a propria OS que esta sendo movida … |
| `src/features/maintenance/components/AutonomousAbnormalitiesPanel.test.tsx` | 7 | AutonomousAbnormalitiesPanel · lista as ocorrências com máquina, data e observação do operador · ocorrência sem observação não mostra célula vazia · janela sem abnormalidade diz isso, em vez de tabela vazia … |
| `src/features/maintenance/components/AutonomousChecklistForm.test.tsx` | 7 | AutonomousChecklistForm · com uma máquina e um checklist ativos, já mostra os itens sem exigir escolha · medida fora da faixa do modelo é marcada como abnormalidade sem o operador escolher isso · medida dentro da faixa não abre abnormalidade … |
| `src/features/maintenance/components/VirtualSensorPanel.test.tsx` | 7 | VirtualSensorPanel — numero so quando ha medicao · sem leitura, diz que nao ha registro e nao mostra numero nenhum · mostra os valores da ultima leitura, com a origem do dado · leitura simulada aparece marcada como simulada, nao como sensor … |
| `src/features/maintenance/hooks/useAutonomousMaintenance.test.ts` | 7 | avaliarRespostas (A.4.62) · checklist inteiro OK fecha como concluido, sem abnormalidade · um único item anormal marca o registro como abnormalidade · itensObrigatoriosPendentes (A.4.62) … |
| `src/features/maintenance/hooks/useTPMAlertMutations.test.ts` | 7 | useTPMAlertMutations — diagnóstico preditivo · marca a análise por IA como não avaliada quando a edge function devolve erro · não diz  · avisa que a IA ficou de fora mesmo quando alertas por prazo foram gerados … |
| `src/features/maintenance/hooks/useTelemetriaMaquinas.test.ts` | 7 | numeroOuNulo · aceita número e texto numérico vindo do numeric do Postgres · devolve null para ausência e para valor inválido · ultimaLeituraPorMaquina … |
| `src/features/notifications/lib/registrarAssinaturaPush.test.ts` | 7 | registrarAssinaturaPush · grava a inscrição do aparelho em push_subscriptions · reaproveita a inscrição que o navegador já tem em vez de criar outra · cria a inscrição com a chave VAPID quando o aparelho ainda não tem uma … |
| `src/features/packaging/components/PackagingChecklistPanel.test.tsx` | 7 | PackagingChecklistPanel · oferece o cadastro de itens para coordenador · oferece o cadastro de itens para gerente · esconde o cadastro de quem a policy não autoriza … |
| `src/features/packaging/hooks/usePackagingChecklistItems.test.ts` | 7 | usePackagingChecklistItems · lista o catálogo completo, inclusive itens inativos · propaga erro de leitura e registra no logger · insere item novo com label normalizado e ativo por padrão … |
| `src/features/production/lib/studioConsumables.test.ts` | 7 | studioConsumables · casa consumível da ficha com o item de estoque pelo id · casa pelo nome sem acento e sem caixa · não repete o mesmo item vindo de fichas diferentes … |
| `src/features/production/services/oeeCalculations.test.ts` | 7 | calculateRealOEE · treats a finished job with unrecorded production (produced_quantity=null) as zero produced, not as the full ordered quantity · counts a recorded produced_quantity normally, including recorded losses · ignores non-finished jobs entirely … |
| `src/hooks/shift-handover/shiftSchedule.test.ts` | 7 | shiftSchedule (A.8.72) · mantém o padrão de fábrica quando não há configuração · aceita horários configurados e classifica a hora · rejeita turnos desencadeados e volta ao padrão (evita hora em dois turnos) … |
| `src/lib/crossTabSync.test.ts` | 7 | crossTabSync (A.10.13) · entrega ao ouvinte os escopos publicados por outra aba · ignora a mensagem da propria aba (ja invalidou o cache na mutation) · parar de assinar remove o ouvinte … |
| `src/lib/errorMonitoring.test.ts` | 7 | captureException · entrega o erro ao destino externo com o nome do limite · nao envia duas vezes o mesmo erro na janela de duplicidade · nao reenvia o erro que o limite ja mandou por reportException (canal do crashReporting) … |
| `src/lib/excel.test.ts` | 7 | excel helper · objectsToRows · emits a header row followed by data rows in key order · coerces missing/undefined values to null … |
| `src/lib/kioskClaim.test.ts` | 7 | kioskClaim · grava o dono da máquina por aba · libera a posse quando a aba dona sai · permite a aba já dona registrar o nome sem trocar de dono … |
| `src/lib/queryConfig.test.ts` | 7 | shouldRetry (etapa 045) · nao repete consulta que o AppError marcou como nao repetivel · continua repetindo quando o AppError marcou o erro como repetivel · mantem a classificacao por mensagem para erros sem AppError … |
| `src/pages/ArchivedJobsPage.test.tsx` | 7 | ArchivedJobsPage · mostra a OS arquivada com a producao registrada · pagina de verdade: o rodape mostra o total e o corte, nao um teto fixo · falha de leitura pede nova tentativa em vez de afirmar que nada foi arquivado … |
| `src/pages/SPCDashboard.capability.test.tsx` | 7 | SPCDashboard — histórico de capacidade · mostra o estado vazio do histórico e grava a capacidade atual pelo botão da tela · usa o dia LOCAL da medição no período, não o dia em UTC · exibe o último registro persistido quando existe histórico … |
| `src/routes/AppRoutes.permissions.test.ts` | 7 | AppRoutes — permissao exigida por rota · %s exige %s · toda permissao exigida no roteamento existe no catalogo de papeis · coordenador mantem acesso a todas as rotas com gate … |
| `src/test/curvaAbc.test.ts` | 7 | curva ABC de estoque · classifica os cortes de Pareto em 80% e 95% · ordena por valor consumido e acumula o percentual · item sem saída no período entra como C e nao some da lista … |
| `src/test/gestoVoltarPreferencia.test.ts` | 7 | A.18b.7 ? preferencia do gesto de voltar · sem valor salvo, o gesto fica ligado (ninguem perde a funcao) · salvar desligado persiste e ler devolve false · quem esta com a tela aberta recebe o aviso na hora … |
| `src/test/rateLimiter.test.ts` | 7 | RateLimiter · allows requests up to max tokens · refills tokens over time · does not exceed maxTokens on refill … |
| `src/test/syncCadastrosExecucao.test.ts` | 7 | registro da execucao do sync de cadastros · erp-api usa o nome de argumento que a funcao declara · erp-api nao descarta a falha ao registrar a execucao · endpoint do botao  … |
| `src/test/vigiaAcessoNegadoAuditLogMigration.test.ts` | 7 | G15b — o vigia de acesso negado sai de audit_log · a migration existe e derruba o gatilho em public.audit_log · o drop e idempotente e guardado por to_regclass · nao mexe no gatilho de user_roles, que continua valendo … |
| `supabase/functions/_shared/rateLimit.test.ts` | 7 | checkRateLimit returns null when under limit · checkRateLimit returns 429 when at/over limit · checkRateLimit fails open on infra error · checkRateLimit atomic path: allows under limit without legacy insert … |
| `supabase/functions/bitrix24-sync/schemas.test.ts` | 7 | push exige uuid e status da lista · history limita o teto de linhas e cai no default · save-mapping exige os tres campos e trima · delete-mapping aceita id ou o trio completo … |
| `supabase/functions/check-login-lockout/decidirGeobloqueio.test.ts` | 7 | lista negra libera pais sem regra (antes bloqueava) · lista branca barra pais sem regra · pais marcado como bloqueado cai nos dois modos · motivo da regra tem prioridade sobre o texto padrao … |
| `supabase/functions/create-operator/index.test.ts` | 7 | e-mail ja cadastrado: codigo email_exists vira 409 · e-mail ja cadastrado: status 422 basta, mesmo sem codigo · e-mail ja cadastrado: mensagem em ingles basta · Auth fora do ar (5xx) vira 502, nao  … |
| `supabase/functions/tpm-notifications/queueProcessor.test.ts` | 7 | email sem RESEND_API_KEY nao entrega e nao marca sucesso · whatsapp nao tem provedor: falha explicita em vez de falso sucesso · destinatario invalido nao chega ao provedor · envia o e-mail com o destino e o assunto do payload … |
| `tests/e2e/critical-flows.spec.ts` | 7 | Authentication and Authorization Flow · User Login and Dashboard Access · Protected Route Enforcement · User Logout Flow … |
| `scripts/check-trail-writes.test.mjs` | 6 | check-trail-writes · reprova quando um dump antigo recria a policy INSERT da trilha · aprova quando o lockdown e a ultima palavra · ignora policy de escrita em tabela que nao e trilha … |
| `scripts/check-unused-baseline.test.mjs` | 6 | conta só mensagens da regra de variável sem uso · mensagem sem ruleId (erro de parser) não entra na contagem · reprova aumento em relação ao baseline · aceita redução fora do CI (o número cai quando alguém limpa) … |
| `scripts/seed-users.test.mjs` | 6 | falha fechado sem token, sem ref ou com ref fora da lista · trava de produção vale mesmo com espaço ou maiúscula no ref · todos criados ou já existentes: sai 0 · qualquer usuário com erro faz o seed sair 1 … |
| `src/components/digital-twin/MaintenanceAlertsPanel.test.tsx` | 6 | MaintenanceAlertsPanel — painel real do gêmeo digital (etapa 171) · lista o alerta em aberto com máquina, tipo e data · leva ao TPM quando há alerta · não oferece o atalho do TPM quando não há alerta … |
| `src/components/error/RouteErrorBoundary.test.tsx` | 6 | RouteErrorBoundary (A.18.51) · mostra a tela normal quando nada quebrou · troca a tela quebrada por aviso com Voltar e Tentar de novo sem derrubar o app · mudar de rota limpa o erro da rota anterior … |
| `src/components/integrations/Bitrix24SyncHistory.test.tsx` | 6 | Bitrix24SyncHistory — falha da integração não vira estado vazio · mostra o erro da edge function quando a resposta é 403 · mostra o status HTTP quando o corpo do erro não é JSON · mantém o estado vazio quando a resposta é 200 sem registros … |
| `src/components/jobs/ArchivedJobsTab.test.tsx` | 6 | ArchivedJobsTab · lista a OS arquivada lendo archived_jobs e resolve o nome da máquina sem embed · abre o detalhe da OS arquivada com o pacote de filhos · mostra estado vazio quando não há OS arquivada … |
| `src/components/jobs/JobInstructionsTab.documentos.test.tsx` | 6 | JobInstructionsTab — arquivos técnicos · avisa da falha em vez de esconder a seção de arquivos · o botão de tentar de novo relê a lista · sem documento e sem erro, não mostra a seção nem o aviso … |
| `src/components/knowledge/editor/ReferenceImageField.test.tsx` | 6 | ReferenceImageField · envia a imagem para o balde privado e grava o caminho do objeto · mostra o caminho gravado por URL assinada · aceita URL externa antiga sem pedir assinatura … |
| `src/components/layout/sidebar/NavButton.test.tsx` | 6 | NavButton — botão dentro de link (etapas 111/273) · rende um unico <a>, sem <button> aninhado dentro dele · anuncia o rotulo uma unica vez · mantem o layout do botao: inline-flex, nao block … |
| `src/components/machines/MachineFormDialog.test.tsx` | 6 | MachineFormDialog · nao envia nada quando nome, codigo e tecnica estao vazios · nao grava com nome e codigo validos enquanto a tecnica nao for escolhida · rejeita codigo fora do padrao (espaco, acento, simbolo) … |
| `src/components/navigation/commandStorage.test.ts` | 6 | historico da paleta por usuario (A.18.145) · monta chave com o id do usuario · um usuario nao le o historico do outro · migra a chave antiga na primeira leitura … |
| `src/components/operators/GoalsHistoryCard.metas.test.tsx` | 6 | GoalsHistoryCard — editar e excluir meta (item 23) · oferece editar e excluir em cada meta listada · oferece editar e excluir na meta do período em vigor · salva o novo alvo pelo modal de edição … |
| `src/components/shift/OccurrencesPanel.fotos.test.tsx` | 6 | fotos na ocorrência de turno · anexa a foto e grava o caminho em photos no insert · recusa arquivo que não passa pelos magic bytes e não grava foto · exibe as fotos gravadas na ocorrência da lista … |
| `src/components/technical-assistant/lerDocumento.test.ts` | 6 | A.11.29 — leitura do documento anexado · lê o conteúdo de um arquivo de texto, não só o nome · trunca no limite aceito pela edge function · extrai o texto de um PDF com texto selecionável … |
| `src/components/traceability/BlockchainIntegrityCard.test.tsx` | 6 | BlockchainIntegrityCard - A.6.16/17/18 · nao mostra hash, latencia nem SLA escritos no codigo · nao afirma integridade antes de conferir · verifica pela RPC real e mostra o resultado conferido … |
| `src/contexts/ReauthContext.test.tsx` | 6 | ReauthProvider · não prossegue com senha incorreta (etapa 233) · confere a senha sem trocar a sessão do cliente compartilhado (etapa 233) · mantém a confirmação para o mesmo operador sem novo login (etapa 233) … |
| `src/features/admin/components/BusinessConfigCard.test.tsx` | 6 | BusinessConfigCard · grava no banco o limite de qualidade que o gestor alterou · mescla a jornada para nao apagar extended_end · recusa valor fora da faixa sem chamar o banco … |
| `src/features/admin/components/security/BlockedIPsPanel.test.tsx` | 6 | BlockedIPsPanel · conta como ativo só o bloqueio que o login realmente barra · lista o vencido na aba Expirados com a data de validade · mostra o estado vazio quando nenhum bloqueio está valendo … |
| `src/features/admin/components/security/SecurityOverviewCard.test.tsx` | 6 | SecurityOverviewCard (etapa 066) · não dá pontos nem aprova itens sem verificação na conta nova · aprova e pontua só o que foi verificado de verdade · marca a verificação de senha como não verificada em qualquer conta … |
| `src/features/admin/hooks/useCronHealthHistory.test.ts` | 6 | percentile (R-7) · retorna null para amostra vazia · retorna o único valor quando há uma amostra · interpola linearmente entre posições … |
| `src/features/analytics/hooks/useBackupFreshness.test.ts` | 6 | useBackupFreshness · entrega as tabelas que ficaram de fora na última execução · lê a execução mais recente, e só ela · trata execução sem truncamento como cópia completa … |
| `src/features/analytics/lib/biJobEfficiency.test.ts` | 6 | rendimento por OS no BI (etapa 071) · calcula a partir das peças produzidas e perdidas · dá valores diferentes para perdas diferentes · nunca devolve um número fixo de exemplo … |
| `src/features/jobs/hooks/useJobs.realtime.test.tsx` | 6 | useJobs — Realtime invalidation · refetches when a Realtime postgres_changes event arrives · agrupa a rajada de eventos de tempo real numa unica releitura · um evento gera uma unica releitura com 4 consumidores montados … |
| `src/features/jobs/hooks/usePreProductionChecklist.test.tsx` | 6 | usePreProductionChecklist na aba de qualidade · marca como incompleto o checklist sem completed_at · marca como concluído quando completed_at existe · mostra estado vazio quando a OS não tem checklist … |
| `src/features/maintenance/components/ChecklistManager.test.tsx` | 6 | ChecklistManager — salvar nova versão de checklist já usado · delete recusado com 23503 mostra a causa e não duplica os itens · item com resposta registrada não entra no delete e o checklist salva · item sem resposta é apagado normalmente … |
| `src/features/maintenance/components/ExecutionRecordView.auditTrail.test.tsx` | 6 | ExecutionRecordView — histórico de alterações da execução TPM · mostra quem mudou o status, o valor anterior e o novo · mantem a observacao reescrita visivel mesmo sem o nome do autor · avisa quando nao ha alteracao registrada … |
| `src/features/maintenance/components/TPMNotificationLogs.test.tsx` | 6 | TPMNotificationLogs · distingue canal sem provedor de falha de entrega · mostra a severidade em portugues e nunca o valor cru · filtra pela severidade em portugues que o usuario ve na tela … |
| `src/features/maintenance/components/TPMReports.test.tsx` | 6 | TPMReports — ZIP de auditoria · inclui as fotos de maintenance_item_responses e tpm_execution_alerts · conta como falha a evidência que não conseguiu URL assinada · avisa em vez de dizer sucesso quando não há nenhuma evidência … |
| `src/features/maintenance/lib/executionDraft.test.ts` | 6 | executionDraft · guarda e devolve o preenchimento da mesma execucao · nao mistura execucoes diferentes · descarta rascunho com mais de ${DRAFT_MAX_AGE_DAYS} dias … |
| `src/features/maintenance/lib/monitoramentoAtivo.test.ts` | 6 | linhasMonitoramento · sem previsao e sem metrica todas as linhas dizem sem dados · risco alto vira alerta nas linhas de vibracao e termica · OEE baixo deixa o monitor energetico em alerta … |
| `src/features/maintenance/lib/severidadeTpm.test.ts` | 6 | rotuloSeveridade · traduz as quatro severidades configuraveis para PT-BR · traduz as severidades que so aparecem no historico de envios · traduz as severidades enfileiradas pelos gatilhos do banco … |
| `src/features/maintenance/utils/maquinaPreditiva.test.ts` | 6 | A.4.83 — máquina da aba preditiva · respeita a máquina escolhida no seletor · cai para a primeira quando nada foi escolhido · cai para a primeira quando a escolhida saiu da lista … |
| `src/features/notifications/hooks/useTpmNotificationTest.test.ts` | 6 | useTpmNotificationTest · manda o canal e a máquina para a ponte e devolve o envio bem-sucedido · não vira sucesso quando o canal não tem provedor configurado · lê o código do envelope de erro quando a ponte responde 4xx/5xx … |
| `src/features/notifications/hooks/useWebPushNotifications.test.tsx` | 6 | useWebPushNotifications — desativar · avisa quando o servidor não apagou a inscrição — push continuaria chegando · desativa de verdade quando o servidor confirma · useWebPushNotifications — teste de notificação … |
| `src/features/packaging/components/PackagingGeneralSettingsCard.test.tsx` | 6 | PackagingGeneralSettingsCard · mostra a regra do banco e grava prazo, alerta, tipos e motivos editados · sem linha no banco, avisa e o primeiro salvamento insere a regra · operador não grava: campos e botão ficam desabilitados … |
| `src/features/packaging/hooks/usePackagingTask.tempoReal.test.ts` | 6 | usePackagingTask — defeitos em tempo real · assina packaging_defects filtrando pela tarefa aberta · defeito registrado por outra pessoa entra na lista sem recarregar a tela · sem tarefa selecionada nao assina nenhuma tabela … |
| `src/features/production/hooks/useOperatorRankings.test.ts` | 6 | useOperatorRankings · mostra só o período corrente, com um único 1º lugar · filtra pela janela do período corrente e a expõe para a tela · usa a janela do dia quando o ranking é diário … |
| `src/hooks/use-filter-params.test.tsx` | 6 | useFilterParams (A.18.47) · devolve os padroes quando a URL nao tem filtro · le cada filtro da URL · grava o filtro e remove a chave quando volta ao padrao … |
| `src/hooks/use-haptic-feedback.test.tsx` | 6 | useHapticFeedback — preferência do usuário (A.18.111) · vibra por padrão quando o usuário nunca escolheu · não vibra quando a preferência está desligada · desligar pelo setEnabled persiste a escolha e para de vibrar … |
| `src/hooks/use-tab-param.test.tsx` | 6 | useTabParam (A.18.44) · usa a aba padrao quando a URL nao tem ?tab= · respeita o ?tab= da URL quando o valor existe · cai na aba padrao quando o ?tab= e invalido … |
| `src/hooks/useFormDraft.test.tsx` | 6 | useFormDraft (A.18.122) · restaura o rascunho salvo para o mesmo usuario · nao vaza rascunho entre usuarios diferentes · apaga o rascunho quando nao ha conteudo ou apos limpar … |
| `src/hooks/technical-sheets/useChecklistProgress.test.tsx` | 6 | useChecklistProgress (A.12.3) · le o progresso gravado no banco para o usuario · banco vazio prevalece sobre o cache do navegador (nao ressuscita item) · marcar item grava so a linha do proprio usuario … |
| `src/hooks/technical-sheets/useRegisterSheetView.test.ts` | 6 | useRegisterSheetView · incrementa o contador da ficha aberta · conta uma vez por ficha, mesmo com re-render · conta de novo ao abrir outra ficha … |
| `src/hooks/technical-sheets/useTechnicalSheetStatus.test.ts` | 6 | useTechnicalSheetStatus · publica a ficha gravando status published na linha certa · invalida as queries da ficha para a tela sair de rascunho · marca revisão gravando review_needed … |
| `src/lib/csvSafety.test.ts` | 6 | sanitizeCsvCell · prefixes a leading = with a quote (formula injection) · prefixes a leading + - @ with a quote · prefixes a leading tab or carriage return (used to smuggle a formula past naive checks) … |
| `src/lib/dateUtils.test.ts` | 6 | parseDateOnly · interpreta data pura como meia-noite local · devolve null para entrada vazia ou invalida · formatDateOnly … |
| `src/lib/format.test.ts` | 6 | formatarMoeda · usa separador de milhar e virgula decimal do pt-BR · respeita o numero de casas pedido · nao quebra com valor ausente … |
| `src/lib/navHierarchy.test.ts` | 6 | paiDaRota · devolve o grupo da rota filha em vez do painel inicial (G24) · aplica a regra mais especifica primeiro · nao devolve o proprio caminho (viraria voltar inerte) … |
| `src/lib/productionLotProgress.test.ts` | 6 | atualizarLotesDaOS (A.6.28/A.6.29) · grava o produzido no unico lote da OS · nao passa do tamanho do lote · nao mexe quando a OS tem mais de um lote (nao da para dividir sem inventar) … |
| `src/lib/routeLabels.test.ts` | 6 | routeLabels · lê as rotas declaradas em AppRoutes · toda rota com tela tem rótulo (A.18.32/A.18.33) · normaliza barra final … |
| `src/pages/ExecutiveDashboard.goal.test.tsx` | 6 | ExecutiveDashboard — meta salva de verdade (etapa 197) · mostra a meta vinda de business_config, nao o 85 fixo · sem valor salvo cai na reserva de 85% · salvar grava em kpi_thresholds preservando as outras metas … |
| `src/pages/LogisticsPage.test.tsx` | 6 | LogisticsPage - atalho  · primeira transicao grava actual_delivery · repetir o atalho em envio ja entregue e impossivel e preserva a data original · nao mostra numero inventado na aba de custos … |
| `src/pages/MLPredictionsDashboard.test.tsx` | 6 | MLPredictionsDashboard — estado de erro (etapa 167) · mostra bloco de erro no lugar das previsoes quando a leitura falha · sem erro mantem a tela de previsoes, mesmo sem nenhum risco · MLPredictionsDashboard — versao do modelo … |
| `src/pages/TraceabilityPage.lote.test.tsx` | 6 | TraceabilityPage — criação de lote e etiqueta · o botão  · o botão  · a ação de etiqueta na linha do lote abre o LotLabelPrint … |
| `src/test/agendarSyncCadastrosMigration.test.ts` | 6 | agendar_sync aceita o espelho de cadastros · mapeia cadastros e o nome legado para o snapshot real · nao deixa nenhum caminho apontando para a raiz da erp-api · mantem os horarios da tela e recusa expressao cron arbitraria … |
| `src/test/avisosRankingTurno.test.ts` | 6 | A.10.57 ? aviso de ranking e de turno · o c?lculo do ranking registra o aviso em push_notifications · n?o repete o aviso quando o mesmo per?odo j? foi anunciado · falha do aviso n?o derruba o c?lculo do ranking … |
| `src/test/biCenarioOee.test.tsx` | 6 | Simulador de cenario de OEE · parte do componente que mais limita e calcula o cenario pela definicao A x P x Q · nao calcula cenario quando falta componente medido · Textos do painel de IA … |
| `src/test/calendarioCarregando.test.tsx` | 6 | calendários distinguem carregando de vazio (etapas 199/215) · %s pega isLoadingJobs do hook · %s renderiza o CalendarSkeleton enquanto carrega · %s decide o carregando ANTES do erro e do estado vazio … |
| `src/test/checklistParcialNaoLibera.test.tsx` | 6 | checklist pre-producao: rascunho nao libera a OS · sem nada marcado grava completed_at nulo e NAO chama onComplete · com os quatro itens marcados chama onComplete (OS liberada) · rascunho ja salvo volta como pendente e nao como concluido … |
| `src/test/cspSync.test.ts` | 6 | CSP · mantem o connect-src identico entre vercel.json e index.html · mantem o script-src identico entre vercel.json e index.html · libera o Google Fonts no connect-src (o service worker refaz o pedido via fetch) … |
| `src/test/desativarItemEstoque.test.ts` | 6 | desativar item de estoque (etapa 281) · a migration cria is_active, a trilha de desativacao e o indice parcial · o tipo gerado do Supabase expoe a coluna nos tres blocos · o hook grava is_active junto com a trilha, nao so o booleano … |
| `src/test/dispatchPushPendente.test.ts` | 6 | G18 — despacho de push pendente · o banco chama a edge em mode=dispatch_pending com a service role · só service_role executa a função e o cron roda a cada minuto · a edge só despacha para a service role e reivindica a linha antes de enviar … |
| `src/test/e2eSemTolerancia.test.ts` | 6 | suíte de ponta a ponta não aceita negação como sucesso (etapa 211) · existem specs para examinar · nenhum spec usa uma forma tolerante · quem testa a conta de operador exige a negação explicitamente … |
| `src/test/gestoDeVoltarNaBorda.test.tsx` | 6 | gesto de voltar exige comeco na borda (A.18.153) · ignora arrasto que comecou no meio da tela · volta quando o dedo nasce na borda esquerda · nao acende o estado do gesto quando o dedo nasce no meio da tela … |
| `src/test/idiomaEMovimento.test.ts` | 6 | idioma do documento acompanha a interface (A.18.89) · aplica o idioma pedido no <html> · acompanha a troca de idioma do i18n · movimento reduzido e foco visivel (A.18.56 / A.18.113) … |
| `src/test/jobDeleteTriggerSql.test.ts` | 6 | regra de exclusao de OS com producao (etapa 253 / RN-04) · o gatilho BEFORE DELETE segue ativo em public.jobs e aponta para a funcao · recusa a exclusao de OS com peca produzida ou perdida · recusa a exclusao fora dos status permitidos, na mesma lista que o front usa … |
| `src/test/loginAuditWriter.test.ts` | 6 | login_audit tem escritor (A.16.7) · o gate de login grava a trilha · registra sucesso, falha de senha e bloqueio de IP · o app dispara as ações que produzem a trilha … |
| `src/test/manifestPwa.test.ts` | 6 | manifest PWA · nao trava a orientacao da tela · abre na raiz e instala como app · tem icone grande para o launcher do tablet … |
| `src/test/qualidadeErroLeitura.test.ts` | 6 | QA.295 ? estado de erro de qualidade e inspecoes do lote · o modal le o erro e a recarga do hook de inspecoes · o dashboard de qualidade so aparece quando a leitura deu certo · o modal mostra bloco de erro com nova tentativa … |
| `src/test/realtimePublication.test.ts` | 6 | publicação de tempo real (etapa 298) · toda tabela assinada pelo código tem migration que a publica · a migration da etapa 298 publica password_reset_requests e as 6 feitas pela UI · a checagem reprova tabela assinada sem publicação … |
| `src/test/remocaoDeArquivoNoStorage.test.tsx` | 6 | remocao de arquivo do Storage (foto e documento) · deleteDocument apaga o arquivo do balde antes de apagar a linha · deleteDocument nao apaga a linha nem diz sucesso quando o arquivo fica no servidor · deleteDocument nao diz sucesso quando a RLS barra o DELETE da linha (0 linhas, sem erro) … |
| `src/test/simulationAggregation.test.ts` | 6 | aggregateScenarioResults · soma variantes e vetores de fuzz no mesmo cenário base · não perde resultado: a soma dos grupos é o total de resultados · devolve as categorias zeradas quando não há resultado … |
| … +373 linhas — lista completa em `context.json` | | |

## L. Eventos de webhook tratados (contratos com sistemas externos)

| Evento | Arquivo |
|---|---|
| `dismiss` | `public/sw.js` |
| `Atrasados` | `src/features/analytics/components/bi/BINormalView.tsx` |
| `Finalizados` | `src/features/analytics/components/bi/BINormalView.tsx` |
| `rpc` | `supabase/functions/external-db-bridge/policy.ts` |

## M. Efeitos colaterais (e-mail, SMS, cobrança, fila — não são idempotentes por padrão)

| Chamada | Arquivo |
|---|---|
| `invoke(` | `src/components/integrations/CadastrosEspelhoPanel.tsx` |
| `invoke(` | `src/components/integrations/SyncSchedulePanel.tsx` |
| `invoke(` | `src/components/integrations/WebhooksPanel.tsx` |
| `invoke(` | `src/components/operators/CreateOperatorModal.tsx` |
| `invoke(` | `src/components/operators/EditOperatorModal.tsx` |
| `invoke(` | `src/components/reports/ReportSourcePanel.tsx` |
| `invoke(` | `src/components/settings/PasswordResetRequests.tsx` |
| `invoke(` | `src/components/settings/UserManagement.tsx` |
| `invoke(` | `src/components/settings/useSystemStatus.ts` |
| `invoke(` | `src/components/traceability/ElectronicSignatureDialog.tsx` |
| `invoke(` | `src/features/admin/hooks/useDataExport.ts` |
| `invoke(` | `src/features/admin/hooks/useSecurityEvents.ts` |
| `invoke(` | `src/features/admin/services/integrationsService.ts` |
| `invoke(` | `src/features/analytics/hooks/useMLPredictions.ts` |
| `invoke(` | `src/features/auth/services/authService.ts` |
| `invoke(` | `src/features/inventory/hooks/useInventory.ts` |
| `invoke(` | `src/features/jobs/hooks/useAutoBufferPromotion.ts` |
| `notify` | `src/features/jobs/hooks/usePriorityEscalation.ts` |
| `invoke(` | `src/features/jobs/lib/relatorioPdf.ts` |
| `invoke(` | `src/features/maintenance/components/ExecutionDetailsModal.tsx` |
| `invoke(` | `src/features/maintenance/hooks/useTPMAlertMutations.ts` |
| `notify_tpm_email` | `src/features/maintenance/lib/severidadeTpm.ts` |
| `sendNotification` | `src/features/notifications/components/NotificationIntegrator.tsx` |
| `invoke(` | `src/features/notifications/hooks/useDailySummaryNotifications.ts` |
| `sendNotification` | `src/features/notifications/hooks/useDailySummaryNotifications.ts` |
| `notify` | `src/features/notifications/hooks/useMLPredictionNotifications.ts` |
| `sendNotification` | `src/features/notifications/hooks/useMLPredictionNotifications.ts` |
| `notifyPushOnce` | `src/features/notifications/hooks/useNotifications.ts` |
| `notifyStatusChange` | `src/features/notifications/hooks/useNotifications.ts` |
| `sendNotification` | `src/features/notifications/hooks/usePushNotifications.ts` |
| `invoke(` | `src/features/notifications/hooks/usePushSubscription.ts` |
| `invoke(` | `src/features/notifications/hooks/useTPMNotifications.ts` |
| `notify` | `src/features/notifications/hooks/useTPMNotifications.ts` |
| `sendNotification` | `src/features/notifications/hooks/useTPMNotifications.ts` |
| `invoke(` | `src/features/notifications/hooks/useTpmNotificationTest.ts` |
| `invoke(` | `src/features/notifications/hooks/useWebPushNotifications.ts` |
| `notifyError` | `src/features/production/hooks/useOEEAlerts.ts` |
| `sendNotification` | `src/features/production/hooks/useOEEAlerts.ts` |
| `.add('deeplink-focus-highlight'` | `src/hooks/use-deeplink-focus.ts` |
| `invoke(` | `src/hooks/useDeviceDetection.ts` |
| `invoke(` | `src/hooks/useGamification.ts` |
| `invoke(` | `src/hooks/shift-handover/useShiftHandoverMutations.ts` |
| `notify` | `src/lib/circuitBreaker.ts` |
| `invoke(` | `src/lib/imageCompression.ts` |
| `enqueue(` | `src/lib/logger.ts` |
| `notify` | `src/lib/navHistory.ts` |
| `invoke(` | `src/lib/queryTelemetry.ts` |
| `invoke(` | `src/lib/simulation.ts` |
| `.add('simulate-reduced-motion'` | `src/pages/DesignSystemPage.tsx` |
| `notifyStatusChange` | `src/pages/KioskPage.tsx` |
| `notifyStatusChange` | `src/pages/OperatorView.tsx` |
| `invoke(` | `supabase/functions/_shared/cronAuth.ts` |
| `resend.emails.send` | `supabase/functions/_shared/emailDelivery.ts` |
| `notifyStuckJobs` | `supabase/functions/auto-promote-jobs/index.ts` |
| `resend.emails.send` | `supabase/functions/new-device-alert/index.ts` |
| `notify` | `supabase/functions/send-loss-risk-alert/index.ts` |
| `notify_loss_risk` | `supabase/functions/send-loss-risk-alert/index.ts` |
| `notify` | `supabase/functions/send-push-notification/index.ts` |
| `notify_tpm_email` | `supabase/migrations/20260508115941_72493014-c1ac-4815-aab4-748637090416.sql` |
| `notify_tpm_email` | `supabase/migrations/20260508115950_328ed89c-42c7-404c-9c8f-561ad1d33527.sql` |
| `notify` | `supabase/migrations/20260508144832_765e2d9e-90d4-43dc-99bf-7e072423cd5f.sql` |
| `notify_loss_risk` | `supabase/migrations/20260508144832_765e2d9e-90d4-43dc-99bf-7e072423cd5f.sql` |
| `notify_loss_risk` | `supabase/migrations/20260512213123_cde65308-0c68-43ec-ab86-334d186a3b6d.sql` |
| `notify_tpm_email` | `supabase/migrations/20260512213123_cde65308-0c68-43ec-ab86-334d186a3b6d.sql` |
| `notify_loss_risk` | `supabase/migrations/20260512213154_c63162d3-4250-46dc-8e13-665679808192.sql` |
| `notify_tpm_email` | `supabase/migrations/20260512213154_c63162d3-4250-46dc-8e13-665679808192.sql` |
| `notify_loss_risk` | `supabase/migrations/20260514211713_6529e69c-528c-4d4a-87bb-a27f0fcfd0d7.sql` |
| `notify_tpm_email` | `supabase/migrations/20260514211713_6529e69c-528c-4d4a-87bb-a27f0fcfd0d7.sql` |
| `notify` | `supabase/migrations/20260516172507_1193e061-8bc4-44b8-9cf5-ba855879c3bb.sql` |
| `notify_loss_risk` | `supabase/migrations/20260522195522_6c50b805-300f-485b-ad16-db2df4128e8f.sql` |
| `notify_tpm_email` | `supabase/migrations/20260522195522_6c50b805-300f-485b-ad16-db2df4128e8f.sql` |
| `notify_packaging_defect_critical` | `supabase/migrations/20260723150905_1ffa0b04-7991-41a3-a443-1ca9ee07ce07.sql` |
| `notify_packaging_task_created` | `supabase/migrations/20260723150905_1ffa0b04-7991-41a3-a443-1ca9ee07ce07.sql` |
| `notify_loss_risk` | `supabase/migrations/20261002120000_fix_notify_loss_risk_and_tpm_alerts_rls.sql` |
| `notify_loss_risk` | `supabase/migrations/20261008160000_runtime_config_edge_auth.sql` |
| `notify_loss_risk` | `supabase/migrations/20261019140000_validation_hardening.sql` |
| `notify_loss_risk` | `supabase/migrations/20261203150000_f012_search_path_todos_os_schemas.sql` |
| `notify_loss_risk` | `supabase/migrations/20261204040200_f287_f288_revoke_anon_public_functions.sql` |
| `notify_packaging_defect_critical` | `supabase/migrations/20261204040200_f287_f288_revoke_anon_public_functions.sql` |
| `notify_packaging_task_created` | `supabase/migrations/20261204040200_f287_f288_revoke_anon_public_functions.sql` |
| `notify_tpm_email` | `supabase/migrations/20261204040200_f287_f288_revoke_anon_public_functions.sql` |
| `notify_tpm_email` | `supabase/migrations/20261207140000_g15_liga_vigia_de_acesso_negado.sql` |
| `notify_tpm_email` | `supabase/migrations/20261209130000_notify_tpm_email_avisa_aprovadores.sql` |

## N. Regras citadas em comentários do código

| Comentário | Arquivo |
|---|---|
| `scripts/check-unused-baseline.mjs` (npm run quality:unused). A regra | `eslint.config.js` |
| basta o default: a regra marcava `<td>`/`<th>` de tabelas (o conteúdo | `eslint.config.js` |
| idiomatic pattern for required secrets validated at boot. | `eslint.config.js` |
| exceljs/jszip ficam no chunk dinamico do export; file-saver NAO pode | `vite.config.ts` |
| Background Sync — tag must match registerBackgroundSync() in | `public/sw.js` |
| Env validation must precede every other import — see envGuard.ts. | `src/main.tsx` |
| A.18b.63: mensagens de validacao (zod) no mesmo idioma do produto. | `src/main.tsx` |
| Performance Monitoring (Web Vitals → Sentry apenas quando habilitado) | `src/main.tsx` |
| (promise rejeitada, callback, listener) nao passam por nenhum limite. | `src/main.tsx` |
| mesmo defeito que derruba um limite e sobe ao tratador sai uma vez so. | `src/main.tsx` |
| rolavel. Corrigir caso a caso deixava a regra dependente de alguem lembrar | `src/components/a11y/ScrollableRegionFocusGuard.tsx` |
| * Abre o gerenciador de catalogo; ausente quando a pessoa nao pode gerenciar. */ | `src/components/abc/ABCCostPoolsCard.tsx` |
| * Soft-delete do pool; ausente quando a pessoa nao pode gerenciar. */ | `src/components/abc/ABCCostPoolsCard.tsx` |
| foco mais visivel apenas nesse caso (quem usa mouse nao ve o anel "piscando"). | `src/components/accessibility/AccessibilityProvider.tsx` |
| gravação em `error_logs` deixam de ser código repetido neste limite. | `src/components/auth/AuthErrorBoundary.tsx` |
| AuthProvider) não é o mesmo que "sem permissão". Antes, a rota mandava a | `src/components/auth/ProtectedRoute.tsx` |
| precisam de um fator MFA VERIFICADO — não apenas do desafio de login. | `src/components/auth/ProtectedRoute.tsx` |
| on the permission loader. Redirect to the safest available authenticated route. | `src/components/auth/ProtectedRoute.tsx` |
| Permission gate: when a required permission is defined, the RBAC runtime | `src/components/auth/ProtectedRoute.tsx` |
| - OS parada em buffer abaixo do minimo (alerts de insumo) | `src/components/autonomous/AutonomousEventLog.tsx` |
| Falha de leitura nao pode virar "nenhum evento": mantem a ultima | `src/components/autonomous/AutonomousEventLog.tsx` |
| A.8.61: `.limit(100)` com `ascending: true` devolvia as 100 mensagens MAIS | `src/components/chat/QuickChat.tsx` |
| também conta como urgente, mesmo acima do mínimo. | `src/components/digital-twin/SupplyChainPanel.tsx` |
| mínimo (déficit = min_stock_level - current_stock) e, em caso de empate, | `src/components/digital-twin/SupplyChainPanel.tsx` |
| Regra unica para clique e arrasto: mesma regra do balde | `src/components/documents/DocumentUploadModal.tsx` |
| apenas coordinator, então o manager vê o histórico mas não envia versão. | `src/components/documents/DocumentVersionsDialog.tsx` |
| * Antes cada limite mandava o erro por um canal diferente — o global e o de | `src/components/error/boundaryTelemetry.ts` |
| autenticação iam para o Sentry, o de rota e o de seção gravavam apenas no | `src/components/error/boundaryTelemetry.ts` |
| logger local. Um widget que quebrava fora do limite global não chegava a | `src/components/error/boundaryTelemetry.ts` |
| * Nunca lança: telemetria não pode mascarar o erro original. | `src/components/error/boundaryTelemetry.ts` |
| logger nunca deve derrubar a tela de fallback. | `src/components/error/boundaryTelemetry.ts` |
| * A.18b.38: gravação única em `error_logs` — usada pelo limite global e pelo de | `src/components/error/boundaryTelemetry.ts` |
| Best-effort: falhar aqui nunca deve mascarar o erro original. | `src/components/error/boundaryTelemetry.ts` |
| verdade, e não em toda tela que monta um limite de erro. | `src/components/error/boundaryTelemetry.ts` |
| Pessoal V3). O Fast_Gravacoes_V2 guarda só um espelho somente leitura — um | `src/components/integrations/CadastrosEspelhoPanel.tsx` |
| A0545: a transferencia de local nao tinha gate de permissao — qualquer | `src/components/inventory/WarehouseMap.tsx` |
| no historico de arquivadas", mas nenhuma tela lia `archived_jobs`. Somente | `src/components/jobs/ArchivedJobsTab.tsx` |
| manager gravarem a decisão, e aqui a mesma regra esconde os botões. | `src/components/jobs/FirstPieceApprovalTab.tsx` |
| A quantidade ja chega numero (vem da OS); o resto segue a regra da criacao. | `src/components/jobs/JobDetailsModal.tsx` |
| Determine the bottleneck limit for this specific column if applicable | `src/components/kanban/DroppableColumn.tsx` |
| A.10.30: os limites vem de business_config; este estado guarda apenas os | `src/components/kanban/KanbanAIAdvisor.tsx` |
| A.10.30: o limite de gargalo vem de business_config (compartilhado), nao | `src/components/kanban/KanbanMetricsBar.tsx` |
| modulo calcula, a partir do que a OS ja tem (prazo, quantidade, produzido e | `src/components/kiosk/kioskIndicators.ts` |
| * Retorna `null` quando nao da para afirmar nada: sem quantidade, sem prazo | `src/components/kiosk/kioskIndicators.ts` |
| step_number vai inalterado: corrigir o texto não pode reordenar as instruções. | `src/components/knowledge/editor/EditorStepsSection.tsx` |
| entao nao expira. URLs externas antigas continuam abrindo. | `src/components/knowledge/editor/ReferenceImageField.tsx` |
| deve pedir confirmação de descarte do formulário atrás dele. | `src/components/layout/MainLayout.tsx` |
| Mobile navigation spacer - mesma regra da barra (celular e tablet) */} | `src/components/layout/MainLayout.tsx` |
| Hooks must be called before any conditional returns | `src/components/layout/QuickFavoritesBar.tsx` |
| menu a pessoa esta; a barra lateral marcava o ativo apenas por cor. | `src/components/layout/sidebar/NavButton.tsx` |
| A.8.55: se a leitura do SLA falhou, o selo nao pode dizer 0. | `src/components/layout/sidebar/NavGroupComponent.tsx` |
| segue a mesma regra para não oferecer tela que responde lista vazia. | `src/components/layout/sidebar/sidebarNavConfig.ts` |
| Recolhida, cada item mostra apenas o ícone — o nome só aparece em tooltip, | `src/components/layout/sidebar/sidebarNavConfig.ts` |
| `onOpenChange` fecha o modal: o pai desmonta. O efeito nao pode | `src/components/logistics/CreateShipmentModal.tsx` |
| rastreio/frete de um envio já entregue não pode sobrescrever a data | `src/components/logistics/EditShipmentModal.tsx` |
| A RLS de shipping_providers exige admin/manager; nao oferecemos o cadastro a quem nao pode. | `src/components/logistics/ShippingProviderModal.tsx` |
| que so deve virar parada de Tab quando transbordar. | `src/components/machines/FactoryHeatmap.tsx` |
| * A.4.6: formulário de máquina com validação nos mesmos limites que o banco | `src/components/machines/MachineFormDialog.tsx` |
| Permission Status */} | `src/components/ml/MLNotificationSettings.tsx` |
| Máximo de itens visíveis antes de colapsar em "..." | `src/components/navigation/Breadcrumbs.tsx` |
| Pai sem rota própria: texto apagado — não pode parecer | `src/components/navigation/Breadcrumbs.tsx` |
| Navegador antigo ou sem permissao de area de transferencia. | `src/components/navigation/CopyViewLinkButton.tsx` |
| A.14.8: cabecalho mobile nao pode sair na impressao. | `src/components/navigation/MobileHeader.tsx` |
| A.14.8: a barra de navegacao inferior nao pode sair na impressao. | `src/components/navigation/MobileNavigation.tsx` |
| A.14.8: o botao flutuante de acoes nao pode sair na impressao. */} | `src/components/navigation/MobileQuickActions.tsx` |
| deve mover o scroll. | `src/components/navigation/ScrollRestoration.tsx` |
| alcançar o offset antigo — aceita o máximo alcançável para | `src/components/navigation/ScrollRestoration.tsx` |
| não prender o scroll do usuário até o deadline. Exige | `src/components/navigation/ScrollRestoration.tsx` |
| * A.18.107: em tela interna a barra inferior não pode sumir ao rolar, porque é | `src/components/navigation/mobileNavVisibility.ts` |
| Quiosque não recebe tour: a tela é pública e o operador não pode sair dela. | `src/components/onboarding/SystemOnboarding.tsx` |
| * Sanitiza o payload para garantir que apenas campos permitidos sejam enviados. | `src/components/operator/ProductionRegistrationModal.tsx` |
| Etapa 183 (PERF-07): a validacao por magic bytes roda no arquivo ORIGINAL | `src/components/operator/ProductionRegistrationModal.tsx` |
| a copia local recarimbava o fim sem a regra de retorno de embalagem. | `src/components/operator/ProductionRegistrationModal.tsx` |
| SANITIZAR: garantir que apenas campos permitidos sejam enviados | `src/components/operator/ProductionRegistrationModal.tsx` |
| Acao gravada que a tela nao conhece nao pode derrubar o historico inteiro: | `src/components/operators/OperatorAuditHistory.tsx` |
| Calculate planning efficiency based on deadline adherence and optimization potential | `src/components/planning/PlanningEfficiencyDashboard.tsx` |
| The deadline is the whole scheduled day, so compare against its end. | `src/components/planning/PlanningEfficiencyDashboard.tsx` |
| Deadline Health */} | `src/components/planning/PlanningEfficiencyDashboard.tsx` |
| * Duplica a OS (copia campos sem id/numero). Opcional: aba sem permissao nao recebe. */ | `src/components/planning/pending-queue/PendingJobsView.tsx` |
| Falha ao gravar a trilha nao pode esconder a identificacao: | `src/components/qrcode/QRScanner.tsx` |
| A pagina de estoque exige permissao inventory:read; quem nao | `src/components/qrcode/QRScanner.tsx` |
| , jobs:job_id (order_number, product, client)`).order("scanned_at", { ascending: false }).limit(limit); | `src/components/qrcode/ScanHistory.tsx` |
| render (React refs must only be read/written in effects or handlers). | `src/components/qrcode/ScanHistory.tsx` |
| * A.6.6: o leitor de QR so oferecia `/kanban?os=<numero>`, que apenas | `src/components/qrcode/scanner-links.ts` |
| Uma consulta que falhou nao pode ser anunciada como "Nenhum | `src/components/reports/ReportConfigPanel.tsx` |
| 3b82f6'} required /> | `src/components/settings/TechniqueManagement.tsx` |
| Destino ja atribuido em outro vinculo (UNIQUE(user_id, role)): remover apenas | `src/components/settings/UserManagement.tsx` |
| Troca normal: substitui apenas o vinculo exato sendo alterado (UNIQUE(user_id, role)). | `src/components/settings/UserManagement.tsx` |
| elevado, aplica rate limit e cria Auth + perfil + papel. | `src/components/settings/UserManagement.tsx` |
| Convite cria acesso com papel (inclusive manager): mesma regra da edição. | `src/components/settings/UserManagement.tsx` |
| * Bitrix24: o token OAuth fica em `bitrix24_oauth_tokens` (somente service | `src/components/settings/useSystemStatus.ts` |
| o caminho do objeto, nunca a URL assinada (ela expira). | `src/components/shift/OccurrencesPanel.tsx` |
| A.14.8: o indicador de sequencia de atalhos nao pode sair na impressao. */} | `src/components/shortcuts/KeyboardShortcuts.tsx` |
| num efeito proprio e o registro depende apenas de teclas/descricao/categoria. | `src/components/shortcuts/KeyboardShortcuts.tsx` |
| cair no limite que a propria IA citou no texto (A.11.44). | `src/components/technical-assistant/ChatArea.tsx` |
| Encerra o ditado ao sair da tela (o microfone nao pode seguir gravando | `src/components/technical-assistant/ChatArea.tsx` |
| * Faixas reais das fichas tecnicas (A.11.44): vencem o limite citado no texto. */ | `src/components/technical-assistant/ChatMessage.tsx` |
| explicita no mesmo texto ("limite", "maximo", "referencia"). Sem essa | `src/components/technical-assistant/ChatMessage.tsx` |
| comparacao no texto nao ha como afirmar que algo excedeu limite. | `src/components/technical-assistant/ChatMessage.tsx` |
| de `settings_ranges` mandam; o limite que a IA escreveu no texto nao basta. | `src/components/technical-assistant/ChatMessage.tsx` |
| So compara grandezas da mesma unidade: "12 s" nao excede "limite 8 bar". | `src/components/technical-assistant/ChatMessage.tsx` |
| para inicializar apenas uma vez por sessão. | `src/components/technical-assistant/TechnicalArtifacts.tsx` |
| * Limite do `customKnowledge` na edge function (index.ts:411). */ | `src/components/technical-assistant/lerDocumento.ts` |
| depender do limite que a propria IA escreveu no texto. | `src/components/technical-assistant/parameterLimits.ts` |
| A.6.28: `produced_quantity` era somente leitura — o operador registrava a | `src/components/traceability/LotDetailsModal.tsx` |
| QA.295: falha de leitura nao pode virar "nenhuma inspecao". */} | `src/components/traceability/LotDetailsModal.tsx` |
| A.18.66: alvo de toque mínimo 44px — é a variante usada em tablet | `src/components/ui/button.tsx` |
| When asChild, Slot must receive exactly ONE React element child. | `src/components/ui/button.tsx` |
| "ocupado", nao "travado". Sem isso o leitor de tela anuncia apenas | `src/components/ui/button.tsx` |
| best-effort; nunca deve mascarar o erro original. | `src/components/ui/error-boundary.tsx` |
| A.18b.38 — este limite é o que envolve o app no AppProviders; passa a | `src/components/ui/error-boundary.tsx` |
| descendente focavel ele viola a regra axe scrollable-region-focusable. | `src/components/ui/scroll-area.tsx` |
| solucao do ScrollArea: vira parada de tab apenas quando ha transbordo. | `src/components/ui/table.tsx` |
| quebra com "must be used within TooltipProvider"). Montamos um provider por | `src/components/ui/tooltip.tsx` |
| Um "Studio" aqui é apenas o agrupamento exibido de uma técnica real, tirado | `src/constants/biConstants.ts` |
| e não pode ser cancelado — a confirmação pendente apontaria para a | `src/contexts/DirtyFormContext.tsx` |
| (popstate) não pode ser cancelado; formulários com rascunho | `src/contexts/DirtyFormContext.tsx` |
| Deve ser chamado dentro do provider (MainLayout). | `src/contexts/DirtyFormContext.tsx` |
| troca de conta na mesma aba (quiosque) a janela de 5 minutos não pode | `src/contexts/ReauthContext.tsx` |
| realtime WS is reachable. The handler must be stable (useCallback) so | `src/contexts/WebSocketContext.tsx` |
| * Parâmetros de negócio que o sistema inteiro lê de `business_config` e que | `src/features/admin/components/BusinessConfigCard.tsx` |
| * Tendência de longo prazo (até 365 dias) do p95 de duração por rotina, | `src/features/admin/components/monitoring/CronP95TrendCard.tsx` |
| falta permissao, e nao diagnosticar (falsamente) coleta parada. | `src/features/admin/components/monitoring/SystemMetricsCard.tsx` |
| `.filter` de prazo no fim cobre as duas origens, por isso fecha a lista toda. | `src/features/admin/components/security/BlockedIPsPanel.tsx` |
| liberar e bloquear sem remover a regra (o registro fica para auditoria). | `src/features/admin/components/security/GeoBlockingSettings.tsx` |
| Permission Groups */} | `src/features/admin/components/security/PermissionManager.tsx` |
| parte do catálogo estático (ex.: admin:all, ou uma permissão cadastrada | `src/features/admin/components/security/PermissionMatrix.tsx` |
| Mesma fonte do hasPermission: com fallback estatico, permissao presente | `src/features/admin/components/security/PermissionMatrix.tsx` |
| formulario de quem nao pode usa-lo. | `src/features/admin/components/security/PushNotificationSettings.tsx` |
| Info sobre permissão bloqueada */} | `src/features/admin/components/security/PushNotificationSettings.tsx` |
| * Peso máximo do item. `0` quando o item não é verificável no navegador. */ | `src/features/admin/components/security/SecurityOverviewCard.tsx` |
| Itens não verificáveis no navegador (maxPoints 0) não entram no máximo, | `src/features/admin/components/security/SecurityOverviewCard.tsx` |
| apenas por coordenadores/gestores (RLS). | `src/features/admin/hooks/useCronHealthHistory.ts` |
| O projeto corta em max-rows (~1000) no servidor: pedir .limit(2000) | `src/features/admin/hooks/useCronHealthHistory.ts` |
| degradação de longo prazo, além da janela de 90 dias do histórico bruto. | `src/features/admin/hooks/useCronP95Daily.ts` |
| Quando o limite do navegador corta a exportação, o servidor refaz o mesmo | `src/features/admin/hooks/useDataExport.ts` |
| pedido com limite maior (edge `excel-export`). Falha vira aviso: o arquivo | `src/features/admin/hooks/useDataExport.ts` |
| limit(10000) era inútil: o servidor trunca em max-rows (~1000) antes. | `src/features/admin/hooks/useDataExport.ts` |
| job_status_audit foi descontinuada (somente leitura) por duplicar exatamente | `src/features/admin/hooks/useDetailedAuditTrail.ts` |
| * A tabela guarda apenas o hash SHA-256 da chave — o mesmo valor conferido por | `src/features/admin/hooks/useErpApiKeys.ts` |
| isso como "nenhuma chave emitida" — convidando quem nao pode a criar a | `src/features/admin/hooks/useErpApiKeys.ts` |
| primeira. A permissao autoritativa continua sendo a policy; isto apenas | `src/features/admin/hooks/useErpApiKeys.ts` |
| INSERT apenas: desbloquear um IP e um UPDATE (unblocked_at) e o monitor | `src/features/admin/hooks/useSecurityEvents.ts` |
| Função SECURITY DEFINER que exige apenas um papel ativo — devolve somente | `src/features/admin/hooks/useSystemStatusSummary.ts` |
| * Limite do dia em ISO; `undefined` quando a data esta vazia ou invalida. */ | `src/features/admin/hooks/useWebhookLogs.ts` |
| diria "nenhum webhook recebido" a quem apenas nao tem permissao. A | `src/features/admin/hooks/useWebhookLogs.ts` |
| permissao autoritativa continua sendo a policy. | `src/features/admin/hooks/useWebhookLogs.ts` |
| * Etapa 172: grava a meta do indicador. Sem este callback o painel e somente | `src/features/analytics/components/bi/executive/KPIOverviewTab.tsx` |
| 0.9).toFixed(1)} kW tira a operação da faixa de cobrança de ultrapassagem; o desconto exato depende do contrato com a distribuidora, então o valor só pode ser confirmado na fatura.`, | `src/features/analytics/components/energy/AIEnergyAdvisor.tsx` |
| O onError do hook ja mostra o motivo (sessao expirada, permissao, 0 linhas); | `src/features/analytics/components/energy/EnergyAlertsPanel.tsx` |
| `null` = nenhuma linha de `backup_logs` foi lida, então o frescor não pode | `src/features/analytics/hooks/useBackupFreshness.ts` |
| Data validation helpers | `src/features/analytics/hooks/useBottleneckPrediction.ts` |
| * Limite de pico configurado em Configuracoes > Alertas. */ | `src/features/analytics/hooks/useEnergy.ts` |
| * true quando alguma leitura do periodo passou do limite configurado. */ | `src/features/analytics/hooks/useEnergy.ts` |
| false desativa as consultas (ex.: sem permissao energy:read o RLS | `src/features/analytics/hooks/useEnergy.ts` |
| Sem permissao de ler profiles o nome fica nulo e a tela mostra o aviso | `src/features/analytics/hooks/useEnergy.ts` |
| enabled=false (ex.: sem energy:read) nao deve computar stats com dados | `src/features/analytics/hooks/useEnergy.ts` |
| RLS/permissao negando a leitura (energy:read revogada) produz erro de | `src/features/analytics/hooks/useEnergy.ts` |
| Mesma distincao para o historico de resolvidos: lista vazia nao pode | `src/features/analytics/hooks/useEnergy.ts` |
| Mesma regra da consulta do período: falha propaga em vez de virar "0 pendentes". | `src/features/analytics/hooks/useExecutiveDashboard.ts` |
| Data validation helpers | `src/features/analytics/hooks/useKPIs.ts` |
| Data validation helpers | `src/features/analytics/hooks/useLoadBalancing.ts` |
| Assign jobs to machines with validation | `src/features/analytics/hooks/useLoadBalancing.ts` |
| A.3.27: a capacidade do dia é uma duração (minutos), não um limite de | `src/features/analytics/hooks/useLoadBalancingWithActions.ts` |
| (supabase/functions/_shared/validation.ts): 'predict' caia em 400 e | `src/features/analytics/hooks/useMLPredictions.ts` |
| gravada como "sob controle" com o limite faltando; sem a contagem, a | `src/features/analytics/hooks/useSPC.ts` |
| tela dizia apenas "Medição registrada": o ponto fora de controle | `src/features/analytics/hooks/useSPC.ts` |
| Rule 1: Point outside control limits (already handled in db trigger usually, but good to have) | `src/features/analytics/hooks/useSPC.ts` |
| Rule 2: Seven or more points in a row on one side of the mean | `src/features/analytics/hooks/useSPC.ts` |
| Rule 3: Seven points in a row steadily increasing or decreasing | `src/features/analytics/hooks/useSPC.ts` |
| A.9.100: a regra fala em 7 pontos, mas o loop parava em 6 e o limiar era 6 — | `src/features/analytics/hooks/useSPC.ts` |
| query sem ORDER BY + .limit(1) devolve uma linha em ordem não garantida | `src/features/auth/components/AuthProvider.tsx` |
| falhar (sem SIGNED_IN), a marca não pode sobreviver: um OAuth posterior | `src/features/auth/components/AuthProvider.tsx` |
| não pode re-gatear. Marca o user como admitido aqui mesmo (fora do | `src/features/auth/components/AuthProvider.tsx` |
| verificada, e a sessão recém-emitida não deve entrar. | `src/features/auth/components/AuthProvider.tsx` |
| `ProtectedRoute` must not treat an AAL1 session as fully authenticated when | `src/features/auth/hooks/useAuthenticatorAssuranceLevel.ts` |
| Permission checks | `src/features/auth/hooks/useRBAC.tsx` |
| enabled=false nenhuma rota pede permissao. Ambos nao consultam o banco. | `src/features/auth/hooks/useRBAC.tsx` |
| filtro, permissao marcada como nao concedida continuava valendo. | `src/features/auth/hooks/useRBAC.tsx` |
| falha na consulta). A tela nao pode tratar esse estado como estado real | `src/features/auth/hooks/useRolePermissions.ts` |
| nem deixar editar permissao em cima dele. | `src/features/auth/hooks/useRolePermissions.ts` |
| DELETE barrado pela policy (apenas 'coordinator' em | `src/features/auth/hooks/useRolePermissions.ts` |
| o UNIQUE(role, permission) e o historico do papel nao se perde. | `src/features/auth/hooks/useRolePermissions.ts` |
| A.18.108: o limite de inatividade vem da preferência do usuário (aba | `src/features/auth/hooks/useSessionTimeout.tsx` |
| 429 = rate limit esgotado no gate pré-login. Um IP que saturou o | `src/features/auth/services/authService.ts` |
| bucket de check-login-lockout é exatamente quem a allowlist deve | `src/features/auth/services/authService.ts` |
| sessão já emitida não deve ser revogada só porque a cota acabou. | `src/features/auth/services/authService.ts` |
| campo nao pode simplesmente deixar de contar: sem contagem o bloqueio | `src/features/auth/services/authService.ts` |
| conta bloqueada melhora sozinha com o prazo. | `src/features/auth/services/classificarErroLogin.ts` |
| diferente de "usuário sem papel": o acesso deve oferecer tentar de novo, | `src/features/auth/types/auth.types.ts` |
| * Ausente quando o usuario nao pode gerenciar itens: o lapis nao aparece. */ | `src/features/inventory/components/inventory-page/InventoryCard.tsx` |
| A0545: o rollback nao tinha gate de permissao. A policy de DELETE em | `src/features/inventory/components/inventory-page/InventoryHistoryTable.tsx` |
| O historico cresce sem limite (uma linha por movimentacao). Renderizar tudo | `src/features/inventory/components/inventory-page/InventoryHistoryTable.tsx` |
| Falha na consulta nao pode sair como "historico vazio": o ledger e a | `src/features/inventory/components/inventory-page/InventoryHistoryTable.tsx` |
| Depois de enviar, o reset do formulario nao pode recriar o rascunho vazio. | `src/features/inventory/components/inventory-page/InventoryItemFormModal.tsx` |
| Comparar com os valores iniciais evita que `0` (estoque minimo, preco) | `src/features/inventory/components/inventory-page/InventoryItemFormModal.tsx` |
| nasceu com o rascunho, entao o mount nao pode resetar (A.18.122). | `src/features/inventory/components/inventory-page/InventoryItemFormModal.tsx` |
| nao pode produziria erro de RLS no envio. | `src/features/inventory/hooks/useInventory.ts` |
| O cargo libera o formulario; a permissao `inventory:delete` (que na pratica | `src/features/inventory/hooks/useInventory.ts` |
| Etapa 280: o catalogo era somente leitura — `InventoryPage` trazia o | `src/features/inventory/hooks/useInventory.ts` |
| Validação de segurança: estoque insuficiente | `src/features/inventory/hooks/useInventory.ts` |
| saldo); o rótulo genérico só entra quando não há motivo de negócio. | `src/features/inventory/hooks/useInventory.ts` |
| saldo); o rótulo genérico só entra quando não há motivo de negócio. | `src/features/inventory/hooks/useInventory.ts` |
| F-169: cadastro de transportadoras era somente leitura na UI. | `src/features/inventory/hooks/useLogistics.ts` |
| preenchido, `supplier` e apenas a copia do nome que o trigger mantem. | `src/features/inventory/hooks/useTraceability.ts` |
| * A listagem em conjunto lê no máximo `JOBS_LIST_LIMIT` linhas. Antes, o corte | `src/features/jobs/components/JobsTruncationAlert.tsx` |
| A mutation de arquivar invalida apenas as chaves de `jobs`, entao a OS | `src/features/jobs/hooks/useArchivedJobs.ts` |
| Regra do banco: no máximo uma peça pendente ou aprovada por OS. | `src/features/jobs/hooks/useFirstPieceApproval.ts` |
| Recusa de negocio ja' carrega o motivo exato da RPC: embrulhar em | `src/features/jobs/hooks/useJobs.ts` |
| * Chave própria: a checagem não pode compartilhar cache com `useJobs`. */ | `src/features/jobs/hooks/useJobsTruncation.ts` |
| O limite de WIP era só decorativo: a coluna desenhava "10/10" e o drop | `src/features/jobs/hooks/useKanbanDragDrop.ts` |
| acima da capacidade era aceito. A regra vive em kanbanWipLimits para que | `src/features/jobs/hooks/useKanbanDragDrop.ts` |
| coluna, e nao pode virar `.eq('machines', ...)`. | `src/features/jobs/hooks/usePaginatedJobs.ts` |
| low): a ordem alfabetica nao e' a do negocio, entao ordena pela coluna | `src/features/jobs/hooks/usePaginatedJobs.ts` |
| Runtime validation. `priority_rank` e' coluna gerada so para ordenar: | `src/features/jobs/hooks/usePaginatedJobs.ts` |
| Retorna apenas o registro mais recente; `completed_at` nulo = checklist salvo parcial. | `src/features/jobs/hooks/usePreProductionChecklist.ts` |
| * Etapa 034 (RN-02): a regra e a gravacao ficam no banco | `src/features/jobs/hooks/usePriorityEscalation.ts` |
| Recorte de agenda viva (nao e a regra do banco): check_job_overlap barra | `src/features/jobs/hooks/useSchedulingConflicts.ts` |
| Data validation helpers | `src/features/jobs/hooks/useSmartSequencing.ts` |
| RPC transacional: atualiza apenas os jobs do lote e valida o | `src/features/jobs/hooks/useSmartSequencingWithActions.ts` |
| * Recusa de negocio do arquivamento (OS com embalagem ou remessa em andamento). | `src/features/jobs/services/jobsService.ts` |
| * IDs preservados, com o motivo em linguagem de negócio. */ | `src/features/jobs/services/jobsService.ts` |
| Falha de leitura aqui nao pode travar exclusao legitima: o DELETE abaixo | `src/features/jobs/services/jobsService.ts` |
| Etapa 180 — sem `limit` explicito a resposta vinha truncada no | `src/features/jobs/services/jobsService.ts` |
| Runtime validation with Schema fallback | `src/features/jobs/services/jobsService.ts` |
| deixam de precisar repetir a validacao e nenhum deles fura a regra. | `src/features/jobs/services/jobsService.ts` |
| coordenador/manager não pode roubar a produção do operador | `src/features/jobs/services/jobsService.ts` |
| Recusa de negocio vem do banco com o motivo exato (FG002 embalagem, | `src/features/jobs/services/jobsService.ts` |
| * Limite de WIP por coluna do Kanban. | `src/features/jobs/services/kanbanWipLimits.ts` |
| * Fonte unica: a coluna desenha o mesmo numero que a regra de drop aplica. | `src/features/jobs/services/kanbanWipLimits.ts` |
| nenhum dos dois barrava nada — o limite era apenas decorativo e o drop | `src/features/jobs/services/kanbanWipLimits.ts` |
| * Colunas de fluxo onde o limite barra a entrada. Pausado/atrasado/retrabalho | `src/features/jobs/services/kanbanWipLimits.ts` |
| coluna onde ela ja esta nao pode contar duas vezes contra o limite. | `src/features/jobs/services/kanbanWipLimits.ts` |
| Throw instead of swallowing: a connectivity/RLS failure must not be | `src/features/jobs/services/techniquesService.ts` |
| .loose() apenas na schema de leitura: a consulta de jobs traz relacoes | `src/features/jobs/types/job.schema.ts` |
| Mesmo limite de `quantity`, para quem recebe o valor como texto (campo | `src/features/jobs/types/job.schema.ts` |
| mesma regra: antes havia tres recortes divergentes (esta etapa 055). | `src/features/jobs/types/job.schema.ts` |
| Sem permissao (operador) devolve lista vazia sem quebrar a UI. | `src/features/logistics/hooks/useLogisticsAuditTrail.ts` |
| vê o painel mas não pode salvar. | `src/features/maintenance/components/AutonomousAbnormalitiesPanel.tsx` |
| deve ter de escolher nada: o valor é derivado, não um setState em efeito. | `src/features/maintenance/components/AutonomousChecklistForm.tsx` |
| Fábrica com uma única máquina ativa não deve exigir escolha nenhuma. | `src/features/maintenance/components/AutonomousChecklistTemplatesManager.tsx` |
| so "foto obrigatória ausente" (the same rule approveBatch enforces | `src/features/maintenance/components/BatchApprovalPreviewModal.tsx` |
| Só os itens que este registro respondeu: modelo alterado depois não pode | `src/features/maintenance/components/CorrigirRegistroAutonomoDialog.tsx` |
| Validation Feedback */} | `src/features/maintenance/components/ExecutionRecordView.tsx` |
| de parada e custo são type=number sem limite: dava para concluir com -500 | `src/features/maintenance/components/MaintenanceExecutionModal.tsx` |
| pai, no `onComplete`, que ele deve reenviar por cima do mesmo id. | `src/features/maintenance/components/MaintenanceExecutionModal.tsx` |
| Real-time parameter validation | `src/features/maintenance/components/MaintenanceExecutionModal.tsx` |
| Validação obrigatória de Produto/Técnica (Ficha Técnica) | `src/features/maintenance/components/MaintenanceExecutionModal.tsx` |
| Validação de Requisitos de Qualidade da Ficha Técnica | `src/features/maintenance/components/MaintenanceExecutionModal.tsx` |
| Validação de riscos críticos (Alertas de parâmetros) | `src/features/maintenance/components/MaintenanceExecutionModal.tsx` |
| Sem este aviso o painel mostrava apenas "nenhum log" e o gestor nao tinha como | `src/features/maintenance/components/TPMNotificationLogs.tsx` |
| Falha de leitura nao pode se passar por "nenhum desvio": o painel | `src/features/maintenance/components/TPMParameterAlerts.tsx` |
| * Regra: nenhum valor e inventado. Sem leitura para a maquina, a tela diz que | `src/features/maintenance/components/VirtualSensorPanel.tsx` |
| inverte aqui: `recorded_at desc` + `limit` e o unico jeito de pegar "as N | `src/features/maintenance/hooks/useSensorReadings.ts` |
| * Aceita `useSensorReadings({ machineId, limit })` ou, na forma curta, | `src/features/maintenance/hooks/useSensorReadings.ts` |
| `useSensorReadings(machineId, limit)` (neste caso so consulta com maquina). | `src/features/maintenance/hooks/useSensorReadings.ts` |
| A.4.64: a edge analisa no máximo 10 máquinas por chamada | `src/features/maintenance/hooks/useTPMAlertMutations.ts` |
| Approve batch mutation. Must enforce the same minimum-evidence | `src/features/maintenance/hooks/useTPMAlertMutations.ts` |
| required) — the batch path previously skipped that validation entirely, | `src/features/maintenance/hooks/useTPMAlertMutations.ts` |
| letting records without required evidence get approved when done via | `src/features/maintenance/hooks/useTPMAlertMutations.ts` |
| Single fetch for both validation data (responses/photos) and schedule | `src/features/maintenance/hooks/useTPMApprovalMutations.ts` |
| validation check passed. | `src/features/maintenance/hooks/useTPMApprovalMutations.ts` |
| response row itself — must join through checklist_item_id to read it | `src/features/maintenance/hooks/useTPMApprovalMutations.ts` |
| * Limite do badge quando o espaço é pequeno (mobile usa 9+). */ | `src/features/notifications/components/InAppNotificationBell.tsx` |
| render (React refs must only be read/written in effects or handlers). | `src/features/notifications/components/InAppNotificationWatcher.tsx` |
| render (React refs must only be read/written in effects or handlers). | `src/features/notifications/components/NotificationIntegrator.tsx` |
| * Mostrar apenas uma vez por sessão */ | `src/features/notifications/components/PushNotificationPrompt.tsx` |
| * Prompt flutuante para solicitar permissão de Push Notifications | `src/features/notifications/components/PushNotificationPrompt.tsx` |
| - Permissão negada | `src/features/notifications/components/PushNotificationPrompt.tsx` |
| Só força o re-render que relê a preferência. `storage` dispara apenas | `src/features/notifications/components/VisualToasters.tsx` |
| A.3.29: o limite de carga por máquina configurado era gravado e nunca lido. | `src/features/notifications/hooks/useEfficiencyNotifications.ts` |
| "Buffer baixo" = ocupação passando do Limite de Carga Máquina; "crítico" = passando do Risco de Gargalo. | `src/features/notifications/hooks/useEfficiencyNotifications.ts` |
| A.3.29: so alerta quando a maquina de origem realmente passa do limite | `src/features/notifications/hooks/useEfficiencyNotifications.ts` |
| por isso o `is.null` no `or`. Filtrar no banco, antes do limite, evita | `src/features/notifications/hooks/useNotifications.ts` |
| coleta) mas nao pode inflar o sino, que o lista como lido. | `src/features/notifications/hooks/useNotifications.ts` |
| .select('id') expõe falha silenciosa de RLS (update sem permissão | `src/features/notifications/hooks/useNotifications.ts` |
| Permissão concedida não basta: sem a inscrição salva o servidor não | `src/features/notifications/hooks/usePushNotifications.ts` |
| Request notification permission | `src/features/notifications/hooks/usePushSubscription.ts` |
| Pedir permissão | `src/features/notifications/hooks/useWebPushNotifications.ts` |
| Mesmo padrao de usePushNotifications: o desativar nao pode devolver | `src/features/notifications/hooks/useWebPushNotifications.ts` |
| * Existe porque Notification.requestPermission() sozinho apenas libera o | `src/features/notifications/lib/registrarAssinaturaPush.ts` |
| Policy checklist_items_manage: apenas coordinator ou manager escrevem. | `src/features/packaging/components/PackagingChecklistItemsManager.tsx` |
| Semeia o formulario quando a regra chega (ou muda) no cache, ajustando o | `src/features/packaging/components/PackagingGeneralSettingsCard.tsx` |
| Sem permissão (operador) devolve lista vazia sem quebrar UI | `src/features/packaging/hooks/usePackagingAuditTimeline.ts` |
| em SQL — refazer a regra em RPC criaria uma segunda verdade sobre o SLA. | `src/features/packaging/hooks/usePackagingOverdueCount.ts` |
| ').limit(1).maybeSingle(); | `src/features/packaging/hooks/usePackagingSettings.ts` |
| * Grava a regra geral de embalagem (policy `Staff manage settings`: coordenador, | `src/features/packaging/hooks/usePackagingSettings.ts` |
| N22: a regra "cliente+tecnica > cliente > tecnica > global" morava duplicada | `src/features/packaging/hooks/usePackagingSettings.ts` |
| tarefas que o navegador já sinalizou (atrasada/próxima do limite) e só vale | `src/features/packaging/hooks/usePackagingSlaServer.ts` |
| Teto de tamanho da foto de defeito. E o mesmo limite do balde | `src/features/packaging/services/packagingService.ts` |
| * A.7.3 ? teto explicito da fila de embalagem. Antes de `limit`, a resposta | `src/features/packaging/services/packagingService.ts` |
| Validacao no cliente e conveniencia: quem manda e a restricao do balde. | `src/features/packaging/services/packagingService.ts` |
| validação — o valor devolvido ao formulário é sempre o que o upload deu. | `src/features/packaging/types/defectPhotoRef.ts` |
| Postgres, sem dizer ao operador qual campo ou qual limite. | `src/features/packaging/types/packaging.schema.ts` |
| Data validation helpers | `src/features/production/hooks/useOEE.ts` |
| must be the same job subset (see note above). | `src/features/production/hooks/useOperatorProductivity.ts` |
| nivel de 0 a 100 comparando o estoque atual com o mínimo definido no estoque. | `src/features/production/lib/studioConsumables.ts` |
| * Nível de cada insumo: quanto do estoque cobre o mínimo definido. | `src/features/production/lib/studioConsumables.ts` |
| Abaixo do mínimo = aviso (level reflete a proporção, 0 a 100). | `src/features/production/lib/studioConsumables.ts` |
| Sem mínimo definido, o "cheio" é o próprio estoque atual: mostra 100% | `src/features/production/lib/studioConsumables.ts` |
| … +249 linhas — lista completa em `context.json` | |
