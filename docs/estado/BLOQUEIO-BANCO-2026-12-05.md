# Bloqueio do banco de producao - uoujzvpecohinketylud (desde 05/12/2026)

**Status:** ABERTO - nao ha acao possivel do lado do repositorio.
**Impacto:** a PR #500 nao pode subir as 360 migrations (`supabase db push`) nem
fechar os checks `RLS Regression` e `E2E Tests (Playwright)`. Em 11/12/2026 o
bloqueio derrubou tambem o deploy da `main` (43 runs vermelhos e 14 cancelados
desde o ultimo verde) e o login em producao (`/auth/v1/health` = 401). Ver
"Medicoes de 11/12/2026".

## Sintomas medidos

| Camada | Endpoint | Resposta |
|---|---|---|
| Postgres direto | `POST /v1/projects/uoujzvpecohinketylud/database/query` `{"query":"select 1"}` | `HTTP 400 FATAL: 57P03: the database system is not accepting connections - DETAIL: Hot standby mode is disabled.` |
| Saude | `GET /v1/projects/<ref>/health?services=db` | `{"name":"db","healthy":false,"status":"UNHEALTHY","error":"Service health check failed"}` |
| Auth | `GET https://<ref>.supabase.co/auth/v1/settings` | `HTTP 503` |
| Auth (login) | `POST /auth/v1/token?grant_type=password` | `HTTP 503` |
| Pooler (IPv4) | `aws-0-ca-central-1.pooler.supabase.com:5432` | TCP **abre** (`15.156.114.158`), mas o login devolve `FATAL: (EAUTHQUERY) authentication query failed: connection to database not available` |
| Host direto (DNS) | `getent ahostsv4 db.<ref>.supabase.co` | **vazio** - so existe AAAA (`2600:1f11:a1d:9201:f3c0:11c6:944d:3af1`); a rede de trabalho nao tem rota IPv6 (`Network is unreachable` em `2606:4700:4700::1111`) |
| Projeto | `GET /v1/projects/<ref>` | `status=ACTIVE_HEALTHY`, `region=ca-central-1` |

Ou seja: o painel diz que o projeto esta saudavel, mas **nenhuma** camada que
depende do Postgres responde - nem o pooler consegue abrir banco de dados. O
"Hot standby mode is disabled" + 503 do Auth sao a mesma causa: a instancia
principal esta parada e nao ha standby assumindo.

## O que ja foi tentado

1. `POST /v1/projects/<ref>/restart` - HTTP 200, seguido de 240 s de espera: mesma falha.
2. Segunda rodada de restart + espera acumulada de mais de 25 minutos: mesma falha.
3. Reconexao via pooler (IPv4, contorna a ausencia de rota IPv6): TCP abre, login recusa com `connection to database not available`.

## O que NAO e

- Nao e IPv6 apenas: o pooler e IPv4 e tambem nao consegue servico.
- Nao e `read_only` ligado: a Management API recusa a consulta antes de executar.
- Nao e o repositorio: `npx tsc --noEmit -p tsconfig.app.json`, `npx eslint . --max-warnings 0` e `npx vitest run` (227 arquivos, 1914 testes) estao verdes na branch da #500.

## Como destravar

1. Abrir o projeto no painel do Supabase e usar **Restart project**; se o botao
   nao resolver, abrir chamado no suporte do Supabase citando o horario do
   primeiro `57P03` (05/12/2026) e o fato de o pooler devolver
   `connection to database not available`.
2. Depois que `GET /health?services=db` voltar `healthy: true`, rodar
   `gh run rerun <run> --failed` nos jobs `RLS Regression` e `E2E Tests (Playwright)`.
3. So entao mergear a #500 (o merge dispara `supabase db push` no deploy).

## Proximo passo automatico

Verificar a saude a cada rodada; assim que voltar, reexecutar os dois checks
vermelhos e mergear a #500 (ja aprovada pelo dono).


