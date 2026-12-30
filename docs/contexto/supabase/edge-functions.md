# Edge Functions

URL base: `https://uoujzvpecohinketylud.supabase.co/functions/v1/<slug>`. Metadados por função em `edge-functions/<slug>/README.md`. A Management API devolve só o bundle compilado; o fonte canônico é `supabase/functions/<slug>/` no repo.

| slug | nome | status | versão | verify_jwt | entrypoint |
|---|---|---|---|---|---|
| admin-reset-mfa | admin-reset-mfa | ACTIVE | 72 | sim | file:///home/runner/work/Fast_Gravacoes_V2/Fast_Gravacoes_V2/supabase/functions/admin-reset-mfa/index.ts |
| approve-password-reset | approve-password-reset | ACTIVE | 623 | sim | file:///home/runner/work/Fast_Gravacoes_V2/Fast_Gravacoes_V2/supabase/functions/approve-password-reset/index.ts |
| auth-hooks-password-verification | auth-hooks-password-verification | ACTIVE | 244 | não | file:///home/runner/work/Fast_Gravacoes_V2/Fast_Gravacoes_V2/supabase/functions/auth-hooks-password-verification/index.ts |
| auto-promote-jobs | auto-promote-jobs | ACTIVE | 619 | sim | file:///home/runner/work/Fast_Gravacoes_V2/Fast_Gravacoes_V2/supabase/functions/auto-promote-jobs/index.ts |
| backup-scheduler | backup-scheduler | ACTIVE | 617 | sim | file:///home/runner/work/Fast_Gravacoes_V2/Fast_Gravacoes_V2/supabase/functions/backup-scheduler/index.ts |
| bitrix24-sync | bitrix24-sync | ACTIVE | 615 | não | file:///home/runner/work/Fast_Gravacoes_V2/Fast_Gravacoes_V2/supabase/functions/bitrix24-sync/index.ts |
| calculate-inventory-intelligence | calculate-inventory-intelligence | ACTIVE | 616 | sim | file:///home/runner/work/Fast_Gravacoes_V2/Fast_Gravacoes_V2/supabase/functions/calculate-inventory-intelligence/index.ts |
| calculate-rankings | calculate-rankings | ACTIVE | 620 | sim | file:///home/runner/work/Fast_Gravacoes_V2/Fast_Gravacoes_V2/supabase/functions/calculate-rankings/index.ts |
| check-login-lockout | check-login-lockout | ACTIVE | 623 | sim | file:///home/runner/work/Fast_Gravacoes_V2/Fast_Gravacoes_V2/supabase/functions/check-login-lockout/index.ts |
| cleanup-security-logs | cleanup-security-logs | ACTIVE | 620 | sim | file:///home/runner/work/Fast_Gravacoes_V2/Fast_Gravacoes_V2/supabase/functions/cleanup-security-logs/index.ts |
| create-operator | create-operator | ACTIVE | 619 | sim | file:///home/runner/work/Fast_Gravacoes_V2/Fast_Gravacoes_V2/supabase/functions/create-operator/index.ts |
| cron-alert-email | cron-alert-email | ACTIVE | 613 | sim | file:///home/runner/work/Fast_Gravacoes_V2/Fast_Gravacoes_V2/supabase/functions/cron-alert-email/index.ts |
| cron-cleanup | cron-cleanup | ACTIVE | 610 | sim | file:///home/runner/work/Fast_Gravacoes_V2/Fast_Gravacoes_V2/supabase/functions/cron-cleanup/index.ts |
| csp-report | csp-report | ACTIVE | 621 | não | file:///home/runner/work/Fast_Gravacoes_V2/Fast_Gravacoes_V2/supabase/functions/csp-report/index.ts |
| daily-maintenance-summary | daily-maintenance-summary | ACTIVE | 614 | sim | file:///home/runner/work/Fast_Gravacoes_V2/Fast_Gravacoes_V2/supabase/functions/daily-maintenance-summary/index.ts |
| erp-api | erp-api | ACTIVE | 609 | sim | file:///home/runner/work/Fast_Gravacoes_V2/Fast_Gravacoes_V2/supabase/functions/erp-api/index.ts |
| excel-export | excel-export | ACTIVE | 614 | sim | file:///home/runner/work/Fast_Gravacoes_V2/Fast_Gravacoes_V2/supabase/functions/excel-export/index.ts |
| external-db-bridge | external-db-bridge | ACTIVE | 616 | sim | file:///home/runner/work/Fast_Gravacoes_V2/Fast_Gravacoes_V2/supabase/functions/external-db-bridge/index.ts |
| health-check | health-check | ACTIVE | 615 | sim | file:///home/runner/work/Fast_Gravacoes_V2/Fast_Gravacoes_V2/supabase/functions/health-check/index.ts |
| health-monitor | health-monitor | ACTIVE | 618 | sim | file:///home/runner/work/Fast_Gravacoes_V2/Fast_Gravacoes_V2/supabase/functions/health-monitor/index.ts |
| image-optimizer | image-optimizer | ACTIVE | 594 | sim | file:///home/runner/work/Fast_Gravacoes_V2/Fast_Gravacoes_V2/supabase/functions/image-optimizer/index.ts |
| metrics-collector | metrics-collector | ACTIVE | 616 | sim | file:///home/runner/work/Fast_Gravacoes_V2/Fast_Gravacoes_V2/supabase/functions/metrics-collector/index.ts |
| ml-predictions | ml-predictions | ACTIVE | 619 | sim | file:///home/runner/work/Fast_Gravacoes_V2/Fast_Gravacoes_V2/supabase/functions/ml-predictions/index.ts |
| new-device-alert | new-device-alert | ACTIVE | 623 | sim | file:///home/runner/work/Fast_Gravacoes_V2/Fast_Gravacoes_V2/supabase/functions/new-device-alert/index.ts |
| pdf-generator | pdf-generator | ACTIVE | 613 | sim | file:///home/runner/work/Fast_Gravacoes_V2/Fast_Gravacoes_V2/supabase/functions/pdf-generator/index.ts |
| query-telemetry | query-telemetry | ACTIVE | 251 | sim | file:///home/runner/work/Fast_Gravacoes_V2/Fast_Gravacoes_V2/supabase/functions/query-telemetry/index.ts |
| security-alert | security-alert | ACTIVE | 608 | sim | file:///home/runner/work/Fast_Gravacoes_V2/Fast_Gravacoes_V2/supabase/functions/security-alert/index.ts |
| send-email-report | send-email-report | ACTIVE | 613 | sim | file:///home/runner/work/Fast_Gravacoes_V2/Fast_Gravacoes_V2/supabase/functions/send-email-report/index.ts |
| send-loss-risk-alert | send-loss-risk-alert | ACTIVE | 617 | sim | file:///home/runner/work/Fast_Gravacoes_V2/Fast_Gravacoes_V2/supabase/functions/send-loss-risk-alert/index.ts |
| send-push-notification | send-push-notification | ACTIVE | 618 | sim | file:///home/runner/work/Fast_Gravacoes_V2/Fast_Gravacoes_V2/supabase/functions/send-push-notification/index.ts |
| send-tpm-email | send-tpm-email | ACTIVE | 616 | sim | file:///home/runner/work/Fast_Gravacoes_V2/Fast_Gravacoes_V2/supabase/functions/send-tpm-email/index.ts |
| technical-assistant | technical-assistant | ACTIVE | 620 | sim | file:///home/runner/work/Fast_Gravacoes_V2/Fast_Gravacoes_V2/supabase/functions/technical-assistant/index.ts |
| tpm-notification-test | tpm-notification-test | ACTIVE | 248 | sim | file:///home/runner/work/Fast_Gravacoes_V2/Fast_Gravacoes_V2/supabase/functions/tpm-notification-test/index.ts |
| tpm-notifications | tpm-notifications | ACTIVE | 610 | sim | file:///home/runner/work/Fast_Gravacoes_V2/Fast_Gravacoes_V2/supabase/functions/tpm-notifications/index.ts |
| update-operator | update-operator | ACTIVE | 620 | sim | file:///home/runner/work/Fast_Gravacoes_V2/Fast_Gravacoes_V2/supabase/functions/update-operator/index.ts |
| validate-login-ip | validate-login-ip | ACTIVE | 617 | sim | file:///home/runner/work/Fast_Gravacoes_V2/Fast_Gravacoes_V2/supabase/functions/validate-login-ip/index.ts |
| webhook-dispatch | webhook-dispatch | ACTIVE | 250 | sim | file:///home/runner/work/Fast_Gravacoes_V2/Fast_Gravacoes_V2/supabase/functions/webhook-dispatch/index.ts |
| webhook-handler | webhook-handler | ACTIVE | 621 | sim | file:///home/runner/work/Fast_Gravacoes_V2/Fast_Gravacoes_V2/supabase/functions/webhook-handler/index.ts |


## Secrets (apenas nomes)

| nome |
|---|
| APP_URL |
| AUTH_HOOK_SECRET |
| CRON_SECRET |
| CSP_REPORT_ALLOWED_HOSTS |
| INDICADORES_360_CHAVE_PROMO_360 |
| INDICADORES_360_DATA_DE_ESTREIA |
| SUPABASE_ANON_KEY |
| SUPABASE_DB_URL |
| SUPABASE_JWKS |
| SUPABASE_PUBLISHABLE_KEYS |
| SUPABASE_SECRET_KEYS |
| SUPABASE_SERVICE_ROLE_KEY |
| SUPABASE_URL |
| VAPID_PRIVATE_KEY |
| VAPID_PUBLIC_KEY |
| VAPID_SUBJECT |
| ZAPP_API_KEY |
