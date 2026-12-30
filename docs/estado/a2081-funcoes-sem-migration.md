# A.20.81 — Funções de produção sem `CREATE FUNCTION` em migrations

**Medido em produção (`uoujzvpecohinketylud`) em 21/12/2026** por leitura
(`pg_proc`, `pg_get_functiondef`, `pg_trigger`, `has_function_privilege` via RPC `exec_sql` do gateway).

A auditoria de 14/12 (A.20.81 / A1338) acusava quatro funções usadas pelo sistema sem definição
versionada: `is_staff`, `log_role_changes`, `create_operator` e `exec_sql`. Situação de cada uma:

| Função | Situação no repositório | Ação |
|---|---|---|
| `is_staff()` | Versionada em `20261203220000_f086_is_staff_respeita_inativo.sql`; corpo em produção idêntico ao da migration (`is_active = true`) | Nada a fazer — item já resolvido |
| `log_role_changes()` + `tr_audit_role_changes` | **Só em produção**; nenhum `CREATE FUNCTION`/`CREATE TRIGGER` em migrations | Versionados em `20261221100000_a2081_log_role_changes_versionada.sql` |
| `exec_sql(text)` | **Só em produção**; é infraestrutura do gateway MCP | **Não versionar** (ver abaixo) |
| `create_operator(text,text,text,text,text)` | **Só em produção**; nenhum caminho do app a chama | **Não versionar** (ver abaixo) |

## `log_role_changes()` e `tr_audit_role_changes` — versionados

- Em produção: `SECURITY DEFINER`, `search_path=public`, ACL
  `{postgres=X, authenticated=X, service_role=X}`; o gatilho
  `tr_audit_role_changes` é `AFTER INSERT OR UPDATE ON public.user_roles FOR EACH ROW`, habilitado.
- Em banco recriado do zero o gatilho não existia: mudança de papel não gerava auditoria em
  `audit_log` (nada falhava, a trilha simplesmente sumia). O `ALTER TABLE ... DISABLE/ENABLE
  TRIGGER` de `20260522141232` só protegia o banco legado.
- A migration copia o corpo literal de produção, reaplica o mesmo ACL (anon/PUBLIC fora) e cria o
  gatilho somente se ausente. A constraint `audit_log_action_check` já aceita `'CREATE'` desde
  `20260513122414:6-7`, e `tr_audit_log_hashing` (BEFORE INSERT) preenche `hash`/`previous_hash`.

## `exec_sql(text)` — deliberadamente não versionada

- É infraestrutura do gateway MCP (regra em `docs/agentes/banco.md:69-70`): o próprio gateway faz
  bootstrap da função. Não é usada em nenhum ponto do app (`grep` em `src/` e `supabase/functions/`
  só encontra documentação).
- Versionar o `CREATE` significaria dar `EXECUTE` de SQL arbitrário num banco criado do zero, sem
  necessidade do app — o oposto do objetivo do rebuild limpo.
- O que **foi** corrigido é a regressão de ACL: em produção a função tinha
  `authenticated=X` (reaberto pela `f236`, `20261203170000:33-40`), ou seja, qualquer usuário logado
  podia chamar `rpc('exec_sql')`. Ver `docs/estado/exec-sql-acl.md` e a migration
  `20261221090000_a2097_exec_sql_sem_usuario_logado.sql` (PR #1007), com gate de regressão em
  `scripts/rls-regression.mjs`.

## `create_operator(...)` — deliberadamente não versionada

- Função órfã: insere direto em `auth.users` com senha bcrypt e papel arbitrário; a criação de
  operador passa pela edge function `create-operator` (service_role + checagem de coordinator/admin).
- Em produção o ACL é `{postgres=X, service_role=X}`: `authenticated` e `anon` já não executam
  (revogações de `20261204040200`, `20261206110200` e `20261209040000`). As migrations seguem
  garantindo a revogação mesmo onde a função exista.
- Recriar a definição num banco novo adicionaria uma superfície que nenhum caminho do sistema usa.