---

## Absorcao das PRs abertas (06/12/2026)

Enquanto o banco estava fora, as 7 PRs que continuavam abertas foram auditadas
commit a commit com `git cherry`. Todas tinham trabalho **nao mergeado**; nenhuma
foi fechada por suposicao:

| PR | Conteudo recuperado | Commit do merge na #500 |
|---|---|---|
| #510 | G11, G13, G18, G19, G22, G24, N37, N57 e R2.x (14 commits, 3 migrations) | `52deee572` |
| #509 | R2.2/R2.4/R5.1/R5.2 (quiosque de embalagem) | incluida em `52deee572` |
| #508 | N19 e N31 (retomada e historico de estoque) | incluida em `52deee572` |
| #507 | N63/N60 (paleta de comandos sem acao morta) | incluida em `52deee572` |
| #506 | N22 (SLA de embalagem com uma unica regra) | incluida em `52deee572` |
| #505 | G12 (publicar template de manutencao) | incluida em `52deee572` |
| #511 | N36 (ranking do operador calculado todo dia, migration `20261206180000`) | `c9d6ebac6` |

As 505-509 eram empilhadas: a base de cada uma estava na anterior, entao o merge
da #510 trouxe todas. Unico conflito: `docs/prod-readiness.md` (contagem de
migrations). Resolvido pelo numero real de arquivos, nao por escolha de lado.

`supabase/migrations/` depois disso: **364 arquivos**, zero timestamp duplicado,
zero sha256 repetido.

Gates na branch da #500 depois de tudo: `tsc -p tsconfig.app.json` exit 0,
`eslint . --max-warnings 0` exit 0, `vitest run` 228 arquivos / 1926 testes verdes.


---

## Auditoria das branches antigas de 01-03/12/2026 (06/12/2026)

Depois de absorver as 7 PRs abertas, `git cherry` ainda apontava patches nao
aplicados em ~30 branches. Cada uma foi lida commit a commit. Resultado:

### `copilot/fix-recupera-22-branches-261204-2120` (a "#498") - 100% absorvida

- `git rev-list --count HEAD..branch` = **0**
- `git cherry HEAD branch` = **0** linhas
- migrations que existem so na branch: **nenhuma**; existem 26 novas so deste lado.

### `copilot/fix-recupera-branches-261203-1300` - superada, commit a commit

29 commits aparecem como `+` no `git cherry`. Cada um foi procurado no historico da
#500 pelo assunto, e **todos** tem equivalente ja aplicado (versao posterior):

| Assunto na branch | Equivalente na #500 |
|---|---|
| 9 funcoes da etapa 084 (voz, PDF tecnico, JSON, parametros, compartilhar, historico, otimizar, modo kiosk) | reimplementado e coberto por `src/test/botoesSemAcao.test.ts` (etapa 303) |
| importar todas as paginas do CRM (124/126) | `379bd0667` |
| teto de volume do sync (064/125) | `47adf93ca` |
| menu para logistica/status/simulador | `238cc991e` |
| anunciar a troca de tela (a11y) | `8002e1f03` |
| preferencia de notificacao por categoria (198) | `7fc412c2e` |
| fila de avisos de manutencao | `096f4b3c6` |
| sonda de auditoria no RLS | `b7ba29d31` |
| portao de qualidade aprova job que nao rodou | `1e1b50546` |
| testes das funcoes de servidor (208) | `39ac3d0e7` |
| telas de indicador mostram falha, nao zero | `8c2b642a5` |
| erros da aplicacao no monitoramento (210) | `8091cd85d` |
| etapa 209 no bridge | `7ce1ceaa1` |
| numeros inventados em 3 telas | `24ad195b6` |
| botoes habilitados sem acao | `f4c8cae8a` |
| Gemeo Digital (171) e botoes orfaos | `200c67e69` |
| gatilhos de auditoria de OS, sem depender da ordem | `b93efb6a2` |
| e2e sem tolerar "acesso negado" (211) | `a9594c308` + a versao da #500 e mais estrita |
| remover 19 itens sem consumidor | `a9594c308` |

