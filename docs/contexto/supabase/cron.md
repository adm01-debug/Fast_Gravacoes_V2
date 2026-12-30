# Cron (pg_cron)

Horários em UTC. Execuções recentes em `cron-runs.md`. O `command` de cada job nunca sai daqui (pode ter URL e cabeçalho com segredo, ex.: `x-cron-secret`) — só o nome das funções chamadas; ver `redigir_comando_cron()` em `scripts/supabase_snapshot/snapshot.py`.

| id | nome | schedule | ativo | database | usuário | chama |
|---|---|---|---|---|---|---|
| 3 | snapshot-cron-health-15min | `*/15 * * * *` | sim | postgres | postgres | `chama: public.snapshot_cron_health` |
| 7 | purge-old-logs-daily | `15 3 * * *` | sim | postgres | postgres | `chama: public.purge_old_logs` |
| 9 | rollup-cron-p95-daily | `20 3 * * *` | sim | postgres | postgres | `chama: public.rollup_cron_p95_daily` |
| 12 | auto-reassign-packaging-30min | `*/5 * * * *` | sim | postgres | postgres | `chama: public.auto_reassign_stale_packaging_tasks` |
| 13 | auto-promote-jobs-fallback | `*/5 * * * *` | sim | postgres | postgres | `chama: net.http_post` |
| 22 | archive-finished-jobs-daily | `7 4 * * *` | sim | postgres | postgres | `chama: public.archive_finished_jobs` |
| 35 | refresh-machine-health-metrics | `10 4 * * *` | sim | postgres | postgres | `chama: public.refresh_machine_health_metrics` |
| 39 | cron-alert-email-every-30min | `*/30 * * * *` | sim | postgres | postgres | `chama: net.http_post` |
| 40 | health-monitor-every-5min | `*/5 * * * *` | sim | postgres | postgres | `chama: net.http_post` |
| 41 | metrics-collector-every-5min | `*/5 * * * *` | sim | postgres | postgres | `chama: net.http_post` |
| 42 | backup-scheduler-daily | `30 6 * * *` | sim | postgres | postgres | `chama: net.http_post` |
| 47 | tpm-maintenance-notifications-daily | `5 8 * * *` | sim | postgres | postgres | `chama: public.enqueue_tpm_maintenance_notifications` |
| 101 | backup-retention-weekly | `45 6 * * 0` | sim | postgres | postgres | `(sem chamada reconhecida)` |
| 102 | security-alert-daily | `15 7 * * *` | sim | postgres | postgres | `chama: net.http_post` |
| 104 | tpm-notifications-daily | `10 8 * * *` | sim | postgres | postgres | `chama: net.http_post` |
| 105 | operator-achievements-daily | `45 2 * * *` | sim | postgres | postgres | `chama: net.http_post` |
| 106 | manutencao-poda-leituras-simuladas | `15 4 * * *` | sim | postgres | postgres | `(sem chamada reconhecida)` |
| 107 | send-email-report-daily | `20 7 * * *` | sim | postgres | postgres | `chama: net.http_post` |
| 108 | send-email-report-weekly | `30 7 * * 1` | sim | postgres | postgres | `chama: net.http_post` |
| 109 | send-email-report-monthly | `40 7 1 * *` | sim | postgres | postgres | `chama: net.http_post` |
| 110 | refresh-operator-rankings-daily | `5 2 * * *` | sim | postgres | postgres | `chama: public.refresh_operator_rankings` |
| 111 | refresh-operator-rankings-weekly | `15 2 * * *` | sim | postgres | postgres | `chama: public.refresh_operator_rankings` |
| 112 | refresh-operator-rankings-monthly | `25 2 * * *` | sim | postgres | postgres | `chama: public.refresh_operator_rankings` |
| 113 | tpm-notifications-every-hour | `5 * * * *` | sim | postgres | postgres | `chama: public.process_tpm_notifications_cron` |
| 114 | dispatch-pending-push-every-minute | `* * * * *` | sim | postgres | postgres | `chama: public.dispatch_pending_push` |
| 116 | purge-cron-run-details-daily | `15 7 * * *` | sim | postgres | postgres | `chama: public.purge_cron_run_details` |
| 117 | cleanup-security-logs-daily | `0 6 * * *` | sim | postgres | postgres | `chama: net.http_post` |
| 118 | cron-cleanup-daily | `50 6 * * *` | sim | postgres | postgres | `chama: net.http_post` |
| 119 | calculate-rankings-daily | `10 6 * * *` | sim | postgres | postgres | `chama: net.http_post` |
| 120 | calculate-inventory-intelligence-daily | `20 6 * * *` | sim | postgres | postgres | `chama: net.http_post` |
| 121 | daily-maintenance-summary-daily | `35 6 * * *` | sim | postgres | postgres | `chama: net.http_post` |
