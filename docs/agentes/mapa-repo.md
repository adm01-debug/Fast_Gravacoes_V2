# Mapa do repositório — referência para agentes

Ler quando precisar saber **onde fica algo** antes de buscar por texto. Arquitetura e convenções de
código em profundidade: `docs/agentes/arquitetura.md`. Regras operacionais: `AGENTS.md`.

## Onde olhar primeiro

1. **Estado real** (código, banco, regras de negócio) — branch gerada `contexto`:
   `git fetch origin contexto && git show origin/contexto:docs/contexto/00-INDEX.md`.
   Como usar: `docs/agentes/contexto.md`.
2. **Grafo de código** antes de grep: `npm run graph:query -- "símbolo módulo" --budget 1500`
   (limites: `docs/agentes/graphify.md`).
3. **Problemas conhecidos** antes de assumir que o comportamento atual é intencional:
   `ANALISE_TECNICA_SISTEMA.md`.
4. **Operação** (deploy, rollback, backup, incidentes): `docs/operacoes/RUNBOOK.md`.

## Sessão na nuvem

`.claude/hooks/session-start.sh` (só com `CLAUDE_CODE_REMOTE=true`) instala `.venv-graphify/`
(`npm run graph:install`) e gera `graphify-out/` (`npm run graph:build`) em segundo plano, por
commit. `.claude/settings.json` liga o `PreToolUse` nos matchers `Bash|Grep` e `Read|Glob` ao
`graphify hook-guard search|read` do mesmo `.venv-graphify/bin/graphify` — ele nudgeia a usar
`graphify query/explain/path` antes de grep/Read quando `graphify-out/graph.json` existe, e falha
aberto (sem binário ou sem grafo, não bloqueia nada). Testado isolado (venv limpa com
`graphifyy==0.9.115`, a mesma versão pinada em `graphify.config.json`): nudge aparece com
`graph.json` presente, silêncio sem ele.

## Mapa rápido

| Preciso de… | Caminho |
|---|---|
| Rotas (arquivo único, tudo lazy) | `src/routes/AppRoutes.tsx` |
| Árvore de providers (ordem importa) | `src/providers/AppProviders.tsx` + `ProviderComposer.tsx` |
| Páginas | `src/pages/` (58 `.tsx`) |
| Domínios verticais | `src/features/` — `admin`, `analytics`, `auth`, `inventory`, `jobs`, `maintenance`, `notifications`, `packaging`, `production` |
| UI por área + primitivos shadcn | `src/components/<área>/`, `src/components/ui/` |
| Contexts globais | `src/contexts/` (14) |
| Utilitários e resiliência (retry, circuit breaker, rate limit, offline, export, logger) | `src/lib/` |
| Paginação obrigatória do PostgREST | `src/lib/fetchAllRows.ts` (ADR 0003) |
| Schemas Zod | `src/schemas/`, `src/lib/schemas/`, `src/features/<dom>/types/*.schema.ts` |
| Cliente e tipos Supabase (**gerados, não editar**) | `src/integrations/supabase/client.ts`, `types.ts` |
| Guard de env no boot | `src/lib/envGuard.ts` |
| i18n | `src/i18n/index.ts`, `src/i18n/locales/` (ADR 0004) |
| Edge Functions (Deno) | `supabase/functions/<nome>/`, helpers em `_shared/`; inventário em `README.md` e gatilhos em `REGISTRY.md` da mesma pasta |
<<<<<<< HEAD
| Migrations (histórico, não estado) | `supabase/migrations/` (453 `.sql` em 2026-12-22) |
| Matriz de ambientes / refs proibidos | `supabase/ENVIRONMENTS.md` |
| Testes unitários | ao lado do código + `src/test/` (588 arquivos `*.test.ts*` em 2026-12-22); config em `vitest.config.ts` |
| Testes E2E | `tests/e2e/*.spec.ts` (22) + `helpers/`; config em `playwright.config.ts` (porta 8090, `npm run preview`) |
| Budgets de bundle | `bundle-budget.json` |
| Baseline de `any` | `.any-baseline.json` (hoje 0) |

