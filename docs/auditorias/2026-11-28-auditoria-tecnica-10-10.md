# Auditoria técnica exaustiva — Fast Gravações V2 (rumo ao 10/10)

**Data:** 2026-11-28 · **Base auditada:** `main` em `d5e4076` (snapshot do banco de produção gerado em 2026-11-28 21:19–21:38 UTC).
Durante a auditoria a `main` avançou para `9898f06` (12 PRs). Os que tocam achados deste relatório estão marcados como **[avançou]**.

**Como foi feita:**
- 5 auditores em paralelo, cobrindo as 20 dimensões em 5 grupos.
- Cada achado grave passou por verificação adversarial com 2 a 3 verificadores independentes:
  - **refutação**: confere a evidência e procura mitigação;
  - **impacto real em produção**;
  - **reprodução do zero**, nos achados críticos.
- 5 críticos de completude procuraram lacunas e conferiram a calibração das notas.
- No total foram 41 achados verificados por 94 verificações, mais os 5 críticos.
- Medições reais nesta sessão: typecheck, lint, testes com cobertura, build, `npm audit` e tamanho do bundle.

**Limites desta sessão (NÃO VERIFICADO quando citado):**
- Sem SQL direto em produção: a fonte do banco é o snapshot `origin/contexto:docs/contexto/supabase/`.
- A API da Vercel deu 403 em deploys e env vars.
- Os headers HTTP do site em produção não puderam ser lidos (proxy); o site responde, com o título "Entrar | FAST GRAVAÇÕES".

> O template pede 22 dimensões, mas define 20. Foram auditadas as 20 definidas.

---

## 1. Inventário do sistema (Fase 0)

| Item | Valor |
|---|---|
| Repositório | `adm01-debug/Fast_Gravacoes_V2` (público), branch `main` |
| Stack | Vite 7 + React 18.3 + TS 5.8 + Tailwind 3.4/shadcn + TanStack Query 5 + RR 7 + Zod 4 + i18next |
| Backend | Supabase Cloud `uoujzvpecohinketylud` (Postgres, RLS, 33 Edge Functions Deno, 10 crons pg_cron) |
| Front | Vercel, team `juca1`, projeto `fast-gravacoes-v2`; merge em `main` vira deploy de produção |
| Integrações | Bitrix24 (inativa: 0 tokens OAuth, sem secrets), ERP via `erp-api`, IA via gateway Lovable (sem `LOVABLE_API_KEY`), Resend (sem chave), Sentry (DSN NÃO VERIFICADO) |
| Ambientes | **Só produção**. Não há staging. `.env.staging` é um template |
| Código | 1.040 arquivos TS/TSX em `src/` (~158k linhas); edge: 58 arquivos (~11,9k linhas) |
| Banco | 132 tabelas (131 em `public`), 97 funções, 102 triggers, 337 policies, 382 índices, 1.324 colunas, 278 migrations (repo = aplicadas) |
| Rotas | 59 `<Route>`, 56 lazy |
| Workflows | 12 no repo + CodeQL default setup |
| Último deploy | `d5e4076` em 2026-11-28 21:26 UTC (Vercel, SUCCESS); `deploy.yml` aplicou migrations às 21:33 e functions às 21:35 |
| Tamanho do banco | 1,50 GB, dos quais `error_logs` ocupa 1,41 GB (93,5%) |

**Medições reais nesta sessão** (cópia isolada do repo):

| Check | Resultado |
|---|---|
| `tsc -p tsconfig.app.json` / `-p tsconfig.node.json` | 0 erros / 0 erros |
| `eslint .` (1.129 arquivos) | 0 erros, 0 warnings |
| Ratchet de `any` | 2 (baseline 2) |
| `vitest run --coverage` | 115 arquivos, **1.222/1.222 testes passando**, 77 s |
| Cobertura reportada | 47,9% de linhas. O relatório inclui só os **247 arquivos importados por testes**, de ~913; a cobertura real do `src` é ~13% |
| `vite build` | OK; 215 chunks JS |
| JS inicial na tela de login | **~735 KB gzip**, incluindo `lib-pdf` (135 KB) e `lib-qrcode` (106 KB) pré-carregados |
| `npm audit --omit=dev` | 0 vulnerabilidades |
| `npm ci` | **Falha fora do ambiente Lovable**: 22 entradas do `package-lock.json` apontam para `europe-west1-npm.pkg.dev/lovable-core-prod/...` (403) |

---

## 2. Riscos críticos e altos confirmados (resumo)

| # | Risco | Severidade verificada | Onde |
|---|---|---|---|
| R1 | **Nenhum backup restaurável comprovado.** PITR desligado, a Management API lista `backups: []` nas 161 coletas desde 22/11 e `backup_logs` está vazia. `backup-scheduler` está quebrada e nunca agendada: não tem `BACKUP_API_KEY`, o bucket `backups` não existe, lê tabelas inexistentes e trunca em 1000 linhas. Não há drill de restore | **Crítico** (3/3 verificadores) | `project-config.md`, `stats.json api.backups`, `supabase/functions/backup-scheduler/index.ts` |
| R2 | **Tomada de conta via redirect.** `uri_allow_list` tem `https://fast-*-gravacoes-v2.vercel.app/**` e `…-juca1.vercel.app/**`. O teste com o glob do GoTrue v2.199.0 mostrou que `fast-evil-gravacoes-v2.vercel.app` casa. Um atacante pede recovery ou magic link com esse `redirect_to` e recebe o token da vítima se ela clicar. Os curingas não cobrem nenhum preview legítimo | **Alto** (3/3) | `auth.md:291` |
| R3 | **Renomear operador ou usuário falha hoje.** `tr_audit_profile_change` grava em colunas que não existem em `operator_status_audit` (`previous_data`, `new_data`, `changed_by`), o que dá erro 42703 e desfaz o UPDATE | **Alto** (3/3) | `triggers.md:68`, `functions/public/audit_profile_change*.sql`, migration `20260512174926` |
| R4 | **Força bruta sem barreira no servidor.** Lockout, IP e geo rodam só no navegador e falham aberto. Um POST direto em `/auth/v1/token` passa por fora. Senha mínima de 6 no servidor (o código exige 8), HIBP desligado, sem captcha | **Alto** (3/3) | `authService.ts:57`, `AuthProvider.tsx:332`, `auth.md:235-237` |
| R5 | **Saída de estoque com quantidade negativa aumenta o estoque.** O input não tem `min`. Os dois triggers de validação só barram saída maior que o saldo, não número negativo | **Alto** (crítico de completude + leitura dos validadores) | `InventoryCard.tsx:45,176`, `validate_inventory_stock`, `validate_stock_before_movement` |
| R6 | **Promoção automática põe OS "urgente" por último.** `order('priority')` em texto ordena alfabeticamente (high, low, medium, urgent), com `limit(20)` | **Alto** (crítico + conferido) | `supabase/functions/auto-promote-jobs/index.ts:153-154` |
| R7 | **Realtime morto.** A publicação `supabase_realtime` tem 5 tabelas, e o front assina 36 canais em 20 tabelas fora dela, entre elas `jobs` e `machines`. Kanban e painéis "ao vivo" dependem de polling | **Alto/Médio** (3/3). **PR #347 aberta** | `realtime.md` |
| R8 | **Monitoramento de cron cego para HTTP.** Os jobs `net.http_post` (13, 39, 40, 41) aparecem "succeeded" só por enfileirar. Isso já escondeu um incidente real: 156 de 156 respostas 401 até 26/11, sem alerta | **Alto/Médio** (3/3) | `snapshot_cron_health`, migration `20261126120000` |
| R9 | **DDL em produção sem gate.** Todo push na `main` roda `supabase db push --include-all --yes` e redeploya todas as functions, sem `environment:` protegido. O front sobe 7–9 min **antes** das migrations | **Médio** (3/3) | `.github/workflows/deploy.yml:151-174,231` |
| R10 | **CI e E2E rodam contra o banco de produção** (contas semeadas reais). As suítes foram desenhadas para não gravar dado de negócio, mas leem dados reais e consomem quota | **Médio** (3/3) | `ci.yml:470-500,550-597` |
| R11 | **Nenhum alerta sai do sistema por e-mail ou Sentry.** `RESEND_API_KEY` e `SENTRY_DSN` não existem nas Edge Functions de produção; só o push funciona | **Alto** (crítico + conferido no snapshot) | `edge-functions.md:40-57` |
| R12 | **Mapa completo do banco de produção publicado num repo público a cada 30 min** (Auth config, policies, grants, funções), coletado como `postgres` pelos runners do GitHub, o que depende de o banco aceitar `0.0.0.0/0` | **Alto** (crítico) | `.github/workflows/contexto.yml:45-46,238-258` |

