# public.maintenance_item_responses

| propriedade | valor |
|---|---|
| tipo | table |
| owner | postgres |
| RLS habilitado | sim |
| RLS forçado (owner) | não |
| policies | 4 |
| realtime (publication) | não |
| replica identity | default |
| vem de extensão | não |


## Colunas

| # | coluna | tipo | nullable | default | identity/generated | comentário |
|---|---|---|---|---|---|---|
| 1 | `id` | `uuid` | não | `gen_random_uuid()` |  |  |
| 2 | `record_id` | `uuid` | não |  |  |  |
| 3 | `checklist_item_id` | `uuid` | não |  |  |  |
| 4 | `is_checked` | `boolean` | não | `false` |  |  |
| 5 | `measurement_value` | `numeric` | sim |  |  |  |
| 6 | `notes` | `text` | sim |  |  |  |
| 7 | `photo_url` | `text` | sim |  |  |  |
| 8 | `responded_at` | `timestamp with time zone` | não | `now()` |  |  |
| 9 | `photo_path` | `text` | sim |  |  | Caminho no balde tpm-evidences (<uid>/...). photo_url guarda o link legado. |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| maintenance_item_responses_checklist_item_id_fkey | FOREIGN KEY | `FOREIGN KEY (checklist_item_id) REFERENCES maintenance_checklist_items(id)` | NO ACTION | NO ACTION | sim |
| maintenance_item_responses_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |
| maintenance_item_responses_record_id_fkey | FOREIGN KEY | `FOREIGN KEY (record_id) REFERENCES maintenance_records(id) ON DELETE CASCADE` | CASCADE | NO ACTION | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| idx_maintenance_item_responses_checklist_item_id | btree | checklist_item_id | não | sim |  | `CREATE INDEX idx_maintenance_item_responses_checklist_item_id ON public.maintenance_item_responses USING btree (checklist_item_id)` |
| idx_maintenance_item_responses_record_id | btree | record_id | não | sim |  | `CREATE INDEX idx_maintenance_item_responses_record_id ON public.maintenance_item_responses USING btree (record_id)` |
| maintenance_item_responses_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX maintenance_item_responses_pkey ON public.maintenance_item_responses USING btree (id)` |


## Policies (RLS)

### `Authenticated users can view item responses`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `has_any_active_role()` |
| WITH CHECK |  |

### `Elevated roles can delete item responses`

| campo | valor |
|---|---|
| comando | DELETE |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `(app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |
| WITH CHECK |  |

### `Elevated roles can update item responses`

| campo | valor |
|---|---|
| comando | UPDATE |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `(app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |
| WITH CHECK | `(app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |

### `Executors can insert their item responses`

| campo | valor |
|---|---|
| comando | INSERT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING |  |
| WITH CHECK | `(EXISTS ( SELECT 1    FROM maintenance_records mr   WHERE ((mr.id = maintenance_item_responses.record_id) AND (mr.performed_by = ( SELECT auth.uid() AS uid)))))` |


## Triggers

_nenhum_


## Grants

| role | privilégios |
|---|---|
| anon | REFERENCES, SELECT, TRIGGER |
| authenticated | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, UPDATE |
| service_role | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE |
