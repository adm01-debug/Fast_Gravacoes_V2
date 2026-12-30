# Cobertura de RLS medida em banco limpo — 2026-12-12

Complemento de `VALIDACAO-MIGRATIONS-BANCO-LIMPO-2026-12-12.md`. Ali se provou que a
cadeia de migrations aplica; aqui se mede o que ela **produz de RLS** e se as policies
realmente filtram, simulando os papéis do Supabase (`anon`, `authenticated`) no
Postgres descartável.

## Método

- Container `public.ecr.aws/supabase/postgres:17.11.0.018`, schema `auth` mínimo
  (`auth.uid/role/email/jwt`) e `storage` mínimo, 434 migrations de `origin/main`.
- Papel simulado com `set session role authenticated|anon` + `set request.jwt.claims =
  '{"sub":"<uuid>","role":"authenticated"}'`, que é o que `auth.uid()` lê.
- Armadilha registrada: `reset role` **não** limpa `request.jwt.claims`. Sem zerar o
  GUC (`set request.jwt.claims = '{}'`) o teste de `anon` herda o `sub` do bloco
  anterior e mostra linha que o `anon` não veria.

## Cobertura estática

| Métrica | Valor |
| --- | --- |
| Tabelas em `public` | 141 |
| Tabelas com RLS habilitada | 141 (100%) |
| Policies de `SELECT` | 249 |
| Policies de `INSERT` | 147 |
| Policies de `UPDATE` | 137 |
| Policies de `DELETE` | 114 |
| Índices | 446 |
| Funções em `public` | 125 |
| Funções `SECURITY DEFINER` | 46 |
| `SECURITY DEFINER` sem `search_path` fixo | 0 |
| Tabelas com RLS e sem nenhuma policy | 1 (`cadastros_espelho_fontes`) |

`cadastros_espelho_fontes` sem policy **não é furo**: a g20
(`20261207190000_g20_cadastros_espelho.sql`) concede `select` só para `service_role` e a
leitura da aplicação passa pela RPC `executar_fonte_cadastros`, que exige `service_role`
ou `admin`. RLS sem policy = nega tudo; o `service_role` ignora RLS. Comportamento
desejado.

## Comportamento medido

Usuários de teste `a@example.com` (`…1111`) e `b@example.com` (`…2222`), ambos com papel
`operator` em `user_roles` (por isso `security_events` devolve 0: a policy exige
coordenador, gerente ou admin). Dados do teste semeados como owner (RLS ignorada).

| Tabela | `anon` | `authenticated` sem papel | Tentativa cruzada |
| --- | --- | --- | --- |
| `technical_conversations` | 0 | 1 (a própria de 2) | insert forjado para outro dono → `new row violates row-level security policy` |
| `profiles` | 0 | 1 (o próprio, de 2) | — |
| `push_subscriptions` | 0 | 1 (a própria de 2) | insert para outro `user_id` → `new row violates row-level security policy`; `anon` → `permission denied for table push_subscriptions` |
| `security_events` | 0 | 0 (policy é só coordenador/gerente) | — |

## Findado no caminho

1. **`public.log_security_violation()` gravava em colunas inexistentes** — o vigia
   ligado pelo G15 em `user_roles` e `audit_log` nunca gravou evento (`description`/
   `metadata` não existem em `security_events`; o erro era engolido com `WARNING`).
   Correção na **PR #729**, verificada no mesmo banco: antes 0 eventos + `WARNING`,
   depois 1 evento `RLS_VIOLATION` e nenhum `WARNING`.
   O contrato de colunas era só a primeira camada: `security_events.user_id` tem FK
   para `auth.users` (`ON DELETE SET NULL`), então token vivo de usuário já excluído
   derrubava o `INSERT` e caía no mesmo `EXCEPTION`. A correção só grava `user_id`
   quando o usuário existe e põe o `sub` bruto em `details`. Medido em base limpa:
   `sub` fora do `auth` → evento gravado com `user_id NULL`; usuário real → `user_id`
   preservado.
2. **`PUBLIC` ainda tem `EXECUTE` em 9 funções `SECURITY DEFINER`** — as migrations
   `f236` (`20261203170000`), `f287/f288` (`20261204040200`) revogaram de `anon` e
   `authenticated`, mas o grant padrão do Postgres é para `PUBLIC`, e revogar de um
   papel que não aparece na ACL não tira o privilégio herdado de `PUBLIC`. Funções
   afetadas: `agendar_sync`, `archive_shipment`, `executar_fonte_cadastros`,
   `notificar_webhook_status_job`, `remover_agendamento_sync`,
   `sincronizar_fornecedor_componente`, `sincronizar_nome_transportadora`,
   `trg_production_lots_audit`, `update_shipment_status`.
   **Não é explorável hoje**: as cinco chamáveis por RPC validam `auth.uid()` ou papel
   no próprio corpo (`raise exception` 42501 sem usuário/papel) e as outras quatro são
   funções de trigger, que o PostgREST não executa como RPC. É endurecimento
   pendente — `REVOKE ALL … FROM PUBLIC` nas que não são públicas, mantendo os grants
   explícitos de `authenticated`/`service_role`. Correção na **PR #730** (DDL em
   produção, aguarda o dono). Depois da cadeia completa em base limpa (436 migrations
   = 434 da `main` + #729 + #730), `has_function_privilege('anon', …)` cai de 11 para
   **2** funções `SECURITY DEFINER`: sobram `get_public_tracking` e
   `request_password_reset`, as duas aberturas intencionais — nenhuma migration
   posterior devolve o grant a `PUBLIC`.

## O que não foi verificado

- Produção (Postgres fora por disco cheio) — nenhuma das medições acima é do ambiente real.
- As 137 restantes das 141 tabelas: a cobertura comportamental é de 4 tabelas, escolhidas
  por terem policy por dono. As demais têm policy lida estaticamente, não exercitada.
- `pg_cron`, `pg_net` e chamadas HTTP de trigger.