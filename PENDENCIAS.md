# PENDENCIAS — itens que dependem de ação manual do Joaquim

## 0. Conta E2E — RESOLVIDO ✅

Papéis `operator` + `coordinator` ativos (DB Admin `apply`, run
40581585129), fator TOTP `verified` (run 40595010266) e baseline do
snapshot da sidebar atualizado no PR #110 (mergeado). Na época, CI da main
verde incluindo E2E (run 40669038502) e Deploy verde (run 40669038548).
Hoje o E2E é advisory: não entra no `needs` do `Quality Gate ✅` (ver
`.github/workflows/ci.yml`, comentário do job `quality-gate`, #473) e
aparece como check próprio. Nenhuma ação pendente.

## 1. Secrets E2E (GitHub Actions) — RESOLVIDO ✅

Os secrets obrigatórios já estão configurados: a suíte E2E autenticada roda
verde na main (CI run 40669038502). O check de pré-requisitos do workflow
aborta antes do Playwright se faltar `VITE_SUPABASE_URL`,
`VITE_SUPABASE_PUBLISHABLE_KEY`, `E2E_EMAIL` ou `E2E_PASSWORD`;
`E2E_TOTP_SECRET` falha no login (conta tem fator TOTP verified — prova no
RELATORIO_CI). `E2E_OPERATOR_EMAIL`/`E2E_OPERATOR_PASSWORD` são opcionais
para o Playwright, mas exigidos pelo job RLS Regression — como esse job está
verde na main, já existem também. Nenhuma ação pendente.

## 2. Bitrix OAuth callback vs. gateway JWT — RESOLVIDO ✅

`supabase/config.toml` já tem `[functions.bitrix24-sync]` com
`verify_jwt = false` (#114), e o projeto canônico confirma: `bitrix24-sync`
ACTIVE com verify_jwt = não (`docs/contexto/supabase/edge-functions.md`, branch
`contexto`). O handler se protege por action (webhook com
`BITRIX24_WEBHOOK_SECRET`, oauth-* com credenciais próprias, push/sync com auth
interna). Nenhuma ação técnica pendente; o destino da integração com o
Bitrix24 segue como decisão do dono (etapa 017 de `docs/qa/05-PROGRESSO.md`).

## 3. Rate-limit do ghcr.io nos runners do GitHub

Pulls do registry `ghcr.io` (edge-runtime no deploy, postgres no
`migration-repair`) estouram `toomanyrequests` (~44k/min compartilhado entre
todos os IPs de runner do GitHub). Mitigado no `deploy.yml` com retry de 5×
60s (PR #107) — o deploy ficou verde. Se voltar a falhar com
`toomanyrequests`, re-rodar o job; o `migration-repair` segue suscetível no
dump via `supabase db dump` (usa imagem `supabase/postgres`).

## 4. Balanço de planos × código (auditoria 28/10/2026)

7 agentes auditaram cada doc de plano contra a main — 547 itens: 202
implementados, 160 parciais, 171 pendentes, 14 N/A. Detalhe completo em
`docs/estado/BALANCO-DOCS-2026-10-28.md`. **Reverificado em 10/12/2026**: 19 dos 20 itens da
lista abaixo já estavam implementados na `main` — ver `docs/estado/REVERIFICACAO-2026-12-10.md`
(`arquivo:linha` por item). Antes de abrir tarefa para algo desta lista, confira lá primeiro.
Resumo original de 28/10:

- **Só o Joaquim resolve**: rotação de credenciais antigas
  (service-role, DB password, Bitrix/Resend/Twilio), PITR/restore
  testado, monitor externo, reviewers de Environments, alertas Sentry,
  branch protection com required checks.
- **Bugs reais para o próximo sprint**: Web Push sem criptografia real
  (aes128gcm declarado, payload em texto), JobQRCode↔QRScanner
  incompatíveis, NotificationsList não marca m-/p- como lidas (o
  prefixo s-/daily_summaries exige decisão de produto — ver BALANCO),
  aprovação TPM sem guarda atômica, useMFA.unenroll sem challenge,
  botões inertes (Novo Item, Aplicar Sequenciamento, Mover OS, envio QR),
  KanbanBoard bypass do jobsService.
- **Dívida estrutural**: ~30 painéis com dados fabricados, ~50 itens de
  código morto, autociclos de barrels, ciclo logger↔client, ~21
  providers, state machine de jobs só no client, tabelas ausentes
  (shifts, suppliers, archived_jobs), webhook-handler genérico sem
  handler real (o mapping Bitrix→jobs já existe no endpoint dedicado),
  stubs (pdf-generator, image-optimizer), E2E advisory, cobertura ~35%.
