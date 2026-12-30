# Bloqueio do banco de producao - uoujzvpecohinketylud (desde 05/12/2026)

**Status:** ABERTO - nao ha acao possivel do lado do repositorio.
**Impacto:** a PR #500 nao pode subir as 360 migrations (`supabase db push`) nem
fechar os checks `RLS Regression` e `E2E Tests (Playwright)`.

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
