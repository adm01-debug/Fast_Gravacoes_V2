# public.backup_logs

> A.4.15: uma linha por execução de backup-scheduler. Retenção 30 dias (prune no próprio job e no cleanup semanal). storage_path aponta os arquivos <tabela>.json no balde backups.

| propriedade | valor |
|---|---|
| tipo | table |
| owner | postgres |
| RLS habilitado | sim |
| RLS forçado (owner) | não |
| policies | 3 |
| realtime (publication) | não |
| replica identity | default |
| vem de extensão | não |


## Colunas

| # | coluna | tipo | nullable | default | identity/generated | comentário |
|---|---|---|---|---|---|---|
| 1 | `id` | `uuid` | não | `gen_random_uuid()` |  |  |
| 2 | `backup_id` | `text` | não |  |  |  |
| 3 | `tables_backed_up` | `jsonb` | não | `'{}'::jsonb` |  |  |
| 4 | `created_at` | `timestamp with time zone` | não | `now()` |  |  |
| 5 | `storage_path` | `text` | sim |  |  | Prefixo no bucket backups onde os arquivos <tabela>.json desta execução estão (etapa 116). |
| 6 | `row_counts` | `jsonb` | sim |  |  |  |
| 7 | `truncated_tables` | `text[]` | sim |  |  | Tabelas que bateram o teto de páginas da função — backup incompleto para elas (etapa 116). |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| backup_logs_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| backup_logs_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX backup_logs_pkey ON public.backup_logs USING btree (id)` |


## Policies (RLS)

### `Managers and admins can read backup logs`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | public |
| USING | `(app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |
| WITH CHECK |  |

### `Staff grava backup_logs`

| campo | valor |
|---|---|
| comando | ALL |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `is_staff()` |
| WITH CHECK | `is_staff()` |

### `Staff le backup_logs`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `is_staff()` |
| WITH CHECK |  |


## Triggers

_nenhum_


## Grants

| role | privilégios |
|---|---|
| anon | REFERENCES, SELECT, TRIGGER |
| authenticated | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, UPDATE |
| service_role | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE |
