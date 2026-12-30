# Lints de segurança e performance

Verificações objetivas feitas no catálogo. Um agente deve ler isto antes de propor mudanças em RLS, functions ou índices.

| severidade | código | objeto | detalhe |
|---|---|---|---|
| MÉDIA | rls_no_policies | public.cadastros_espelho_fontes | RLS ligado sem policies: inacessível via API (só service_role). |
| BAIXA | extension_in_public | pg_net | Extensão instalada no schema public (recomendado: schema extensions). |
| BAIXA | fk_without_index | public.autonomous_checklist_templates.autonomous_checklist_templates_created_by_fkey | FK sem índice nas colunas ['created_by']: joins e DELETE/UPDATE na tabela pai ficam lentos. |
| BAIXA | fk_without_index | public.autonomous_maintenance_checks.autonomous_maintenance_checks_template_id_fkey | FK sem índice nas colunas ['template_id']: joins e DELETE/UPDATE na tabela pai ficam lentos. |
| BAIXA | fk_without_index | public.first_piece_approvals.first_piece_approvals_decidido_por_fkey | FK sem índice nas colunas ['decidido_por']: joins e DELETE/UPDATE na tabela pai ficam lentos. |
| BAIXA | fk_without_index | public.first_piece_approvals.first_piece_approvals_registrado_por_fkey | FK sem índice nas colunas ['registrado_por']: joins e DELETE/UPDATE na tabela pai ficam lentos. |
| BAIXA | fk_without_index | public.inventory_items.inventory_items_deactivated_by_fkey | FK sem índice nas colunas ['deactivated_by']: joins e DELETE/UPDATE na tabela pai ficam lentos. |
| BAIXA | fk_without_index | public.maintenance_sensor_readings.maintenance_sensor_readings_recorded_by_fkey | FK sem índice nas colunas ['recorded_by']: joins e DELETE/UPDATE na tabela pai ficam lentos. |
| BAIXA | fk_without_index | public.production_lots.production_lots_deleted_by_fkey | FK sem índice nas colunas ['deleted_by']: joins e DELETE/UPDATE na tabela pai ficam lentos. |
| BAIXA | fk_without_index | public.production_lots.production_lots_updated_by_fkey | FK sem índice nas colunas ['updated_by']: joins e DELETE/UPDATE na tabela pai ficam lentos. |
| BAIXA | fk_without_index | public.shipments.shipments_archived_by_fkey | FK sem índice nas colunas ['archived_by']: joins e DELETE/UPDATE na tabela pai ficam lentos. |
| BAIXA | fk_without_index | public.technical_message_feedback.technical_message_feedback_user_id_fkey | FK sem índice nas colunas ['user_id']: joins e DELETE/UPDATE na tabela pai ficam lentos. |
| BAIXA | fk_without_index | public.technical_sheet_checklist_progress.technical_sheet_checklist_progress_user_id_fkey | FK sem índice nas colunas ['user_id']: joins e DELETE/UPDATE na tabela pai ficam lentos. |
| BAIXA | policy_auth_fn_not_wrapped | public.first_piece_approvals.Coordenacao decide primeira peca | Policy chama auth.uid()/jwt() sem `(select ...)`: é reavaliada por linha; envolva em subselect. |
| BAIXA | policy_auth_fn_not_wrapped | public.first_piece_approvals.Perfis ativos registram primeira peca | Policy chama auth.uid()/jwt() sem `(select ...)`: é reavaliada por linha; envolva em subselect. |
| BAIXA | policy_auth_fn_not_wrapped | public.technical_message_feedback.Usuario atualiza o proprio feedback | Policy chama auth.uid()/jwt() sem `(select ...)`: é reavaliada por linha; envolva em subselect. |
| BAIXA | policy_auth_fn_not_wrapped | public.technical_message_feedback.Usuario grava o proprio feedback | Policy chama auth.uid()/jwt() sem `(select ...)`: é reavaliada por linha; envolva em subselect. |
| BAIXA | policy_auth_fn_not_wrapped | public.technical_message_feedback.Usuario remove o proprio feedback | Policy chama auth.uid()/jwt() sem `(select ...)`: é reavaliada por linha; envolva em subselect. |
| BAIXA | policy_auth_fn_not_wrapped | public.technical_message_feedback.Usuario ve o proprio feedback | Policy chama auth.uid()/jwt() sem `(select ...)`: é reavaliada por linha; envolva em subselect. |
| BAIXA | policy_auth_fn_not_wrapped | public.technical_sheet_checklist_progress.Gravar o proprio progresso do checklist | Policy chama auth.uid()/jwt() sem `(select ...)`: é reavaliada por linha; envolva em subselect. |
| BAIXA | policy_auth_fn_not_wrapped | public.technical_sheet_checklist_progress.Ver progresso do checklist | Policy chama auth.uid()/jwt() sem `(select ...)`: é reavaliada por linha; envolva em subselect. |
| INFO | realtime_replica_identity | public.security_events | Publicada no Realtime sem REPLICA IDENTITY FULL: eventos de UPDATE/DELETE não trazem `old` completo. |
| INFO | rpc_anon_executable | public.get_public_tracking(p_job_id uuid, p_order_number text, p_confirmacao text) | SECURITY DEFINER chamável via RPC por anon (sem login): roda com privilégios do owner. Confirme que é intencional (Supabase dá EXECUTE a anon por padrão; revogue se não for API pública). |
| INFO | rpc_anon_executable | public.request_password_reset(p_email text, p_requested_by_name text, p_expires_days integer) | SECURITY DEFINER chamável via RPC por anon (sem login): roda com privilégios do owner. Confirme que é intencional (Supabase dá EXECUTE a anon por padrão; revogue se não for API pública). |
