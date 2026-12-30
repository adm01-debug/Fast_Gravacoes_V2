# Realtime

## Publications

| publication | all tables | insert | update | delete | truncate |
|---|---|---|---|---|---|
| supabase_realtime | não | sim | sim | sim | sim |
| supabase_realtime_messages_publication | não | sim | não | não | não |

## Tabelas publicadas (Postgres Changes)

| publication | tabela | replica identity |
|---|---|---|
| supabase_realtime | public.blocked_ips | full |
| supabase_realtime | public.chat_messages | full |
| supabase_realtime | public.daily_summaries | full |
| supabase_realtime | public.efficiency_alert_history | full |
| supabase_realtime | public.inventory_items | full |
| supabase_realtime | public.inventory_movements | full |
| supabase_realtime | public.jobs | full |
| supabase_realtime | public.lot_movements | full |
| supabase_realtime | public.machine_predictions | full |
| supabase_realtime | public.machines | full |
| supabase_realtime | public.maintenance_alerts | full |
| supabase_realtime | public.maintenance_records | full |
| supabase_realtime | public.maintenance_schedules | full |
| supabase_realtime | public.materials | full |
| supabase_realtime | public.operator_goals | full |
| supabase_realtime | public.operator_machines | full |
| supabase_realtime | public.packaging_defects | full |
| supabase_realtime | public.packaging_tasks | full |
| supabase_realtime | public.password_reset_requests | full |
| supabase_realtime | public.product_categories | full |
| supabase_realtime | public.production_lots | full |
| supabase_realtime | public.profiles | full |
| supabase_realtime | public.push_notifications | full |
| supabase_realtime | public.qr_scan_history | full |
| supabase_realtime | public.security_events | default |
| supabase_realtime | public.shift_handovers | full |
| supabase_realtime | public.shift_pending_tasks | full |
| supabase_realtime | public.shipments | full |
| supabase_realtime | public.shipping_providers | full |
| supabase_realtime | public.technical_conversations | full |
| supabase_realtime | public.technical_sheets | full |
| supabase_realtime | public.techniques | full |
| supabase_realtime | public.tpm_parameter_alerts | full |
| supabase_realtime | public.user_favorites | full |

## Broadcast / Presence (policies em realtime.messages)

_nenhum_
