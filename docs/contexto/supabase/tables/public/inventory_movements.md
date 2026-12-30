# public.inventory_movements

| propriedade | valor |
|---|---|
| tipo | table |
| owner | postgres |
| RLS habilitado | sim |
| RLS forçado (owner) | não |
| policies | 3 |
| realtime (publication) | sim |
| replica identity | full |
| vem de extensão | não |


## Colunas

| # | coluna | tipo | nullable | default | identity/generated | comentário |
|---|---|---|---|---|---|---|
| 1 | `id` | `uuid` | não | `gen_random_uuid()` |  |  |
| 2 | `item_id` | `uuid` | não |  |  |  |
| 3 | `user_id` | `uuid` | sim |  |  |  |
| 4 | `type` | `text` | não |  |  | A.5.8: IN soma, OUT subtrai, ADJUST fixa o saldo absoluto, TRANSFER só muda de local. Valor fora disso é recusado pelo gatilho. |
| 5 | `quantity` | `numeric` | não |  |  |  |
| 6 | `reason` | `text` | sim |  |  |  |
| 7 | `job_id` | `uuid` | sim |  |  |  |
| 8 | `created_at` | `timestamp with time zone` | sim | `now()` |  |  |
| 9 | `from_location` | `text` | sim |  |  |  |
| 10 | `to_location` | `text` | sim |  |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| inventory_movements_item_id_fkey | FOREIGN KEY | `FOREIGN KEY (item_id) REFERENCES inventory_items(id) ON DELETE CASCADE` | CASCADE | NO ACTION | sim |
| inventory_movements_job_id_fkey | FOREIGN KEY | `FOREIGN KEY (job_id) REFERENCES jobs(id) ON DELETE SET NULL` | SET NULL | NO ACTION | sim |
| inventory_movements_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |
| inventory_movements_quantity_domain_check | CHECK | `CHECK ((type = ANY (ARRAY['ADJUST'::text, 'TRANSFER'::text])) AND quantity >= 0::numeric OR (type = ANY (ARRAY['IN'::text, 'OUT'::text])) AND quantity > 0::numeric) NOT VALID` |  |  | não |
| inventory_movements_type_check | CHECK | `CHECK (type = ANY (ARRAY['IN'::text, 'OUT'::text, 'ADJUST'::text, 'TRANSFER'::text]))` |  |  | sim |
| inventory_movements_user_id_fkey | FOREIGN KEY | `FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE SET NULL` | SET NULL | NO ACTION | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| idx_inventory_movements_item_id | btree | item_id | não | sim |  | `CREATE INDEX idx_inventory_movements_item_id ON public.inventory_movements USING btree (item_id)` |
| idx_inventory_movements_job_id | btree | job_id | não | sim |  | `CREATE INDEX idx_inventory_movements_job_id ON public.inventory_movements USING btree (job_id)` |
| idx_inventory_movements_user_id | btree | user_id | não | sim |  | `CREATE INDEX idx_inventory_movements_user_id ON public.inventory_movements USING btree (user_id)` |
| inventory_movements_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX inventory_movements_pkey ON public.inventory_movements USING btree (id)` |


## Policies (RLS)

### `Active roles can delete own inventory movements`

| campo | valor |
|---|---|
| comando | DELETE |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `(has_any_active_role() AND (user_id = ( SELECT auth.uid() AS uid)))` |
| WITH CHECK |  |

### `Active roles can insert inventory movements`

| campo | valor |
|---|---|
| comando | INSERT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING |  |
| WITH CHECK | `(has_any_active_role() AND (user_id = ( SELECT auth.uid() AS uid)))` |

### `Active roles can view inventory movements`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `has_any_active_role()` |
| WITH CHECK |  |


## Triggers

| nome | timing | eventos | nível | status | função |
|---|---|---|---|---|---|
| tr_rollback_inventory_stock | BEFORE | DELETE | ROW | enabled | public.rollback_inventory_stock |
| tr_update_inventory_stock | AFTER | INSERT | ROW | enabled | public.update_inventory_stock |
| tr_validate_inventory_stock | BEFORE | INSERT | ROW | enabled | public.validate_inventory_stock |
| trigger_validate_stock_movement | BEFORE | INSERT | ROW | enabled | public.validate_stock_before_movement |


## Grants

| role | privilégios |
|---|---|
| anon | REFERENCES, SELECT, TRIGGER |
| authenticated | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, UPDATE |
| service_role | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE |
