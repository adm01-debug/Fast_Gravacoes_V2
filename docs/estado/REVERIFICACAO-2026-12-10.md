# Reverificação do backlog documentado — 2026-12-10

Este documento **não propõe plano**: ele registra o que foi conferido **no código** da `main`
(`921cdd4c1`) contra a lista de pendências de `docs/estado/BALANCO-DOCS-2026-10-28.md` e de
`PENDENCIAS.md`. A maior parte dos itens listados como "pendente" foi implementada depois da
auditoria de 28/10; sem este recorte, o próximo agente (ou PR) volta a "corrigir" o que já existe.

Regra usada: cada veredito cita `arquivo:linha`. Item sem citação = NÃO VERIFICADO.

## 1. Itens do BALANCO/PENDENCIAS que já estão implementados

| Item documentado | Veredito | Evidência na `main` |
|---|---|---|
| `JobQRCode` gera `/track?q=` mas `QRScanner` espera JSON | Resolvido | `JobQRCode.tsx:26` gera `?q=<pedido>&j=<jobId>`; `QRScanner.tsx:27` importa `parseQrPayload`; `qrPayload.ts:38` resolve `j=` antes de `q=`; 8 casos em `qrPayload.test.ts` |
| Botões marcar-lida/excluir só em `push-*` | Resolvido | `useNotifications.ts:178-201`: um ramo por prefixo (`push-`, `m-` → `is_read`, `p-` → `acknowledged_at`, `s-` → imutável) |
| `send-push-notification` declara `aes128gcm` sem criptografar | Resolvido | `index.ts:3` importa `encryptPushPayload`; `:162` envia o corpo cifrado |
| `useTPMApprovalMutations` update incondicional (TOCTOU) | Resolvido | `useTPMApprovalMutations.ts:64` chama a RPC transacional `approve_maintenance_record`; aprovador vem de `auth.uid()` no banco |
| `useMFA.unenroll` sem challenge | Resolvido | `TwoFactorSetup.tsx`: `handleDisable2FA` faz `challenge` → `verify` → só então `unenroll` |
| Botões inertes: Novo Item / Aplicar Sequenciamento / Mover OS | Resolvido | `InventoryPage.tsx:239` (+ 2 testes); `SequencingTab.tsx:60` `onApply`; `KanbanAIAdvisor.tsx:231` `applySequencing`, `:274` `applyBalancingSuggestion` |
| `KanbanBoard` escreve `jobs.status` direto | Resolvido | `src/components/kanban/KanbanBoard.tsx` não existe mais; transição passa por `useKanbanDragDrop.ts` + `checkWipCapacity` |
| `produced_quantity \|\| quantity` em BI/Bitrix | Resolvido | nenhuma ocorrência do fallback em `src/` nem em `bitrix24-sync`; `ShiftSummaryCard.tsx:25` documenta "planejada nao e produzida" |
| `PredictiveHealthCard` multiplica `confidence` por 100 de novo | Resolvido | `confidence * 100` → 0 ocorrências em `src/` |
| Upload de evidência de alerta bloqueado pela policy de path | Resolvido | `MaintenanceExecutionModal.tsx:389` + `src/lib/storage.ts:34` prefixa `<uid>/` |
| `assignToMe` não lê o retorno (corrida) | Resolvido | `packagingService.ts:123` usa a RPC atômica `assign_packaging_task` |
| Ranking mistura períodos históricos | Resolvido | `useOperatorRankings.ts:50-57` filtra `gte/lte` em `period_start`/`period_end` |
| `auto-promote-jobs` ignora `techniqueId` | Resolvido | `auto-promote-jobs/index.ts:87-107` honra o `techniqueId` do corpo e rejeita valor inválido |
| `correction_requested` é terminal | Resolvido | `TPMExecutionHistory.tsx:56`, `ExecutionDetailsModal.tsx:278`, `TPMDashboard.tsx:103` |
| `blocked_ips` / `geo_blocking` / `ip_allowlist` são controles falsos | Resolvido | `check-login-lockout/index.ts:214-219` (blocked_ips), `:277` (allowlist), `:352-366` (geo) |
| `npm ci` quebrado (lockfile) | Resolvido | `npm ci --dry-run --legacy-peer-deps --no-fund` → **RC=0** (1.056 pacotes), mesmos flags dos workflows |
| Chunk `lib-mermaid` de ~3 MB síncrono | Resolvido | `TechnicalArtifacts.tsx:9-28` import dinâmico; `vite.config.ts:126` mantém mermaid fora de `manualChunks` |
| ~30 painéis com dados fabricados | Resolvido | 0 ocorrências de `MOCK_`/`mockData`/`fakeData` fora de testes em `src/` |
| Vulnerabilidades moderadas (`react-router`) | Resolvido | `npm audit --audit-level=moderate` → 1 baixa (`minimatch`, dev) |

