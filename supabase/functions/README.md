# Edge Functions — inventário de autenticação

<<<<<<< HEAD
39 functions em `supabase/functions/`. Todas rodam com `verify_jwt = true`
=======
40 functions em `supabase/functions/`. Todas rodam com `verify_jwt = true`
>>>>>>> 06a0206486c438ecf0e6a66fe708bbff5457855f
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
| admin-reset-mfa | user+role (AAL2) | `authenticate` + `requireRole` (admin/coordinator/manager) e chamador precisa estar em `aal2`; redefine o MFA de outro usuário |
| approve-password-reset | user+role | `auth.getUser()` + checagem de papel do solicitante |
| auth-hooks-password-verification | hmac (Auth Hook) | `verify_jwt = false` (o servidor de Auth não manda Bearer de usuário); valida assinatura Standard Webhooks em `_shared/authHookSignature.ts` (fail-closed sem `AUTH_HOOK_SECRET`) e delega a decisão ao gate `check-login-lockout` |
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

<<<<<<< HEAD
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

Endpoints que validavam o corpo à mão e passaram a validar por schema, com a
mensagem da v1 preservada em `ctx.mensagemLegada` para a tela não mudar:
`admin-reset-mfa`, `auto-promote-jobs`, `calculate-rankings`,
`new-device-alert`, `pdf-generator` e `excel-export`. A allowlist de tabela do
`excel-export` e a de tipo do `pdf-generator` agora vivem só no schema — não há
mais uma cópia no `index.ts`.

Endpoints que passaram a validar por schema na segunda rodada, com o mesmo
cuidado de não mudar o que o cliente já lê: `security-alert`,
`send-email-report`, `tpm-notifications`, `tpm-notification-test` e
`auth-hooks-password-verification`. Três deles não podiam simplesmente herdar o
formato único:

- `security-alert` e `send-email-report` tinham uma mensagem DIFERENTE por
  campo (`Invalid event_type`, `Invalid severity`, `start_date must be a valid
  ISO date string`...). Para a v1 continuar devolvendo exatamente a mesma,
  `ctx.mensagemLegada` passou a aceitar uma função que recebe os campos
  inválidos e escolhe o texto (`mensagemLegadaSecurityAlert`,
  `mensagemLegadaSendEmailReport`); `ctx.mensagemJsonInvalida` faz o mesmo para
  o corpo que nem é JSON.
- `tpm-notification-test` responde pelo envelope `jsonError` do `_shared/auth.ts`
  e o painel lê `error.code`/`error.message` (`useTpmNotificationTest.ts:91`),
  por isso ele valida pelo schema mas responde pelos mesmos códigos de antes
  (`invalid_channel`, `invalid_body`), agora com os campos em `error.details.fields`.
- `auth-hooks-password-verification` segue o contrato do Supabase Auth Hook
  (200 `{}` libera, 4xx em texto puro recusa), então usa só o schema. O buraco
  que ele fechou: `bruto.user ?? bruto` aceitava corpo escalar e o login era
  LIBERADO com 200 sem nenhum gate consultado.

Dois bugs de validação corrigidos de passagem, por serem a causa direta do que
faltava: `tpm-notifications` transformava JSON ilegível em `{}` e rodava a fila
inteira como se fosse o cron, e `recipient_ids` fora de array no
`tpm-notification-test` quebrava o `.filter` e virava 500 em vez de 400.

**O padrão do projeto é a v2.** `VERSAO_DE_CONTRATO_PADRAO` é `2`
(`_shared/contractError.ts`): quem não escolhe versão recebe `422` com
`code`/`message`/`fields`. A v1 (`400` + `{error, details}`) continua atendida para quem
mandar `x-contract-version: 1` (ou `?contract_version=1`), e as respostas dela saem com
`Deprecation: true` e, se `CONTRACT_V1_SUNSET` estiver configurado, com `Sunset` — é a
compatibilidade retroativa enquanto ela é descontinuada.

**Sem exceção.** O `erp-api` também segue o padrão: o ERP do cliente que ainda lê o
`400` manda `x-contract-version: 1` e recebe a resposta antiga byte a byte, com
`Deprecation` e `Sunset`. O contrato dele está travado em
`src/test/erpApiContracts.test.ts`; voltar atrás é uma linha em `respostaDeContratoErp`
(`_shared/contracts.ts`).

Corpo que nem é JSON **não** é falha de validação de campo: continua `400` nas duas
versões, com `code: "INVALID_JSON"` na v2.

Terceira rodada — os que ainda respondiam falha de validação em formato próprio.
Depois dela **toda** falha de validação do projeto sai no mesmo formato na v2
(`422` + `code`/`message`/`fields`):

| Endpoint | Como ficou |
| --- | --- |
| `csp-report` | schema saiu do `index.ts` para `cspReportSchema` (testável) e a recusa passou a `422` no formato único — a v2 é o padrão aqui porque quem chama é o navegador, que não lê o corpo |
| `image-optimizer` | o corpo é binário; o que faltava validar eram os parâmetros de query, que um `inteiroEntre` local clampava em silêncio (`?quality=abc` virava 82). Agora `imageOptimizerQuerySchema` recusa com `422` |
| `query-telemetry` | `queryTelemetryRules.ts` **não pode** importar zod (entra no bundle do navegador), então cada recusa passou a dizer `campo` e a resposta virou a do formato único: v1 por padrão, v2 por header |
| `external-db-bridge` | idem via `validateBridgeRequest`, que agora devolve `campo`; de quebra, corpo ilegível não vira mais 500 (`req.json()` estava sem `catch`) |
| `eventos-inbox` / kit `promo-tarefas` | o `422` já existia com `{erro, detalhes}`; ganhou `codigo`, `mensagem` e `campos` **sem remover** nada — quem consome essa malha são outros sistemas (Champions, Gifts, Design, Estoki) |
| `erp-api` | ganhou o versionamento: a v1 (padrão) é byte a byte a de antes, porque quem chama é o ERP do cliente; `x-contract-version: 2` devolve o `422` do formato único |
| `create-operator` / `update-operator` | respondiam `{error: <1ª mensagem do zod>}` em `400`; passaram ao formato único, com todos os campos nomeados em vez de só o primeiro |
| `technical-assistant` | quatro `if` que conferiam tamanho e formato à mão viraram `technicalAssistantSchema`: mesmos limites (40 mensagens, 8.000 caracteres cada, 20.000 de conhecimento extra), mesma mensagem na v1, e `role` que o cliente não pode mandar (`system`, `tool`) agora é recusado no schema, com o campo apontado |

`camposDeTextos` faz a ponte dos validadores que não usam zod: quebra
`"payload.cliente: obrigatorio e ausente"` em campo e mensagem.

`webhook-dispatch` não entra nessa lista porque não lê corpo de entrada — ele é
o emissor da malha de webhooks, não um receptor.

Testes: `_shared/contractError.test.ts` (campo ausente, tipo errado, valor
vazio, enum, formato, teto, chave extra, caminho aninhado e de array, shape de
cada versão), `_shared/validationEndpoints.test.ts` (os quatro casos por
endpoint migrado, mais a mensagem da v1 campo a campo), `_shared/formatoUnicoRestantes.test.ts`
(os cinco acima mais o versionamento do `erp-api`) e `webhook-handler/index.test.ts`
(as duas versões lado a lado no endpoint real).
=======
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
>>>>>>> origin/main
