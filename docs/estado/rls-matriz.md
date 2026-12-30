# Matriz RLS: tabela x operação x papel/USING (schema `public`)

**Snapshot:** coleta de 2026-12-24T16:57:36Z (`docs/contexto/supabase/manifest.json` na branch `contexto`, commit
`98507ac58`) · **Fonte:** `policies.md` e `tables.md` do mesmo snapshot (catálogo de produção, não `grep` em
`supabase/migrations/`). Documento de referência: o estado vivo continua na branch `contexto`.

## Contagem

| medida | valor |
|---|---|
| tabelas em `public` | 144 |
| tabelas em `public` sem RLS | 0 |
| tabelas em `public` sem nenhuma policy | 1 (`cadastros_espelho_fontes`: só `service_role` acessa) |
| policies em tabelas de `public` | 398 (SELECT 170, INSERT 60, UPDATE 54, DELETE 30, ALL 84) |
| policies fora de `public` (`storage.objects`, fora desta matriz) | 21 |
| total em `policies.md` | 419 |

## Como ler

- Cada célula lista as policies que valem para a operação (as de `ALL` entram nas quatro colunas), no formato
  `papel:expressão`. Papel: `public` = todos os roles (inclui `anon`), `auth` = `authenticated`, `service` =
  `service_role`.
- `—` = nenhuma policy: `anon` e `authenticated` são negados. `service_role` ignora RLS em qualquer caso.
- SELECT e DELETE mostram a expressão `USING`; INSERT, a `WITH CHECK` (ou a `USING`, numa policy `ALL` sem
  `WITH CHECK`); UPDATE, a `USING` e, quando diferente, `USING→WITH CHECK`.
- `R!` marca policy `RESTRICTIVE` (combinada com `E`); as demais são `PERMISSIVE` (combinadas com `OU`).
- As expressões estão na legenda ao fim. Só muda a escrita em relação ao catálogo:
  `( SELECT auth.uid() AS uid)` vira `auth.uid()` e o `::app_role` é omitido.
- Esta matriz não cobre `GRANT` de tabela nem de coluna (ver `grants.md` do snapshot).

## `app_private.runtime_config` sem RLS: justificativa

A tabela tem RLS desligado e 0 policies, e fica assim por desenho:

1. `tables/app_private/runtime_config.md`: nenhum grant de tabela para `anon`, `authenticated` ou
   `service_role` (seção "Grants": nenhum; `grants.md` também não cita a tabela). Os três roles têm `USAGE` no
   schema `app_private` (`schemas.md`), mas `USAGE` não dá acesso a linhas.
2. `project-config.md`: o PostgREST só expõe `public,graphql_public`, então a API REST não alcança o schema.
3. O acesso é por `app_private.runtime_config_get(p_key)`, `SECURITY DEFINER` com `search_path` fixo, e
   `functions.md` mostra a coluna "EXECUTE (roles API)" vazia: nenhum role da API pode chamá-la. Quem a usa são
   funções do banco e jobs do `pg_cron`.

RLS ali não acrescentaria barreira contra os roles da API, que já não têm privilégio na tabela. **Rever** se um
dia a tabela ou a função ganhar grant para um role da API, ou se `app_private` entrar nos schemas expostos.

## Matriz