Escala atual (2026-12-22): 1723 arquivos em `src/`, 39 pastas em `supabase/functions/` (38 functions + `_shared`).
=======
| Migrations (histórico, não estado) | `supabase/migrations/` (453 `.sql`) |
| Matriz de ambientes / refs proibidos | `supabase/ENVIRONMENTS.md` |
| Testes unitários | ao lado do código + `src/test/` (601 arquivos `*.test.ts*` no total; 121 deles sob `src/test/`); config em `vitest.config.ts` |
| Testes E2E | `tests/e2e/*.spec.ts` (18) + `helpers/`; config em `playwright.config.ts` (porta 8090, `npm run preview`) |
| Budgets de bundle | `bundle-budget.json` |
| Baseline de `any` | `.any-baseline.json` (hoje 0) |

Escala atual: 1742 arquivos em `src/`, 35 pastas em `supabase/functions/` (34 functions + `_shared`).
>>>>>>> origin/main

Dois esquemas de organização convivem — `src/features/<domínio>/` (barrel `index.ts`, importar de fora
por `@/features/<dom>`; de dentro, caminho profundo, senão cria ciclo) e `src/components/<área>/`.
Respeite o esquema do módulo que você está tocando.

## Automações (`scripts/`)

| Item | O que faz |
|---|---|
| `audit-gate.mjs` | `npm audit` com allowlist por advisory; roda no CI e no deploy |
| `automation.mjs` + `automation.config.json` | Kit de automação local (`npm run automation:*`): doctor, test, check, heal, nightly, graph, status, hooks. Suites em `testSuites` (`docs/AUTOMACAO_LOCAL.md`) |
| `graphify-local.mjs` | Motor de grafo local disparado por `automation:graph`; saída em `graphify-local-out/` |
| `inventario/` | `npm run inventario:*` — gera rotas, edges e banco (`gerar-*.mjs`, com `.unit.mjs`) |
| `maintenance/` · `autofix/` · `audit/` · `rotina/` · `sync/` | Rotinas do kit de automação (cada pasta tem `README.md`); `npm run automation:test` roda as suites |
| `ci/` | Checks do pipeline: `github-settings-guard.mjs`, `render-workflow-docs.mjs`, `branch-podaveis.mjs`, `actions-kpi.mjs`, `check-tracker.mjs`, `check-npm-pins.mjs`, `check-realtime-publication.mjs`, `check-auth-reset-config.mjs`, `check-claude-md-integrity.mjs`, `aguardar-backend.mjs`, `verificar-backend.mjs`, `inject-sw-version.mjs` (todos com `.unit.mjs`/`.test.mjs`) |
| `check-navigation.mjs` · `check-contrast.mjs` · `check-trail-writes.mjs` · `check-unused-baseline.mjs` · `job-triggers.mjs` · `check-standards.mjs` · `check-sql-guards.mjs` · `check-edge-contracts.mjs` | Checks de qualidade dos `quality:*`. Runners: `test:scripts` (`scripts/*.test.mjs` + `scripts/ci/*.test.mjs`), `ci:test` (`scripts/ci/*.unit.mjs`), `inventario:test` (`scripts/inventario/*.unit.mjs`) e `automation:test` (suites do `automation.config.json`) |
| `check-any-baseline.mjs` | Ratchet de `any` (`npm run quality:any`, hook `pre-commit`) |
| `bundle-report.mjs` · `bundle-diff.mjs` · `bundle.test.mjs` | Relatório/diff de bundle e budgets (`npm run test:scripts`; não roda em CI) |
| `rls-regression.mjs` | Teste negativo de RLS contra produção (job do CI); está listado também nos checks do `quality:*` |
| `graphify.mjs` + `graphify/` | Todos os `npm run graph:*` (frontend Node + pipeline Python) |
| `ci/check-claude-md-integrity.mjs` | Garante que `AGENTS.md` + `docs/agentes/` não foram apagados ou esvaziados |
| `ai-context/` | Produtor da fonte "código" do contexto (`gerar.mjs`, zero deps) |
| `supabase_snapshot/` | Produtor da fonte "banco" (snapshot read-only do projeto oficial) |
| `regras_negocio/` | Produtor da fonte "regras de negócio" + índice + `publish.sh` |
| `check-navigation.mjs` | `npm run quality:navigation` — garante que toda rota tem entrada de navegação |
| `check-contrast.mjs` | Contraste de cores do tema contra WCAG (roda no `quality:gate` via lint/CI) |
| `check-trail-writes.mjs` | Confere que escrita em tabela auditada grava trilha |
| `check-unused-baseline.mjs` | Ratchet de export sem uso (`npm run quality:unused`) |
| `automation.mjs` + `automation.config.json` | `npm run automation:*` (doctor/check/heal/nightly/graph/status) |
| `ci/` | Checks do CI: auth-reset, realtime publication, npm pins, guard de settings do GitHub, render dos docs de workflow (`npm run ci:docs`, `npm run ci:test`) |
| `inventario/` | Gera o inventário de rotas, edges e banco (`npm run inventario:*`) |
| `rotina/` · `sync/` · `audit/` · `autofix/` · `maintenance/` | Rotina diária, sincronização, auditoria de dependências, `autofix` e verificação de manutenção |
| `job-triggers.mjs` | Lista/valida os gatilhos de job no banco |

