# Edge Functions — inventário de autenticação

<<<<<<< ours
32 functions em `supabase/functions/`. Todas rodam com `verify_jwt = true`
(declarado explicitamente em `supabase/config.toml`, ver o comentário lá para
o porquê) — exceto `csp-report` (`verify_jwt = false`: o report-uri do CSP
chega sem Bearer; ela se protege no handler — justificativa no config.toml e
na linha dela abaixo). Esta tabela documenta a **camada 2** — a
=======
38 functions em `supabase/functions/` (o 39º diretório, `_shared`, é biblioteca,
não function). Todas rodam com `verify_jwt = true`
(declarado explicitamente em `supabase/config.toml`, ver o comentário lá para
o porquê) — exceto `csp-report`, `bitrix24-sync` e
`auth-hooks-password-verification` (`verify_jwt = false`: o report-uri do CSP,
o callback OAuth do Bitrix e o hook de senha chamado pelo servidor de Auth
chegam sem Bearer; cada uma se protege no handler — justificativa no
config.toml e na linha dela abaixo). Esta tabela documenta a **camada 2** — a
>>>>>>> theirs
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
| admin-reset-mfa | user+role (AAL2) | `authenticate()` + `requireRole('admin'\|'coordinator'\|'manager')` e exige `aal2` no JWT: um admin em `aal1` não se auto-limpa (break-glass de quem perdeu o celular) |
| approve-password-reset | user+role | `auth.getUser()` + checagem de papel do solicitante |
| auth-hooks-password-verification | hmac (Standard Webhooks) | sem JWT de usuário: valida a assinatura HMAC com `AUTH_HOOK_SECRET` (`_shared/authHookSignature.ts`), fail-closed quando o segredo falta |
| auto-promote-jobs | cron | `requireCronSecret` |
| backup-scheduler | cron | `requireCronSecret({ failClosed: true })`; exporta tabelas completas |
| calculate-inventory-intelligence | user-or-cron | `requireUserOrCronSecret` |
| calculate-rankings | cron | `requireCronSecret` |
| check-login-lockout | rate-limit-only | `getUser()` opcional (contexto), fluxo de login pré-sessão |
| cleanup-security-logs | cron | `requireCronSecret({ failClosed: true })` |
| create-operator | user+role (AAL2) | `_shared/auth.ts`: `authenticate` + `requireElevatedAal2`, papel `coordinator`/`admin` — operação administrativa (Etapa 7 do plano-mestre) |
| cron-alert-email | cron | `requireCronSecret` |
| cron-cleanup | cron | `requireCronSecret` |
| csp-report | public-report | `verify_jwt = false` (browsers não enviam Authorization em report-uri); defesa = schema zod + rate limit por IP + insert service-role em tabela sem policy de INSERT |
| daily-maintenance-summary | user-or-cron | `requireUserOrCronSecret` |
| erp-api | user | `auth.getUser(token)` |
| excel-export | user | `auth.getUser()` |
| external-db-bridge | user | `auth.getUser(token)` |
| health-check | public-stub | agregador de observabilidade, sem segredo próprio; não expõe segredos, só status/latência |
| health-monitor | cron | `CRON_SECRET` (schedule a cada 5 min via pg_cron); chama outras functions com a service-role key |
| image-optimizer | user | `_shared/auth.ts`: `authenticate` (qualquer papel ativo); reduz JPEG/PNG de até 12 MB |
| metrics-collector | cron | `requireCronSecret({ failClosed: true })` |
| ml-predictions | user | `auth.getUser(token)` |
| new-device-alert | user | `auth.getUser()` |
| pdf-generator | user | `auth.getUser()` |
| query-telemetry | user-or-cron | `auth.getUser()` para o caminho do usuário; `requireUserOrCronSecret()` aceita service-role + `CRON_SECRET` |
| security-alert | cron | `requireCronSecret` |
| send-email-report | user | `auth.getUser()` |
| send-loss-risk-alert | cron | `requireCronSecret({ failClosed: true })`; aceita adicionalmente service-role key ou `WEBHOOK_API_KEY` |
| send-push-notification | user + hmac | `auth.getUser(providedKey)`; valida assinatura de push provider |
| send-tpm-email | cron | `requireCronSecret({ failClosed: true })` |
| technical-assistant | user | `auth.getUser()` |
| tpm-notification-test | user+role | `authenticate()` + `requireRole` (admin/manager/coordinator/operator) antes de disparar o teste de canal |
| tpm-notifications | cron | `requireCronSecret({ failClosed: true })` |
| update-operator | user+role | `auth.getUser()` + checagem de papel do solicitante |
| validate-login-ip | rate-limit-only | sem sessão (fluxo de login pré-autenticação); `_shared/rateLimit.ts` |
| webhook-dispatch | user-or-cron | `requireUserOrCronSecret()`: usuário autenticado ou service-role + `CRON_SECRET`, nunca anônimo |
| webhook-handler | hmac | valida assinatura do provedor externo |

## Sobre `verify_jwt = false`

Só três functions rodam com `verify_jwt = false` (todas na lista de exceções
do topo). Todas as demais — `user`, `user+role`, `cron` e `user-or-cron` —
são chamadas com um JWT válido: o da sessão do usuário, ou a service-role key
acompanhada do `CRON_SECRET` como segundo fator. Manter `true` em todas
preserva a camada de gateway como primeiro filtro contra
tráfego sem JWT algum, antes mesmo do código da function rodar — reduz
superfície de ataque comparado a depender só da camada 2. Uma mudança para
`false` em qualquer uma exige teste contra o projeto Supabase canônico (não
apenas leitura de código) antes de aplicar.