| tabela | RLS | policies | SELECT | INSERT | UPDATE | DELETE |
|---|---|---|---|---|---|---|
| abc_activities | sim | 2 | auth:E1; public:E3 | public:E3 | public:E3 | public:E3 |
| abc_activity_rates | sim | 2 | auth:E1; public:E3 | public:E3 | public:E3 | public:E3 |
| abc_cost_pools | sim | 2 | auth:E1; public:E3 | public:E3 | public:E3 | public:E3 |
| abc_job_costs | sim | 2 | auth:E1; public:E3 | public:E3 | public:E3 | public:E3 |
| archived_jobs | sim | 3 | auth:E5; public:E14 | auth:E5 | auth:E5 | auth:E5 |
| audit_log | sim | 4 | R! public:E9; auth:E32; auth:E5 | R! public:E9; auth:E5 | R! public:E9; auth:E5 | R! public:E9; auth:E5 |
| autonomous_checklist_templates | sim | 3 | auth:E66 | auth:E2 | auth:E2 | — |
| autonomous_maintenance_checks | sim | 3 | auth:E11 | auth:E11 | auth:E51→E64 | — |
| backup_logs | sim | 3 | auth:E5; public:E14 | auth:E5 | auth:E5 | auth:E5 |
| bitrix24_field_mappings | sim | 2 | auth:E1; auth:E3 | auth:E3 | auth:E3 | auth:E3 |
| bitrix24_oauth_states | sim | 1 | public:E9 | public:E9 | public:E9 | public:E9 |
| bitrix24_oauth_tokens | sim | 1 | public:E9 | public:E9 | public:E9 | public:E9 |
| bitrix24_sync_history | sim | 3 | public:E7 | auth:E2 | auth:E2 | — |
| blocked_ips | sim | 2 | public:E3; public:E13 | public:E3 | public:E3 | public:E3 |
| business_config | sim | 3 | auth:E1 | auth:E2 | auth:E2 | — |
| cadastros_espelho | sim | 1 | auth:E12 | — | — | — |
| cadastros_espelho_fontes | sim | 0 | — | — | — | — |
| chat_messages | sim | 3 | auth:E1 | auth:E39 | auth:E39 | — |
| cron_health_history | sim | 3 | auth:E7; auth:E5 | auth:E5 | auth:E5 | auth:E5 |
| cron_p95_daily | sim | 3 | auth:E7; auth:E5 | auth:E5 | auth:E5 | auth:E5 |
| csp_violation_reports | sim | 1 | public:E2 | — | — | — |
| daily_summaries | sim | 2 | auth:E1; auth:E8 | auth:E8 | auth:E8 | auth:E8 |
| dashboard_layouts | sim | 4 | auth:E4; public:E4 | public:E4 | public:E4 | — |
| dashboard_presets | sim | 4 | public:E4 | public:E4 | public:E4 | public:E4 |
| document_versions | sim | 2 | auth:E74; public:E3 | public:E3 | public:E3 | public:E3 |
| edge_health_history | sim | 3 | auth:E7; auth:E5 | auth:E5 | auth:E5 | auth:E5 |
| efficiency_alert_history | sim | 3 | auth:E1 | auth:E2 | auth:E2 | — |
| energy_alerts | sim | 6 | auth:E1; auth:E25 | auth:E17 | auth:E17 | auth:E17; auth:E2 |
| energy_consumption | sim | 5 | auth:E1; auth:E25 | auth:E6 | auth:E6 | auth:E6 |
| energy_targets | sim | 5 | auth:E1; auth:E25 | auth:E6 | auth:E6 | auth:E6 |
| erp_api_keys | sim | 3 | auth:E14; auth:E5 | auth:E14; auth:E5 | auth:E14; auth:E5 | auth:E14; auth:E5 |
| error_logs | sim | 3 | auth:E33; public:E4 | auth:E1 | — | — |
| feature_flags | sim | 2 | auth:E44; auth:E1 | auth:E44 | auth:E44 | auth:E44 |
| first_piece_approvals | sim | 3 | auth:E1 | auth:E76 | auth:E43 | — |
| gamification_rewards | sim | 1 | auth:E50 | — | — | — |
| geo_blocking_logs | sim | 1 | public:E7 | — | — | — |
| geo_blocking_rules | sim | 3 | auth:E2; auth:E7; public:E6 | auth:E2; public:E6 | auth:E2; public:E6 | auth:E2; public:E6 |
| geo_blocking_settings | sim | 3 | auth:E2; auth:E7; public:E6 | auth:E2; public:E6 | auth:E2; public:E6 | auth:E2; public:E6 |
| inventory_items | sim | 2 | auth:E1; auth:E12 | auth:E12 | auth:E12 | auth:E12 |
| inventory_movements | sim | 3 | auth:E1 | auth:E40 | — | auth:E40 |
| ip_allowlist | sim | 2 | public:E3; public:E32 | public:E3 | public:E3 | public:E3 |
| job_status_audit | sim | 2 | R! anon,auth:E9; auth:E7 | R! anon,auth:E9 | R! anon,auth:E9 | R! anon,auth:E9 |
| job_status_history | sim | 1 | auth:E1 | — | — | — |
| jobs | sim | 5 | auth:E35 | public:E8 | auth:E61; public:E8 | public:E8 |
| kpi_alerts | sim | 1 | auth:E13 | — | — | — |
| login_audit | sim | 2 | public:E7; public:E4 | — | — | — |
| login_lockouts | sim | 1 | R! anon,auth:E9 | R! anon,auth:E9 | R! anon,auth:E9 | R! anon,auth:E9 |
| lot_components | sim | 2 | auth:E1; public:E8 | public:E8 | public:E8 | public:E8 |
| lot_movements | sim | 2 | auth:E1 | auth:E1 | — | — |
| lot_quality_inspections | sim | 4 | auth:E1 | auth:E69 | auth:E2 | auth:E2 |
| machine_downtime | sim | 4 | auth:E1 | auth:E70 | auth:E11 | auth:E2 |
| machine_event_audit | sim | 1 | auth:E7 | — | — | — |
| machine_health_metrics | sim | 2 | auth:E1; public:E2 | public:E2 | public:E2 | public:E2 |
| machine_predictions | sim | 2 | auth:E1; public:E2 | public:E2 | public:E2 | public:E2 |
| machine_setting_profiles | sim | 3 | auth:E1 | auth:E6 | auth:E6 | — |
| machines | sim | 2 | auth:E1; auth:E3 | auth:E3 | auth:E3 | auth:E3 |
| maintenance_alerts | sim | 3 | auth:E1 | auth:E2 | auth:E2 | — |
| maintenance_checklist_items | sim | 2 | auth:E1; public:E3 | public:E3 | public:E3 | public:E3 |
| maintenance_checklists | sim | 2 | auth:E1; public:E3 | public:E3 | public:E3 | public:E3 |
| maintenance_item_responses | sim | 4 | auth:E1 | auth:E56 | auth:E2 | auth:E2 |
| maintenance_records | sim | 3 | auth:E1 | auth:E1 | auth:E29 | — |
| maintenance_schedules | sim | 4 | auth:E1; public:E19; public:E3; public:E20 | public:E19; public:E3; public:E20 | public:E19; public:E3; public:E20 | public:E19; public:E3; public:E20 |
| maintenance_sensor_readings | sim | 4 | auth:E78 | auth:E77 | auth:E41 | auth:E79 |
| maintenance_types | sim | 2 | auth:E1; public:E3 | public:E3 | public:E3 | public:E3 |
| materials | sim | 2 | auth:E1; public:E3 | public:E3 | public:E3 | public:E3 |
| new_device_alerts | sim | 3 | public:E4 | auth:E4 | auth:E4 | — |
| operator_achievements | sim | 2 | auth:E1; auth:E6 | auth:E6 | auth:E6 | auth:E6 |
| operator_goals | sim | 2 | auth:E1; public:E3 | public:E3 | public:E3 | public:E3 |
| operator_machines | sim | 2 | auth:E1; public:E3 | public:E3 | public:E3 | public:E3 |
| operator_rankings | sim | 2 | auth:E1; auth:E6 | auth:E6 | auth:E6 | auth:E6 |
| operator_skills | sim | 2 | auth:E1; public:E3 | public:E3 | public:E3 | public:E3 |
| operator_status_audit | sim | 2 | public:E7 | public:E3 | — | — |
| packaging_checklist_items | sim | 2 | auth:E7; auth:E1 | auth:E7 | auth:E7 | auth:E7 |
| packaging_defects | sim | 8 | auth:E60; auth:E15; auth:E73; auth:E5; auth:E2 | auth:E60; auth:E15; auth:E65; auth:E5; auth:E2 | auth:E60; auth:E5; auth:E2 | auth:E60; auth:E5; auth:E2 |
| packaging_settings | sim | 2 | auth:E1; auth:E2 | auth:E2 | auth:E2 | auth:E2 |
| packaging_sla_overrides | sim | 4 | auth:E1 | auth:E2 | auth:E2 | auth:E2 |
| packaging_task_checklist | sim | 2 | auth:E1; auth:E36 | auth:E36 | auth:E36 | auth:E36 |
| packaging_tasks | sim | 7 | auth:E15; auth:E68; auth:E5; auth:E2 | auth:E5; auth:E2 | auth:E15; auth:E38; auth:E5; auth:E2 | auth:E5; auth:E2 |
| password_reset_requests | sim | 3 | auth:E2 | — | auth:E2; auth:E6 | — |
| pre_production_checklists | sim | 3 | auth:E1 | auth:E1 | auth:E1 | — |
| prediction_history | sim | 2 | auth:E1; auth:E6 | auth:E6 | auth:E6 | auth:E6 |
| product_categories | sim | 2 | auth:E1; public:E3 | public:E3 | public:E3 | public:E3 |
| production_inks | sim | 3 | auth:E1 | auth:E6 | auth:E6 | — |
| production_losses | sim | 2 | auth:E1 | auth:E1 | — | — |
| production_lots | sim | 2 | auth:E1; public:E8 | public:E8 | public:E8 | public:E8 |
| profiles | sim | 8 | auth:E49; auth:E48; public:E7; public:E18 | public:E18 | auth:E27; public:E18 | — |
| push_notifications | sim | 4 | public:E4 | auth:E53 | public:E4 | public:E4 |
| push_subscriptions | sim | 1 | public:E4 | public:E4 | public:E4 | public:E4 |
| qr_scan_history | sim | 2 | auth:E1 | auth:E67 | — | — |
| query_telemetry | sim | 2 | auth:E7 | — | — | auth:E3 |
| rate_limit_logs | sim | 1 | public:E7 | — | — | — |
| rate_limit_settings | sim | 2 | public:E3; public:E13 | public:E3 | public:E3 | public:E3 |
| report_templates | sim | 4 | public:E47 | public:E4 | public:E4 | public:E4 |
| reward_redemptions | sim | 4 | auth:E24; public:E4 | public:E4 | auth:E24 | — |
| rls_test_results | sim | 1 | auth:E1 | — | — | — |
| role_permissions | sim | 2 | auth:E35; public:E3 | public:E3 | public:E3 | public:E3 |
| security_events | sim | 1 | public:E7 | — | — | — |
| shift_checklist_templates | sim | 2 | auth:E1; public:E3 | public:E3 | public:E3 | public:E3 |
| shift_handover_checklist | sim | 4 | auth:E1 | auth:E21 | auth:E21 | auth:E2 |
| shift_handovers | sim | 3 | auth:E1 | auth:E71 | public:E52 | — |
| shift_occurrences | sim | 5 | auth:E1 | auth:E22 | auth:E22 | auth:E2 |
| shift_pending_tasks | sim | 6 | auth:E1; auth:E6 | auth:E6; auth:E45 | auth:E6; auth:E26 | auth:E6; auth:E2 |
| shipments | sim | 2 | auth:E1; auth:E12 | auth:E12 | auth:E12 | auth:E12 |
| shipping_providers | sim | 2 | auth:E1; auth:E13 | auth:E13 | auth:E13 | auth:E13 |
| spc_alerts | sim | 2 | auth:E1; auth:E6 | auth:E6 | auth:E6 | auth:E6 |
| spc_capability_history | sim | 2 | auth:E1; public:E2 | public:E2 | public:E2 | public:E2 |
| spc_control_parameters | sim | 2 | auth:E1; public:E8 | public:E8 | public:E8 | public:E8 |
| spc_measurements | sim | 3 | auth:E1 | auth:E1; auth:E11 | — | — |
| sync_agendamentos | sim | 4 | auth:E1; auth:E5 | auth:E5 | auth:E5 | auth:E1; auth:E5 |
| system_metrics | sim | 3 | auth:E5; public:E14 | auth:E5 | auth:E5 | auth:E5 |
| technical_conversations | sim | 4 | public:E4 | public:E4 | public:E4 | public:E4 |
| technical_documents | sim | 2 | auth:E72; public:E8 | public:E8 | public:E8 | public:E8 |
| technical_message_feedback | sim | 4 | auth:E10 | auth:E10 | auth:E10 | auth:E10 |
| technical_messages | sim | 2 | public:E30 | public:E30 | — | — |
| technical_sheet_audit | sim | 1 | auth:E1 | — | — | — |
| technical_sheet_audit_logs | sim | 3 | auth:E62; auth:E5 | auth:E5 | auth:E5 | auth:E5 |
| technical_sheet_checklist_progress | sim | 2 | auth:E10; auth:E54 | auth:E10 | auth:E10 | auth:E10 |
| technical_sheet_favorites | sim | 1 | public:E4 | public:E4 | public:E4 | public:E4 |
| technical_sheet_materials | sim | 2 | auth:E1; public:E3 | public:E3 | public:E3 | public:E3 |
| technical_sheet_steps | sim | 2 | auth:E1; public:E3 | public:E3 | public:E3 | public:E3 |
| technical_sheet_tips | sim | 2 | auth:E1; public:E3 | public:E3 | public:E3 | public:E3 |
| technical_sheet_versions | sim | 2 | auth:E63 | public:E3 | — | — |
| technical_sheets | sim | 3 | auth:E1; auth:E46; public:E3 | public:E3 | public:E3 | public:E3 |
| techniques | sim | 2 | auth:E1; auth:E3 | auth:E3 | auth:E3 | auth:E3 |
| telemetry_traces | sim | 2 | auth:E33 | auth:E1 | — | — |
| tpm_execution_alerts | sim | 4 | auth:E1 | auth:E57 | auth:E2 | auth:E2 |
| tpm_execution_audit_logs | sim | 1 | auth:E1 | — | — | — |
| tpm_execution_parts | sim | 4 | auth:E1 | auth:E58 | auth:E2 | auth:E2 |
| tpm_execution_supplies | sim | 4 | auth:E1 | auth:E59 | auth:E2 | auth:E2 |
| tpm_executions | sim | 4 | auth:E1 | auth:E23 | auth:E23 | auth:E2 |
| tpm_notification_logs | sim | 1 | auth:E1 | — | — | — |
| tpm_notification_queue | sim | 4 | auth:E1 | auth:E1 | auth:E2 | auth:E2 |
| tpm_notification_templates | sim | 2 | auth:E1; public:E7 | public:E7 | public:E7 | public:E7 |
| tpm_notification_templates_published | sim | 2 | auth:E1; auth:E42 | auth:E42 | auth:E42 | auth:E42 |
| tpm_parameter_alerts | sim | 3 | auth:E1; auth:E34 | auth:E34; auth:E20 | auth:E34 | auth:E34 |
| tpm_severity_configs | sim | 4 | auth:E1 | auth:E2 | auth:E2 | auth:E2 |
| user_devices | sim | 4 | public:E4 | auth:E4 | auth:E4 | public:E4 |
| user_favorites | sim | 3 | public:E4 | public:E4 | public:E4 | — |
| user_mfa_settings | sim | 4 | public:E7; public:E4 | public:E4 | public:E4 | — |
| user_notification_settings | sim | 3 | public:E4 | public:E4 | public:E4 | — |
| user_roles | sim | 11 | auth:E19; auth:E28; auth:E37; auth:E55; auth:E4; public:E6; public:E7 | R! auth:E16; auth:E19; auth:E28; auth:E37 | R! auth:E16; auth:E19; auth:E28; auth:E37; auth:E31 | R! auth:E16; auth:E19; auth:E28; auth:E37 |
| webhook_deliveries | sim | 3 | auth:E1; auth:E5 | auth:E5 | auth:E5 | auth:E5 |
| webhook_endpoints | sim | 6 | auth:E1; auth:E5 | auth:E75; auth:E5 | auth:E1; auth:E5 | auth:E1; auth:E5 |
| webhook_logs | sim | 1 | auth:E20 | — | — | — |

