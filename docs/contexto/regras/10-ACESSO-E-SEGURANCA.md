# 10 · ACESSO E SEGURANÇA — quem pode o quê

> Gerado automaticamente por AI Context Sync v1.3.2 · commit `25a10940d8` · branch `main` · 2026-12-24 18:44 UTC
> Não edite à mão — regras humanas vão em `manual/`.

> Matriz RLS, funções `SECURITY DEFINER` e colunas (tenant, soft delete, PII, dinheiro): **banco real, snapshot de 2026-12-24T16:57:36Z**. Detalhe por tabela/função em `docs/contexto/supabase/`.

## Perfis / roles identificados

`admin`, `assistant`, `coordinator`, `denied`, `g`, `granted`, `manager`, `operator`, `p`, `perm`, `role`, `string`, `target`, `user`

- Tabelas de perfil/permissão: `role_permissions`, `user_roles`
- Colunas de perfil: `rls_test_results.role` (text not null), `role_permissions.role` (app_role not null), `technical_messages.role` (text not null), `user_roles.role` (app_role not null default 'operator'::app_role)
- Claims do JWT usados em políticas/funções: `aal`
- Funções usadas dentro de políticas RLS (a regra real está no corpo delas — veja `docs/contexto/supabase/`): `has_any_active_role`, `has_permission`, `has_role`, `is_staff`

## Configuração de auth (supabase/config.toml)

| Chave | Valor |
|---|---|
| enable_signup | `false` |
| minimum_password_length | `8` |
| site_url | `"https://fast-gravacoes-v2.vercel.app"` |

## Matriz tabela × operação → quem pode (políticas RLS — banco real, snapshot de 2026-12-24T16:57:36Z)

> Como ler: políticas **permissive** da mesma tabela e comando somam-se com **OU**; cada **RESTRICTIVE** é um **E** obrigatório por cima delas (sozinha não libera nada). `USING` filtra a linha existente (SELECT/UPDATE/DELETE); `WITH CHECK` valida a linha nova (INSERT/UPDATE). Em `ALL`/`UPDATE` sem `WITH CHECK` o Postgres usa o `USING` também como `WITH CHECK`.

