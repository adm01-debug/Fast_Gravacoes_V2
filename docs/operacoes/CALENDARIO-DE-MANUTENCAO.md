# Calendário de manutenção

O que roda sozinho e o que depende de alguém. Crons do banco copiados do snapshot de produção
(`origin/contexto`, `docs/contexto/supabase/cron.md`, 2026-12-24); para o estado de hoje e o resultado
das execuções, leia `cron.md` e `cron-runs.md`. Horários em **UTC** (Brasília = UTC−3).

## Rotina humana (proposta)

| Quando | O que | Onde olhar |
|---|---|---|
| Diário | backup do dia passou; falha abre issue `[falha-ci] DB Backup` | Actions → DB Backup; issues com rótulo `falha-ci` |
| Semanal | PRs do Dependabot; CI e Deploy da `main` verdes | GitHub |
| Semanal | crons com falha e alertas | `/admin/monitoring`, `cron-runs.md` |
| Mensal | tamanho do banco e de `error_logs` | `DIAGNOSTICO-ERROR-LOGS.md`, `stats.md` |
| Trimestral | rever acessos, restore completo (inclui o que o dump não cobre) | `RUNBOOK.md` |
| Anual ou em incidente | rotação de segredos | `ROTACAO-DE-SEGREDOS.md` |

## GitHub Actions agendados

| Cron (UTC) | Workflow | Faz |
|---|---|---|
| `3,33 * * * *` | `contexto.yml` | regenera o snapshot da branch `contexto` |
| `17 5 * * *` | `db-backup.yml` | dump de `public` e `app_private` + teste de restauração (artefato por 35 dias) |
| `15 7 * * *` | `settings-guard.yml` | confere as configurações do repositório |
| `56 7 * * 1` | `branch-hygiene-audit.yml` | audita branches antigas |
| `27 10 * * 1` | `inventario-estado-semanal.yml` | inventário semanal de estado |

Dependabot: segunda, 06:00 de Brasília (`.github/dependabot.yml`).

## Crons do banco (`pg_cron`, 31 jobs)

| Cron (UTC) | Job | Ativo |
|---|---|---|
| `*/5 * * * *` | `auto-promote-jobs-fallback` | sim |
| `*/5 * * * *` | `auto-reassign-packaging-30min` | sim |
| `*/30 * * * *` | `cron-alert-email-every-30min` | sim |
| `* * * * *` | `dispatch-pending-push-every-minute` | sim |
| `*/5 * * * *` | `health-monitor-every-5min` | sim |
| `*/5 * * * *` | `metrics-collector-every-5min` | sim |
| `*/15 * * * *` | `snapshot-cron-health-15min` | sim |
| `5 * * * *` | `tpm-notifications-every-hour` | sim |
| `5 2 * * *` | `refresh-operator-rankings-daily` | sim |
| `15 2 * * *` | `refresh-operator-rankings-weekly` | sim |
| `25 2 * * *` | `refresh-operator-rankings-monthly` | sim |
| `45 2 * * *` | `operator-achievements-daily` | sim |
| `15 3 * * *` | `purge-old-logs-daily` | sim |
| `20 3 * * *` | `rollup-cron-p95-daily` | sim |
| `7 4 * * *` | `archive-finished-jobs-daily` | sim |
| `10 4 * * *` | `refresh-machine-health-metrics` | sim |
| `15 4 * * *` | `manutencao-poda-leituras-simuladas` | sim |
| `0 6 * * *` | `cleanup-security-logs-daily` | sim |
| `10 6 * * *` | `calculate-rankings-daily` | sim |
| `20 6 * * *` | `calculate-inventory-intelligence-daily` | sim |
| `30 6 * * *` | `backup-scheduler-daily` | sim |
| `35 6 * * *` | `daily-maintenance-summary-daily` | sim |
| `45 6 * * 0` | `backup-retention-weekly` | sim |
| `50 6 * * *` | `cron-cleanup-daily` | sim |
| `15 7 * * *` | `purge-cron-run-details-daily` | sim |
| `15 7 * * *` | `security-alert-daily` | sim |
| `20 7 * * *` | `send-email-report-daily` | sim |
| `30 7 * * 1` | `send-email-report-weekly` | sim |
| `40 7 1 * *` | `send-email-report-monthly` | sim |
| `5 8 * * *` | `tpm-maintenance-notifications-daily` | sim |
| `10 8 * * *` | `tpm-notifications-daily` | sim |