Achados **refutados ou rebaixados** pela verificação:
- O gatilho `on_auth_user_created`, que daria papel de operador a quem se cadastrasse, **não existe em produção**. O coletor inclui o schema `auth` e não acha o gatilho. Um auto-cadastro nasce sem papel; o cadastro aberto continua sendo achado médio.
- A `service_role` e a senha do banco **nunca foram commitadas**. O histórico público guarda só as ACCESS_KEYs da função `migrate-helper` do projeto legado `xxroejpvloldkmqdydar`. A rotação continua sem registro.
- Postgres em `0.0.0.0/0` sem SSL obrigatório é o padrão do Supabase, com SCRAM e clientes já em `sslmode=require`: médio.
- `types.ts` está **sincronizado** com o banco vivo (131/131 tabelas, 0 colunas divergentes). O "drift em 9 tabelas" vinha de leitura errada das migrations.
- JobStatus: 3 das 4 definições são idênticas ao CHECK do banco. A quarta é código morto.
- As listagens sem paginação ainda não truncam nada: a maior tabela citada, `jobs`, tem ~646 linhas, contra o limite de 1000.

---

## 3. Análise das 20 dimensões (Fase 1)

Notas rigorosas: 10 só quando não há nada a melhorar. Calibradas ao porte da empresa, sem baixar a régua de segurança e integridade.

### 1. Arquitetura — 4,5/10
**Evidências**
- `src/services` não existe, embora `docs/ARCHITECTURE.md:51` e `docs/agentes/arquitetura.md:67` o documentem. A camada de serviço existe dentro de cada feature (19 arquivos em `features/*/services`).
- 51 arquivos de UI chamam `supabase.from/.rpc` direto; nenhuma regra de lint impede. Exemplos: `ChecklistManager.tsx` (8 chamadas), `UserManagement.tsx` (7), `ScanHistory.tsx` (7).
- A UI de `jobs` e `production` mora em `src/components/*`, não na feature. Há pastas redundantes: `operator`/`operators`, `a11y`/`accessibility`.
- O grafo tem 4 ciclos de import (componentes de 27 e 24 nós) e 5 pares de features bidirecionais (jobs↔production, jobs↔admin…). O barrel `@/features/production` → `@/features/jobs` fecha um ciclo de valor.
- Contrato front×banco quebrado: 36 assinaturas realtime em 20 tabelas não publicadas (R7).
- O banco triplica regras: 4 triggers AFTER UPDATE de auditoria em `jobs` e 2 validadores de estoque com convenções opostas.
- Edges: `_shared` é bem adotado (cors em 31 funções, logger em 21), mas 30 funções criam o próprio `createClient`, há 128 `new Response(JSON.stringify…)` inline e `Deno.serve` se mistura com `serve`.
- 5 ADRs (0001 superada pela 0005).

**Gaps para 10:** camadas impostas por lint, zero ciclos entre features, cada feature dona da sua UI, contrato realtime verificado, uma trilha de auditoria por entidade, doc de arquitetura fiel.

**Ações**
1. `no-restricted-imports` de `@/integrations/supabase/client` em `src/components`, `src/pages` e `features/*/components`, com allowlist temporária dos 51 arquivos (ratchet). Impacto Alto, esforço Baixo. Aceite: o lint falha ao introduzir um novo uso.
2. Quebrar o ciclo de 24 nós importando hooks específicos em vez do barrel (`useSchedulingConflicts.ts`, `useOEE.ts`, `useOperatorProductivity.ts`) e ativar `import/no-cycle`. Impacto Médio, esforço Médio.
3. Merge da PR #347 (realtime) e um teste de contrato que compara as tabelas assinadas com `pg_publication_tables`. Impacto Alto, esforço Baixo.
4. Corrigir `docs/ARCHITECTURE.md` e criar o ADR 0006 sobre a organização por feature. Impacto Médio, esforço Baixo.

### 2. Autenticação — 4/10
**Evidências**
- Pontos bons:
  - sessão em `sessionStorage`, `autoRefreshToken`, refresh rotation, JWT de 1 h;
  - `signOut()` global, e `SIGNED_OUT` limpa cache e IndexedDB (`AuthProvider.tsx:243-253`);
  - TOTP habilitado; `ProtectedRoute` exige aal2 e cadastro de fator para admin, manager e coordinator.
- R2 (redirect com curinga) e R4 (força bruta só no cliente).
- Cadastro aberto no servidor: `disable_signup:false`, magic link ligado, captcha desligado. A UI só bloqueia na tela (`AuthProvider.tsx:451`). Um auto-cadastro nasce **sem papel**.
- A sessão não expira por inatividade nem por tempo máximo (`sessions_inactivity_timeout:0`, `sessions_timebox:0`). A ociosidade existe só no cliente.
- Troca de senha ou e-mail sem reautenticação e sem aviso ao dono (`security_update_password_require_reauthentication:false`, notificações desligadas).
- O fluxo com aprovação (`approve-password-reset`) é contornável, porque `/auth/v1/recover` é público.
- SMTP padrão: 2 e-mails/h para o projeto inteiro. `RESEND_API_KEY` ausente, então o alerta de novo dispositivo nunca sai.
- `record_failure` do lockout é chamável por qualquer um para qualquer e-mail, o que permite bloquear a conta da vítima.

**Gaps para 10:** cadastro fechado no servidor, allowlist sem curinga, senha ≥8 com HIBP e captcha, lockout no servidor, aal2 exigido no servidor para papéis elevados, reautenticação e notificações, SMTP próprio, timeout de sessão no servidor.

**Ações**
1. `disable_signup=true` e remoção dos 4 curingas da `uri_allow_list`. É configuração do Auth, sem código. Impacto Alto, esforço Baixo. Aceite: `POST /auth/v1/signup` retorna 4xx; `auth.md` sem `fast-*`.
2. `password_min_length=8`, caracteres obrigatórios, `password_hibp_enabled=true` e captcha (Turnstile) em login e recover. Impacto Alto, esforço Baixo/Médio.
3. Lockout no servidor via hook `password_verification_attempt` usando `login_lockouts`. `record_failure` passa a ser gravado só pelo servidor. Impacto Alto, esforço Médio. Aceite: a 6ª tentativa direta no GoTrue é negada.
4. SMTP próprio (Resend), `RESEND_API_KEY`, reautenticação para trocar senha e notificações de senha e e-mail. Impacto Médio, esforço Baixo.
5. `sessions_inactivity_timeout` ~8 h e `sessions_timebox` ~7 dias. Impacto Médio, esforço Baixo.

### 3. Autorização — 4/10
**Evidências**
- RLS em 131/132 tabelas. A exceção, `app_private.runtime_config`, fica fora de schema exposto. 0 tabelas com RLS e sem policy.
- Papéis em `user_roles`, checados por `has_role`, `has_any_active_role` e `has_permission`. O usuário não muda o próprio papel. `audit_log` é imutável e tem cadeia de hash.
- RBAC grosso: 113 policies exigem só "qualquer papel ativo", então um operador lê quase tudo. `has_permission` é usado só em `energy:read`.
- RPCs SECURITY DEFINER sem guarda e com EXECUTE para PUBLIC/anon: `check_and_notify_kpi_alert` (injeção de alertas falsos sem login), `snapshot_cron_health`, `rollup_cron_p95_daily`, `increment_sheet_view_count` e `verify_audit_chain()` (vetor de DoS). Causa: os default privileges de `public` dão EXECUTE em toda função recriada. Severidade média (3/3).
- Escalada horizontal: a policy "Staff can update non-privileged roles" anula por OR o limite de "Coordinators can manage operator roles". Um coordinator promove operator a coordinator e rebaixa outros coordinators (`policies.md:321,325`). Médio.
- Edge functions que aceitam qualquer JWT, sem papel: `technical-assistant`, `bitrix24-sync action=push` e `daily-maintenance-summary`. Hoje são inoperantes por falta de secrets ou tokens: risco latente.
- `shift_handovers` INSERT só exige `auth.uid() IS NOT NULL` e não amarra `outgoing_operator_id`. `packaging_defects` SELECT `true`. `get_packaging_manifest` não checa papel.
- A assinatura eletrônica e a reautenticação existem só no navegador: `ElectronicSignatureDialog.tsx:66-91` valida a senha com fetch cru e o próprio cliente grava o `security_events`, o que permite forjar a trilha. Achado do crítico, sem 2ª lente.
- A auditoria não cobre DELETE em `user_roles` nem as tabelas `role_permissions`, `erp_api_keys`, `blocked_ips`/`ip_allowlist` e `business_config`. `login_audit` é gravado pelo cliente.
- Testes de RLS: 1 caso negativo (`scripts/rls-regression.mjs`).

**Gaps para 10:** matriz de permissões por papel, zero RPC privilegiada executável por anon, aal2 no servidor, `requireRole` em toda edge com service role, auditoria completa de tabelas de segurança, suíte RLS papel × tabela.

**Ações** (as DDL ficam como PR aberta para o dono, pelo item 8 do Fluxo Git)
1. Migration com `ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE EXECUTE ON FUNCTIONS FROM anon, public`, REVOKE nas 12 RPCs do lint (exceto `get_public_tracking`) e guarda de papel nas 4 RPCs de escrita. Impacto Alto, esforço Baixo. Aceite: `lints.md` sem `rpc_anon_executable`, salvo tracking.
2. `DROP POLICY "Staff can update non-privileged roles" ON public.user_roles`. Impacto Médio, esforço Baixo. Aceite: um coordinator que tenta promover recebe 42501.
3. `requireRole` em `technical-assistant`, `bitrix24-sync` push (com o status lido do banco) e `daily-maintenance-summary`; `requireElevatedAal2` em `approve-password-reset` e `external-db-bridge`. Impacto Alto, esforço Baixo.
4. Fechar `shift_handovers`, `chat_messages`, `packaging_defects` e `get_packaging_manifest` com `has_any_active_role()` e dono do registro. Impacto Médio, esforço Baixo.
5. Assinatura eletrônica validada por edge function, gravando `security_events` no servidor. Impacto Alto, esforço Médio.
6. Estender `rls-regression.mjs` para a matriz anon / sem papel / operator / coordinator × tabelas críticas. Impacto Médio, esforço Médio.

### 4. Banco de Dados — 4/10
**Evidências**
- Pontos bons:
  - 0 tabelas sem PK, dinheiro em `numeric` (nenhum float), 0 `timestamp` sem tz;
  - repo, banco e `types.ts` sincronizados;
  - `seed.sql` idempotente; pooler em modo transaction.
- R1: sem backup comprovado nem drill de restore.
- `error_logs`: 3,05M linhas, 1,41 GB (93,5% do banco). O INSERT é a 2ª query mais cara (94k chamadas, 2,6 h de CPU). Isso é desperdício, sem indisponibilidade comprovada.
- RLS lenta: 113 policies chamam `has_any_active_role()` sem `(select …)`, o que dá ~62,9M seq scans em `user_roles`. `snapshot_cron_health` é a query nº 1 em tempo total (11,8M ms), e `cron.job_run_details` nunca é limpo.
- 5 funções SECURITY DEFINER sem `search_path` (lint ALTA); 4 FKs `NOT VALID`; 3 índices idênticos em `audit_log`; 5 CHECKs duplicados; 126 índices nunca usados.
- 69 colunas `text` com cara de enum sem CHECK (`shipments.status`, `inventory_movements.type`…); dinheiro sem CHECK ≥0 e 4 colunas `numeric` sem escala.
- 2% das tabelas têm COMMENT. 67 tabelas nunca tiveram linha. Naming misto (`idx_*`/`*_idx`, `trg_`/`tr_`/`trigger_`, PT/EN).
- Não há pgTAP nem replay das migrations do zero no CI; as regras de negócio em 97 funções e 102 triggers ficam sem teste.

**Gaps para 10:** backup diário fora do Supabase com restore testado, 0 lints ALTA, 0 constraints e índices duplicados, CHECK em todo status, `error_logs` contida, RLS com initPlan, COMMENT no domínio, testes de banco.

**Ações**
1. Backup: workflow `db-backup.yml` diário com `supabase db dump` para storage externo, ou PITR (custo, decisão do dono), mais drill de restore registrado em `docs/operacoes/drills/`. Remover ou consertar `backup-scheduler`. Impacto Alto, esforço Médio. Aceite: artefato com menos de 24 h e `count(*)` de `jobs` igual após o restore.
2. Migration de RLS initPlan: `USING ((SELECT public.has_any_active_role()))` nas 113 policies e `(select auth.uid())` nas 80 do lint. Impacto Alto, esforço Baixo. Aceite: seq_scan de `user_roles` cai mais de 90% em 24 h.
3. Migration de higiene: `SET search_path` nas 5 funções, `VALIDATE CONSTRAINT` nas 4 FKs, DROP dos índices e CHECKs duplicados. Impacto Médio, esforço Baixo.
4. `error_logs`: retenção de 7–14 dias, `pg_repack`/`VACUUM FULL` (etapa 029, com o dono) e purge de `cron.job_run_details`. Impacto Alto, esforço Médio. Aceite: tabela abaixo de 200 MB.
5. CHECK `NOT VALID` + `VALIDATE` nos status livres, CHECK ≥0 e `numeric(12,2)` no dinheiro. Impacto Médio, esforço Baixo.

