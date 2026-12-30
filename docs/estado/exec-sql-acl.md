# Auditoria de ACL — `public.exec_sql(text)`

**Data da consulta:** 2026-09-24 · **Banco:** `uoujzvpecohinketylud` (produção canônica)

## Achado

`docs/plano-50-etapas-consolidacao.md` (Bloco A) alegava que `exec_sql` havia sido revogada. A auditoria de
2026-09-24 (`docs/plano-50-etapas-260924.md`, Etapa 1) encontrou a função **ainda presente** no banco canônico
e classificou isso inicialmente como crítico. Uma segunda verificação, feita antes de qualquer ação destrutiva,
mostrou que a alegação original também não procedia integralmente — a função nunca teve grant público.

## Evidência

```sql
SELECT p.proacl::text FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public' AND p.proname = 'exec_sql';
-- {postgres=X/postgres,service_role=X/postgres}

SELECT has_function_privilege('anon', 'public.exec_sql(text)', 'EXECUTE');         -- false
SELECT has_function_privilege('authenticated', 'public.exec_sql(text)', 'EXECUTE'); -- false
```

`exec_sql(text)` é `SECURITY DEFINER`, mas o `EXECUTE` está restrito a `postgres` (owner) e `service_role`.
**Não é alcançável via PostgREST/RPC por nenhum cliente autenticado com chave `anon` ou `authenticated`.**

## Interpretação

A função muito provavelmente é infraestrutura intencional consumida pelo próprio gateway MCP do Supabase
usado nesta organização (`SUPABASE - FAST GRAVAÇÕES - MCP`), cuja própria descrição instrui fazer bootstrap
de `exec_sql` "se ainda não existir" para viabilizar SQL arbitrário via `service_role` — não um artefato
esquecido do incidente `migrate-helper`. `service_role` tem privilégio elevado por desenho no Supabase; não é
uma superfície de exposição pública.

## Risco residual e ação

Não é uma vulnerabilidade ativa hoje (🟢, não mais 🔴). Risco residual real: se a `service_role key` vazar (o
próprio cenário do incidente `migrate-helper` — ver Etapa 2/3 do plano de 24/09) ou se um `GRANT EXECUTE ON
exec_sql TO authenticated` for aplicado por engano no futuro, a superfície volta a ser crítica. Recomendação:
manter a função (é infraestrutura em uso), mas travar contra regressão do grant — ver Etapa 1 revisada.

## Regressão de 03/12/2026 (A.20.97) — o risco residual aconteceu

A migration `20261203170000_f236_revogar_anon_funcoes_privilegiadas.sql` devolveu `EXECUTE` a
`authenticated` em **todas** as funções de `public` (a intenção era fechar só o `anon`), e o snapshot de
produção (`docs/contexto/supabase/functions.md:69`) passou a mostrar
`public.exec_sql(text)` executável por `authenticated, service_role`. Como o corpo é `SECURITY DEFINER` e não
confere papel, qualquer usuário logado conseguia rodar SQL arbitrário como dono do banco via
`/rest/v1/rpc/exec_sql`. Nenhum teste percebeu — exatamente a lacuna apontada acima.

Correção: `supabase/migrations/20261221090000_a2097_exec_sql_sem_usuario_logado.sql` revoga `EXECUTE` de
`PUBLIC`, `anon` e `authenticated` em toda sobrecarga de `exec_sql` e reafirma `service_role`. Provado em
Postgres 16 descartável, com a ACL no estado da f236: `has_function_privilege('authenticated', …)` passa de
`true` para `false`, `service_role` continua `true` e a segunda execução da migration não altera nada.

Regressão em CI (A.20.98 / A.22b.42): `scripts/rls-regression.mjs` agora sonda `rpc('exec_sql')` **com a
sessão do operador E2E** antes da prova de RLS. Se a RPC executar (200), o gate reprova; se o PostgREST
barrar (`42501` ou `PGRST202`), passa; qualquer outro erro é inconclusivo e também reprova. Não requer
credencial de conexão direta ao Postgres: o próprio token da sessão é a prova.