Um merge direto dessa branch na #500 daria **45 conflitos** (arquivos que
evoluÃ­ram em paralelo) e regrediria arquivos para versoes antigas - por isso
nao foi mergeada. O trabalho dela esta preservado no remoto e o conteudo ja
esta no sistema por outra via.

---

## Varredura final das branches restantes (2026-12-06)

Ultima passada com `git cherry HEAD origin/<branch>` sobre as 15 branches que
ainda acusavam `+`. Para cada uma o commit pendente foi procurado no historico
da #500 pelo assunto e o arquivo conferido na arvore. Resultado: **14 eram
falso positivo do `git cherry`** (o patch mudou de forma ao longo da historia,
mas o conteudo esta aplicado) e **1 furo real foi corrigido**.

### Furo real corrigido â€” `eaff87c27`

`tests/e2e/simulation.spec.ts` ainda usava `getByText('Simulador de Stress e Webhooks')`
solto. O titulo aparece na sidebar, no breadcrumb, no `h1` e no titulo da aba,
entao o locator resolve para 2+ elementos e quebra por strict mode do Playwright.
Passou a `getByRole('heading', { name: ... })`. Recuperado de
`copilot/e2e-titulo-unico-261204` (`674f4be7e`).

### Falso positivo confirmado, arquivo por arquivo

| branch | commit | prova de que ja esta aplicado |
| --- | --- | --- |
| `chore-bumps-minor-261205-0100` | `367116e6c` | scanner de `src/test/botoesSemAcao.test.ts` ja enxerga `<button>` nativo e ignora comentarios (linha 52, 68); `TechnicalArtifacts.tsx:137` copia a linha; `HyperInsights.tsx:87` virou "AÃ§Ã£o sugerida" em `<span>` |
| idem | bumps de dependencia | #500 esta **a frente**: `@hookform/resolvers ^7.0.10` (branch tem `^7.0.9`), `@tanstack/react-virtual ^3.14.31` (branch tem `^3.14.29`) |
| `chore-minorpatch-261204-1500` | `cross-spawn` pinado | `package.json:201` tem `"cross-spawn": "^7.1.2"` no `overrides`; `deno.lock:3423` resolve `cross-spawn@7.1.2` |
| `fix-489-bundle-261205` | `3cf747a05` fixture do CLI | `scripts/bundle.test.mjs:304-306` cria `dist/.vite/manifest.json` |
| idem | `95601f96b` mermaid fora do manualChunks | `vite.config.ts:115-117` documenta e `:160` exclui `mermaid` |
| `resolve-apoio` / `recupera-apoio` / `feat-busca-global` / `feat-apoio-busca-e-acoes` | etapa 217 e 217b | `19a3fdc00` + `3333b197f` + `1775067d8` na #500; `GlobalSearchBar.tsx`, `use-pull-to-refresh.tsx` e `Index.quickActions.test.tsx` presentes |
| idem | `b38f11211` `onShowDetails` | `src/hooks/use-deeplink-focus.destinos.test.tsx:148` ja tem a prop |
| `fix-restaura-main-regredida-261205-2200` | `21d2411b5` / `652f5e650` | recuperados em `14ea75eb9`; `deno.lock` na HEAD e mais novo que o da branch |
| idem | `fad0ac910` / `31f31b209` | #492 e #494 ja `MERGED` |
| `e2e-titulo-unico-261204` | `1edc0a89c` | `a9594c308` ja torna o e2e estrito (`e2eSemTolerancia.test.ts` 5/5) |
| idem | `be72b317d` carregando x vazio | `e7b800606` + `calendarioCarregando.test.tsx` |
| idem | `00fae2023` logica real do tunel | `external-db-bridge/telemetry.ts` existe, `index.ts:13` importa dela, `index.test.ts` importa `./index.ts` e `policy.ts` (suite em `Deno.test`, nao em `it`) |
| `test-teste-gatilho-auditoria-os` | `b93efb6a2` | mesma correcao, commit diferente |
| `fix-paginacao-cron-e-export-kpi` | `66fb3a6ac` etapas 179/193 | `useCronHealthHistory.ts:74` pagina por cursor; `useKPIs.ts:166` expoe `periodJobs`; `KPIDashboard.tsx:59` repassa para `useBIExport` |
| `feat-hooks-orfaos-admin-e-spc` | `AuditDataImportTab` / `useSPCCapability` | `AuditDataImportTab.tsx` usa `useDataImport`; `SPCDashboard.tsx` usa `useSPCCapability`; `useDataImport.test.ts` existe |
| `fix-botoes-com-acao-261204-2140` | `5ff098a61` etapa 195 | `TraceabilityPage.tsx:41,78,453` â€” `LotLabelPrint` montado, `labelLots` com estado real |
| `fix-anuncio-leitor-de-tela-261202-1925` | `92e40e7ed` etapas 077/279 | `queryConfig.ts:235,249` `QueryCache` global com `reportQueryError`; `usePackagingSlaHeatmap.ts:36,46,76` recebe `overrides` e seleciona `jobs(technique_id,client)` |
| `fix-remover-painel-ia-inventado-261201-0900` | `AIWorkforceAdvisor` | `src/components/operators/AIWorkforceAdvisor.tsx` sem `Math.random`, sem `inventado`, sem `TODO` |

### Gates depois de `eaff87c27`

- `npx tsc --noEmit -p tsconfig.app.json` -> **0**
- `npx eslint . --max-warnings 0` -> **0**
- `npx vitest run` -> **228 arquivos / 1926 passed / 2 skipped** (36,64 s)

### Banco (reconferido)

`GET /v1/projects/uoujzvpecohinketylud/health?services=db,auth,rest` continua
devolvendo `UNHEALTHY` nos tres servicos. Nada mudou desde o diagnostico
original deste documento.

---

## Medicoes de 11/12/2026 (segunda sessao)

O bloqueio nao foi resolvido e se agravou: agora o **deploy da `main` tambem esta
parado** e o banco cresceu alem do limite do plano.

| Evidencia | Resultado medido |
|---|---|
| `GET /v1/projects/<ref>/health?services=db,rest,auth,storage,realtime,pooler` | `db`, `rest`, `auth`, `storage` = `UNHEALTHY`; `realtime` e `pooler` = `ACTIVE_HEALTHY` |
| `POST /v1/projects/<ref>/restart` + 12 polls de 30 s (6 min) | HTTP 200, saude **nao** recuperou |
| TCP `aws-0-ca-central-1.pooler.supabase.com:5432` e `:6543` | conexao **abre** |
| TCP `db.<ref>.supabase.co:5432` | falha |
| `supabase db push --dry-run --include-all --project-ref <ref>` | `failed to connect to postgres: Connection timed out` |
| `GET /rest/v1/` com `anon` e com `sb_secret_` | `401` |
| `GET /auth/v1/health` | `401` (deveria ser 200 com versao) |
| UI em producao `https://fast-gravacoes-v2.vercel.app` | `200` (shell carrega, login nao funciona) |
| `status.supabase.com` incidentes / componente `ca-central-1` | nenhum incidente aberto; componente `operational` |
| `GET /v1/projects/<ref>` | `status=ACTIVE_HEALTHY`, `plan=free`, org `Promo | Aquarella` |
| Backups | `backups: []`, `pitr_enabled=false` |
| Tamanho do banco (auditoria 28/11) | 1,50 GB, dos quais `error_logs` = 1,41 GB (93,5%) |

### Hipotese causal (a mais coerente com as evidencias)

