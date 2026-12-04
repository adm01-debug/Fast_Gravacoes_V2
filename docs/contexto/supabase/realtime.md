# Realtime

## Publications

| publication | all tables | insert | update | delete | truncate |
|---|---|---|---|---|---|
| supabase_realtime | não | sim | sim | sim | sim |
| supabase_realtime_messages_publication | não | sim | não | não | não |

## Tabelas publicadas (Postgres Changes)

| publication | tabela | replica identity |
|---|---|---|
| supabase_realtime | public.blocked_ips | default |
| supabase_realtime | public.chat_messages | default |
| supabase_realtime | public.daily_summaries | default |
| supabase_realtime | public.efficiency_alert_history | default |
| supabase_realtime | public.jobs | default |
| supabase_realtime | public.machine_predictions | default |
| supabase_realtime | public.machines | default |
| supabase_realtime | public.maintenance_alerts | default |
| supabase_realtime | public.maintenance_records | default |
| supabase_realtime | public.maintenance_schedules | default |
| supabase_realtime | public.operator_goals | default |
| supabase_realtime | public.operator_machines | default |
| supabase_realtime | public.packaging_defects | default |
| supabase_realtime | public.packaging_tasks | default |
| supabase_realtime | public.password_reset_requests | default |
| supabase_realtime | public.profiles | default |
| supabase_realtime | public.push_notifications | full |
| supabase_realtime | public.qr_scan_history | default |
| supabase_realtime | public.security_events | default |
| supabase_realtime | public.shift_handovers | default |
| supabase_realtime | public.shift_pending_tasks | default |
| supabase_realtime | public.technical_conversations | default |
| supabase_realtime | public.technical_sheets | default |
| supabase_realtime | public.techniques | default |
| supabase_realtime | public.tpm_parameter_alerts | default |
| supabase_realtime | public.user_favorites | default |

## Broadcast / Presence (policies em realtime.messages)

_nenhum_