| Tabela | RLS | SELECT | INSERT | UPDATE | DELETE |
|---|---|---|---|---|---|
| `abc_activities` | enabled | authenticated: has_any_active_role()<br>public: (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | public: WITH CHECK (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | public: USING (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | public: (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) |
| `abc_activity_rates` | enabled | authenticated: has_any_active_role()<br>public: (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | public: WITH CHECK (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | public: USING (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | public: (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) |
| `abc_cost_pools` | enabled | authenticated: has_any_active_role()<br>public: (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | public: WITH CHECK (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | public: USING (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | public: (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) |
| `abc_job_costs` | enabled | authenticated: has_any_active_role()<br>public: (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | public: WITH CHECK (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | public: USING (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | public: (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) |
| `app_private.runtime_config` | disabled | sem RLS | sem RLS | sem RLS | sem RLS |
| `archived_jobs` | enabled | public: (app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))<br>authenticated: is_staff()<br>authenticated: is_staff() | authenticated: WITH CHECK is_staff() | authenticated: USING is_staff() | authenticated: is_staff() |
| `audit_log` | enabled | authenticated: (app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role)))<br>authenticated: is_staff()<br>authenticated: is_staff()<br>**E AINDA EXIGE (RESTRICTIVE)** public: false | authenticated: WITH CHECK is_staff()<br>**E AINDA EXIGE (RESTRICTIVE)** public: WITH CHECK false | authenticated: USING is_staff()<br>**E AINDA EXIGE (RESTRICTIVE)** public: USING false | authenticated: is_staff()<br>**E AINDA EXIGE (RESTRICTIVE)** public: false |
| `autonomous_checklist_templates` | enabled | authenticated: (app_private.has_role(( SELECT auth.uid() AS uid), 'operator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | authenticated: WITH CHECK (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | authenticated: USING (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | — |
| `autonomous_maintenance_checks` | enabled | authenticated: ((operator_id = ( SELECT auth.uid() AS uid)) OR app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | authenticated: WITH CHECK ((operator_id = ( SELECT auth.uid() AS uid)) OR app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | authenticated: USING ((operator_id = ( SELECT auth.uid() AS uid)) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) · WITH CHECK (app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR (operator_id IN ( SELECT c.operator_id FROM autonomous_maintenance_checks c WHERE (c.id = autonomous_maintenance_checks.id)))) | — |
| `backup_logs` | enabled | public: (app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))<br>authenticated: is_staff()<br>authenticated: is_staff() | authenticated: WITH CHECK is_staff() | authenticated: USING is_staff() | authenticated: is_staff() |
| `bitrix24_field_mappings` | enabled | authenticated: has_any_active_role()<br>authenticated: (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | authenticated: WITH CHECK (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | authenticated: USING (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | authenticated: (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) |
| `bitrix24_oauth_states` | enabled | public: false | public: WITH CHECK false | public: USING false | public: false |
| `bitrix24_oauth_tokens` | enabled | public: false | public: WITH CHECK false | public: USING false | public: false |
| `bitrix24_sync_history` | enabled | public: (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role)) | authenticated: WITH CHECK (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | authenticated: USING (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | — |
| `blocked_ips` | enabled | public: (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))<br>public: (app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role)) | public: WITH CHECK (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | public: USING (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | public: (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) |
| `business_config` | enabled | authenticated: has_any_active_role() | authenticated: WITH CHECK (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | authenticated: USING (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | — |
| `cadastros_espelho` | enabled | authenticated: (app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role)) | — | — | — |
| `cadastros_espelho_fontes` | enabled | — | — | — | — |
| `chat_messages` | enabled | authenticated: has_any_active_role() | authenticated: WITH CHECK (( SELECT auth.uid() AS uid) = sender_id) | authenticated: USING (( SELECT auth.uid() AS uid) = sender_id) | — |
| `cron_health_history` | enabled | authenticated: (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role))<br>authenticated: is_staff()<br>authenticated: is_staff() | authenticated: WITH CHECK is_staff() | authenticated: USING is_staff() | authenticated: is_staff() |
| `cron_p95_daily` | enabled | authenticated: (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role))<br>authenticated: is_staff()<br>authenticated: is_staff() | authenticated: WITH CHECK is_staff() | authenticated: USING is_staff() | authenticated: is_staff() |
| `csp_violation_reports` | enabled | public: (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | — | — | — |
| `daily_summaries` | enabled | authenticated: has_any_active_role()<br>authenticated: (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR (has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))) | authenticated: WITH CHECK (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR (has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))) | authenticated: USING (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR (has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))) | authenticated: (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR (has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))) |
| `dashboard_layouts` | enabled | public: (( SELECT auth.uid() AS uid) = user_id)<br>authenticated: (( SELECT auth.uid() AS uid) = user_id) | public: WITH CHECK (( SELECT auth.uid() AS uid) = user_id) | public: USING (( SELECT auth.uid() AS uid) = user_id) | — |
| `dashboard_presets` | enabled | public: (( SELECT auth.uid() AS uid) = user_id) | public: WITH CHECK (( SELECT auth.uid() AS uid) = user_id) | public: USING (( SELECT auth.uid() AS uid) = user_id) | public: (( SELECT auth.uid() AS uid) = user_id) |
| `document_versions` | enabled | authenticated: (has_any_active_role() AND (EXISTS ( SELECT 1 FROM technical_documents td WHERE ((td.id = document_versions.document_id) AND ((td.status = 'approved'::text) OR app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::a … (íntegra: seção B do `07`)<br>public: (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | public: WITH CHECK (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | public: USING (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | public: (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) |
| `edge_health_history` | enabled | authenticated: (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role))<br>authenticated: is_staff()<br>authenticated: is_staff() | authenticated: WITH CHECK is_staff() | authenticated: USING is_staff() | authenticated: is_staff() |
| `efficiency_alert_history` | enabled | authenticated: has_any_active_role() | authenticated: WITH CHECK (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | authenticated: USING (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | — |
| `energy_alerts` | enabled | authenticated: has_any_active_role()<br>authenticated: has_permission('energy:read'::text) | authenticated: WITH CHECK (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'operator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | authenticated: USING (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'operator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | authenticated: (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'operator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))<br>authenticated: (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) |
| `energy_consumption` | enabled | authenticated: has_any_active_role()<br>authenticated: has_permission('energy:read'::text) | authenticated: WITH CHECK app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) | authenticated: USING app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) | authenticated: app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) |
| `energy_targets` | enabled | authenticated: has_any_active_role()<br>authenticated: has_permission('energy:read'::text) | authenticated: WITH CHECK app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) | authenticated: USING app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) | authenticated: app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) |
| `erp_api_keys` | enabled | authenticated: (app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))<br>authenticated: is_staff()<br>authenticated: is_staff() | authenticated: WITH CHECK (app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))<br>authenticated: WITH CHECK is_staff() | authenticated: USING (app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))<br>authenticated: USING is_staff() | authenticated: (app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))<br>authenticated: is_staff() |
| `error_logs` | enabled | authenticated: (app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role))<br>public: (( SELECT auth.uid() AS uid) = user_id) | authenticated: WITH CHECK has_any_active_role() | — | — |
| `feature_flags` | enabled | authenticated: (has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))<br>authenticated: has_any_active_role() | authenticated: WITH CHECK (has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | authenticated: USING (has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | authenticated: (has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) |
| `first_piece_approvals` | enabled | authenticated: has_any_active_role() | authenticated: WITH CHECK (has_any_active_role() AND (registrado_por = auth.uid()) AND (status = 'pendente'::text)) | authenticated: USING (has_role(auth.uid(), 'coordinator'::app_role) OR has_role(auth.uid(), 'manager'::app_role)) | — |
| `gamification_rewards` | enabled | authenticated: ((is_active = true) AND has_any_active_role()) | — | — | — |
| `geo_blocking_logs` | enabled | public: (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role)) | — | — | — |
| `geo_blocking_rules` | enabled | authenticated: (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))<br>authenticated: (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role))<br>public: app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) | authenticated: WITH CHECK (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))<br>public: WITH CHECK app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) | authenticated: USING (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))<br>public: USING app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) | authenticated: (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))<br>public: app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) |
| `geo_blocking_settings` | enabled | authenticated: (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))<br>authenticated: (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role))<br>public: app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) | authenticated: WITH CHECK (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))<br>public: WITH CHECK app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) | authenticated: USING (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))<br>public: USING app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) | authenticated: (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))<br>public: app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) |
| `inventory_items` | enabled | authenticated: has_any_active_role()<br>authenticated: (app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role)) | authenticated: WITH CHECK (app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role)) | authenticated: USING (app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role)) | authenticated: (app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role)) |
| `inventory_movements` | enabled | authenticated: has_any_active_role() | authenticated: WITH CHECK (has_any_active_role() AND (user_id = ( SELECT auth.uid() AS uid))) | — | authenticated: (has_any_active_role() AND (user_id = ( SELECT auth.uid() AS uid))) |
| `ip_allowlist` | enabled | public: (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))<br>public: (app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role))) | public: WITH CHECK (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | public: USING (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | public: (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) |
| `job_status_audit` | enabled | authenticated: (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role))<br>**E AINDA EXIGE (RESTRICTIVE)** anon, authenticated: false | **E AINDA EXIGE (RESTRICTIVE)** anon, authenticated: WITH CHECK false | **E AINDA EXIGE (RESTRICTIVE)** anon, authenticated: USING false | **E AINDA EXIGE (RESTRICTIVE)** anon, authenticated: false |
| `job_status_history` | enabled | authenticated: has_any_active_role() | — | — | — |
| `jobs` | enabled | authenticated: (app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR has_any_active_role()) | public: WITH CHECK (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR (has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))) | public: USING (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR (has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)))<br>authenticated: USING (app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR (app_private.has_role(( SELECT auth.uid() AS uid), 'operator'::app_role) AND (machine_id IN ( SELECT operator_machines.machine_id FROM operator_machines WHERE (operator_machines.operator_id = ( SELECT auth.uid() AS uid)))))) | public: (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR (has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))) |
| `kpi_alerts` | enabled | authenticated: (app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role)) | — | — | — |
| `login_audit` | enabled | public: (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role))<br>public: (( SELECT auth.uid() AS uid) = user_id) | — | — | — |
| `login_lockouts` | enabled | **E AINDA EXIGE (RESTRICTIVE)** anon, authenticated: false | **E AINDA EXIGE (RESTRICTIVE)** anon, authenticated: WITH CHECK false | **E AINDA EXIGE (RESTRICTIVE)** anon, authenticated: USING false | **E AINDA EXIGE (RESTRICTIVE)** anon, authenticated: false |
| `lot_components` | enabled | authenticated: has_any_active_role()<br>public: (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR (has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))) | public: WITH CHECK (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR (has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))) | public: USING (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR (has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))) | public: (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR (has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))) |
| `lot_movements` | enabled | authenticated: has_any_active_role() | authenticated: WITH CHECK has_any_active_role() | — | — |
| `lot_quality_inspections` | enabled | authenticated: has_any_active_role() | authenticated: WITH CHECK (has_any_active_role() AND ((inspector_id IS NULL) OR (inspector_id = ( SELECT auth.uid() AS uid)))) | authenticated: USING (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | authenticated: (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) |
| `machine_downtime` | enabled | authenticated: has_any_active_role() | authenticated: WITH CHECK (has_any_active_role() AND ((operator_id IS NULL) OR (operator_id = ( SELECT auth.uid() AS uid)))) | authenticated: USING ((operator_id = ( SELECT auth.uid() AS uid)) OR app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | authenticated: (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) |
| `machine_event_audit` | enabled | authenticated: (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role)) | — | — | — |
| `machine_health_metrics` | enabled | authenticated: has_any_active_role()<br>public: (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | public: WITH CHECK (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | public: USING (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | public: (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) |
| `machine_predictions` | enabled | authenticated: has_any_active_role()<br>public: (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | public: WITH CHECK (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | public: USING (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | public: (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) |
| `machine_setting_profiles` | enabled | authenticated: has_any_active_role() | authenticated: WITH CHECK app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) | authenticated: USING app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) | — |
| `machines` | enabled | authenticated: has_any_active_role()<br>authenticated: (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | authenticated: WITH CHECK (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | authenticated: USING (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | authenticated: (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) |
| `maintenance_alerts` | enabled | authenticated: has_any_active_role() | authenticated: WITH CHECK (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | authenticated: USING (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | — |
| `maintenance_checklist_items` | enabled | authenticated: has_any_active_role()<br>public: (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | public: WITH CHECK (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | public: USING (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | public: (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) |
| `maintenance_checklists` | enabled | authenticated: has_any_active_role()<br>public: (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | public: WITH CHECK (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | public: USING (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | public: (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) |
| `maintenance_item_responses` | enabled | authenticated: has_any_active_role() | authenticated: WITH CHECK (EXISTS ( SELECT 1 FROM maintenance_records mr WHERE ((mr.id = maintenance_item_responses.record_id) AND (mr.performed_by = ( SELECT auth.uid() AS uid))))) | authenticated: USING (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | authenticated: (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) |
| `maintenance_records` | enabled | authenticated: has_any_active_role() | authenticated: WITH CHECK has_any_active_role() | authenticated: USING ((performed_by = ( SELECT auth.uid() AS uid)) OR (approver_id = ( SELECT auth.uid() AS uid)) OR app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'a … (íntegra: seção B do `07`) | — |
| `maintenance_schedules` | enabled | public: app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)<br>authenticated: has_any_active_role()<br>public: (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))<br>public: app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) | public: WITH CHECK app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)<br>public: WITH CHECK (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))<br>public: WITH CHECK app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) | public: USING app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)<br>public: USING (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))<br>public: USING app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) | public: app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)<br>public: (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))<br>public: app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) |
| `maintenance_sensor_readings` | enabled | authenticated: (has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role)) | authenticated: WITH CHECK (has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR (recorded_by = ( SELECT auth.uid() AS uid))) | authenticated: USING (has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR (recorded_by = ( SELECT auth.uid() AS uid))) | authenticated: (has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR has_role(( SELECT auth.uid() AS uid), 'manager'::app_role)) |
| `maintenance_types` | enabled | authenticated: has_any_active_role()<br>public: (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | public: WITH CHECK (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | public: USING (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | public: (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) |
| `materials` | enabled | authenticated: has_any_active_role()<br>public: (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | public: WITH CHECK (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | public: USING (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | public: (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) |
| `new_device_alerts` | enabled | public: (( SELECT auth.uid() AS uid) = user_id) | authenticated: WITH CHECK (( SELECT auth.uid() AS uid) = user_id) | authenticated: USING (( SELECT auth.uid() AS uid) = user_id) | — |
| `operator_achievements` | enabled | authenticated: has_any_active_role()<br>authenticated: app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) | authenticated: WITH CHECK app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) | authenticated: USING app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) | authenticated: app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) |
| `operator_goals` | enabled | authenticated: has_any_active_role()<br>public: (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | public: WITH CHECK (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | public: USING (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | public: (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) |
| `operator_machines` | enabled | authenticated: has_any_active_role()<br>public: (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | public: WITH CHECK (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | public: USING (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | public: (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) |
| `operator_rankings` | enabled | authenticated: has_any_active_role()<br>authenticated: app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) | authenticated: WITH CHECK app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) | authenticated: USING app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) | authenticated: app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) |
| `operator_skills` | enabled | authenticated: has_any_active_role()<br>public: (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | public: WITH CHECK (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | public: USING (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | public: (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) |
| `operator_status_audit` | enabled | public: (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role)) | public: WITH CHECK (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | — | — |
| `packaging_checklist_items` | enabled | authenticated: (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role))<br>authenticated: has_any_active_role() | authenticated: WITH CHECK (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role)) | authenticated: USING (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role)) | authenticated: (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role)) |
| `packaging_defects` | enabled | authenticated: (EXISTS ( SELECT 1 FROM packaging_tasks WHERE ((packaging_tasks.id = packaging_defects.packaging_task_id) AND ((packaging_tasks.assigned_to = ( SELECT auth.uid() AS uid)) OR app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role)))))<br>authenticated: app_private.has_role(( SELECT auth.uid() AS uid), 'operator'::app_role)<br>authenticated: (has_any_active_role() AND (EXISTS ( SELECT 1 FROM packaging_tasks t WHERE ((t.id = packaging_defects.packaging_task_id) AND ((t.assigned_to IS NULL) OR (t.assigned_to = ( SELECT auth.uid() AS uid)))))))<br>authenticated: is_staff()<br>authenticated: is_staff()<br>authenticated: (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | authenticated: WITH CHECK (EXISTS ( SELECT 1 FROM packaging_tasks WHERE ((packaging_tasks.id = packaging_defects.packaging_task_id) AND ((packaging_tasks.assigned_to = ( SELECT auth.uid() AS uid)) OR app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role)))))<br>authenticated: WITH CHECK app_private.has_role(( SELECT auth.uid() AS uid), 'operator'::app_role)<br>authenticated: WITH CHECK (app_private.has_role(( SELECT auth.uid() AS uid), 'operator'::app_role) AND (reported_by = ( SELECT auth.uid() AS uid)) AND (EXISTS ( SELECT 1 FROM packaging_tasks t WHERE ((t.id = packaging_defects.packaging_task_id) AND ((t.assigned_to IS NULL) OR (t.assigned_to = ( SELECT auth.uid() AS uid)))))) … (íntegra: seção B do `07`)<br>authenticated: WITH CHECK is_staff()<br>authenticated: WITH CHECK (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | authenticated: USING (EXISTS ( SELECT 1 FROM packaging_tasks WHERE ((packaging_tasks.id = packaging_defects.packaging_task_id) AND ((packaging_tasks.assigned_to = ( SELECT auth.uid() AS uid)) OR app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role)))))<br>authenticated: USING is_staff()<br>authenticated: USING (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | authenticated: (EXISTS ( SELECT 1 FROM packaging_tasks WHERE ((packaging_tasks.id = packaging_defects.packaging_task_id) AND ((packaging_tasks.assigned_to = ( SELECT auth.uid() AS uid)) OR app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role)))))<br>authenticated: is_staff()<br>authenticated: (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) |
| `packaging_settings` | enabled | authenticated: has_any_active_role()<br>authenticated: (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | authenticated: WITH CHECK (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | authenticated: USING (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | authenticated: (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) |
| `packaging_sla_overrides` | enabled | authenticated: has_any_active_role() | authenticated: WITH CHECK (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | authenticated: USING (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | authenticated: (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) |
| `packaging_task_checklist` | enabled | authenticated: has_any_active_role()<br>authenticated: (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'operator'::app_role)) | authenticated: WITH CHECK (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'operator'::app_role)) | authenticated: USING (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'operator'::app_role)) | authenticated: (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'operator'::app_role)) |
| `packaging_tasks` | enabled | authenticated: app_private.has_role(( SELECT auth.uid() AS uid), 'operator'::app_role)<br>authenticated: (has_any_active_role() AND ((assigned_to IS NULL) OR (assigned_to = ( SELECT auth.uid() AS uid))))<br>authenticated: is_staff()<br>authenticated: is_staff()<br>authenticated: (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | authenticated: WITH CHECK is_staff()<br>authenticated: WITH CHECK (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | authenticated: USING app_private.has_role(( SELECT auth.uid() AS uid), 'operator'::app_role)<br>authenticated: USING (app_private.has_role(( SELECT auth.uid() AS uid), 'operator'::app_role) AND ((assigned_to IS NULL) OR (assigned_to = ( SELECT auth.uid() AS uid))))<br>authenticated: USING is_staff()<br>authenticated: USING (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | authenticated: is_staff()<br>authenticated: (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) |
| `password_reset_requests` | enabled | authenticated: (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | — | authenticated: USING (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))<br>authenticated: USING app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) | — |
| `pre_production_checklists` | enabled | authenticated: has_any_active_role() | authenticated: WITH CHECK has_any_active_role() | authenticated: USING has_any_active_role() | — |
| `prediction_history` | enabled | authenticated: has_any_active_role()<br>authenticated: app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) | authenticated: WITH CHECK app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) | authenticated: USING app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) | authenticated: app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) |
| `product_categories` | enabled | authenticated: has_any_active_role()<br>public: (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | public: WITH CHECK (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | public: USING (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | public: (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) |
| `production_inks` | enabled | authenticated: has_any_active_role() | authenticated: WITH CHECK app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) | authenticated: USING app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) | — |
| `production_losses` | enabled | authenticated: has_any_active_role() | authenticated: WITH CHECK has_any_active_role() | — | — |
| `production_lots` | enabled | authenticated: has_any_active_role()<br>public: (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR (has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))) | public: WITH CHECK (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR (has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))) | public: USING (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR (has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))) | public: (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR (has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))) |
| `profiles` | enabled | public: (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role))<br>authenticated: ((id = ( SELECT auth.uid() AS uid)) OR is_staff())<br>public: (( SELECT auth.uid() AS uid) = id)<br>authenticated: ((id = ( SELECT auth.uid() AS uid)) OR app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | public: WITH CHECK (( SELECT auth.uid() AS uid) = id) | authenticated: USING ((( SELECT auth.uid() AS uid) <> id) AND (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role)) AND (NOT (EXISTS ( SELECT 1 FROM user_roles ur WHERE ((ur.user_id = profiles.id) AND (ur.role = 'admin'::app … (íntegra: seção B do `07`)<br>public: USING (( SELECT auth.uid() AS uid) = id)<br>public: USING (( SELECT auth.uid() AS uid) = id) | — |
| `push_notifications` | enabled | public: (( SELECT auth.uid() AS uid) = user_id) | authenticated: WITH CHECK ((user_id = ( SELECT auth.uid() AS uid)) OR app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | public: USING (( SELECT auth.uid() AS uid) = user_id) | public: (( SELECT auth.uid() AS uid) = user_id) |
| `push_subscriptions` | enabled | public: (( SELECT auth.uid() AS uid) = user_id) | public: WITH CHECK (( SELECT auth.uid() AS uid) = user_id) | public: USING (( SELECT auth.uid() AS uid) = user_id) | public: (( SELECT auth.uid() AS uid) = user_id) |
| `qr_scan_history` | enabled | authenticated: has_any_active_role() | authenticated: WITH CHECK (( SELECT auth.uid() AS uid) = operator_id) | — | — |
| `query_telemetry` | enabled | authenticated: (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role)) | — | — | authenticated: (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) |
| `rate_limit_logs` | enabled | public: (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role)) | — | — | — |
| `rate_limit_settings` | enabled | public: (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))<br>public: (app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role)) | public: WITH CHECK (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | public: USING (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | public: (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) |
| `report_templates` | enabled | public: ((( SELECT auth.uid() AS uid) = user_id) OR (is_public = true)) | public: WITH CHECK (( SELECT auth.uid() AS uid) = user_id) | public: USING (( SELECT auth.uid() AS uid) = user_id) | public: (( SELECT auth.uid() AS uid) = user_id) |
| `reward_redemptions` | enabled | authenticated: (has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role))<br>public: (( SELECT auth.uid() AS uid) = user_id) | public: WITH CHECK (( SELECT auth.uid() AS uid) = user_id) | authenticated: USING (has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role)) | — |
| `rls_test_results` | enabled | authenticated: has_any_active_role() | — | — | — |
| `role_permissions` | enabled | authenticated: (app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR has_any_active_role())<br>public: (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | public: WITH CHECK (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | public: USING (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | public: (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) |
| `security_events` | enabled | public: (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role)) | — | — | — |
| `shift_checklist_templates` | enabled | authenticated: has_any_active_role()<br>public: (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | public: WITH CHECK (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | public: USING (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | public: (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) |
| `shift_handover_checklist` | enabled | authenticated: has_any_active_role() | authenticated: WITH CHECK ((EXISTS ( SELECT 1 FROM shift_handovers h WHERE ((h.id = shift_handover_checklist.handover_id) AND ((h.outgoing_operator_id = ( SELECT auth.uid() AS uid)) OR (h.incoming_operator_id = ( SELECT auth.uid() AS uid)))))) OR app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR a … (íntegra: seção B do `07`) | authenticated: USING ((EXISTS ( SELECT 1 FROM shift_handovers h WHERE ((h.id = shift_handover_checklist.handover_id) AND ((h.outgoing_operator_id = ( SELECT auth.uid() AS uid)) OR (h.incoming_operator_id = ( SELECT auth.uid() AS uid)))))) OR app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR a … (íntegra: seção B do `07`) | authenticated: (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) |
| `shift_handovers` | enabled | authenticated: has_any_active_role() | authenticated: WITH CHECK (has_any_active_role() AND ((outgoing_operator_id = ( SELECT auth.uid() AS uid)) OR (incoming_operator_id = ( SELECT auth.uid() AS uid)) OR app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role))) | public: USING ((outgoing_operator_id = ( SELECT auth.uid() AS uid)) OR (incoming_operator_id = ( SELECT auth.uid() AS uid)) OR (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))) | — |
| `shift_occurrences` | enabled | authenticated: has_any_active_role()<br>authenticated: has_any_active_role() | authenticated: WITH CHECK ((EXISTS ( SELECT 1 FROM shift_handovers h WHERE ((h.id = shift_occurrences.handover_id) AND ((h.outgoing_operator_id = ( SELECT auth.uid() AS uid)) OR (h.incoming_operator_id = ( SELECT auth.uid() AS uid)))))) OR app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_priv … (íntegra: seção B do `07`) | authenticated: USING ((EXISTS ( SELECT 1 FROM shift_handovers h WHERE ((h.id = shift_occurrences.handover_id) AND ((h.outgoing_operator_id = ( SELECT auth.uid() AS uid)) OR (h.incoming_operator_id = ( SELECT auth.uid() AS uid)))))) OR app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_priv … (íntegra: seção B do `07`) | authenticated: (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) |
| `shift_pending_tasks` | enabled | authenticated: has_any_active_role()<br>authenticated: has_any_active_role()<br>authenticated: app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) | authenticated: WITH CHECK app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role)<br>authenticated: WITH CHECK ((EXISTS ( SELECT 1 FROM shift_handovers h WHERE ((h.id = shift_pending_tasks.handover_id) AND ((h.outgoing_operator_id = ( SELECT auth.uid() AS uid)) OR (h.incoming_operator_id = ( SELECT auth.uid() AS uid)))))) OR app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_pr … (íntegra: seção B do `07`) | authenticated: USING app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role)<br>authenticated: USING ((EXISTS ( SELECT 1 FROM shift_handovers h WHERE ((h.id = shift_pending_tasks.handover_id) AND ((h.outgoing_operator_id = ( SELECT auth.uid() AS uid)) OR (h.incoming_operator_id = ( SELECT auth.uid() AS uid)))))) OR (completed_by = ( SELECT auth.uid() AS uid)) OR app_private.has_role(( SELECT auth.u … (íntegra: seção B do `07`) | authenticated: app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role)<br>authenticated: (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) |
| `shipments` | enabled | authenticated: has_any_active_role()<br>authenticated: (app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role)) | authenticated: WITH CHECK (app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role)) | authenticated: USING (app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role)) | authenticated: (app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role)) |
| `shipping_providers` | enabled | authenticated: has_any_active_role()<br>authenticated: (app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role)) | authenticated: WITH CHECK (app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role)) | authenticated: USING (app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role)) | authenticated: (app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role)) |
| `spc_alerts` | enabled | authenticated: has_any_active_role()<br>authenticated: app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) | authenticated: WITH CHECK app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) | authenticated: USING app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) | authenticated: app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) |
| `spc_capability_history` | enabled | authenticated: has_any_active_role()<br>public: (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | public: WITH CHECK (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | public: USING (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | public: (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) |
| `spc_control_parameters` | enabled | authenticated: has_any_active_role()<br>public: (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR (has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))) | public: WITH CHECK (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR (has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))) | public: USING (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR (has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))) | public: (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR (has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))) |
| `spc_measurements` | enabled | authenticated: has_any_active_role() | authenticated: WITH CHECK has_any_active_role()<br>authenticated: WITH CHECK ((operator_id = ( SELECT auth.uid() AS uid)) OR app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | — | — |
| `sync_agendamentos` | enabled | authenticated: has_any_active_role()<br>authenticated: is_staff()<br>authenticated: is_staff() | authenticated: WITH CHECK is_staff() | authenticated: USING is_staff() | authenticated: has_any_active_role()<br>authenticated: is_staff() |
| `system_metrics` | enabled | public: (app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))<br>authenticated: is_staff()<br>authenticated: is_staff() | authenticated: WITH CHECK is_staff() | authenticated: USING is_staff() | authenticated: is_staff() |
| `technical_conversations` | enabled | public: (( SELECT auth.uid() AS uid) = user_id) | public: WITH CHECK (( SELECT auth.uid() AS uid) = user_id) | public: USING (( SELECT auth.uid() AS uid) = user_id) | public: (( SELECT auth.uid() AS uid) = user_id) |
| `technical_documents` | enabled | authenticated: (has_any_active_role() AND ((status = 'approved'::text) OR app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role)))<br>public: (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR (has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))) | public: WITH CHECK (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR (has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))) | public: USING (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR (has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))) | public: (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR (has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))) |
| `technical_message_feedback` | enabled | authenticated: (user_id = auth.uid()) | authenticated: WITH CHECK (user_id = auth.uid()) | authenticated: USING (user_id = auth.uid()) | authenticated: (user_id = auth.uid()) |
| `technical_messages` | enabled | public: (EXISTS ( SELECT 1 FROM technical_conversations WHERE ((technical_conversations.id = technical_messages.conversation_id) AND (technical_conversations.user_id = ( SELECT auth.uid() AS uid))))) | public: WITH CHECK (EXISTS ( SELECT 1 FROM technical_conversations WHERE ((technical_conversations.id = technical_messages.conversation_id) AND (technical_conversations.user_id = ( SELECT auth.uid() AS uid))))) | — | — |
| `technical_sheet_audit` | enabled | authenticated: has_any_active_role() | — | — | — |
| `technical_sheet_audit_logs` | enabled | authenticated: (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR (EXISTS ( SELECT 1 FROM technical_sheets ts WHERE ((ts.id = technical_sheet … (íntegra: seção B do `07`)<br>authenticated: is_staff()<br>authenticated: is_staff() | authenticated: WITH CHECK is_staff() | authenticated: USING is_staff() | authenticated: is_staff() |
| `technical_sheet_checklist_progress` | enabled | authenticated: (user_id = auth.uid())<br>authenticated: ((user_id = auth.uid()) OR has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'manager'::app_role) OR has_role(auth.uid(), 'coordinator'::app_role)) | authenticated: WITH CHECK (user_id = auth.uid()) | authenticated: USING (user_id = auth.uid()) | authenticated: (user_id = auth.uid()) |
| `technical_sheet_favorites` | enabled | public: (( SELECT auth.uid() AS uid) = user_id) | public: WITH CHECK (( SELECT auth.uid() AS uid) = user_id) | public: USING (( SELECT auth.uid() AS uid) = user_id) | public: (( SELECT auth.uid() AS uid) = user_id) |
| `technical_sheet_materials` | enabled | authenticated: has_any_active_role()<br>public: (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | public: WITH CHECK (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | public: USING (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | public: (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) |
| `technical_sheet_steps` | enabled | authenticated: has_any_active_role()<br>public: (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | public: WITH CHECK (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | public: USING (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | public: (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) |
| `technical_sheet_tips` | enabled | authenticated: has_any_active_role()<br>public: (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | public: WITH CHECK (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | public: USING (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | public: (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) |
| `technical_sheet_versions` | enabled | authenticated: (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR (app_private.has_role(( SELECT auth.uid() AS uid), 'operator'::app_role) AN … (íntegra: seção B do `07`) | public: WITH CHECK (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | — | — |
| `technical_sheets` | enabled | authenticated: has_any_active_role()<br>public: (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))<br>authenticated: ((app_private.has_role(( SELECT auth.uid() AS uid), 'operator'::app_role) AND (status = 'published'::sheet_status)) OR app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT … (íntegra: seção B do `07`) | public: WITH CHECK (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | public: USING (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | public: (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) |
| `techniques` | enabled | authenticated: has_any_active_role()<br>authenticated: (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | authenticated: WITH CHECK (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | authenticated: USING (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | authenticated: (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) |
| `telemetry_traces` | enabled | authenticated: (app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role)) | authenticated: WITH CHECK has_any_active_role() | — | — |
| `tpm_execution_alerts` | enabled | authenticated: has_any_active_role() | authenticated: WITH CHECK (EXISTS ( SELECT 1 FROM maintenance_records mr WHERE ((mr.id = tpm_execution_alerts.execution_id) AND (mr.performed_by = ( SELECT auth.uid() AS uid))))) | authenticated: USING (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | authenticated: (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) |
| `tpm_execution_audit_logs` | enabled | authenticated: has_any_active_role() | — | — | — |
| `tpm_execution_parts` | enabled | authenticated: has_any_active_role() | authenticated: WITH CHECK (EXISTS ( SELECT 1 FROM maintenance_records mr WHERE ((mr.id = tpm_execution_parts.execution_id) AND (mr.performed_by = ( SELECT auth.uid() AS uid))))) | authenticated: USING (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | authenticated: (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) |
| `tpm_execution_supplies` | enabled | authenticated: has_any_active_role() | authenticated: WITH CHECK (EXISTS ( SELECT 1 FROM maintenance_records mr WHERE ((mr.id = tpm_execution_supplies.execution_id) AND (mr.performed_by = ( SELECT auth.uid() AS uid))))) | authenticated: USING (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | authenticated: (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) |
| `tpm_executions` | enabled | authenticated: has_any_active_role() | authenticated: WITH CHECK ((technician_id = ( SELECT auth.uid() AS uid)) OR app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | authenticated: USING ((technician_id = ( SELECT auth.uid() AS uid)) OR app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | authenticated: (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) |
| `tpm_notification_logs` | enabled | authenticated: has_any_active_role() | — | — | — |
| `tpm_notification_queue` | enabled | authenticated: has_any_active_role() | authenticated: WITH CHECK has_any_active_role() | authenticated: USING (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | authenticated: (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) |
| `tpm_notification_templates` | enabled | public: (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role))<br>authenticated: has_any_active_role() | public: WITH CHECK (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role)) | public: USING (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role)) | public: (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role)) |
| `tpm_notification_templates_published` | enabled | authenticated: has_any_active_role()<br>authenticated: (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | authenticated: WITH CHECK (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | authenticated: USING (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | authenticated: (has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) |
| `tpm_parameter_alerts` | enabled | authenticated: has_any_active_role()<br>authenticated: (app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role)) | authenticated: WITH CHECK (app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role))<br>authenticated: WITH CHECK app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) | authenticated: USING (app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role)) | authenticated: (app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role)) |
| `tpm_severity_configs` | enabled | authenticated: has_any_active_role() | authenticated: WITH CHECK (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | authenticated: USING (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) | authenticated: (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)) |
| `user_devices` | enabled | public: (( SELECT auth.uid() AS uid) = user_id) | authenticated: WITH CHECK (( SELECT auth.uid() AS uid) = user_id) | authenticated: USING (( SELECT auth.uid() AS uid) = user_id) | public: (( SELECT auth.uid() AS uid) = user_id) |
| `user_favorites` | enabled | public: (( SELECT auth.uid() AS uid) = user_id) | public: WITH CHECK (( SELECT auth.uid() AS uid) = user_id) | public: USING (( SELECT auth.uid() AS uid) = user_id) | — |
| `user_mfa_settings` | enabled | public: (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role))<br>public: (( SELECT auth.uid() AS uid) = user_id) | public: WITH CHECK (( SELECT auth.uid() AS uid) = user_id) | public: USING (( SELECT auth.uid() AS uid) = user_id) | — |
| `user_notification_settings` | enabled | public: (( SELECT auth.uid() AS uid) = user_id) | public: WITH CHECK (( SELECT auth.uid() AS uid) = user_id) | public: USING (( SELECT auth.uid() AS uid) = user_id) | — |
| `user_roles` | enabled | authenticated: app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)<br>authenticated: ((has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) AND (role = 'operator'::app_role)) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))<br>public: app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role)<br>authenticated: (app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) AND (role <> ALL (ARRAY['admin'::app_role, 'manager'::app_role])))<br>public: (app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role))<br>authenticated: ((user_id = ( SELECT auth.uid() AS uid)) OR is_staff())<br>authenticated: (( SELECT auth.uid() AS uid) = user_id) | authenticated: WITH CHECK app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)<br>authenticated: WITH CHECK ((has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) AND (role = 'operator'::app_role)) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))<br>authenticated: WITH CHECK (app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) AND (role <> ALL (ARRAY['admin'::app_role, 'manager'::app_role])))<br>**E AINDA EXIGE (RESTRICTIVE)** authenticated: WITH CHECK (COALESCE((( SELECT auth.jwt() AS jwt) ->> 'aal'::text), 'aal1'::text) = 'aal2'::text) | authenticated: USING app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)<br>authenticated: USING ((has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) AND (role = 'operator'::app_role)) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))<br>authenticated: USING (app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) AND (role <> ALL (ARRAY['admin'::app_role, 'manager'::app_role])))<br>authenticated: USING (app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR ((app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role)) AND (role <> ALL (ARRAY['admin'::app_role, 'manager'::app_role]))))<br>**E AINDA EXIGE (RESTRICTIVE)** authenticated: USING (COALESCE((( SELECT auth.jwt() AS jwt) ->> 'aal'::text), 'aal1'::text) = 'aal2'::text) | authenticated: app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role)<br>authenticated: ((has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) AND (role = 'operator'::app_role)) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))<br>authenticated: (app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) AND (role <> ALL (ARRAY['admin'::app_role, 'manager'::app_role])))<br>**E AINDA EXIGE (RESTRICTIVE)** authenticated: (COALESCE((( SELECT auth.jwt() AS jwt) ->> 'aal'::text), 'aal1'::text) = 'aal2'::text) |
| `webhook_deliveries` | enabled | authenticated: has_any_active_role()<br>authenticated: is_staff()<br>authenticated: is_staff() | authenticated: WITH CHECK is_staff() | authenticated: USING is_staff() | authenticated: is_staff() |
| `webhook_endpoints` | enabled | authenticated: has_any_active_role()<br>authenticated: is_staff()<br>authenticated: is_staff() | authenticated: WITH CHECK (has_any_active_role() AND (criado_por = ( SELECT auth.uid() AS uid)))<br>authenticated: WITH CHECK is_staff() | authenticated: USING has_any_active_role()<br>authenticated: USING is_staff() | authenticated: has_any_active_role()<br>authenticated: is_staff() |
| `webhook_logs` | enabled | authenticated: app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) | — | — | — |

> `—` com RLS ligado = ninguém além de service_role. `sem RLS` = qualquer chave anon lê/escreve tudo. Célula só com **E AINDA EXIGE (RESTRICTIVE)** = ninguém passa (restritiva não concede).

## Onde o RLS é IGNORADO (service_role) — 182 arquivo(s)

- `scripts/ai-context/cenarios.mjs`
- `scripts/ai-context/gerar.unit.mjs`
- `scripts/audit/run.mjs`
- `scripts/graphify/enrich.py`
- `scripts/inventario/gerar-banco.mjs`
- `scripts/regras_negocio/generate.py`
- `scripts/rls-regression.mjs`
- `scripts/supabase_snapshot/snapshot.py`
- `src/components/settings/UserManagement.tsx`
- `src/features/admin/hooks/useLoginLockouts.ts`
- `src/lib/queryTelemetry.ts`
- `src/pages/MasterAPIPage.tsx`
- `src/test/agendarSyncCadastrosMigration.test.ts`
- `src/test/dispatchPushPendente.test.ts`
- `src/test/edgeFunctionsConfig.test.ts`
- `supabase/functions/_shared/cronAuth.test.ts`
- `supabase/functions/_shared/cronAuth.ts`
- `supabase/functions/admin-reset-mfa/index.ts`
- `supabase/functions/approve-password-reset/index.ts`
- `supabase/functions/auth-hooks-password-verification/index.ts`
- `supabase/functions/auto-promote-jobs/index.ts`
- `supabase/functions/backup-scheduler/index.ts`
- `supabase/functions/calculate-inventory-intelligence/index.ts`
- `supabase/functions/calculate-rankings/index.ts`
- `supabase/functions/check-login-lockout/index.ts`
- `supabase/functions/cleanup-security-logs/index.ts`
- `supabase/functions/create-operator/index.ts`
- `supabase/functions/cron-alert-email/index.ts`
- `supabase/functions/cron-cleanup/index.ts`
- `supabase/functions/csp-report/index.ts`
- `supabase/functions/daily-maintenance-summary/index.ts`
- `supabase/functions/erp-api/index.ts`
- `supabase/functions/excel-export/index.ts`
- `supabase/functions/external-db-bridge/index.ts`
- `supabase/functions/external-db-bridge/validate_contract.ts`
- `supabase/functions/health-check/index.ts`
- `supabase/functions/health-monitor/index.ts`
- `supabase/functions/metrics-collector/index.ts`
- `supabase/functions/ml-predictions/index.ts`
- `supabase/functions/new-device-alert/index.ts`
- `supabase/functions/pdf-generator/index.ts`
- `supabase/functions/query-telemetry/index.ts`
- `supabase/functions/security-alert/index.ts`
- `supabase/functions/send-email-report/index.ts`
- `supabase/functions/send-loss-risk-alert/index.ts`
- `supabase/functions/send-push-notification/index.ts`
- `supabase/functions/send-tpm-email/index.ts`
- `supabase/functions/technical-assistant/index.ts`
- `supabase/functions/tpm-notification-test/index.ts`
- `supabase/functions/tpm-notifications/index.ts`
- `supabase/functions/update-operator/index.ts`
- `supabase/functions/validate-login-ip/index.ts`
- `supabase/functions/webhook-dispatch/index.ts`
- `supabase/functions/webhook-handler/index.test.ts`
- `supabase/functions/webhook-handler/index.ts`
- `supabase/migrations/20260508115941_72493014-c1ac-4815-aab4-748637090416.sql`
- `supabase/migrations/20260508144832_765e2d9e-90d4-43dc-99bf-7e072423cd5f.sql`
- `supabase/migrations/20260509120316_8dc54f78-90ae-48ef-b428-c85102ed3423.sql`
- `supabase/migrations/20260512110942_cb61b4fe-9a86-40b9-9d12-24764f730f0e.sql`
- `supabase/migrations/20260512110956_be4e8c49-15ca-4951-8c67-594bfc71a8a9.sql`
- `supabase/migrations/20260512143124_14e8e4ef-8a62-4abf-b154-aa95b8d01649.sql`
- `supabase/migrations/20260513135919_d0597eb6-e453-4149-8905-b2077a47da5c.sql`
- `supabase/migrations/20260514211713_6529e69c-528c-4d4a-87bb-a27f0fcfd0d7.sql`
- `supabase/migrations/20260515114604_3ed3bf90-47f7-4d4f-8908-c8eb807dbc2d.sql`
- `supabase/migrations/20260515134557_e5a585a8-41eb-464e-85ea-883c3dfa35ae.sql`
- `supabase/migrations/20260522150743_54b10132-b2db-4300-9bdd-105ea937512c.sql`
- `supabase/migrations/20260614000001_metrics_distinct_counts.sql`
- `supabase/migrations/20260619145920_dc0bb323-a7f7-4e01-aa54-71d7c440fb50.sql`
- `supabase/migrations/20260619145943_74f847cd-2222-4ccb-bbe4-2838aeb8a5a2.sql`
- `supabase/migrations/20260619155918_14786be5-aded-4abd-956e-613927209aea.sql`
- `supabase/migrations/20260619160053_f360994f-c4a8-4301-b10f-b32c6cc8edd4.sql`
- `supabase/migrations/20260619203844_4936e3f8-2b8f-424a-9a00-02f598282431.sql`
- `supabase/migrations/20260711152506_43bf9062-b5e3-4ed3-9898-93fa550ab31c.sql`
- `supabase/migrations/20260718200200_scope_analytics_writes_to_elevated_roles.sql`
- `supabase/migrations/20260723113841_de387258-5a92-4f11-8e7e-a7c7fc6ed882.sql`
- `supabase/migrations/20260723113901_303ec06d-ae1a-4325-8ffd-e69b5d92f82d.sql`
- `supabase/migrations/20260723125433_314d8f93-3261-4e54-88c8-c5111249a8dd.sql`
- `supabase/migrations/20260723150259_923812ba-b026-4f9e-b063-588d1a82aac0.sql`
- `supabase/migrations/20260723150514_21fd854c-ed0c-4ee1-8b29-52977bc475fa.sql`
- `supabase/migrations/20260723162822_4691c313-3644-42fb-becb-3b1d22986ba6.sql`
- `supabase/migrations/20260726150724_ee3d2224-0878-43f3-8186-b76c4c61dc9a.sql`
- `supabase/migrations/20260726153016_513e978a-96e7-48e8-b512-33efd2829eb9.sql`
- `supabase/migrations/20260726153054_3df06a6d-43ca-41a4-9610-7dfda9da9644.sql`
- `supabase/migrations/20260726153117_027f7634-99b9-4ef2-b7b7-95f0370d9893.sql`
- `supabase/migrations/20260726154456_40b6fdf0-ab0c-4992-a2e7-2b0a6c840ee4.sql`
- `supabase/migrations/20260726161334_0dc2a73a-2f32-4855-acb2-6ce7fc124ee7.sql`
- `supabase/migrations/20260726165835_441f51a4-fda0-44bd-9395-849d58bcdb2b.sql`
- `supabase/migrations/20260802113432_445cb69f-f96b-41be-be55-150b4cde95cd.sql`
- `supabase/migrations/20260802113515_15352d5c-bbea-4170-9300-d918db96318b.sql`
- `supabase/migrations/20261001143000_geo_blocking_tables_reconstruct.sql`
- `supabase/migrations/20261001143100_fix_legacy_supabase_urls_cron.sql`
- `supabase/migrations/20261001143200_complete_maintenance_record_rpc.sql`
- `supabase/migrations/20261001152000_csp_violation_reports.sql`
- `supabase/migrations/20261001153000_rate_limit_check_and_record.sql`
- `supabase/migrations/20261002120000_fix_notify_loss_risk_and_tpm_alerts_rls.sql`
- `supabase/migrations/20261002130000_csp_reports_retention.sql`
- `supabase/migrations/20261002140000_csp_report_dedup_rpc.sql`
- `supabase/migrations/20261002150000_rate_limit_pair.sql`
- `supabase/migrations/20261008160000_runtime_config_edge_auth.sql`
- `supabase/migrations/20261019140000_validation_hardening.sql`
- `supabase/migrations/20261028223000_bitrix_oauth_states.sql`
- `supabase/migrations/20261029002000_fix_schedule_policies_and_archive_rpc.sql`
- `supabase/migrations/20261118100000_fix_check_job_overlap_update_sem_mudanca.sql`
- `supabase/migrations/20261121110000_fix_audit_triggers_old_values.sql`
- `supabase/migrations/20261123000000_enforce_energy_read_permission_rls.sql`
- `supabase/migrations/20261126110000_restore_public_has_role_execute.sql`
- `supabase/migrations/20261126120000_restore_internal_cron_calls.sql`
- `supabase/migrations/20261126130000_normalize_functions_base_url.sql`
- `supabase/migrations/20261127120000_isolate_public_has_role.sql`
- `supabase/migrations/20261128130000_f038_arquivar_os_concluida.sql`
- `supabase/migrations/20261128150000_f053_os_concluida_nao_ocupa_maquina.sql`
- `supabase/migrations/20261129100000_restore_increment_job_lost_pieces.sql`
- `supabase/migrations/20261129110000_refresh_machine_health_metrics.sql`
- `supabase/migrations/20261129160000_maquina_sem_os_e_arquivadas.sql`
- `supabase/migrations/20261129190000_realtime_seguranca_e_crons_por_url_derivada.sql`
- `supabase/migrations/20261129200000_security_events_severidade_cliente.sql`
- `supabase/migrations/20261129230000_restore_increment_sheet_view_count_execute.sql`
- `supabase/migrations/20261129233000_login_lockouts_admin.sql`
- `supabase/migrations/20261203120000_remove_sobrecarga_verify_audit_chain.sql`
- `supabase/migrations/20261203170000_f236_revogar_anon_funcoes_privilegiadas.sql`
- `supabase/migrations/20261203180000_f058_falha_contada_pelo_servidor.sql`
- `supabase/migrations/20261203200000_f147_rastreio_sem_fotos.sql`
- `supabase/migrations/20261203220000_f086_is_staff_respeita_inativo.sql`
- `supabase/migrations/20261203240000_f090_fechar_padrao_anon.sql`
- `supabase/migrations/20261203270000_f116_agendar_backup.sql`
- `supabase/migrations/20261203280000_f024_pedido_senha_por_rpc.sql`
- `supabase/migrations/20261203290000_f025_rastreio_sem_varredura.sql`
- `supabase/migrations/20261204010500_jobs_external_ref_imutavel.sql`
- `supabase/migrations/20261204020300_f157_rls_maintenance_item_responses_por_operacao.sql`
- `supabase/migrations/20261204021000_f164_rls_tpm_notification_queue_por_operacao.sql`
- `supabase/migrations/20261204040000_f063_cron_rotinas_orfa.sql`
- `supabase/migrations/20261204040200_f287_f288_revoke_anon_public_functions.sql`
- `supabase/migrations/20261204050000_f062_erp_api_keys.sql`
- `supabase/migrations/20261204060200_f034_func_escalonar_prioridade.sql`
- `supabase/migrations/20261204080000_f218_f223_trilhas_insert_so_servidor.sql`
- `supabase/migrations/20261204090000_f132_alimenta_fila_tpm.sql`
- `supabase/migrations/20261204092000_f093_f227_f230_policies_restritivas.sql`
- `supabase/migrations/20261204093000_f104_saude_das_rotinas_uma_passada.sql`
- `supabase/migrations/20261204101000_f134_relatorio_somado_no_banco.sql`
- `supabase/migrations/20261205110000_r8_cron_http_failure.sql`
- `supabase/migrations/20261205120500_f090_fechar_execute_de_funcoes_existentes.sql`
- `supabase/migrations/20261205121000_aprovador_de_manutencao_vem_da_sessao.sql`
- `supabase/migrations/20261205122000_f090_fechar_escrita_anon_existente.sql`
- `supabase/migrations/20261205125000_f063_agendar_cron_cleanup.sql`
- `supabase/migrations/20261205130100_aprovador_de_manutencao_vem_da_sessao.sql`
- `supabase/migrations/20261205130200_f090_fechar_escrita_anon_existente.sql`
- `supabase/migrations/20261205130500_f063_agendar_cron_cleanup.sql`
- `supabase/migrations/20261205141000_r8_cron_http_failure.sql`
- `supabase/migrations/20261205152000_int01_webhooks_com_entrega_real.sql`
- `supabase/migrations/20261205153000_int02_agendamento_de_sincronizacao.sql`
- … +32 (lista completa em `context.json`)

## Funções SQL `SECURITY DEFINER` (rodam com privilégio do dono, ignoram RLS)

- `agendar_sync`
- `anonymize_user`
- `app_private.functions_base_url`
- `app_private.has_role`
- `app_private.normalize_functions_base_url`
- `app_private.runtime_config_get`
- `archive_finished_jobs`
- `archive_jobs`
- `archive_shipment`
- `assign_packaging_task`
- `audit_job_changes`
- `audit_job_status_change`
- `audit_logistics_changes`
- `audit_machine_changes`
- `audit_profile_change`
- `audit_technical_sheet_changes`
- `audit_tpm_execution_changes`
- `audit_trigger_func`
- `auto_reassign_stale_packaging_tasks`
- `check_and_notify_kpi_alert`
- `check_backup_freshness`
- `check_job_overlap`
- `check_tpm_schedules_notifications`
- `count_active_operators_since`
- `count_running_machines`
- `create_operator`
- `create_technical_sheet_version`
- `deactivate_user`
- `dispatch_pending_push`
- `email_has_account`
- `enfileirar_webhook`
- `enforce_packaging_checklist_before_ship`
- `enqueue_tpm_maintenance_notifications`
- `escalate_job_priorities`
- `exec_sql`
- `executar_fonte_cadastros`
- `export_user_data`
- `fast_evento_gravacao_concluida`
- `fast_evento_manuseio_concluido`
- `fast_evento_perda_registrada`
- `fast_evento_reposicao_criada`
- `fp_evento_primeira_peca`
- `fp_exigir_aprovacao_para_concluir`
- `fp_validar_decisao_primeira_peca`
- `fp_validar_registro_primeira_peca`
- `freeze_tpm_execution_on_approval`
- `get_cron_health`
- `get_finished_jobs_for_evolution`
- `get_packaging_leaderboard`
- `get_packaging_manifest`
- `get_public_tracking`
- `get_system_status_summary`
- `get_user_role`
- `handle_new_user`
- `handle_parameter_alert_notification`
- `has_any_active_role`
- `has_permission`
- `has_role`
- `increment_sheet_view_count`
- `is_staff`
- `jobs_production_report`
- `list_login_lockouts`
- `log_job_status_change`
- `log_role_changes`
- `log_security_violation`
- `log_technical_sheet_change`
- `marcar_execucao_sync`
- `notificar_webhook_status_job`
- `notify_loss_risk`
- `notify_packaging_defect_critical`
- `notify_packaging_task_created`
- `notify_tpm_email`
- `on_job_finished_create_packaging_task`
- `on_packaging_defect_create_rework_job`
- `on_packaging_ready_create_shipment`
- `preventdefault_hold_shipment_update`
- `process_tpm_notifications_cron`
- `purge_cron_run_details`
- `purge_old_logs`
- `record_packaging_defect`
- `record_server_failure`
- `refresh_machine_health_metrics`
- `refresh_operator_rankings`
- `registrar_entrega_webhook`
- `release_login_lockout`
- `remove_operator`
- `remover_agendamento_sync`
- `request_password_reset`
- `resgatar_recompensa`
- `resolve_kpi_alert`
- `rollback_inventory_stock`
- `rollup_cron_p95_daily`
- `security_events_limita_severidade_do_cliente`
- `shift_handovers_valida_links`
- `sincronizar_fornecedor_componente`
- `sincronizar_nome_transportadora`
- `snapshot_cron_health`
- `transfer_inventory_items`
- `trg_lot_movements_performed_by`
- `trg_production_lots_audit`
- `trigger_auto_promotion`
- `trigger_send_tpm_email`
- `update_inventory_stock`
- `update_shipment_status`
- `update_shipment_status(p_shipment_id uuid, p_status text, p_reason text)`
- `validate_inventory_stock`
- `validate_job_technical_sheet`
- `validate_stock_before_movement`
- `verify_audit_chain`