### 5. CI/CD — 5/10
**Evidências**
- `ci.yml` roda:
  - ESLint `--max-warnings 0`, `tsc -p` nos 2 tsconfigs, ratchet de `any`;
  - `npm audit` com allowlist, TruffleHog no diff e guard de CORS;
  - cobertura, `deno check` das functions e build com budget;
  - simulação, fuzz, contrato ERP e carga.
- Ações fixadas por SHA; Dependabot para npm e actions; CodeQL; 0 alertas abertos; push protection ligado.
- O "Quality Gate ✅" conta `skipped`/`cancelled` como OK (`ci.yml:613-618`). Um gate cancelado deixa a PR verde (3/3).
- E2E advisory; nos últimos 30 runs da main, 87% cancelados pela concorrência, por desenho; o rollup do HEAD fica vermelho por causa do E2E.
- Deno roda só `_shared/*.test.ts`: os 100 testes de `external-db-bridge` e `webhook-handler` nunca rodam. `test:scripts` está fora do CI.
- R9 (DDL sem gate, front antes do backend) e R10 (CI contra produção). Sem smoke pós-deploy, sem rollback automatizado, sem releases nem tags; `version 0.0.0`.
- Branch protection: 2 checks obrigatórios, strict, `enforce_admins:false`, 0 reviews, 0 rulesets. `AGENTS.md:111` diz "único check".
- O build de produção não é o build testado. `vercel.json` não fixa `installCommand`, `buildCommand` nem a versão do Node, e não há `engines`/`.nvmrc`. O CI usa Node 24 + `npm ci --legacy-peer-deps`. A **PR #370 aberta** mexe em `vercel.json`.
- Credenciais de produção (`SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD`) são secrets do repositório sem environment protegido: qualquer branch com workflow alterado consegue usá-las.
- Todo push na `main`, mesmo só de docs, redeploya as 33 functions.

**Gaps para 10:** gate humano para DDL, backend antes do front, smoke pós-deploy, E2E bloqueante num banco próprio, gate que falha em cancelado, releases, notificação de falha.

**Ações** (todas mexem em workflow: PR aberta para o dono)
1. `environment: production` com required reviewer no job `apply-migrations`. Impacto Alto, esforço Baixo. Aceite: o push com migration fica em "Waiting for review".
2. Quality Gate: só `success` conta, exceto `e2e` e RLS em fork. Impacto Médio, esforço Baixo.
3. Job de smoke pós-deploy (`health-check` + home) que falha se não vier 200. Impacto Alto, esforço Baixo.
4. Rodar `supabase/functions/**/*.test.ts` e `test:scripts` no CI. Impacto Médio, esforço Baixo.
5. Banco efêmero para E2E e RLS (`supabase start` no runner, sem custo) e depois E2E bloqueante. Impacto Alto, esforço Alto.

### 6. Data Integrity — 3,5/10
**Evidências**
- Pontos bons:
  - `erp-api` é idempotente (`external_ref` único, 23505, consulta a `archived_jobs`);
  - `record_packaging_defect` usa `request_id` + ON CONFLICT;
  - `archive_jobs` usa `FOR UPDATE`; `auto-promote-jobs` faz update condicionado;
  - o replay offline usa `updated_at` como trava otimista.
- R3 (rename quebrado) e R5 (estoque negativo).
- A máquina de estados de job existe só no front (`jobStateMachine.ts`). O banco tem só o CHECK de valores. `RecentJobsTable.tsx:84-86`, `useSmartDelayAlerts.ts:64-67` e o replay offline gravam status direto. `job.schema.ts:28` faz `.catch('queue')` e converte status inválido em silêncio. **PR #348 aberta** cobre parte do front.
- Gravações multi-tabela sem transação. O caso real: `useABCMutations.ts:38` apaga os custos sem checar erro e depois insere (`:85`), e `abc_job_costs` não tem UNIQUE, o que permite custo duplicado ou sumido. `ChecklistManager.tsx:118` também ignora erro.
- Remessa × OS: `shipments.job_id` sem UNIQUE; `on_packaging_ready_create_shipment` usa EXISTS + INSERT, em corrida (crítico).
- Estoque não reconciliável com o livro: UPDATE direto de `current_stock` é permitido; DELETE de ADJUST não desfaz; UPDATE de movimento não tem trigger.
- A cadeia de hash do `audit_log` não usa lock (corrida quebra a cadeia), e o verificador olha só os 1000 primeiros.
- Auditoria só em 13 de 131 tabelas, espalhada em 8 tabelas; FKs CASCADE apagam o histórico junto com o pai.
- `bitrix24-sync` ignora `{error}`, regride status e recria OS arquivada. Latente: a integração está inativa.
- Soft delete só via `archived_jobs`.

**Gaps para 10:** transições no banco, fluxos multi-tabela em RPC, UNIQUE onde há dedup, trava otimista online, auditoria uniforme sem CASCADE, estoque só por movimento.

**Ações**
1. Migration: `DROP TRIGGER tr_audit_profile_change` + `DROP FUNCTION audit_profile_change()`, ou reescrita com as colunas reais. Impacto Alto, esforço Baixo. Aceite: `update profiles set full_name='x'` funciona.
2. Estoque: `min={0.0001}` no input e validação `quantity > 0` no handler; migration com `CHECK (quantity > 0)` em `inventory_movements` (NOT VALID + VALIDATE). Impacto Alto, esforço Baixo. Aceite: o INSERT de `-50` falha.
3. Trigger `BEFORE UPDATE OF status ON jobs` espelhando `TRANSITIONS`. Impacto Alto, esforço Médio. Aceite: `finished→queue` via REST dá erro.
4. `useABCMutations.ts:38`: checar `deleteError`; depois, RPC `recalculate_job_abc_costs(job_id)` transacional + `UNIQUE(job_id, activity_id)`. Impacto Alto, esforço Médio.
5. `UNIQUE(shipments.job_id)` após dedup; FKs das tabelas de auditoria para `SET NULL`/`NO ACTION`. Impacto Médio, esforço Baixo.

### 7. Documentação — 6/10
**Evidências**
- Pontos bons:
  - `AGENTS.md` + 7 arquivos em `docs/agentes/` formam um onboarding sólido para agentes;
  - o snapshot `docs/contexto/` é um dicionário de dados gerado a cada 30 min;
  - `docs/operacoes/openapi-edge-functions.yaml` cobre 40 paths; 5 ADRs.