O Postgres nao sobe porque o **volume esta saturado**: o plano Free tem 500 MB de
banco e o projeto esta em 1,5 GB, quase tudo em `public.error_logs`. A retencao
que resolveria isso (`f029`, `f088`, `a477`) esta escrita em
`supabase/migrations/` mas **nunca foi aplicada**, porque o deploy falha antes de
aplicar qualquer migration.

Prova de que o deploy esta parado ha dias:

- ultimo `Deploy` verde na `main`: `2026-12-08T16:06Z`;
- desde entao, 43 runs de `deploy.yml` com `failure` (e 14 cancelados), todas
  travadas no job `Validate Supabase Target (dry-run)`; `Apply DB Migrations` e
  `Deploy Edge Functions` aparecem como `skipped`.

### O que o repositorio nao consegue fazer sozinho

Nenhuma chamada de API reativa a instancia: `restart` retorna 200 e nao muda o
estado, e a criacao de chamado no suporte exige sessao do painel (a Management
API responde `401` com o PAT). Sao duas saidas, ambas do dono:

1. **Upgrade para plano pago** (Pro) - da disco e backup; e o caminho mais rapido.
2. **Chamado no suporte** pedindo restart com liberacao de espaco / purge de
   `public.error_logs`.

Link do projeto: `https://supabase.com/dashboard/project/uoujzvpecohinketylud`
Link do suporte: `https://supabase.com/dashboard/support/new`

### Ordem de recuperacao (depois que `db` voltar `healthy: true`)

1. `gh run rerun <run-do-deploy> --failed` na `main` - aplica as migrations
   pendentes e publica as edge functions.
2. Conferir que a retencao de `error_logs` entrou em vigor
   (`select count(*) from public.error_logs where created_at < now() - interval '14 days'`
   deve cair para 0 apos a primeira execucao do cron).
3. Rodar `VACUUM FULL public.error_logs` (janela de manutencao) para devolver o
   espaco ao disco - sem isso o tamanho so cai com `pg_repack`.

## Anexo: a cadeia de migrations nao reconstroi o schema do zero

Descoberto em 11/12/2026 ao rodar as 433 migrations contra um Postgres
descartavel (`supabase/postgres:17.11.0.018`, stack local isolada). O schema de
producao tem objetos que **nao existem em nenhuma migration**, entao um
`supabase db reset` / restore limpo quebra. Inventario (arquivo:linha do erro):

| Objeto ausente na cadeia | Referenciado em |
|---|---|
| funcao `public.log_role_changes()` | `20260514211713_...:15,32`, `20260522195522_...:31` |
| trigger `tr_audit_role_changes` em `user_roles` | `20260522141232_...:2,20` |
| coluna `production_losses.machine_id` | `20260520000001_security_rls_indexes_fixes.sql:136,146`, `20260521000001_fix_security_remediation.sql:92,101` |
| coluna `production_losses.recorded_at` | `20260520000001_...:142`, `20260521000001_...:98` |
| coluna `user_roles.role` | `20260520000001_...:233` |
| coluna `profiles.product_category_id` | `20260619153319_...:28` |
| coluna `jobs.delay_reason` | `20261204060100_f034_jobs_update_por_coluna.sql:63` |
| tabela `public.notification_subscriptions` | `20260620000001_optimize_rls_select_auth_uid.sql:639` |
| tabela `public.documents` | `20260620000001_...:869` |
| tabela `public.ai_conversations` | `20260620000001_...:887` |
| tabela `public.qr_code_scans` | `20260620000001_...:896` |
| policy `Authenticated users can manage SPC alerts` em `spc_alerts` | `20260620000001_...:69` |

Isso **nao bloqueia** o deploy em producao (essas migrations ja constam no
historico de producao e nao voltam a rodar), mas bloqueia qualquer ambiente novo
e qualquer restore. O conserto definitivo e gerar um dump de referencia de
producao (`supabase db dump --schema public`) e commitar como baseline assim que
o banco voltar.