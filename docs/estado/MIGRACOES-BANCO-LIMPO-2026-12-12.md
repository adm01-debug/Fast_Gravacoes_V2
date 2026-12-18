# Cadeia de migrations validada em banco limpo (2026-12-12)

## Por que

O Supabase de produção (`uoujzvpecohinketylud`) está fora do ar desde 05/12, então não era
possível provar que as 433 migrations versionadas produzem o schema que o app espera.
A única forma de provar sem produção é aplicar a cadeia inteira num Postgres descartável.

## Como

- Imagem oficial `public.ecr.aws/supabase/postgres:17.11.0.018`: PostgreSQL 17.11, roles
  (`anon`, `authenticated`, `service_role`, `supabase_admin`), schemas `auth`/`storage`/`vault`/
  `realtime`/`cron`/`net` e as extensões `pg_cron`, `pg_net`, `supabase_vault`, `pgcrypto`,
  `pg_trgm`, `uuid-ossp`. Superusuário é `supabase_admin` (`postgres` não é).
- O schema `auth` vem completo na imagem; `storage` vem vazio. Stubs aplicados antes da cadeia:
  `storage.buckets`, `storage.objects`, `storage.foldername/filename/extension`, `auth.jwt()` e
  a publication `supabase_realtime` — os mesmos objetos que o Supabase hospedado fornece.
- Cada arquivo aplicado com `psql -v ON_ERROR_STOP=1`, em ordem cronológica de nome.

## Resultado

- Antes: a cadeia abortava em `20260514211713` (127/433). Doze arquivos dependiam de objetos que
  só existem no banco legado de produção e deixavam o `db push`/restore impossível.
- Depois: **434/434 aplicadas, 0 falhas** (433 existentes + a nova correção).
- Comparação com `src/integrations/supabase/types.ts` (gerado do banco de produção):
  **0 tabelas ausentes e 0 colunas ausentes**. Antes eram 15 colunas ausentes.

## Defeitos encontrados e corrigidos

1. `20260514211713` — 16 `REVOKE`/`GRANT` em funções legadas (`handle_new_user`, `log_role_changes`,
   `notify_tpm_email`, …) sem guarda → agora `to_regprocedure`.
2. `20260719170000` — `UNIQUE ... NOT VALID`: sintaxe inválida em **qualquer** banco (só FK e CHECK
   aceitam `NOT VALID`), ou seja, a constraint nunca existiu em produção. Corrigido para criação
   guardada e tolerante a duplicatas; o `ON CONFLICT` do upsert de ranking já é coberto pela unique
   de 4 colunas de `20261206180000`.
3. `20260520000001` — policy de `erp_api_keys` consultava `public.profiles.role`, coluna inexistente
   (42703); regra trocada pela que `20261125170000` consagrou (`public.has_role(...,'manager')`).
4. Índices em `production_losses.machine_id`, `production_losses.recorded_at`, `spc_alerts.machine_id`,
   `jobs.product_category_id`: colunas legadas/inexistentes → criação guardada por
   `information_schema`.
5. `20260522141232` — `DISABLE/ENABLE TRIGGER tr_audit_role_changes` (gatilho legado) e escrita em
   `profiles`/`user_roles` para usuários que só existem em produção → guardas por `pg_trigger` e
   `auth.users`.
6. `20260920120000` — seed do usuário de CI violava a FK de `user_roles` em banco sem esse usuário.
7. `20260804000001` — `ADD CONSTRAINT user_roles_user_id_fkey` replicado → guarda por `pg_constraint`.
8. `20261204060100` — `GRANT UPDATE (colunas)` fixo incluía `delay_reason`, `rework_reason`,
   `loss_category` → lista agora vem de `information_schema`.
9. `20260620000001` — 54 blocos de `ALTER POLICY` passaram a tolerar também `undefined_table`
   (`erp_api_keys` não existe naquele ponto da cadeia).

## Schema que faltava (nova migration `20261212120000`)

Colunas que existem em produção (e portanto nos tipos gerados) mas nunca foram criadas por migration:

| Tabela | Colunas | Consumidor no app |
|---|---|---|
| `jobs` | `delay_reason`, `rework_reason`, `loss_category`, `product_category_id` | `rework_reason` e `loss_category` em `JobInfoGrid` (via `useJobReworkChain`); `product_category_id` em `JobInstructionsTab`; `delay_reason` sem consumidor no app (o da embalagem é `packaging_tasks.delay_reason`, outra tabela) |
| `archived_jobs` | as mesmas quatro | RPC de arquivamento copia o job via `jsonb_populate_record` |
| `pre_production_checklists` | `temperature`, `pressure`, `speed`, `squeegee_passes`, `consumables_confirmed`, `technical_sheet_version` | checklist de pré-produção |
| `technical_sheets` | `consumables` | `useOEE` (`SELECT consumables`) |

Sem isso, um ambiente novo subia e o app quebrava em runtime com `column ... does not exist` (400).

## O que continua dependendo de produção

- Aplicar as correções no banco real e comparar RLS/índices/policies após o retorno do Supabase.
- `public.create_operator` e `public.exec_sql` aparecem em `types.ts` mas foram removidos de propósito
  (`20261206110200`, `20260905120000`) — `types.ts` está desatualizado nesses dois nomes, não o schema.