## Edge functions públicas (sem JWT — qualquer um chama)

- `auth-hooks-password-verification`
- `csp-report`

## Rotas protegidas no front

| Rota | Guard | Roles | Arquivo |
|---|---|---|---|
| /admin/segredo | ProtectedRoute | admin, manager | `src/components/auth/ProtectedRoute.accessDenied.test.tsx` |
| /app | ProtectedRoute |  | `scripts/ai-context/gerar.unit.mjs` |
| /area | ProtectedRoute |  | `src/components/auth/ProtectedRoute.adminBypass.test.tsx` |

Guards usados: Protected, ProtectedRoute, RequireAuth

Middleware matcher (Next.js): nenhum

## Grants / Revokes (agrupados por role e privilégio — conforme migrations do repo)

| Ação | Para/De | Privilégios | Objetos |
|---|---|---|---|
| grant | anon | execute | `app_private.has_role` |
| grant | anon, authenticated | execute | `get_public_tracking`, `get_public_tracking`, `get_public_tracking` |
| grant | anon, authenticated, service_role | execute | `get_public_tracking`, `request_password_reset`, `get_public_tracking` |
| grant | authenticated | all | `packaging_waste` |
| grant | authenticated | execute | `has_role`, `get_user_role`, `verify_audit_chain`, `verify_audit_chain`, `increment_sheet_view_count`, `refresh_operator_rankings`, `calculate_days_of_supply`, `has_role`, `get_cron_health`, `get_system_status_summary`, `get_system_status_summary`, `get_packaging_leaderboard`, `get_packaging_manifest`, `approve_maintenance_record`, `record_packaging_defect` … +25 |
| grant | authenticated | select | `packaging_settings`, `cron_health_history`, `cron_p95_daily`, `edge_health_history`, `packaging_equipment`, `webhook_deliveries` |
| grant | authenticated | select, delete | `sync_agendamentos` |
| grant | authenticated | select, insert, update | `first_piece_approvals` |
| grant | authenticated | select, insert, update, delete | `packaging_tasks`, `packaging_defects`, `packaging_checklist_items`, `packaging_task_checklist`, `packaging_sla_overrides`, `webhook_endpoints`, `autonomous_checklist_templates`, `autonomous_maintenance_checks`, `maintenance_sensor_readings`, `tpm_notification_templates_published`, `tpm_executions`, `technical_sheet_checklist_progress`, `technical_message_feedback` |
| grant | authenticated, service_role | execute | `app_private.has_role`, `has_any_active_role`, `packaging_task_sla_status`, `get_cron_health`, `app_private.has_role`, `complete_maintenance_record`, `complete_maintenance_record`, `check_job_overlap`, `audit_job_status_change`, `log_job_status_change`, `verify_audit_chain`, `archive_jobs`, `get_finished_jobs_for_evolution`, `check_job_overlap`, `is_staff` … +13 |
| grant | authenticated, service_role | select | `cadastros_espelho` |
| grant | postgres | all privileges | `cron` |
| grant | postgres, service_role | execute | `log_technical_sheet_change`, `trigger_auto_promotion` |
| grant | service_role | all | `packaging_tasks`, `packaging_defects`, `packaging_settings`, `packaging_checklist_items`, `packaging_task_checklist`, `packaging_sla_overrides`, `cron_health_history`, `cron_p95_daily`, `edge_health_history`, `packaging_waste`, `packaging_equipment`, `autonomous_checklist_templates`, `autonomous_maintenance_checks`, `maintenance_sensor_readings`, `tpm_executions` … +2 |
| grant | service_role | execute | `has_role`, `count_running_machines`, `count_active_operators_since`, `get_user_role`, `increment_sheet_view_count`, `has_role`, `has_any_active_role`, `purge_old_logs`, `purge_old_logs`, `get_cron_health`, `snapshot_cron_health`, `snapshot_cron_health`, `auto_reassign_stale_packaging_tasks`, `rate_limit_check_and_record`, `purge_old_logs` … +23 |
| grant | service_role | insert, update, delete | `cadastros_espelho` |
| grant | service_role | select | `cadastros_espelho_fontes` |
| grant | service_role, authenticated | execute | `executar_fonte_cadastros` |
| grant | service_role, postgres | execute | `snapshot_cron_health` |
| revoke | PUBLIC | all | `log_technical_sheet_change`, `has_any_active_role`, `purge_old_logs`, `get_system_status_summary`, `get_packaging_leaderboard`, `auto_reassign_stale_packaging_tasks`, `get_packaging_manifest`, `app_private.runtime_config`, `app_private.runtime_config_get`, `approve_maintenance_record`, `has_permission`, `app_private.functions_base_url`, `increment_job_lost_pieces`, `refresh_machine_health_metrics`, `refresh_machine_health_metrics` … +14 |
| revoke | PUBLIC | execute | `trigger_auto_promotion`, `handle_new_user`, `log_security_violation`, `verify_audit_chain`, `trigger_auto_promotion`, `log_technical_sheet_change`, `validate_inventory_stock`, `log_security_violation`, `test_rls_policies`, `handle_new_user`, `audit_technical_sheet_changes`, `purge_old_logs`, `on_job_finished_create_packaging_task`, `rate_limit_check_and_record`, `purge_old_logs` … +2 |
| revoke | PUBLIC, anon | all | `get_cron_health`, `cron_expected_interval_minutes`, `get_system_status_summary`, `is_staff`, `approve_maintenance_record`, `approve_maintenance_record`, `approve_maintenance_record`, `check_backup_freshness`, `remove_operator`, `tpm_executions`, `check_tpm_schedules_notifications` |
| revoke | PUBLIC, anon | execute | `complete_maintenance_record`, `complete_maintenance_record`, `check_job_overlap`, `audit_job_status_change`, `log_job_status_change`, `check_job_overlap`, `audit_profile_change`, `complete_maintenance_record` |
| revoke | PUBLIC, anon, authenticated | all | `count_running_machines`, `count_active_operators_since`, `snapshot_cron_health`, `snapshot_cron_health`, `snapshot_cron_health`, `count_running_machines`, `count_active_operators_since`, `enqueue_tpm_maintenance_notifications`, `snapshot_cron_health`, `snapshot_cron_health`, `snapshot_cron_health`, `process_tpm_notifications_cron`, `freeze_tpm_execution_on_approval`, `notify_tpm_email`, `dispatch_pending_push` … +1 |
| revoke | PUBLIC, anon, authenticated | execute | `check_and_notify_kpi_alert`, `test_rls_policies`, `verify_audit_chain`, `verify_audit_chain`, `has_any_active_role`, `on_packaging_ready_create_shipment`, `on_packaging_defect_create_rework_job`, `enforce_packaging_checklist_before_ship`, `notify_packaging_task_created`, `notify_packaging_defect_critical`, `rollup_cron_p95_daily`, `rollup_cron_p95_daily`, `has_role`, `validate_job_technical_sheet`, `log_security_violation` … +1 |
| revoke | anon | all | `increment_job_lost_pieces`, `refresh_machine_health_metrics`, `refresh_machine_health_metrics`, `security_events_limita_severidade_do_cliente`, `production_losses_aplicar_contador`, `transfer_inventory_items`, `replace_abc_job_costs` |
| revoke | anon | execute | `purge_old_logs`, `on_job_finished_create_packaging_task`, `get_system_status_summary`, `rate_limit_check_and_record`, `purge_old_logs`, `insert_csp_report_dedup`, `rate_limit_check_and_record_pair`, `get_packaging_manifest`, `get_packaging_leaderboard`, `get_system_status_summary`, `get_cron_health`, `auto_reassign_stale_packaging_tasks`, `archive_shipment` |
| revoke | anon | insert, update, delete | `public`, `public` |
| revoke | anon | truncate | `public`, `public` |
| revoke | anon, PUBLIC | execute | `resolve_kpi_alert`, `list_login_lockouts`, `release_login_lockout` |
| revoke | anon, authenticated | all | `record_server_failure`, `email_has_account` |
| revoke | anon, authenticated, public | execute | `get_user_role`, `increment_sheet_view_count` |
| revoke | authenticated | all | `refresh_machine_health_metrics`, `security_events_limita_severidade_do_cliente`, `production_losses_aplicar_contador` |
| revoke | authenticated | execute | `purge_old_logs`, `on_job_finished_create_packaging_task`, `rate_limit_check_and_record`, `purge_old_logs`, `insert_csp_report_dedup`, `rate_limit_check_and_record_pair` |
| revoke | authenticated | truncate | `public`, `public` |
| revoke | public | all | `get_cron_health`, `get_public_tracking`, `get_public_tracking`, `record_packaging_defect`, `assign_packaging_task`, `get_public_tracking`, `purge_old_logs` |
| revoke | public | execute | `validate_stock_before_movement`, `log_job_status_change`, `check_and_notify_kpi_alert`, `audit_machine_changes`, `audit_job_changes`, `rollback_inventory_stock`, `audit_log_immutable`, `log_security_violation`, `compute_audit_hash`, `process_audit_log_hashing`, `calculate_audit_hash` |
| revoke | public, anon | all | `app_private.has_role`, `app_private.has_role`, `apply_job_sort_order`, `jobs_production_report`, `deactivate_user`, `deactivate_user`, `resgatar_recompensa`, `listar_abnormalidades_autonomas`, `anonymize_user`, `export_user_data`, `agendar_sync`, `agendar_sync` |
| revoke | public, anon | execute | `verify_audit_chain`, `archive_jobs`, `get_finished_jobs_for_evolution`, `trg_lot_movements_performed_by` |
| revoke | public, anon, authenticated | all | `audit_profile_change`, `app_private.nome_da_funcao_na_url`, `audit_profile_change`, `app_private.nome_da_funcao_na_url`, `enfileirar_webhook`, `registrar_entrega_webhook`, `marcar_execucao_sync`, `tg_autonomous_touch_updated_at`, `fp_validar_registro_primeira_peca`, `fp_validar_decisao_primeira_peca`, `fp_exigir_aprovacao_para_concluir`, `fp_evento_primeira_peca`, `fast_evento_gravacao_concluida`, `fast_evento_manuseio_concluido`, `fast_evento_perda_registrada` … +1 |
| revoke | public, anon, authenticated | execute | `has_role`, `archive_finished_jobs`, `archive_finished_jobs` |

