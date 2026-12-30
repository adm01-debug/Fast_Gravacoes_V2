# public.webhook_endpoints

> Destinos de webhook do cliente. O segredo assina o corpo (HMAC-SHA256).

| propriedade | valor |
|---|---|
| tipo | table |
| owner | postgres |
| RLS habilitado | sim |
| RLS forçado (owner) | não |
| policies | 6 |
| realtime (publication) | não |
| replica identity | default |
| vem de extensão | não |


## Colunas

| # | coluna | tipo | nullable | default | identity/generated | comentário |
|---|---|---|---|---|---|---|
| 1 | `id` | `uuid` | não | `gen_random_uuid()` |  |  |
| 2 | `nome` | `text` | não |  |  |  |
| 3 | `url` | `text` | não |  |  |  |
| 4 | `eventos` | `text[]` | não | `ARRAY['job.status_changed'::text]` |  |  |
| 5 | `ativo` | `boolean` | não | `true` |  |  |
| 6 | `segredo` | `text` | não | `encode(gen_random_bytes(24), 'hex'::text)` |  | Chave de assinatura. Nunca retornada ao navegador (a view expoe secret_hint). |
| 7 | `criado_por` | `uuid` | sim | `auth.uid()` |  |  |
| 8 | `created_at` | `timestamp with time zone` | não | `now()` |  |  |
| 9 | `updated_at` | `timestamp with time zone` | não | `now()` |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| webhook_endpoints_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |
| webhook_endpoints_url_check | CHECK | `CHECK (url ~* '^https://'::text)` |  |  | sim |


## Referenciada por (FKs de outras tabelas)

| tabela | constraint | colunas | on delete |
|---|---|---|---|
| public.webhook_deliveries | webhook_deliveries_endpoint_id_fkey | endpoint_id | CASCADE |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| webhook_endpoints_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX webhook_endpoints_pkey ON public.webhook_endpoints USING btree (id)` |


## Policies (RLS)

### `Gestao atualiza webhooks`

| campo | valor |
|---|---|
| comando | UPDATE |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `has_any_active_role()` |
| WITH CHECK | `has_any_active_role()` |

### `Gestao cadastra webhooks`

| campo | valor |
|---|---|
| comando | INSERT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING |  |
| WITH CHECK | `(has_any_active_role() AND (criado_por = ( SELECT auth.uid() AS uid)))` |

### `Gestao remove webhooks`

| campo | valor |
|---|---|
| comando | DELETE |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `has_any_active_role()` |
| WITH CHECK |  |

### `Perfis ativos leem webhooks`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `has_any_active_role()` |
| WITH CHECK |  |

### `Staff grava webhook_endpoints`

| campo | valor |
|---|---|
| comando | ALL |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `is_staff()` |
| WITH CHECK | `is_staff()` |

### `Staff le webhook_endpoints`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `is_staff()` |
| WITH CHECK |  |


## Triggers

| nome | timing | eventos | nível | status | função |
|---|---|---|---|---|---|
| trg_webhook_endpoints_updated | BEFORE | UPDATE | ROW | enabled | public.tocar_updated_at_webhook |


## Grants

| role | privilégios |
|---|---|
| authenticated | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE |
| service_role | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE |
