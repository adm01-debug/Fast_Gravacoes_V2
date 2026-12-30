# Registry de Edge Functions — gatilhos e validação de entrada

35 functions. Este arquivo responde: **quem pode chamar cada function, de onde,
e se o gatilho está versionado no repositório.** Sem isso, nenhuma function pode
ser considerada "órfã" com segurança — algumas são chamadas por fora do código
(pg_cron, DB webhooks do painel, integrações externas) e não aparecem em grep.

Complementa `README.md` (inventário da camada 2 de autenticação).

## Legenda de gatilho

- **frontend** — `supabase.functions.invoke()` ou `edgeFunctionFetch()` em `src/`.
- **pg_cron** — job agendado no banco. O schedule só está versionado se houver
  `cron.schedule(...)` em `supabase/migrations/` — do contrário vive só no painel.
- **db-webhook** — Database Webhook do Supabase (INSERT/UPDATE em tabela).
  Configurado no painel, **não** versionável por migration — a única fonte de
  verdade é o painel. Ver seção "Webhooks de banco" abaixo.
- **db-trigger** — `pg_net.http_post` dentro de trigger PL/pgSQL versionado.
- **externo** — chamado por sistema de fora (ERP, Bitrix24, webhooks de push).
- **interno** — chamado por outra edge function.
- **órfã** — nenhum gatilho encontrado em código, migrations ou integrações
  conhecidas. Não deletar sem confirmar no painel de crons/webhooks.

## Tabela

| Function | Gatilho | Versionado onde | Validação de entrada |
|---|---|---|---|
| approve-password-reset | frontend (admin) | `src/` invoke | zod via `_shared` |
| auth-hooks-password-verification | Auth Hook do Supabase (`password_verification_attempt`) — chamado pelo servidor de Auth, sem JWT | `config.toml` (`verify_jwt=false`); ligar o hook é configuração do painel de Auth | assinatura HMAC Standard Webhooks em `_shared/authHookSignature.ts` (fail-closed sem `AUTH_HOOK_SECRET`) |
| auto-promote-jobs | frontend + db-trigger (`on_job_finished_promote` → `trigger_auto_promotion`) + pg_cron (`auto-promote-jobs-fallback`, */5min) | migration `20260512110942` + `20261001143100` | própria |
| backup-scheduler | pg_cron **(painel — não versionado)** | — | própria |
| bitrix24-sync | frontend + externo (webhook Bitrix24) | `src/` | `_shared/contracts` |
| calculate-inventory-intelligence | frontend + pg_cron (painel) | `src/` | `_shared` |
| calculate-rankings | frontend + pg_cron (painel) | `src/` | própria |
| check-login-lockout | frontend (pré-login) | `authService.ts` | `lockoutRequestSchema` |
| cleanup-security-logs | pg_cron **(painel — não versionado)** | — | própria |
| create-operator | frontend (admin, AAL2) | `src/` | zod via `_shared` |
| cron-alert-email | pg_cron (`20261126120000` → `cron-alert-email-every-30min`) | — | própria |
| cron-cleanup | pg_cron **(painel — não versionado)** | — | própria |
| csp-report | externo (browser CSP reports; `verify_jwt = false`, rate-limit 300/min) | — | zod própria (strip) |
| daily-maintenance-summary | frontend + pg_cron (painel) | `src/` | própria |
| erp-api | externo (ERP/Bitrix24, `x-api-key`) | contrato em `src/test/erpApiContracts.test.ts` | `_shared/contracts` |
| excel-export | `useDataExport` (aviso "Exportar mais no servidor" quando o limite de 10.000 linhas do navegador corta a exportação) | coordinator/manager/admin | própria |
| external-db-bridge | API para sistemas externos (sem chamador em `src/` por desenho); allowlist de tabelas/RPCs em `policy.ts`; telemetria só das consultas lentas ou com erro (`severity !== "normal"`) em `query_telemetry`, exibida em `/admin/telemetria` (`AdminTelemetriaPage`, coordinator/manager) | admin/manager (`requireRole`); escrita só para papéis de `isWriteAllowedForRoles` | `_shared` |
| health-check | interno (`health-monitor`) + monitoramento externo | `health-monitor/index.ts` | n/a (GET stub) |
| health-monitor | pg_cron versionado `health-monitor-every-5min` (`20261126120000`) — a cada 5 min | — | própria |
| image-optimizer | `src/lib/imageCompression.ts` (plano B quando o aparelho não decodifica a foto) | qualquer usuário autenticado | `_shared` |
| metrics-collector | pg_cron versionado `metrics-collector-every-5min` (`20261126120000`) — a cada 5 min; tela em `SystemMetricsCard` | `src/features/admin/hooks/useSystemMetrics.ts` | própria |
| ml-predictions | frontend | `src/` | `_shared` |
| new-device-alert | frontend (pós-login) | `src/` | própria |
| pdf-generator | frontend | `src/` | própria |
| security-alert | pg_cron **(painel — não versionado)** | — | própria |
| send-email-report | pg_cron **(painel — não versionado)** | — | própria |
| send-loss-risk-alert | db-trigger versionado `on_tpm_execution_alert` (`20260508144832`) via pg_net + possível db-webhook no painel | — | `tpmExecutionAlertWebhookSchema` |
| send-push-notification | frontend + interno (`new-device-alert`) | `src/`, `new-device-alert/index.ts` | própria |
| send-tpm-email | db-trigger versionado `on_maintenance_alert_insert` (`20260508115950`) via pg_net + possível db-webhook no painel; migration `20261001143100` (PR #79) recria `trigger_send_tpm_email` lendo URL/secret de `app.settings.*` | — | `tpmAlertWebhookSchema` |
| technical-assistant | frontend (`edgeFunctionFetch`) | `src/pages/TechnicalAssistantPage.tsx` | própria |
| tpm-notifications | pg_cron **(painel — não versionado)** | — | própria |
| tpm-notification-test | frontend (`useTpmNotificationTest` na aba de Notificações das Configurações) | `src/features/notifications/hooks/useTpmNotificationTest.ts` | papel admin/manager/coordinator/operator + canal na allowlist; chama `tpm-notifications` com `CRON_SECRET` |
| update-operator | frontend (admin) | `src/` | própria |
| validate-login-ip | **órfã** — rate-limit-by-IP fail-open, nunca ligada ao login | — | `validateIPRequestSchema` |
| webhook-handler | frontend + externo (providers de webhook) | `src/` | `_shared/contracts` |

## Crons versionados vs. painel

Versionados em `supabase/migrations/`:
- `rollup-cron-p95-daily` (`20260726161334`) — SQL interno, sem function.
- `auto-promote-jobs-fallback` (`20260512110942`, reagendado com URL corrigida
  em `20261001143100`) — */5min → `auto-promote-jobs`.
- `health-monitor-every-5min`, `metrics-collector-every-5min` e
  `cron-alert-email-every-30min` (`20261126120000`) — o comando do job chama
  `app_private.functions_base_url()` e o secret é lido de
  `app_private.runtime_config` **na execução**, não no agendamento: nem a
  rotação de `CRON_SECRET` nem a troca de host exigem reagendar.
- `purge-old-logs-daily` (`20261002130000`) — diário → `purge_old_logs()` (SQL).

**Os demais crons (backup-scheduler, cron-cleanup, cleanup-security-logs,
security-alert, send-email-report, tpm-notifications, daily-maintenance-summary,
calculate-rankings, calculate-inventory-intelligence) vivem só no painel do
Supabase.** Não há fonte de verdade versionada — documentar schedules aqui ou
migrá-los para `cron.schedule` em migrations futuras.

## Webhooks/triggers de banco

- `maintenance_alerts` INSERT → `send-tpm-email`: trigger versionado
  `on_maintenance_alert_insert` (`20260508115950`) que chama
  `trigger_send_tpm_email()` via pg_net. A migration `20261001143100` (PR #79)
  reescreve a função para ler URL/secret de `app.settings.*` (GUCs).
- `tpm_execution_alerts` INSERT → `send-loss-risk-alert`: trigger versionado
  `on_tpm_execution_alert` (`20260508144832`) via pg_net.

Além dos triggers, pode haver db-webhooks equivalentes configurados no painel
(deduplicar se houver envio duplo). Chamadas exigem header `x-cron-secret`
**em todas** — `WEBHOOK_API_KEY` e `CRON_API_KEY` não existem no projeto e
foram removidas do código (etapa 019): quem as lia recusava o próprio
chamador. `validate-login-ip` idem: só o `CRON_SECRET`.

## Órfãs — decisão documentada

| Function | Decisão |
|---|---|
| excel-export | Manter — chamada por `useDataExport` quando a exportação passa de 10.000 linhas (servidor exporta até 20.000, só CSV; filtros de igualdade ou lista `in`). |
| external-db-bridge | Manter — não expõe SQL arbitrário: só tabelas e RPCs da allowlist (`policy.ts`, coberta por `externalDbBridgePolicy.test.ts`); tabelas de trilha (`user_roles`, `audit_log`, `job_status_audit`, `security_events`) ficam fora. Consultas lentas ou com erro aparecem na tela de telemetria; as normais não são gravadas. |
| rate-limit-check | **Removida em `claude/chore-remove-rate-limit-check-*` (2026-11-21)** — órfã, nunca ligada; `check-login-lockout` cobre o fluxo de login. |
| validate-login-ip | Manter — mesma situação; fail-open por design. |
| image-optimizer | Manter — reduz JPEG/PNG para JPEG (imagescript), até 12 MB; o navegador segue sendo o caminho normal. |