## Riscos de acesso detectados

| Tabela | Problema | Arquivos |
|---|---|---|
| `profiles` | front faz DELETE mas nenhuma política RLS permite DELETE → vai falhar/retornar vazio para usuários | `supabase/migrations/20261205130000_165_desativar_usuario_de_verdade.sql`<br>`supabase/migrations/20261205143000_165_desativar_usuario_de_verdade.sql` |
| `spc_measurements` | front faz DELETE mas nenhuma política RLS permite DELETE → vai falhar/retornar vazio para usuários | `src/features/analytics/hooks/useSPC.ts` |

## Multi-tenancy

_nenhuma coluna de tenant identificada — sistema single-tenant ou isolamento por usuário (auth.uid())_

## Soft delete (registros 'apagados' continuam na tabela — filtre!)

| Tabela | Coluna |
|---|---|
| `abc_activities` | `is_active` |
| `abc_cost_pools` | `is_active` |
| `archived_jobs` | `archived_at` |
| `autonomous_checklist_templates` | `is_active` |
| `bitrix24_field_mappings` | `is_active` |
| `cron_health_history` | `active` |
| `energy_targets` | `is_active` |
| `erp_api_keys` | `is_active` |
| `gamification_rewards` | `is_active` |
| `inventory_items` | `is_active` |
| `ip_allowlist` | `is_active` |
| `machine_predictions` | `is_active` |
| `machine_setting_profiles` | `is_active` |
| `machines` | `is_active` |
| `maintenance_checklists` | `is_active` |
| `maintenance_schedules` | `is_active` |
| `packaging_checklist_items` | `is_active` |
| `packaging_sla_overrides` | `is_active` |
| `production_inks` | `is_active` |
| `production_lots` | `deleted_at` |
| `rate_limit_settings` | `is_active` |
| `shift_checklist_templates` | `is_active` |
| `shipments` | `archived_at` |
| `shipping_providers` | `is_active` |
| `spc_control_parameters` | `is_active` |
| `sync_agendamentos` | `ativo` |
| `technical_sheets` | `is_active` |
| `tpm_notification_templates` | `is_active` |
| `user_roles` | `is_active` |
| `webhook_endpoints` | `ativo` |

