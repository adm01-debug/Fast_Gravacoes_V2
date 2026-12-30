# public.webhook_deliveries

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
| 2 | `endpoint_id` | `uuid` | não |  |  |  |
| 3 | `evento` | `text` | não |  |  |  |
| 4 | `payload` | `jsonb` | não |  |  |  |
| 5 | `status` | `text` | não | `'pendente'::text` |  |  |
| 6 | `tentativas` | `integer` | não | `0` |  |  |
| 7 | `ultimo_erro` | `text` | sim |  |  |  |
| 8 | `status_code` | `integer` | sim |  |  |  |
| 9 | `proxima_tentativa` | `timestamp with time zone` | não | `now()` |  |  |
| 10 | `created_at` | `timestamp with time zone` | não | `now()` |  |  |
| 11 | `entregue_em` | `timestamp with time zone` | sim |  |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| webhook_deliveries_endpoint_id_fkey | FOREIGN KEY | `FOREIGN KEY (endpoint_id) REFERENCES webhook_endpoints(id) ON DELETE CASCADE` | CASCADE | NO ACTION | sim |
| webhook_deliveries_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |
| webhook_deliveries_status_check | CHECK | `CHECK (status = ANY (ARRAY['pendente'::text, 'tentando'::text, 'entregue'::text, 'falhou'::text]))` |  |  | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| idx_webhook_deliveries_endpoint | btree | endpoint_id, created_at | não | sim |  | `CREATE INDEX idx_webhook_deliveries_endpoint ON public.webhook_deliveries USING btree (endpoint_id, created_at DESC)` |
| idx_webhook_deliveries_pendentes | btree | proxima_tentativa | não | sim | `(status = ANY (ARRAY['pendente'::text, 'tentando'::text, 'falhou'::text]))` | `CREATE INDEX idx_webhook_deliveries_pendentes ON public.webhook_deliveries USING btree (proxima_tentativa) WHERE (status = ANY (ARRAY['pendente'::text, 'tentando'::text, 'falhou'::text]))` |
| webhook_deliveries_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX webhook_deliveries_pkey ON public.webhook_deliveries USING btree (id)` |


## Policies (RLS)

### `Perfis ativos leem entregas`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `has_any_active_role()` |
| WITH CHECK |  |

### `Staff grava webhook_deliveries`

| campo | valor |
|---|---|
| comando | ALL |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `is_staff()` |
| WITH CHECK | `is_staff()` |

### `Staff le webhook_deliveries`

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
| authenticated | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE |
| service_role | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE |
