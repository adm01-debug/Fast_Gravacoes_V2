# Edge Functions — inventário de autenticação
42 functions em `supabase/functions/`. Todas rodam com `verify_jwt = true`


(declarado explicitamente em `supabase/config.toml`, ver o comentário lá para
o porquê) — exceto cinco: `csp-report` (o report-uri do CSP chega sem Bearer),
`auth-hooks-password-verification` (o hook de senha e chamado pelo servidor de
Auth), `eventos-inbox` e `eventos-despachante` (chamados pelo barramento
interno) e `bitrix24-sync` (o webhook do Bitrix chega sem Bearer). Cada uma se protege no handler — justificativa no config.toml e na
linha dela abaixo. Esta tabela documenta a **camada 2** — a
checagem feita pelo próprio código da function, por cima do gate de JWT do
gateway — para que qualquer decisão futura sobre uma function específica não
dependa de reler o código do zero.

Classificação:
- **user** — exige `auth.getUser()` retornando um usuário válido (sessão real).
- **user+role** — `user`, mais checagem de papel (`coordinator`/`admin`) e,
  em alguns casos, AAL2 (MFA) via `_shared/auth.ts`.
- **cron** — `requireCronSecret` (`_shared/cronAuth.ts`); só aceita o
  `CRON_SECRET` configurado, `failClosed: true` (sem secret configurado →
  rejeita, nunca abre).
- **user-or-cron** — `requireUserOrCronSecret`: aceita sessão de usuário OU
  o cron secret, para endpoints acionados tanto por UI quanto por schedule.
- **hmac** — valida assinatura do provedor externo (webhook) além do JWT do
  gateway.
- **rate-limit-only** — sem checagem de identidade própria; depende do JWT do
  gateway (anon ou de usuário) mais `_shared/rateLimit.ts`. Uso típico: fluxo
  de login antes de existir sessão.
- **public-stub** — sem checagem; endpoint stub/observável por design
  (health check, função não implementada).
- **public-report** — sem JWT por necessidade de protocolo (o caller não é
  um usuário: browser enviando relatório de violação). Defesa no código:
  validação de schema + rate limit + writes só via service role em tabela
  sem policy de INSERT.

| Function | Camada 2 | Notas |
|---|---|---|
| admin-reset-mfa | user+role (AAL2) | `authenticate` + `requireRole` (admin/coordinator/manager) e chamador precisa estar em `aal2`; redefine o MFA de outro usuário |
| apply-signed-lot-status | user | `authenticate` + rate limit por usuário (10/60s); revalida a senha no GoTrue (assinatura eletrônica, 21 CFR Part 11) antes da RPC `apply_signed_lot_status_bulk` |
| approve-password-reset | user+role | `auth.getUser()` + checagem de papel do solicitante |
| auth-hooks-password-verification | hmac (Auth Hook) | `verify_jwt = false` (o servidor de Auth não manda Bearer de usuário); valida assinatura Standard Webhooks em `_shared/authHookSignature.ts` (fail-closed sem `AUTH_HOOK_SECRET`) e delega a decisão ao gate `check-login-lockout` |
| auto-promote-jobs | cron | `requireCronSecret` |
| backup-scheduler | cron | `requireCronSecret({ failClosed: true })`; exporta tabelas completas |
| bitrix24-sync | user / hmac | `authenticate` para a UI e `verifyBitrixWebhookSecret` para o webhook do Bitrix; `verify_jwt = false` no gateway |
| calculate-inventory-intelligence | user-or-cron | `requireUserOrCronSecret` |
| calculate-rankings | cron | `requireCronSecret` |
| check-login-lockout | rate-limit-only | `getUser()` opcional (contexto), fluxo de login pré-sessão |
| cleanup-security-logs | cron | `requireCronSecret({ failClosed: true })` |
| create-operator | user+role (AAL2) | `_shared/auth.ts`: `authenticate` + `requireElevatedAal2`, papel `coordinator`/`admin` — operação administrativa (Etapa 7 do plano-mestre) |
| cron-alert-email | cron | `requireCronSecret` |
| cron-cleanup | cron | `requireCronSecret` |
| csp-report | public-report | `verify_jwt = false` (browsers não enviam Authorization em report-uri); defesa = schema zod + rate limit por IP + insert service-role em tabela sem policy de INSERT |
| daily-maintenance-summary | user-or-cron | `requireUserOrCronSecret` |
| delete-user-account | user+role (AAL2) | `authenticate` + `requireRole` (admin) e rate limit; os portões da RPC `anonymize_user` (admin, `aal2`, não ser o próprio) valem dentro do banco |
| erp-api | user | `auth.getUser(token)` |
| eventos-despachante | cron | `x-cron-secret` conferido por `eventos_cron_valido` (Vault); entrega a outbox assinada |
| eventos-inbox | hmac | assinatura HMAC do emissor (`PROMO_EVENTOS_WEBHOOK_SECRETS`); grava em `evento_inbox` sem duplicar |
| excel-export | user | `auth.getUser()` |
| external-db-bridge | user | `auth.getUser(token)` |
| health-check | public-stub | agregador de observabilidade, sem segredo próprio; não expõe segredos, só status/latência |
| health-monitor | cron | `CRON_SECRET` (schedule a cada 5 min via pg_cron); chama outras functions com a service-role key |
| image-optimizer | user | `_shared/auth.ts`: `authenticate` (qualquer papel ativo); reduz JPEG/PNG de até 12 MB |
| metrics-collector | cron | `requireCronSecret({ failClosed: true })` |
| ml-predictions | user | `auth.getUser(token)` |
| new-device-alert | user | `auth.getUser()` |
| pdf-generator | user | `auth.getUser()` |
| query-telemetry | user-or-cron | `requireUserOrCronSecret`; valida o corpo com `validarCorpoDeTelemetria` (`_shared/queryTelemetryRules.ts`), recalcula a severidade no servidor e grava com service role |
| security-alert | cron | `requireCronSecret` |
| send-email-report | user-or-cron | `requireCronSecret({ failClosed: true })` para os crons (`-daily`/`-weekly`/`-monthly`); com sessão, `authenticate` + `requireRole` (coordinator/admin) |
| send-loss-risk-alert | cron | `requireCronSecret({ failClosed: true })`; aceita adicionalmente service-role key ou `WEBHOOK_API_KEY` |
| send-push-notification | user + hmac | `auth.getUser(providedKey)`; valida assinatura de push provider |
| send-tpm-email | cron | `requireCronSecret({ failClosed: true })` |
| technical-assistant | user | `auth.getUser()` |
| tpm-notification-test | user+role | `authenticate` + `requireRole` (admin/manager/coordinator/operator); canal na allowlist (`CANAIS_COM_PONTE`); chama `tpm-notifications` com o `CRON_SECRET` |
| tpm-notifications | cron | `requireCronSecret({ failClosed: true })` |
| update-operator | user+role | `auth.getUser()` + checagem de papel do solicitante |
| validate-login-ip | cron | `requireCronSecret({ failClosed: true })` (A.21.2: antes exigia `WEBHOOK_API_KEY`/`CRON_API_KEY`, que não existem no projeto, e respondia sempre 401); mantém `_shared/rateLimit.ts` |
| webhook-dispatch | user-or-cron | `requireUserOrCronSecret`; drena a fila `webhook_deliveries` e assina cada entrega com HMAC-SHA256 do segredo do endpoint (`X-Fast-Signature`) |
| webhook-handler | hmac | valida assinatura do provedor externo |

## Sobre `verify_jwt = false`

Só quatro functions rodam com `verify_jwt = false` em `supabase/config.toml`,
todas porque o chamador não carrega um JWT de usuário: `csp-report` (browser
enviando report-uri), `auth-hooks-password-verification` (servidor de Auth do
Supabase chamando o hook), e as duas do barramento interno — `eventos-inbox`
(HMAC do emissor) e `eventos-despachante` (cron). Cada uma se protege no
handler (schema + rate limit ou assinatura HMAC fail-closed), como descrito na
linha dela acima.

As demais continuam com `verify_jwt = true`: as de `cron`/`user-or-cron` são
chamadas com a service-role key (um JWT válido) mais o `CRON_SECRET` como
segundo fator; as de `hmac`/`public-stub` são chamadas tipicamente com a anon
key (também um JWT válido, é o que o client-side `supabase.functions.invoke()`
envia por padrão quando não há sessão). Manter `true` preserva a camada de
gateway como primeiro filtro contra tráfego sem JWT algum, antes mesmo do
código da function rodar — reduz superfície de ataque comparado a depender só
da camada 2. Uma mudança para `false` em qualquer outra exige teste contra o
projeto Supabase canônico (não apenas leitura de código) antes de aplicar.