## Auditoria (colunas de rastreio)

| Tabela | Colunas |
|---|---|
| `abc_activities` | `created_at`, `updated_at` |
| `abc_activity_rates` | `created_at`, `updated_at` |
| `abc_cost_pools` | `created_at`, `updated_at` |
| `abc_job_costs` | `created_at` |
| `archived_jobs` | `created_at`, `updated_at` |
| `audit_log` | `created_at` |
| `autonomous_checklist_templates` | `created_at`, `created_by`, `updated_at` |
| `autonomous_maintenance_checks` | `created_at`, `updated_at` |
| `backup_logs` | `created_at` |
| `bitrix24_field_mappings` | `created_at`, `updated_at` |
| `bitrix24_oauth_states` | `created_at` |
| `bitrix24_oauth_tokens` | `created_at`, `updated_at` |
| `blocked_ips` | `created_at` |
| `business_config` | `updated_at`, `updated_by` |
| `cadastros_espelho` | `atualizado_em` |
| `chat_messages` | `created_at` |
| `cron_health_history` | `created_at` |
| `cron_p95_daily` | `created_at`, `updated_at` |
| `csp_violation_reports` | `created_at` |
| `daily_summaries` | `created_at` |
| `dashboard_layouts` | `created_at`, `updated_at` |
| `dashboard_presets` | `created_at`, `updated_at` |
| `document_versions` | `created_at` |
| `edge_health_history` | `created_at` |
| `efficiency_alert_history` | `created_at` |
| `energy_alerts` | `created_at` |
| `energy_consumption` | `created_at` |
| `energy_targets` | `created_at`, `created_by`, `updated_at` |
| `erp_api_keys` | `created_at`, `created_by` |
| `error_logs` | `created_at` |
| `feature_flags` | `created_at`, `updated_at` |
| `gamification_rewards` | `created_at` |
| `geo_blocking_logs` | `created_at` |
| `geo_blocking_rules` | `created_at`, `created_by`, `updated_at` |
| `geo_blocking_settings` | `updated_at`, `updated_by` |
| `inventory_items` | `created_at`, `updated_at` |
| `inventory_movements` | `created_at` |
| `ip_allowlist` | `created_at`, `created_by` |
| `job_status_history` | `created_at` |
| `jobs` | `created_at`, `updated_at` |
| `kpi_alerts` | `created_at` |
| `login_audit` | `created_at` |
| `login_lockouts` | `created_at`, `updated_at` |
| `lot_components` | `created_at` |
| `lot_movements` | `created_at` |
| `lot_quality_inspections` | `created_at` |
| `machine_downtime` | `created_at` |
| `machine_predictions` | `created_at` |
| `machine_setting_profiles` | `created_at`, `created_by`, `updated_at` |
| `machines` | `created_at` |
| `maintenance_alerts` | `created_at` |
| `maintenance_checklist_items` | `created_at` |
| `maintenance_checklists` | `created_at`, `updated_at` |
| `maintenance_records` | `created_at` |
| `maintenance_schedules` | `created_at`, `created_by`, `updated_at` |
| `maintenance_sensor_readings` | `created_at` |
| `maintenance_types` | `created_at` |
| `materials` | `created_at`, `updated_at` |
| `new_device_alerts` | `created_at` |
| `operator_achievements` | `created_at` |
| `operator_goals` | `created_at`, `created_by`, `updated_at` |
| `operator_skills` | `created_at`, `updated_at` |
| `operator_status_audit` | `created_at` |
| `packaging_checklist_items` | `created_at`, `updated_at` |
| `packaging_defects` | `created_at`, `updated_at` |
| `packaging_settings` | `created_at`, `updated_at` |
| `packaging_sla_overrides` | `created_at`, `created_by`, `updated_at` |
| `packaging_task_checklist` | `created_at`, `updated_at` |
| `packaging_tasks` | `created_at`, `updated_at` |
| `password_reset_requests` | `created_at` |
| `pre_production_checklists` | `created_at` |
| `prediction_history` | `created_at` |
| `product_categories` | `created_at`, `updated_at` |
| `production_inks` | `created_at`, `created_by`, `updated_at` |
| `production_losses` | `created_at` |
| `production_lots` | `created_at`, `deleted_by`, `updated_at`, `updated_by` |
| `profiles` | `created_at`, `updated_at` |
| `push_notifications` | `created_at` |
| `push_subscriptions` | `created_at`, `updated_at` |
| `query_telemetry` | `created_at` |
| `rate_limit_logs` | `created_at` |
| `rate_limit_settings` | `created_at`, `created_by`, `updated_at` |
| `report_templates` | `created_at`, `updated_at` |
| `reward_redemptions` | `created_at` |
| `rls_test_results` | `created_at` |
| `role_permissions` | `created_at`, `created_by`, `updated_at` |
| `security_events` | `created_at` |
| `shift_checklist_templates` | `created_at`, `created_by`, `updated_at` |
| `shift_handover_checklist` | `created_at` |
| `shift_handovers` | `created_at`, `updated_at` |
| `shift_occurrences` | `created_at` |
| `shift_pending_tasks` | `created_at`, `updated_at` |
| `shipments` | `created_at`, `updated_at` |
| `shipping_providers` | `created_at`, `updated_at` |
| `spc_alerts` | `created_at` |
| `spc_control_parameters` | `created_at`, `updated_at` |
| `spc_measurements` | `created_at` |
| `sync_agendamentos` | `criado_em`, `criado_por` |
| `technical_conversations` | `created_at`, `updated_at` |
| `technical_documents` | `created_at`, `updated_at` |
| `technical_message_feedback` | `created_at`, `updated_at` |
| `technical_messages` | `created_at` |
| `technical_sheet_audit` | `created_at` |
| `technical_sheet_audit_logs` | `created_at` |
| `technical_sheet_checklist_progress` | `updated_at` |
| `technical_sheet_favorites` | `created_at` |
| `technical_sheet_materials` | `created_at` |
| `technical_sheet_steps` | `created_at` |
| `technical_sheet_tips` | `created_at` |
| `technical_sheet_versions` | `created_at`, `created_by` |
| `technical_sheets` | `created_at`, `created_by`, `updated_at`, `updated_by` |
| `techniques` | `created_at` |
| `telemetry_traces` | `created_at` |
| `tpm_execution_alerts` | `created_at` |
| `tpm_execution_audit_logs` | `created_at` |
| `tpm_execution_parts` | `created_at` |
| `tpm_execution_supplies` | `created_at` |
| `tpm_executions` | `created_at`, `updated_at` |
| `tpm_notification_queue` | `created_at` |
| `tpm_notification_templates` | `created_at`, `updated_at` |
| `tpm_parameter_alerts` | `created_at` |
| `tpm_severity_configs` | `created_at`, `updated_at` |
| `user_devices` | `created_at` |
| `user_favorites` | `created_at`, `updated_at` |
| `user_mfa_settings` | `created_at`, `updated_at` |
| `user_notification_settings` | `created_at`, `updated_at` |
| `user_roles` | `created_at` |
| `webhook_deliveries` | `created_at` |
| `webhook_endpoints` | `created_at`, `criado_por`, `updated_at` |
| `webhook_logs` | `created_at` |

