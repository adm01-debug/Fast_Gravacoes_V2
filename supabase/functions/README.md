# Edge Functions — inventário de autenticação

<<<<<<< HEAD
39 functions em `supabase/functions/`. Todas rodam com `verify_jwt = true`
=======
40 functions em `supabase/functions/`. Todas rodam com `verify_jwt = true`
>>>>>>> origin/claude/feat-contrato-erro-422-261225-2321
(declarado explicitamente em `supabase/config.toml`, ver o comentário lá para
o porquê) — exceto quatro: `csp-report` (o report-uri do CSP chega sem Bearer),
`auth-hooks-password-verification` (o hook de senha e chamado pelo servidor de
Auth), `eventos-inbox` e `eventos-despachante` (chamadas pelo barramento
interno). Cada uma se protege no handler — justificativa no config.toml e na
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
| approve-password-reset | user+role | `auth.getUser()` + checagem de papel do solicitante |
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
| security-alert | cron | `requireCronSecret` |
| send-email-report | user | `auth.getUser()` |
| send-loss-risk-alert | cron | `requireCronSecret({ failClosed: true })`; aceita adicionalmente service-role key ou `WEBHOOK_API_KEY` |
| send-push-notification | user + hmac | `auth.getUser(providedKey)`; valida assinatura de push provider |
| send-tpm-email | cron | `requireCronSecret({ failClosed: true })` |
| technical-assistant | user | `auth.getUser()` |
| tpm-notifications | cron | `requireCronSecret({ failClosed: true })` |
| update-operator | user+role | `auth.getUser()` + checagem de papel do solicitante |
| validate-login-ip | rate-limit-only | sem sessão (fluxo de login pré-autenticação); `_shared/rateLimit.ts` |
| webhook-handler | hmac | valida assinatura do provedor externo |

## Sobre `verify_jwt = false`

Nenhuma function acima precisa de `verify_jwt = false` hoje: as de `cron`/
`user-or-cron` são chamadas com a service-role key (um JWT válido) mais o
`CRON_SECRET` como segundo fator; as de `hmac`/`public-stub` são chamadas
tipicamente com a anon key (também um JWT válido, é o que o client-side
`supabase.functions.invoke()` envia por padrão quando não há sessão). Manter
`true` em todas preserva a camada de gateway como primeiro filtro contra
tráfego sem JWT algum, antes mesmo do código da function rodar — reduz
superfície de ataque comparado a depender só da camada 2. Uma mudança para
`false` em qualquer uma exige teste contra o projeto Supabase canônico (não
apenas leitura de código) antes de aplicar.

## Contrato de erro de validação (`_shared/contractError.ts`)

Falha de validação de corpo tem **um** formato. Quem valida com
`parseOrError` (`_shared/validation.ts`) já o usa sem mudar nada.

Duas versões convivem; o cliente escolhe por `x-contract-version: 2` ou
`?contract_version=2`. Sem cabeçalho, **v1** — nenhuma integração existente
muda de comportamento.

- **v1 (padrão, legado)** — `400` e `{ error, details, requestId }`, exatamente
  o que já era devolvido. A resposta leva `Deprecation: true` (RFC 9745) e,
  se `CONTRACT_V1_SUNSET` estiver configurada no ambiente da function,
  também `Sunset`.
- **v2** — `422` e um envelope só:

  ```json
  { "ok": false,
    "error": { "code": "VALIDATION_FAILED",
               "message": "Corpo da requisição fora do contrato.",
               "fields": [ { "field": "recipients[1].email",
                             "code": "invalid_format",
                             "message": "Invalid email address" } ] },
    "meta": { "requestId": "…", "contractVersion": 2 } }
  ```

`code` do campo é estável e não depende da mensagem do zod (que muda com a
versão/idioma): `required` (chave ausente), `invalid_type` (tipo errado,
`null` incluso), `too_small` (vazio/abaixo do mínimo), `too_big`,
`invalid_value` (fora do enum), `invalid_format` (e-mail/UUID/regex),
`unrecognized_key` (campo a mais em schema `.strict()`), `custom` (`refine`).
`field` usa caminho completo (`filho.x`, `lista[2]`) e `body` para a raiz.

Duas regras que o formato **não** cobre de propósito:

- JSON sintaticamente inválido continua `400` nas duas versões (`INVALID_JSON`
  na v2) — o corpo nem chegou a ser um documento para validar.
- Versão de contrato que não existe (`x-contract-version: 3`) é `400`
  `UNSUPPORTED_CONTRACT_VERSION`, não cai calada no padrão.

Testes: `_shared/contractError.test.ts` (campo ausente, tipo errado, valor
vazio, enum, formato, teto, chave extra, caminho aninhado e de array, shape de
cada versão) e `webhook-handler/index.test.ts` (as duas versões lado a lado no
endpoint real).