Automação nova vai em `scripts/<nome>/` com README — nunca dentro de `supabase/` nem de `src/`.

## Comandos

```bash
npm run dev            # Vite em http://localhost:8090
npm run build          # build de produção
npm run preview        # serve o build (porta 8090; usado pelo e2e)
npm run lint
npx tsc --noEmit -p tsconfig.app.json && npx tsc --noEmit -p tsconfig.node.json
npm run test                      # Vitest; um arquivo: npx vitest run <caminho>
npm run test:coverage             # limiares em vitest.config.ts (só sobem)
npm run test:e2e                  # Playwright; --project=chromium|mobile-chrome
npm run quality:any               # ratchet de any
npm run quality:gate              # lint + any + test
npm run bundle:report             # precisa de dist/ (rode build antes)
```

Pacotes: **npm**, `npm ci --legacy-peer-deps` — é o que todos os workflows rodam. `bun.lock` e
`bun.lockb` estão commitados e `bun install` funciona, mas nenhum workflow usa: não misture.
Não existe script `typecheck`; o `tsconfig.json` raiz é solution file com `files: []`, então
`npx tsc --noEmit` sem `-p` não verifica nada.

## Documentos: vigente × histórico

**Vigente:** `AGENTS.md` (regras; `CLAUDE.md` é só `@AGENTS.md`), `docs/agentes/*`, `README.md`,
`docs/ARCHITECTURE.md`, `docs/operacoes/` (RUNBOOK, LGPD, retenção, OpenAPI das edges), `docs/adr/`,
`docs/graphify/`, `supabase/ENVIRONMENTS.md`, `supabase/functions/README.md` e `REGISTRY.md`,
`tests/e2e/README.md`, `docs/contexto/regras/manual/`, `.hermes.md`.
Referência datada mas útil: `ANALISE_TECNICA_SISTEMA.md`, `docs/estado/rls-inventario.md`,
`docs/estado/exec-sql-acl.md`, `docs/post-mortems/`.
**Histórico (não é estado):** `ESTADO_ATUAL.md`, `CODE_REVIEW_FINDINGS.md`, `RELATORIO_CI.md`,
`AUDITORIA_*.md`, `docs/QA_*`, `docs/plano-*`, o resto de `docs/estado/`, `analise-prs/`,
`.lovable/plan.md`.