## Dados pessoais / sensíveis (LGPD — cuidado em logs, exports, prompts de IA)

| Tabela | Coluna |
|---|---|
| `blocked_ips` | `ip_address` |
| `geo_blocking_logs` | `ip_address` |
| `ip_allowlist` | `ip_address` |
| `login_audit` | `ip_address` |
| `new_device_alerts` | `ip_address` |
| `profiles` | `phone` |
| `rate_limit_logs` | `ip_address` |
| `security_events` | `ip_address` |
| `user_devices` | `ip_address` |

## Colunas de dinheiro (tipo importa: numeric ✅ / float ❌)

| Tabela | Coluna | Tipo |
|---|---|---|
| `abc_activities` | `cost_driver` | `text` |
| `abc_job_costs` | `total_cost` | `numeric(12,2)` |
| `archived_jobs` | `shipping_status` | `text` |
| `cadastros_espelho_fontes` | `total` | `integer` |
| `energy_consumption` | `cost_per_kwh` | `numeric` |
| `energy_consumption` | `total_cost` | `numeric` |
| `gamification_rewards` | `cost_points` | `integer` |
| `inventory_items` | `price_per_unit` | `numeric` |
| `jobs` | `shipping_status` | `text` |
| `machine_health_metrics` | `total_jobs` | `integer` |
| `machine_health_metrics` | `total_produced` | `integer` |
| `machine_health_metrics` | `total_losses` | `integer` |
| `machine_health_metrics` | `total_production_hours` | `numeric(10,2)` |
| `maintenance_records` | `total_cost` | `numeric(10,2)` |
| `operator_rankings` | `total_points` | `integer` |
| `operator_rankings` | `total_produced` | `integer` |
| `packaging_tasks` | `total_weight_kg` | `numeric(10,3)` |
| `shipments` | `tax_cost` | `numeric(10,2)` |
| `shipments` | `cost_currency` | `text` |
| `tpm_execution_parts` | `cost` | `numeric` |
