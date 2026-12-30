# Registry de Edge Functions — gatilhos e validação de entrada

39 functions. Este arquivo responde: **quem pode chamar cada function, de onde,
e se o gatilho está versionado no repositório.** Sem isso, nenhuma function pode
ser considerada "órfã" com segurança — algumas são chamadas por fora do código
(pg_cron, DB webhooks do painel, integrações externas) e não aparecem em grep.

Complementa `README.md` (inventário da camada 2 de autenticação).
`scripts/ci/check-edge-functions-contract.mjs` compara esta tabela com as pastas
de `supabase/functions/` (function nova sem linha aqui reprova o CI).

## Legenda de gatilho

- **frontend** — `supabase.functions.invoke()` ou `edgeFunctionFetch()` em `src/`.
- **pg_cron** — job agendado no banco. O schedule só está versionado se houver
  `cron.schedule(...)` em `supabase/migrations/` — do contrário vive só no painel.
- **db-webhook** — Database Webhook do Supabase (INSERT/UPDATE em tabela).
  Configurado no painel, **não** versionável por migration — a única fonte de
  verdade é o painel. Ver seção "Webhooks de banco" abaixo.
- **db-trigger** — `pg_net.http_post` dentro de trigger PL/pgSQL versionado.
- **externo** — chamado por sistema de fora (ERP, webhooks de push).
- **interno** — chamado por outra edge function.
- **órfã** — nenhum gatilho encontrado em código, migrations ou integrações
  conhecidas. Não deletar sem confirmar no painel de crons/webhooks.

## Tabela

| Function | Gatilho | Versionado onde | Validação de entrada |
|---|---|---|---|
<<<<<<< HEAD
| admin-reset-mfa | frontend (`UserManagement`: botão "Resetar MFA") | `src/components/settings/UserManagement.tsx` | corpo `{userId}` ou `{email}`; `requireRole` admin/coordinator/manager em AAL2 + rate limit 10/h |
<<<<<<< HEAD
=======
| admin-reset-mfa | frontend (admin, AAL2) | `src/components/settings/UserManagement.tsx` invoke | `adminResetMfaSchema` (id OU e-mail) |
>>>>>>> 06a0206486c438ecf0e6a66fe708bbff5457855f
=======
| apply-signed-lot-status | frontend (`TraceabilityPage.tsx`, mudança de status de lote em massa) | `src/pages/TraceabilityPage.tsx` | zod própria + senha conferida no Auth e operação na RPC `apply_signed_lot_status_bulk` (papel ativo, transição válida, auditoria na mesma transação) |
>>>>>>> origin/main
| approve-password-reset | frontend (admin) | `src/` invoke | zod via `_shared` |
| auth-hooks-password-verification | Auth Hook do Supabase (`password_verification_attempt`) — chamado pelo servidor de Auth, sem JWT | `config.toml` (`verify_jwt=false`); ligar o hook é configuração do painel de Auth | assinatura HMAC Standard Webhooks em `_shared/authHookSignature.ts` (fail-closed sem `AUTH_HOOK_SECRET`) + `authHookPasswordVerificationSchema` |
| auto-promote-jobs | frontend + db-trigger (`on_job_finished_promote` → `trigger_auto_promotion`) + pg_cron (`auto-promote-jobs-fallback`, */5min) | migration `20260512110942` + `20261001143100` | `autoPromoteJobsSchema` (`.strict()`) |
| backup-scheduler | pg_cron `backup-scheduler-daily` (`20261203270000`, diário 06:30 UTC) | — | própria |
| calculate-inventory-intelligence | frontend + pg_cron `calculate-inventory-intelligence-daily` (`20261204040000`, 06:20 UTC) | `src/` | `_shared` |
| calculate-rankings | frontend + pg_cron `calculate-rankings-daily` (`20261204040000`, 06:10 UTC) | `src/` | `calculateRankingsSchema` |
| check-login-lockout | frontend (pré-login) | `authService.ts` | `lockoutRequestSchema` |
| cleanup-security-logs | pg_cron `cleanup-security-logs-daily` (`20261204040000`, 06:00 UTC; reagendado sem chave no comando em `20261215170000`) | — | própria |
| create-operator | frontend (admin, AAL2) | `src/` | `createOperatorSchema`; recusa em 422 no formato único (v1 por cabeçalho) |
| cron-alert-email | pg_cron (versionado em `20261126120000`, ver secção abaixo) | — | própria |
| cron-cleanup | pg_cron `cron-cleanup-daily` (`20261205125000`, diário 06:50 UTC; reagendado sem chave no comando em `20261215170000`) | – | própria |
| csp-report | externo (browser CSP reports; `verify_jwt = false`, rate-limit 300/min) | — | `cspReportSchema` (strip); recusa em 422 no formato único |
| daily-maintenance-summary | frontend + pg_cron `daily-maintenance-summary-daily` (`20261204040000`, 06:35 UTC) | `src/` | própria |
| erp-api | externo (ERP, `x-api-key`) | contrato em `src/test/erpApiContracts.test.ts` | `_shared/contracts`; recusa versionada (v1 = a de sempre, v2 = 422 do formato único) |
| excel-export | `useDataExport` (aviso "Exportar mais no servidor" quando o limite de 10.000 linhas do navegador corta a exportação) | coordinator/manager/admin | `excelExportSchema` (allowlist de tabela + regex de `columns`) |
| external-db-bridge | API para sistemas externos (sem chamador em `src/` por desenho); allowlist de tabelas/RPCs em `policy.ts`; telemetria só das consultas lentas ou com erro (`severity !== "normal"`) em `query_telemetry`, exibida em `/admin/telemetria` (`AdminTelemetriaPage`, coordinator/manager) | admin/manager (`requireRole`); escrita só para papéis de `isWriteAllowedForRoles` | `validateBridgeRequest` (aponta o campo); recusa v1 = 400 `{error}`, v2 = 422 do formato único |
| health-check | interno (`health-monitor`) + monitoramento externo | `health-monitor/index.ts` | n/a (GET stub) |
| health-monitor | pg_cron versionado `health-monitor-every-5min` (`20261126120000`) — a cada 5 min | — | própria |
| image-optimizer | `src/lib/imageCompression.ts` (plano B quando o aparelho não decodifica a foto) | qualquer usuário autenticado | `imageOptimizerQuerySchema` (parâmetros de query; o corpo é binário) |
| metrics-collector | pg_cron versionado `metrics-collector-every-5min` (`20261126120000`) — a cada 5 min; tela em `SystemMetricsCard` | `src/features/admin/hooks/useSystemMetrics.ts` | própria |
| ml-predictions | frontend | `src/` | `_shared` |
<<<<<<< HEAD
| new-device-alert | frontend (pós-login) | `src/` | própria |
| pdf-generator | frontend | `src/` | própria |
| query-telemetry | frontend (`src/lib/queryTelemetry.ts`) + interno (`external-db-bridge`, só consultas lentas ou com erro) | `src/lib/queryTelemetry.ts` | `validarCorpoDeTelemetria`; sessão da Promo ou `CRON_SECRET`; grava com service_role (INSERT do navegador removido na BD-12) |
| security-alert | pg_cron `security-alert-daily` (`20261207180000`, 07:15 UTC) | — | própria |
| send-email-report | pg_cron `send-email-report-daily` 07:20 UTC, `-weekly` 07:30 de segunda e `-monthly` 07:40 do dia 1 (`20261208010000_a1415`); corpo leva so `report_type` e a função resolve período e destinatários | — | própria |
=======
| new-device-alert | frontend (pós-login) | `src/` | `newDeviceAlertSchema` |
| pdf-generator | frontend | `src/` | `pdfGeneratorSchema` |
| query-telemetry | `src/lib/queryTelemetry.ts` (fire-and-forget do instrumentador) | sessão válida com vínculo ativo em `user_roles`; 60 linhas/min por usuário | `validarCorpoDeTelemetria` (sem zod: o arquivo entra no bundle do navegador); recusa v1 = 400 `{error}`, v2 = 422 do formato único |
| security-alert | pg_cron `security-alert-daily` (`20261207180000`, 07:15 UTC) | — | `securityAlertSchema` (enum de evento/severidade + campos de `notification_test` e `geo_blocked`) |
| send-email-report | pg_cron `send-email-report-daily` 07:20 UTC, `-weekly` 07:30 de segunda e `-monthly` 07:40 do dia 1 (`20261208010000_a1415`); corpo leva so `report_type` e a função resolve período e destinatários | — | `sendEmailReportSchema` (tipo, e-mails, datas ISO e intervalo); teto de 25 destinatários segue no handler, só fora do cron |
>>>>>>> 06a0206486c438ecf0e6a66fe708bbff5457855f
| send-loss-risk-alert | db-trigger versionado `on_tpm_execution_alert` (`20260508144832`) via pg_net + possível db-webhook no painel | — | `tpmExecutionAlertWebhookSchema` |
| send-push-notification | frontend + interno (`new-device-alert`) | `src/`, `new-device-alert/index.ts` | própria |
| send-tpm-email | db-trigger versionado `on_maintenance_alert_insert` (`20260508115950`) via pg_net + possível db-webhook no painel; migration `20261001143100` (PR #79) recria `trigger_send_tpm_email` lendo URL/secret de `app.settings.*` | — | `tpmAlertWebhookSchema` |
| technical-assistant | frontend (`edgeFunctionFetch`) | `src/pages/TechnicalAssistantPage.tsx` | `technicalAssistantSchema`; recusa em 422 no formato único (v1 por cabeçalho) |
| tpm-notifications | pg_cron `tpm-notifications-every-hour` (`20261207120000`, minuto 5 de cada hora) e `tpm-notifications-daily` (`20261207180000`, 08:10 UTC) + fila alimentada por `tpm-maintenance-notifications-daily` (`20261204090000`, SQL `enqueue_tpm_maintenance_notifications()`) | — | `tpmNotificationsSchema` (ação, destinatário e máquina do teste) |
| tpm-notification-test | frontend (`useTpmNotificationTest` na aba de Notificações das Configurações) | `src/features/notifications/hooks/useTpmNotificationTest.ts` | papel admin/manager/coordinator/operator + `tpmNotificationTestSchema` (canal, máquina e `recipient_ids`); chama `tpm-notifications` com `CRON_SECRET` |
| update-operator | frontend (admin) | `src/` | `updateOperatorSchema`; recusa em 422 no formato único (v1 por cabeçalho) |
| validate-login-ip | **órfã** — rate-limit-by-IP fail-open, nunca ligada ao login | — | `validateIPRequestSchema` |
| webhook-dispatch | db-trigger (enfileira em `webhook_deliveries`) + frontend (botão "Testar" de `WebhooksPanel`) + pg_cron | `20261205152000_int01_webhooks_com_entrega_real.sql`, `20261216133000_fast17_primeira_peca_e_eventos.sql` | `requireUserOrCronSecret`; assina o corpo com HMAC-SHA256 do segredo do endpoint (`X-Fast-Signature`) |
| eventos-inbox | interno (barramento do ecossistema: Champions, Gifts, Design, Estoki, Fator X) | — (contrato em `_shared/promo-tarefas/eventos.ts`) | assinatura HMAC do emissor (`PROMO_EVENTOS_WEBHOOK_SECRETS`, modos estrito/transicao) + `PROMO_EVENTOS_CONTRATO` + `PROMO_EVENTOS_ENVELOPE` |
| eventos-despachante | pg_cron (pg_net, a cada minuto) | `20261216133000_fast17_primeira_peca_e_eventos.sql` | `x-cron-secret` conferido por `eventos_cron_valido` contra o Vault (`promo_eventos_cron_secret`); segredo por destino em `evento_destinos.segredo_env` |
| webhook-handler | frontend + externo (providers de webhook) | `src/` | `_shared/contracts` |

## Crons versionados vs. painel

Versionados em `supabase/migrations/`:

### Chamam uma edge function (URL + secret lidos na execução)

- `auto-promote-jobs-fallback` (`20260512110942`, reagendado com URL corrigida
  em `20261001143100`) — */5min → `auto-promote-jobs`.
- `health-monitor-every-5min`, `metrics-collector-every-5min` e
  `cron-alert-email-every-30min` (`20261126120000`, reagendados por URL
  derivada em `20261129190000`) — o comando do job chama
  `app_private.functions_base_url()` e o secret é lido de
  `app_private.runtime_config` **na execução**, não no agendamento: nem a
  rotação de `CRON_SECRET` nem a troca de host exigem reagendar.
- `cleanup-security-logs-daily` e `cron-cleanup-daily` só passaram a usar esse
  formato em `20261215170000`: até então o comando do job guardava
  `service_role_key` e `cron_secret` em texto dentro de `cron.job.command`.
- `cleanup-security-logs-daily` (06:00 UTC), `calculate-rankings-daily`
  (06:10), `calculate-inventory-intelligence-daily` (06:20) e
  `daily-maintenance-summary-daily` (06:35) — `20261204040000` (etapa 063).
  Só são agendados se `cron_secret` existir em `runtime_config`.
- `backup-scheduler-daily` — `20261203270000` (F-116), 06:30 UTC.
- `cron-cleanup-daily` — `20261205125000` (etapa 063), 06:50 UTC.
- `security-alert-daily` (07:15 UTC), `send-email-report-daily` (07:20) e
  `tpm-notifications-daily` (08:10) — `20261207180000` (A.4.74). Só são
  agendados se `cron_secret` existir em `runtime_config`.
- `sync-<integracao>` — `20261205153000` (INT-02), um job por integração
  cadastrada com `cron_expressao` preenchida.

### SQL puro, sem function

- `rollup-cron-p95-daily` (`20260726161334`, reescrito em `20261019140000`).
- `purge-old-logs-daily` (`20261002130000`) — diário → `purge_old_logs()`.
- `archive-finished-jobs-daily` (`20261128130000`, etapa 038) — 04:07 UTC.
- `refresh-machine-health-metrics` (`20261129110000`) — 04:10 UTC.
- `auto-reassign-packaging-30min` (`20261108000001`) — */5min.
- `tpm-maintenance-notifications-daily` (`20261204090000`, etapa 132) — 08:05 UTC.

**Nenhum cron de edge function vive só no painel.** Os três que faltavam
(`security-alert`, `send-email-report` e `tpm-notifications`) foram versionados
em `20261207180000` (A.4.74), com URL derivada e secret lido na execução, no
mesmo padrão dos demais. Se um job desses aparecer no painel com outro horário,
o painel é que está divergente — a fonte passa a ser a migration.

## Webhooks/triggers de banco

- `maintenance_alerts` INSERT → `send-tpm-email`: trigger versionado
  `on_maintenance_alert_insert` (`20260508115950`) que chama
  `trigger_send_tpm_email()` via pg_net. A migration `20261001143100` (PR #79)
  reescreve a função para ler URL/secret de `app.settings.*` (GUCs).
- `tpm_execution_alerts` INSERT → `send-loss-risk-alert`: trigger versionado
  `on_tpm_execution_alert` (`20260508144832`) via pg_net.

Além dos triggers, pode haver db-webhooks equivalentes configurados no painel
(deduplicar se houver envio duplo). Chamadas exigem header `x-cron-secret`
(ou service-role/`WEBHOOK_API_KEY` no caso de `send-loss-risk-alert`).

## Órfãs — decisão documentada

| Function | Decisão |
|---|---|
| excel-export | Manter — chamada por `useDataExport` quando a exportação passa de 10.000 linhas (servidor exporta até 20.000, só CSV; filtros de igualdade ou lista `in`). |
| external-db-bridge | Manter — não expõe SQL arbitrário: só tabelas e RPCs da allowlist (`policy.ts`, coberta por `externalDbBridgePolicy.test.ts`); tabelas de trilha (`user_roles`, `audit_log`, `job_status_audit`, `security_events`) ficam fora. Consultas lentas ou com erro aparecem na tela de telemetria; as normais não são gravadas. |
| rate-limit-check | **Removida em `claude/chore-remove-rate-limit-check-*` (2026-11-21)** — órfã, nunca ligada; `check-login-lockout` cobre o fluxo de login. |
| validate-login-ip | Manter — mesma situação; fail-open por design. |
| image-optimizer | Manter — reduz JPEG/PNG para JPEG (imagescript), até 12 MB; o navegador segue sendo o caminho normal. |