- `README.md` sem setup, envs e deploy; diz "Bun ou Node", contra a regra "npm" (a PR #370 aberta fixa npm).
- `RUNBOOK.md` desatualizado: manda `db push` manual, fala de "34 functions" e cita `docs/operacoes/drills/`, que não existe.
- Divergências:
  - "único check obrigatório" (são 2);
  - contexto "a cada 10 min" (cron `3,33`);
  - CSP liberando `supabase.atomicabr.com.br` (`vercel.json` não libera);
  - PR template com `npx tsc --noEmit` sem `-p`.
- 113 arquivos `.md`, 7 deles históricos na raiz, com conflitos (`PENDENCIAS.md` diz "E2E verde").
- Sem CHANGELOG do produto nem diagrama ER visual.

**Ações:** reescrever o README (setup npm, envs, links); corrigir as 5 divergências; mover os históricos para `docs/historico/`; gerar um ER em mermaid a partir de `relationships.md` no produtor do contexto. Impacto Médio, esforço Baixo.

### 8. Infraestrutura / DevOps — 3/10
**Evidências**
- IaC parcial: `config.toml` (`verify_jwt` por função), `vercel.json` (HSTS preload e CSP), migrations e o baseline de settings do GitHub. Ficam fora do código: env vars da Vercel, Auth/rede do Supabase e crons ajustados pelo `db-admin`.
- Só produção, sem staging. Previews da Vercel apontam para o único banco (NÃO VERIFICADO).
- R1 (sem backup nem DR). Postgres em `0.0.0.0/0` e `::/0`, SSL não obrigatório (padrão do Supabase, médio). A senha do banco não tem rotação registrada desde o post-mortem `migrate-helper` (10/09).
- Sem monitor de uptime externo: se o Supabase cair, `health-monitor` (pg_cron) cai junto.
- `SETTINGS_GUARD_TOKEN` ausente: o settings-guard está cego (issue #176).
- `npm ci` depende de um registry privado da Lovable para 22 pacotes.
- O workflow `contexto.yml` conecta como o usuário dono (`postgres`) a partir dos runners do GitHub, o que depende do `0.0.0.0/0`. A cada 30 min ele publica **neste repo público** o mapa completo da produção: config do Auth com a `uri_allow_list` de R2, policies, grants e corpos de funções. Isso barateia o ataque.
- Secrets que o código lê e que **não existem** em produção: `RESEND_API_KEY`, `SENTRY_DSN`, `BACKUP_API_KEY`, `LOVABLE_API_KEY`, `WEBHOOK_SECRET_*` e `BITRIX24_*` (`edge-functions.md:40-57` lista só 12 nomes).

**Ações**
1. Backup + DR (ver Banco, ação 1).
2. Trocar a senha do Postgres, atualizar `SUPABASE_DB_PASSWORD` e restringir Network Restrictions aos IPs necessários, com SSL obrigatório. É item de segredo e infra, com o dono. Impacto Alto, esforço Baixo.
3. Monitor externo (UptimeRobot/BetterStack, grátis) na home e no `health-check`. Impacto Alto, esforço Baixo.
4. Regenerar o `package-lock.json` contra `registry.npmjs.org`. Impacto Médio, esforço Baixo.
5. Staging: projeto Supabase separado ou branching. Tem custo, decisão do dono.
6. Decidir a visibilidade: tornar o repo privado, ou fazer `contexto.yml` publicar o mapa do banco num repositório privado e conectar com um usuário só de leitura. Decisão do dono. Impacto Alto, esforço Baixo.
7. Mover as credenciais de produção para o environment `production`, com branch policy só para `main`. Impacto Alto, esforço Baixo.

### 9. Logging / Monitoring — 4/10
**Evidências**
- Pontos bons:
  - logger do front com redação de PII (`redactString`/`redactUrl`/`redactDeep`), `debug`/`info` só em dev;
  - logger das edges em JSON com `requestId`.
- Admin cego aos erros: as policies de `error_logs` liberam SELECT só do próprio `user_id`, e o logger não grava `user_id`. As 3,1M linhas não aparecem nos painéis de telemetria.
- O dedup de 60 s funciona na prática em ~2 s: a fila esvazia a cada flush (teste descartável: 12 chamadas viraram 12 linhas).
- `client.ts` grava todo REST não-ok e toda query acima de 1,5 s; `logger.critical` dispara `VITE_ALERT_WEBHOOK_URL` sem rate limit.
- R8 (crons HTTP invisíveis). Sem correlação front→edge (o front não envia `x-request-id`).
- Só 15 de 33 edges usam `createLogger`; há 199 `console.*`; `validate-login-ip` loga IP em claro.
- 3 inserts diretos em `error_logs` contornam a redação (`error-boundary.tsx:62`, `AuthErrorBoundary.tsx:35`).

**Ações**
1. `snapshot_cron_health` passa a contar `net._http_response` com `status_code >= 400` e gera push `cron_http_failure`. Migration, com o dono. Impacto Alto, esforço Baixo.
2. Logger gravar `user_id`, `request_id` e versão; policy de SELECT para staff; dedup real de 60 s. Impacto Alto, esforço Baixo.
3. Rate limit no webhook critical; amostragem do warn de "query lenta". Impacto Médio, esforço Baixo.
4. Uptime externo (ver Infra). Migrar as 18 edges restantes para `createLogger`. Impacto Médio, esforço Médio.

### 10. Observabilidade — 3/10
**Evidências**
- `@sentry/react` inicia só com `VITE_SENTRY_DSN` em PROD (DSN NÃO VERIFICADO). Faltam `browserTracingIntegration` e `replayIntegration`, então `tracesSampleRate` não faz nada. Também faltam `release` e sourcemap (`vite.config.ts:38,55`), e há **zero** `captureException`: erros tratados vão só para `error_logs`.
- Web Vitals viram `captureMessage`, 5 eventos por pageload; `onFID` está obsoleto.
- Não há tracing distribuído, métricas RED/USE nem SLO medido (99,9% só no plano). Alertas sem link de runbook.
- Feature flags existem, mas nenhum componente as lê. O `FeatureFlagsContext` tem defaults fixos `true`: não há kill switch.
- O monitoramento de cron é o maior consumidor de CPU do banco (ver Banco).

**Ações**
1. Decidir a conta Sentry (custo). Se mantida: release = SHA, `browserTracingIntegration`, `logger.error` → `captureException` e sourcemaps hidden. Impacto Alto, esforço Médio.
2. SLOs mínimos com runbook nos alertas (disponibilidade do `health-check` ≥99,5%, cron ≥99%, p95 REST <1,5 s), calculados de `edge_health_history`, `cron_p95_daily` e `query_telemetry`. Impacto Médio, esforço Médio.
3. Ligar as flags de verdade ou remover o contexto morto. Impacto Médio, esforço Baixo.

### 11. Lógica de Negócio — 4/10
**Evidências**
- R6 (urgente por último na promoção). Máquina de estados só no front (ver Integridade).
- Regras rodando no navegador: `useSmartDelayAlerts` está montado 2 vezes (`AppProviders.tsx:125` e `Index.tsx:127`), e `usePriorityEscalation` faz 1 UPDATE por job em cada aba aberta. A regra só roda com alguém logado.
- OEE: período ou filtro sem job finalizado mostra **OEE 100%** (`oeeCalculations.ts:54-56,68`). Há 3 fórmulas diferentes de "qualidade": OEE, ranking e refugo.
- ABC: cálculo em float no JS e `labor_hours = duração × 1.2` mágico (`useABCMutations.ts:65,71`). Mutations com `retry: 1` em escrita não idempotente.
- `AIFinancialAdvisor.tsx:21` mostra "NaN%" hoje (`abc_job_costs` vazia); "3.5%" fixo no texto; `calculate-inventory-intelligence` devolve `accuracy: 98.5 // Simulated`.
- `calculate-rankings` usa dia UTC (21h–24h de Brasília cai no dia seguinte) sem cron, impacto baixo; `erp-api` usa data padrão UTC; `_shared/operationalDay.ts` está quase sem uso. **[avançou]** #373 colocou o horário de Brasília nos e-mails e na OS.
- `jobs.start_time`/`end_time` são `time` com `CHECK end>=start`: horário planejado que passa da meia-noite não cabe (baixo enquanto não houver turno noturno).

**Ações**
1. `auto-promote-jobs/index.ts:153`: ordenar por `CASE`/rank, ou buscar sem `limit` e ordenar em JS pelo mapa urgent→low. Diff de poucas linhas. Impacto Alto, esforço Baixo. Aceite: com 25 OS na fila, a urgente é promovida.
2. Trigger de transição de status (ver Integridade). Impacto Alto, esforço Médio.
3. Atraso e escalonamento via pg_cron/RPC; remover a montagem duplicada em `Index.tsx:127`. Impacto Alto, esforço Médio.
4. OEE: sem dados, mostrar "—" em vez de 100%. O dono decide a fórmula única de qualidade. Impacto Médio, esforço Baixo.
5. Guardas de divisão e remoção dos números fixos e simulados. Impacto Baixo, esforço Baixo.

### 12. Manutenibilidade — 5/10
**Evidências**
- 14 arquivos acima de 500 linhas, por exemplo `bitrix24-sync/index.ts` (1.305), `useOfflineSync.ts` (804) e `JobDetailsModal.tsx` (641); 99 acima de 300.
- Duplicações:
  - dois sistemas de toast (sonner em 146 arquivos, shadcn em 10);
  - 8 tipos `Job`;
  - `PHONE_REGEX` copiado e divergente;
  - 19 downloads próprios via `createObjectURL`;
  - 6 componentes com nome duplicado.
- Chaves de cache: 352 `queryKey` literais contra 41 via `QUERY_KEYS`. Uma colisão viva: `['machines-list']` em `ExecutiveDashboard.tsx:48` e `ShiftHandoverPage.tsx:70`, com consultas diferentes. Impacto baixo.
- `client.ts` diz "gerado, não editar", mas tem ~62 linhas de fetch instrumentado escritas à mão. `CodeQualityDashboard` mostra métricas fixas e falsas (`useCodeQualityMetrics.ts:118-124`).
- Dependências: react 18, tailwind 3, recharts 2, date-fns 3, @sentry 8; 3 lockfiles. **[avançou]** #367 removeu 13 componentes mortos e 6 dependências sem uso; #370 (aberta) remove os `bun.lock*`.

**Ações:** fonte única de `JobStatus` (re-exportar `job.schema.ts`); fábrica de query keys nos domínios jobs e machines; manter só o sonner; quebrar `bitrix24-sync` por action; ligar `CodeQualityDashboard` a dados reais ou tirá-lo da rota; corrigir o cabeçalho de `client.ts`; plano de bump React 19 → Tailwind 4. Impacto Médio, esforço Baixo a Alto conforme o item.

### 13. Operacionalidade — 3/10
**Evidências**
- **Nenhum alerta sai do sistema por e-mail ou Sentry.** Faltam `RESEND_API_KEY` e `SENTRY_DSN` nas Edge Functions: `cron-alert-email` e `new-device-alert` não enviam, e o `health-monitor` só grava no próprio banco. Só o push (VAPID) funciona. Um incidente fica sem detecção externa.
- O rollback do front é manual e documentado (Redeploy na Vercel, ~1 min). Edge function não tem rollback.
- Migrations são forward-only, sem política expand/contract, e o `--include-all` aplica fora de ordem.
- Feature flags e circuit breaker estão no código, mas sem uso (`circuitBreaker.ts:177,185` sem importadores; `bitrix24-sync` só com timeout).
- RUNBOOK com 5 cenários, sem procedimento de incidente (severidade, quem atende). 1 post-mortem, com ações abertas.
- Janela de 7–9 min com front novo sobre backend antigo (R9).

**Ações:** configurar `RESEND_API_KEY` (e o SMTP do Auth) e decidir sobre o Sentry, que tem custo; procedimento de incidente P0–P3 e os cenários "Supabase fora", "deploy quebrou o login" e "migration ruim" no RUNBOOK; política expand/contract em `banco.md`; flags reais nas features de risco; front só depois do backend (`ignoreCommand` ou promoção via `deploy.yml`). Impacto Médio/Alto, esforço Baixo/Médio.

### 14. Performance — 5/10
**Evidências**
- Pontos bons:
  - 56/59 rotas com `lazyWithRetry` e prefetch;
  - `manualChunks` detalhado; budget imposto no CI;
  - QueryClient com `staleTime` 45 s e `refetchOnWindowFocus:false`.
- JS inicial ~735 KB gzip no login (meta do template: <250 KB). `lib-pdf` e `lib-qrcode` são pré-carregados sem necessidade. O budget de "/" é 800 KB (frouxo).
- Banco: RLS por linha (62,9M seq scans em `user_roles`); `snapshot_cron_health`/`get_cron_health` com média de 1,4 s/4,1 s; `error_logs` com SELECT de 2,5 s; 4 triggers AFTER UPDATE em `jobs`.
- 124 `select('*')`. Listas sem paginação ainda dentro do limite (`jobs` com ~646 de 1000). Esse é o risco mais próximo: `jobsService.getAll`.
- N+1 em `auto-promote-jobs`, `calculate-rankings` e `usePriorityEscalation`.
- 14 `<img>`, só 1 lazy. `image-optimizer` devolve `not_implemented`.
- Web Vitals reais NÃO VERIFICADOS (sem acesso ao Sentry nem ao RUM).

**Ações:** tirar `lib-pdf`/`lib-qrcode` do preload da entrada (import dinâmico onde é usado) e baixar o budget de "/" para ≤450 KB; RLS initPlan (Banco, ação 2); `fetchAllRows` em `jobsService.getAll`; `loading="lazy"` nas imagens; consolidar os triggers de auditoria de `jobs`. Impacto Alto/Médio, esforço Baixo/Médio.

### 15. Qualidade de Código — 5,5/10
**Evidências**
- Medido: **ESLint 0/0 e tsc 0**. `no-explicit-any: error`; husky + lint-staged + commitlint; logger e `errorHandling` centrais; só 2 `console.*` em `src`.
- 57 pontos descartam o `{ error }` do supabase-js, inclusive MFA e chat, e há try/catch que nunca dispara, porque o supabase-js não lança exceção.
- `no-unused-vars: off` e `noUnusedLocals: false`: nada detecta código não usado. 82 `eslint-disable` de arquivo inteiro.
- lint-staged roda com `--max-warnings 9999`. `.prettierrc` existe, mas o Prettier não está instalado. PR template com `tsc` sem `-p`.
- 199 `console.*` nas edges.

**Ações:** regra de lint local (ou `@typescript-eslint/no-floating-promises` + um helper `unwrap()`) para o `{ error }` ignorado; `no-unused-vars` como warn com ratchet; trocar os disables de arquivo por `-next-line` com motivo; `--max-warnings 0` no lint-staged; corrigir o PR template. Impacto Médio, esforço Baixo/Médio.

### 16. Segurança — 4,5/10
**Evidências**
- Pontos bons:
  - `npm audit` de produção com 0 vulnerabilidades; nenhum segredo real no histórico (varredura dos 7.173 commits);
  - TruffleHog e push protection;
  - CSP com `frame-ancestors 'none'`, HSTS preload, XFO DENY, nosniff, Referrer e Permissions-Policy;
  - CORS em allowlist; `external-db-bridge` sem SSRF.
- R2 (tomada de conta). RPCs privilegiadas executáveis por anon (ver Autorização).
- Repo **público**, com as ACCESS_KEYs da `migrate-helper` no histórico. O risco está no projeto legado `xxroejpvloldkmqdydar`, se a função estiver implantada lá (NÃO VERIFICADO). A rotação pedida no post-mortem não tem registro.
- CSP com `script-src 'unsafe-eval'` e `connect-src https://*.supabase.co`. Impacto baixo, porque não há `unsafe-inline`.
- Buckets sem `file_size_limit`/MIME (teto global de 50 MB). **PR #345 aberta**; **[avançou]** #374 validou a foto de defeito.
- `get_public_tracking` é anon, sem rate limit, por `order_number` de baixa entropia, e devolve fotos com URL assinada de 30 dias.
- Webhooks: HMAC sem anti-replay; `bitrix24-sync` aceita o segredo por query string comparando com `!==` (inoperante hoje).
- `technical-assistant` aceita `role:system` vindo do cliente (prompt injection; inoperante hoje).
- Dependências npm sem versão nas edges (supply chain). **PR #377 aberta.**
- LGPD: não há exclusão de usuário (`profiles` sem policy DELETE); faltam purgas de `user_devices`, `new_device_alerts` e `password_reset_requests`; IP em log.
- Sem pen test.

**Ações:** excluir a `migrate-helper` do projeto legado (ou pausar o projeto) e trocar a senha do banco, com o dono; fechar R2/R4 (Autenticação); `get_public_tracking` só por UUID ou token; merge das PRs #345 e #377; remover `unsafe-eval` (`vercel.json:48` e `index.html:26`); fluxo LGPD de exclusão e as purgas. Impacto Alto/Médio, esforço Baixo/Médio.

### 17. Testes — 4/10
**Evidências**
- Medido: 115 arquivos e 1.222 testes unit passando (77 s). Os limiares de cobertura (34/27/26/32) estão bem abaixo do medido, e o medido cobre só 247 dos ~913 arquivos: a cobertura real fica em ~13%.
- 19 specs E2E (73 testes), advisory. `jobs.spec.ts:64` faz skip silencioso (verde falso).
- Deno: 10 arquivos, e o CI roda só `_shared`. 31 de 33 edges sem teste.
- Não há pgTAP. RLS: 1 caso negativo.
- 40 arquivos mockam o client, por isso o realtime morto passou nos testes.
- Lógica crítica sem teste: ABC, ranking, atraso/escalonamento e a promoção automática (onde está o bug R6).

**Ações:** `coverage.include: ['src/**']` para medir de verdade, com ratchet; testes para `auto-promote-jobs` (ordem de prioridade), ABC (falha do insert), `useSmartDelayAlerts` e o ranking na fronteira BRT; Deno e `test:scripts` no CI; trocar o skip silencioso por falha; banco efêmero para pgTAP e RLS. Impacto Alto, esforço Médio.

### 18. Tipagem / Type Safety — 6/10
**Evidências**
- Pontos bons:
  - `strict: true`; só 2 `any`; 0 `as any`/`@ts-ignore`;
  - `createClient<Database>` no front; `types.ts` igual ao banco;
  - Zod valida respostas em ~13 hooks.
- 73 `as unknown as` e 82 `data as X` sem validação. Edges sem `Database` tipado (0 de 41 clientes) e com 54 `any`.
- Sem `noUncheckedIndexedAccess`. `realtimeChannel.ts:16-17` aceita tabela e filtro inexistentes (string pura). `scheduling.ts` define `UserRole` sem `admin`.

**Ações:** tipar o realtime com `keyof Database['public']['Tables']`; gerar os types também para as edges; eliminar `as unknown as` em payloads do banco; `noUncheckedIndexedAccess` em ratchet. Impacto Médio, esforço Médio.

### 19. Validação — 3,5/10
**Evidências**
- R5 (quantidade negativa). Política de senha só no front: o servidor aceita 6 caracteres sem complexidade, e `create-operator` copia a regra à mão.
- 8 arquivos com RHF (7 com `zodResolver`). ~39 telas gravam sem schema. `maxLength=` aparece 6 vezes. 0 CHECK de comprimento no banco.
- 13 edges que leem body validam só à mão. O risco é baixo porque todas exigem JWT com papel ou segredo. Há 3 módulos de validação sobrepostos em `_shared`.
- Upload: só 2 inputs com magic bytes (**[avançou]** #374 adicionou a foto de defeito); `packagingService.ts:187` usa `file.name` cru no path.
- O domínio não guarda CPF, CNPJ nem CEP (não se aplica). Telefone com regex duplicado.
- Sanitização adequada: os 2 `dangerouslySetInnerHTML` são justificados; mermaid com `securityLevel: 'strict'`; `escapeHtml`/`csvSafety` testados.
- Transições de status não são impostas no banco.

**Ações:** CHECK `quantity > 0` (Integridade, ação 2); senha forte no Auth (Autenticação, ação 2); Zod com `.max()` nas telas de settings, logistics e inventory; unificar `_shared/validate*`; sanitizar `file.name`. Impacto Alto/Médio, esforço Baixo/Médio.

### 20. Operações (processos do time) — 5/10
**Evidências**
- Pontos bons:
  - fluxo git bem documentado (`AGENTS.md`: branch com carimbo, uma tarefa por PR, item 8);
  - commitlint, husky e PR template;
  - rotinas agendadas: Dependabot, CodeQL, settings-guard, branch-hygiene, inventário, contexto.
- Sem CODEOWNERS e sem review exigido: a revisão é só de bots.
- `enforce_admins:false`, e o token dos agentes tem escopo admin, o que permite passar por cima da proteção.
- 3 métodos de merge permitidos.
- 15 PRs abertas (WIP alto, quase todas de hoje). Backlog em `.md`, não em issues (0 issues fechadas).
- Sem release notes nem caminho de hotfix documentado.
- O ciclo de incidente não fecha: o post-mortem `migrate-helper` (10/09) segue com "ações manuais pendentes" há 79 dias (rotação de credenciais, função no projeto legado).

**Ações:** `enforce_admins:true` e só squash; CODEOWNERS do dono em `supabase/migrations/**`, `.github/**` e `vercel.json`, com 1 review obrigatório nesses caminhos; backlog F-001..F-016 em issues; limite de WIP por agente. Impacto Alto/Médio, esforço Baixo. São mudanças de perímetro: ficam com o dono.

---

## 4. Scorecard consolidado (Fase 2)

```
╔══════════════════════════════════╦═══════╦══════════════════════════════════════════════════╗
║ DIMENSÃO                         ║ NOTA  ║ GAP PRINCIPAL PARA 10/10                         ║
╠══════════════════════════════════╬═══════╬══════════════════════════════════════════════════╣
║ 1.  Arquitetura                  ║ 4,5   ║ UI com SQL direto, ciclos, contrato realtime     ║
║ 2.  Autenticação                 ║ 4,0   ║ Redirect curinga, força bruta só no cliente      ║
║ 3.  Autorização                  ║ 4,0   ║ RPC privilegiada p/ anon, RBAC grosso, escalada  ║
║ 4.  Banco de Dados               ║ 4,0   ║ Sem backup/restore; error_logs 93%; RLS por linha║
║ 5.  CI/CD                        ║ 5,0   ║ DDL sem gate; gate aceita cancelado; build ≠ CI  ║
║ 6.  Data Integrity               ║ 3,5   ║ Estoque negativo, rename quebrado, status só front║
║ 7.  Documentação                 ║ 6,0   ║ README/RUNBOOK desatualizados, docs conflitantes ║
║ 8.  Infraestrutura / DevOps      ║ 3,0   ║ Sem backup/DR/staging; mapa do banco público     ║
║ 9.  Logging / Monitoring         ║ 4,0   ║ Cron HTTP invisível; admin não vê error_logs     ║
║ 10. Observabilidade              ║ 3,0   ║ Sentry sem release/tracing; sem SLO              ║
║ 11. Lógica de Negócio            ║ 4,0   ║ Urgente por último; regras no browser; OEE 100%  ║
║ 12. Manutenibilidade             ║ 5,0   ║ Arquivos grandes, duplicação, client.ts "gerado" ║
║ 13. Operacionalidade             ║ 3,0   ║ Nenhum alerta externo sai; sem flags/incidente   ║
║ 14. Performance                  ║ 5,0   ║ JS inicial 735KB gzip; RLS 62,9M seq scans       ║
║ 15. Qualidade de Código          ║ 5,5   ║ 57 {error} ignorados; unused-vars desligado      ║
║ 16. Segurança                    ║ 4,5   ║ Tomada de conta; repo público + chave legada     ║
║ 17. Testes                       ║ 4,0   ║ Cobertura real ~13%; sem teste de banco/edges    ║
║ 18. Tipagem / Type Safety        ║ 6,0   ║ 73 'as unknown as'; edges sem Database tipado    ║
║ 19. Validação                    ║ 3,5   ║ Quantidade negativa; senha fraca no servidor     ║
║ 20. Operações (Processos)        ║ 5,0   ║ Sem review; incidente P0 aberto há 79 dias       ║
╠══════════════════════════════════╬═══════╬══════════════════════════════════════════════════╣
║ NOTA GERAL PONDERADA             ║ 4,3   ║ Backup, Auth e integridade puxam a nota para baixo║
╚══════════════════════════════════╩═══════╩══════════════════════════════════════════════════╝
```

**Cálculo da ponderada:**
- ×3: Segurança 4,5 + Autenticação 4 + Autorização 4 + Integridade 3,5 = 16 → 48.
- ×2: Banco 4 + Tipagem 6 + Validação 3,5 + Testes 4 + Arquitetura 4,5 = 22 → 44.
- ×1: as outras 11 somam 48,5.
- Total: (48 + 44 + 48,5) / 33 = **4,26**.

---

## 5. Top 10 ações por ROI (impacto ÷ esforço)

| # | Ação | Dimensões | Impacto | Esforço | Quem aprova |
|---|---|---|---|---|---|
| 1 | Fechar o cadastro público e remover os 4 curingas da `uri_allow_list` (config do Auth, 0 linhas de código) | Auth, Segurança | Alto | Baixo | Dono (config de produção) |
| 2 | Backup diário fora do Supabase (`db-backup.yml` com `supabase db dump`) + 1º drill de restore | Banco, Infra, DR | Alto | Médio | Dono (workflow/segredo) |
| 3 | Migration: derrubar ou consertar `tr_audit_profile_change` (destrava o rename de operador) | Integridade | Alto | Baixo | Dono (DDL) |
| 4 | Ordem de prioridade correta no `auto-promote-jobs` (urgente primeiro) + teste | Lógica, Testes | Alto | Baixo | Merge comum |
| 5 | Estoque: input `min` + validação no handler + `CHECK (quantity > 0)` | Integridade, Validação | Alto | Baixo | Front comum; CHECK com o dono |
| 6 | Senha ≥8 com HIBP + captcha + lockout no servidor (hook) | Auth | Alto | Baixo/Médio | Dono (config) |
| 7 | Revogar EXECUTE de anon nas RPCs SECURITY DEFINER (+ default privileges) e dropar a policy de escalada de coordinator | Autorização | Alto | Baixo | Dono (DDL) |
| 8 | RLS initPlan `(SELECT has_any_active_role())` nas 113 policies | Performance, Banco | Alto | Baixo | Dono (DDL) |
| 9 | `RESEND_API_KEY` nas Edge Functions + `snapshot_cron_health` checar `net._http_response` + monitor de uptime externo | Logging, Operacionalidade, Infra | Alto | Baixo | Dono (segredo/DDL) |
| 10 | Gate de aprovação para migrations no `deploy.yml` + smoke pós-deploy | CI/CD, Operacionalidade | Alto | Baixo | Dono (workflow) |

Já em andamento, **para o dono revisar e mergear**: #347 (realtime), #345 (limites dos baldes), #348 (transição de status no front), #377 (versões fixas nas edges), #370 (npm único), #344 (evidência guarda o caminho do arquivo).

---

## 6. Roadmap em 3 ondas

**🔴 Quick wins (1–3 dias): de 4,3 para ~5,8**
- Top 10 itens 1, 3, 4, 5, 7 e 9.
- Merge das PRs #347, #345, #377 e #370.
- Remover `lib-pdf`/`lib-qrcode` do preload.
- `fetchAllRows` em `jobsService.getAll`.
- `coverage.include` para medir de verdade.
- Corrigir as 5 divergências de doc.
- Trocar a senha do banco e excluir a `migrate-helper` legada.
- Decidir a visibilidade do repo ou do mapa do banco (R12); mover as credenciais de produção para o environment protegido.

**🟠 Sprint 1 (1–2 semanas): ~5,8 para ~7**
- Backup diário + drill (item 2).
- Senha, captcha e lockout no servidor (item 6).
- RLS initPlan (item 8); gate de deploy + smoke (item 10).
- Trigger de transição de status de `jobs`.
- RPC transacional do ABC + UNIQUEs (`abc_job_costs`, `shipments.job_id`).
- `error_logs`: `user_id`, policy de staff, dedup real, retenção de 7–14 dias e `pg_repack`.
- Quality Gate só com `success`; Deno e `test:scripts` no CI.
- Testes de promoção, ABC, atraso e ranking.
- `requireRole` nas edges abertas; assinatura eletrônica no servidor.

**🟡 Sprint 2 (2–4 semanas): ~7 para ~8,5**
- Banco efêmero no CI (pgTAP, RLS matriz papel × tabela, E2E bloqueante) e staging se o dono aprovar o custo.
- Atraso e escalonamento via pg_cron.
- Lint de camadas (`no-restricted-imports`) e quebra dos ciclos.
- Sentry com release, tracing e `captureException`; SLOs com runbooks.
- Feature flags reais; procedimento de incidente.
- CODEOWNERS + `enforce_admins`; Zod com `.max()` nas telas de escrita.
- Fluxo LGPD de exclusão.

**🟢 Backlog (8,5 para 10)**
- React 19 / Tailwind 4.
- `noUncheckedIndexedAccess`; types nas edges.
- Consolidar as trilhas de auditoria do banco; COMMENT no domínio.
- ER visual; releases semânticos; pen test externo.

---

## 7. Nota final — 4,3/10

O sistema tem uma base de engenharia acima da média para o porte:
- typecheck e lint zerados;
- 1.222 testes unitários verdes;
- RLS em todas as tabelas expostas;
- CI com várias camadas de segurança;
- 0 vulnerabilidades em dependências;
- banco, repo e types sincronizados;
- documentação para agentes rara de ver.

A nota cai por quatro motivos estruturais:
- **não existe backup restaurável comprovado**;
- **nenhum alerta chega a alguém fora do app**: e-mail e Sentry estão sem chave;
- a **autenticação depende do navegador**: cadastro aberto, força bruta e redirect com curinga, que permite tomar conta;
- as **regras de integridade vivem no front**: transição de status, estoque e custos.

Isso abre caminho para dado errado em produção, como estoque inflado por quantidade negativa, OS urgente que nunca sobe e operador que não pode ser renomeado.

Quase todas as correções de maior impacto são de configuração ou de diff pequeno, e muitas são DDL que dependem só da aprovação do dono. A onda de quick wins leva o sistema a ~6 em poucos dias, sem reescrita.