## Legenda das expressões

| código | expressão |
|---|---|
| E1 | `has_any_active_role()` |
| E2 | `(app_private.has_role(auth.uid(), 'coordinator') OR app_private.has_role(auth.uid(), 'manager') OR app_private.has_role(auth.uid(), 'admin'))` |
| E3 | `(has_role(auth.uid(), 'coordinator') OR app_private.has_role(auth.uid(), 'admin'))` |
| E4 | `(auth.uid() = user_id)` |
| E5 | `is_staff()` |
| E6 | `app_private.has_role(auth.uid(), 'coordinator')` |
| E7 | `(app_private.has_role(auth.uid(), 'coordinator') OR app_private.has_role(auth.uid(), 'manager'))` |
| E8 | `(has_role(auth.uid(), 'coordinator') OR app_private.has_role(auth.uid(), 'admin') OR (has_role(auth.uid(), 'manager') OR app_private.has_role(auth.uid(), 'admin')))` |
| E9 | `false` |
| E10 | `(user_id = auth.uid())` |
| E11 | `((operator_id = auth.uid()) OR app_private.has_role(auth.uid(), 'coordinator') OR app_private.has_role(auth.uid(), 'manager') OR app_private.has_role(auth.uid(), 'admin'))` |
| E12 | `(app_private.has_role(auth.uid(), 'admin') OR app_private.has_role(auth.uid(), 'manager') OR app_private.has_role(auth.uid(), 'coordinator'))` |
| E13 | `(app_private.has_role(auth.uid(), 'admin') OR app_private.has_role(auth.uid(), 'manager'))` |
| E14 | `(app_private.has_role(auth.uid(), 'manager') OR app_private.has_role(auth.uid(), 'admin'))` |
| E15 | `app_private.has_role(auth.uid(), 'operator')` |
| E16 | `(COALESCE((( SELECT auth.jwt() AS jwt) ->> 'aal'::text), 'aal1'::text) = 'aal2'::text)` |
| E17 | `(app_private.has_role(auth.uid(), 'coordinator') OR app_private.has_role(auth.uid(), 'manager') OR app_private.has_role(auth.uid(), 'operator') OR app_private.has_role(auth.uid(), 'admin'))` |
| E18 | `(auth.uid() = id)` |
| E19 | `app_private.has_role(auth.uid(), 'admin')` |
| E20 | `app_private.has_role(auth.uid(), 'manager')` |
| E21 | `((EXISTS ( SELECT 1 FROM shift_handovers h WHERE ((h.id = shift_handover_checklist.handover_id) AND ((h.outgoing_operator_id = auth.uid()) OR (h.incoming_operator_id = auth.uid()))))) OR app_private.has_role(auth.uid(), 'coordinator') OR app_private.has_role(auth.uid(), 'manager') OR app_private.has_role(auth.uid(), 'admin'))` |
| E22 | `((EXISTS ( SELECT 1 FROM shift_handovers h WHERE ((h.id = shift_occurrences.handover_id) AND ((h.outgoing_operator_id = auth.uid()) OR (h.incoming_operator_id = auth.uid()))))) OR app_private.has_role(auth.uid(), 'coordinator') OR app_private.has_role(auth.uid(), 'manager') OR app_private.has_role(auth.uid(), 'admin'))` |
| E23 | `((technician_id = auth.uid()) OR app_private.has_role(auth.uid(), 'coordinator') OR app_private.has_role(auth.uid(), 'manager') OR app_private.has_role(auth.uid(), 'admin'))` |
| E24 | `(has_role(auth.uid(), 'manager') OR has_role(auth.uid(), 'coordinator'))` |
| E25 | `has_permission('energy:read'::text)` |
| E26 | `((EXISTS ( SELECT 1 FROM shift_handovers h WHERE ((h.id = shift_pending_tasks.handover_id) AND ((h.outgoing_operator_id = auth.uid()) OR (h.incoming_operator_id = auth.uid()))))) OR (completed_by = auth.uid()) OR app_private.has_role(auth.uid(), 'coordinator') OR app_private.has_role(auth.uid(), 'manager') OR app_private.has_role(auth.uid(), 'admin'))` |
| E27 | `((auth.uid() <> id) AND (app_private.has_role(auth.uid(), 'coordinator') OR app_private.has_role(auth.uid(), 'manager')) AND (NOT (EXISTS ( SELECT 1 FROM user_roles ur WHERE ((ur.user_id = profiles.id) AND (ur.role = 'admin'))))))` |
| E28 | `((has_role(auth.uid(), 'coordinator') AND (role = 'operator')) OR app_private.has_role(auth.uid(), 'admin'))` |
| E29 | `((performed_by = auth.uid()) OR (approver_id = auth.uid()) OR app_private.has_role(auth.uid(), 'coordinator') OR app_private.has_role(auth.uid(), 'manager') OR app_private.has_role(auth.uid(), 'admin'))` |
| E30 | `(EXISTS ( SELECT 1 FROM technical_conversations WHERE ((technical_conversations.id = technical_messages.conversation_id) AND (technical_conversations.user_id = auth.uid()))))` |
| E31 | `(app_private.has_role(auth.uid(), 'admin') OR ((app_private.has_role(auth.uid(), 'coordinator') OR app_private.has_role(auth.uid(), 'manager')) AND (role <> ALL (ARRAY['admin', 'manager']))))` |
| E32 | `(app_private.has_role(auth.uid(), 'admin') OR (app_private.has_role(auth.uid(), 'coordinator') OR app_private.has_role(auth.uid(), 'manager')))` |
| E33 | `(app_private.has_role(auth.uid(), 'admin') OR app_private.has_role(auth.uid(), 'coordinator') OR app_private.has_role(auth.uid(), 'manager'))` |
| E34 | `(app_private.has_role(auth.uid(), 'admin') OR app_private.has_role(auth.uid(), 'coordinator'))` |
| E35 | `(app_private.has_role(auth.uid(), 'admin') OR has_any_active_role())` |
| E36 | `(app_private.has_role(auth.uid(), 'coordinator') OR app_private.has_role(auth.uid(), 'manager') OR app_private.has_role(auth.uid(), 'operator'))` |
| E37 | `(app_private.has_role(auth.uid(), 'manager') AND (role <> ALL (ARRAY['admin', 'manager'])))` |
| E38 | `(app_private.has_role(auth.uid(), 'operator') AND ((assigned_to IS NULL) OR (assigned_to = auth.uid())))` |
| E39 | `(auth.uid() = sender_id)` |
| E40 | `(has_any_active_role() AND (user_id = auth.uid()))` |
| E41 | `(has_role(auth.uid(), 'admin') OR has_role(auth.uid(), 'manager') OR (recorded_by = auth.uid()))` |
| E42 | `(has_role(auth.uid(), 'coordinator') OR has_role(auth.uid(), 'manager') OR has_role(auth.uid(), 'admin'))` |
| E43 | `(has_role(auth.uid(), 'coordinator') OR has_role(auth.uid(), 'manager'))` |
| E44 | `(has_role(auth.uid(), 'manager') OR app_private.has_role(auth.uid(), 'admin'))` |
| E45 | `((EXISTS ( SELECT 1 FROM shift_handovers h WHERE ((h.id = shift_pending_tasks.handover_id) AND ((h.outgoing_operator_id = auth.uid()) OR (h.incoming_operator_id = auth.uid()))))) OR app_private.has_role(auth.uid(), 'coordinator') OR app_private.has_role(auth.uid(), 'manager') OR app_private.has_role(auth.uid(), 'admin'))` |
| E46 | `((app_private.has_role(auth.uid(), 'operator') AND (status = 'published'::sheet_status)) OR app_private.has_role(auth.uid(), 'coordinator') OR app_private.has_role(auth.uid(), 'manager') OR app_private.has_role(auth.uid(), 'admin'))` |
| E47 | `((auth.uid() = user_id) OR (is_public = true))` |
| E48 | `((id = auth.uid()) OR app_private.has_role(auth.uid(), 'coordinator') OR app_private.has_role(auth.uid(), 'manager') OR app_private.has_role(auth.uid(), 'admin'))` |
| E49 | `((id = auth.uid()) OR is_staff())` |
| E50 | `((is_active = true) AND has_any_active_role())` |
| E51 | `((operator_id = auth.uid()) OR app_private.has_role(auth.uid(), 'manager') OR app_private.has_role(auth.uid(), 'admin'))` |
| E52 | `((outgoing_operator_id = auth.uid()) OR (incoming_operator_id = auth.uid()) OR (has_role(auth.uid(), 'coordinator') OR app_private.has_role(auth.uid(), 'admin')))` |
| E53 | `((user_id = auth.uid()) OR app_private.has_role(auth.uid(), 'coordinator') OR app_private.has_role(auth.uid(), 'manager') OR app_private.has_role(auth.uid(), 'admin'))` |
| E54 | `((user_id = auth.uid()) OR has_role(auth.uid(), 'admin') OR has_role(auth.uid(), 'manager') OR has_role(auth.uid(), 'coordinator'))` |
| E55 | `((user_id = auth.uid()) OR is_staff())` |
| E56 | `(EXISTS ( SELECT 1 FROM maintenance_records mr WHERE ((mr.id = maintenance_item_responses.record_id) AND (mr.performed_by = auth.uid()))))` |
| E57 | `(EXISTS ( SELECT 1 FROM maintenance_records mr WHERE ((mr.id = tpm_execution_alerts.execution_id) AND (mr.performed_by = auth.uid()))))` |
| E58 | `(EXISTS ( SELECT 1 FROM maintenance_records mr WHERE ((mr.id = tpm_execution_parts.execution_id) AND (mr.performed_by = auth.uid()))))` |
| E59 | `(EXISTS ( SELECT 1 FROM maintenance_records mr WHERE ((mr.id = tpm_execution_supplies.execution_id) AND (mr.performed_by = auth.uid()))))` |
| E60 | `(EXISTS ( SELECT 1 FROM packaging_tasks WHERE ((packaging_tasks.id = packaging_defects.packaging_task_id) AND ((packaging_tasks.assigned_to = auth.uid()) OR app_private.has_role(auth.uid(), 'coordinator')))))` |
| E61 | `(app_private.has_role(auth.uid(), 'admin') OR (app_private.has_role(auth.uid(), 'operator') AND (machine_id IN ( SELECT operator_machines.machine_id FROM operator_machines WHERE (operator_machines.operator_id = auth.uid())))))` |
| E62 | `(app_private.has_role(auth.uid(), 'coordinator') OR app_private.has_role(auth.uid(), 'manager') OR app_private.has_role(auth.uid(), 'admin') OR (EXISTS ( SELECT 1 FROM technical_sheets ts WHERE ((ts.id = technical_sheet_audit_logs.technical_sheet_id) AND (ts.status = 'published'::sheet_status)))))` |
| E63 | `(app_private.has_role(auth.uid(), 'coordinator') OR app_private.has_role(auth.uid(), 'manager') OR app_private.has_role(auth.uid(), 'admin') OR (app_private.has_role(auth.uid(), 'operator') AND (EXISTS ( SELECT 1 FROM technical_sheets ts WHERE ((ts.id = technical_sheet_versions.sheet_id) AND (ts.status = 'published'::sheet_status))))))` |
| E64 | `(app_private.has_role(auth.uid(), 'manager') OR app_private.has_role(auth.uid(), 'admin') OR (operator_id IN ( SELECT c.operator_id FROM autonomous_maintenance_checks c WHERE (c.id = autonomous_maintenance_checks.id))))` |
| E65 | `(app_private.has_role(auth.uid(), 'operator') AND (reported_by = auth.uid()) AND (EXISTS ( SELECT 1 FROM packaging_tasks t WHERE ((t.id = packaging_defects.packaging_task_id) AND ((t.assigned_to IS NULL) OR (t.assigned_to = auth.uid()))))))` |
| E66 | `(app_private.has_role(auth.uid(), 'operator') OR app_private.has_role(auth.uid(), 'coordinator') OR app_private.has_role(auth.uid(), 'manager') OR app_private.has_role(auth.uid(), 'admin'))` |
| E67 | `(auth.uid() = operator_id)` |
| E68 | `(has_any_active_role() AND ((assigned_to IS NULL) OR (assigned_to = auth.uid())))` |
| E69 | `(has_any_active_role() AND ((inspector_id IS NULL) OR (inspector_id = auth.uid())))` |
| E70 | `(has_any_active_role() AND ((operator_id IS NULL) OR (operator_id = auth.uid())))` |
| E71 | `(has_any_active_role() AND ((outgoing_operator_id = auth.uid()) OR (incoming_operator_id = auth.uid()) OR app_private.has_role(auth.uid(), 'coordinator')))` |
| E72 | `(has_any_active_role() AND ((status = 'approved'::text) OR app_private.has_role(auth.uid(), 'coordinator') OR app_private.has_role(auth.uid(), 'manager')))` |
| E73 | `(has_any_active_role() AND (EXISTS ( SELECT 1 FROM packaging_tasks t WHERE ((t.id = packaging_defects.packaging_task_id) AND ((t.assigned_to IS NULL) OR (t.assigned_to = auth.uid()))))))` |
| E74 | `(has_any_active_role() AND (EXISTS ( SELECT 1 FROM technical_documents td WHERE ((td.id = document_versions.document_id) AND ((td.status = 'approved'::text) OR app_private.has_role(auth.uid(), 'coordinator') OR app_private.has_role(auth.uid(), 'manager'))))))` |
| E75 | `(has_any_active_role() AND (criado_por = auth.uid()))` |
| E76 | `(has_any_active_role() AND (registrado_por = auth.uid()) AND (status = 'pendente'::text))` |
| E77 | `(has_role(auth.uid(), 'admin') OR has_role(auth.uid(), 'manager') OR has_role(auth.uid(), 'coordinator') OR (recorded_by = auth.uid()))` |
| E78 | `(has_role(auth.uid(), 'admin') OR has_role(auth.uid(), 'manager') OR has_role(auth.uid(), 'coordinator'))` |
| E79 | `(has_role(auth.uid(), 'admin') OR has_role(auth.uid(), 'manager'))` |