## 2. Gates medidos nesta reverificação

| Gate | Comando | Resultado |
|---|---|---|
| TypeScript | `npx tsc -p tsconfig.app.json --noEmit` | RC=0 |
| ESLint | `npx eslint . --max-warnings=0` | RC=0 |
| Testes | `npx vitest run` | 481/481 arquivos |
| Instalação limpa | `npm ci --dry-run --legacy-peer-deps --no-fund` | RC=0 |
| Auditoria de deps | `npm audit --audit-level=moderate` | 1 baixa (dev) |

## 3. O que continua realmente aberto

1. **Banco `uoujzvpecohinketylud` fora do ar** — projeto `ACTIVE_HEALTHY`, mas `db`, `auth` e `rest`
   respondem `UNHEALTHY`; `restart` não recupera, `pause` fica preso em `PAUSING`, `restore` devolve
   400. Consequência direta: as ~95 migrations de `supabase/migrations/` (RLS por operação, RPCs
   citadas acima, cron, retenção) **existem só em arquivo**, e o job `validate-supabase` do Deploy
   falha por conexão. Enquanto isso, todo veredito de banco acima vale para o código, não para
   produção.
2. **Fila do GitHub Actions parada** — runs `queued` desde 10/12 21:41Z sem runner assumir; o repo
   não usa self-hosted. Sem CI, toda entrega passa a depender de validação local (como neste PR).
3. **PR #649 (workflows)** — única coisa que ainda segura a pilha de PRs empilhadas em
   `claude/feat-resgata-prs-novas-261209-2000`; mexe em `.github/workflows/ci.yml`, então é decisão
   do dono.
4. **Dívida estrutural restante** (sem código fabricado, mas ainda planejada): tabelas ausentes
   (`shifts`, `suppliers`, `archived_jobs`), máquina de estados de job só no client, autociclos de
   barrels, ~21 providers montados na raiz, cobertura ~35%, E2E marcado como advisory.

## 4. Itens que dependem só do dono

Rotação de credenciais antigas, PITR/restore testado, monitor externo/SLO, reviewers de
Environments, alertas Sentry configurados, branch protection com required checks.

## 5. Atualização 2026-12-12 (o que mudou desde 10/12)

- **Item 3 fechado.** A #649 entrou como **#674** (`bef73bd7d`), mergeada em 11/12 13:43Z. Os portões
  que existiam só como arquivo (`quality:navigation`, `quality:auth-reset`, `quality:realtime`,
  `quality:npm-pins`, `ci:tracker`) rodam no `ci.yml` da `main`, e as actions já estão pinadas por SHA.
- **Migrations validadas em banco limpo.** 434/434 aplicadas em Postgres 17 descartável
  (`public.ecr.aws/supabase/postgres:17.11.0.018`): 12 migrations corrigidas e 1 nova. Método, defeitos
  e lista de colunas em `docs/estado/MIGRACOES-BANCO-LIMPO-2026-12-12.md` (PR #693, aberta — é DDL,
  decisão do dono). Isso **não** substitui a aplicação em produção, que segue bloqueada pelo item 1.
- **Item 4 — "tabelas ausentes" está obsoleto em parte.** `shifts` e `suppliers` não têm consumidor
  algum (0 em `src/integrations/supabase/types.ts`, 0 `from("shifts")`, 0 migrations): o que existe é
  `shifts` como **conceito de turno** (permissões, comparativo de OEE). Não há tabela a criar.
  `archived_jobs` existe no código e as 4 colunas que faltavam foram criadas pela migration de 12/12.
  Continuam abertos os outros pontos: máquina de estados de job só no client, autociclos de barrels,
  ~21 providers na raiz, cobertura ~35%, E2E advisory.
- **Gate de código morto estava vermelho na `main`.** Desde a fusão da #629 o `quality:unused` media
  291 ocorrências contra baseline 280 (medido em árvore limpa com `node_modules` do
  `package-lock.json`, eslint 9.39.4 / typescript-eslint 8.59.4). Reprovava qualquer PR pelo mesmo
  motivo, inclusive de outros agentes. Corrigido na **#694** (14 símbolos sem uso removidos, baseline
  em 277).
- **Item 1 (banco) segue fora.** `GET /auth/v1/health` responde `503`
  (`upstream connect error ... transport failure reason: delayed connect error: 111`) em 12/12.
- **Item 2 (fila do Actions) segue travado**: todos os runs de 11–12/12 em `queued`, nenhum
  `in_progress`; entrega passa a depender de validação local.
- **Novo aviso para quem validar edge function local:** o `deno.lock` está na versão 5 e o Deno 2.1.10
  do WSL não lê esse formato (`Unsupported lockfile version '5'`). Use `deno check --no-lock` ou um Deno
  mais novo; o check em si passa.