# public.tpm_execution_alerts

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
| 2 | `execution_id` | `uuid` | não |  |  |  |
| 3 | `alert_type` | `text` | não |  |  |  |
| 4 | `parameter_name` | `text` | sim |  |  |  |
| 5 | `expected_range` | `text` | sim |  |  |  |
| 6 | `actual_value` | `text` | sim |  |  |  |
| 7 | `severity` | `text` | sim | `'warning'::text` |  |  |
| 8 | `description` | `text` | sim |  |  |  |
| 9 | `evidence_urls` | `text[]` | sim | `'{}'::text[]` |  |  |
| 10 | `resolved` | `boolean` | sim | `false` |  |  |
| 11 | `created_at` | `timestamp with time zone` | sim | `now()` |  |  |
| 12 | `is_critical` | `boolean` | sim | `false` |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| tpm_execution_alerts_execution_id_record_fkey | FOREIGN KEY | `FOREIGN KEY (execution_id) REFERENCES maintenance_records(id) ON DELETE CASCADE` | CASCADE | NO ACTION | sim |
| tpm_execution_alerts_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| idx_tpm_execution_alerts_execution_id | btree | execution_id | não | sim |  | `CREATE INDEX idx_tpm_execution_alerts_execution_id ON public.tpm_execution_alerts USING btree (execution_id)` |
| tpm_execution_alerts_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX tpm_execution_alerts_pkey ON public.tpm_execution_alerts USING btree (id)` |


## Policies (RLS)

### `Authenticated users can view tpm execution alerts`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `has_any_active_role()` |
| WITH CHECK |  |

### `Elevated roles can delete execution alerts`

| campo | valor |
|---|---|
| comando | DELETE |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `(app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |
| WITH CHECK |  |

### `Elevated roles can update execution alerts`

| campo | valor |
|---|---|
| comando | UPDATE |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `(app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |
| WITH CHECK | `(app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |

### `Executors can insert their execution alerts`

| campo | valor |
|---|---|
| comando | INSERT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING |  |
| WITH CHECK | `(EXISTS ( SELECT 1    FROM maintenance_records mr   WHERE ((mr.id = tpm_execution_alerts.execution_id) AND (mr.performed_by = ( SELECT auth.uid() AS uid)))))` |


## Triggers

| nome | timing | eventos | nível | status | função |
|---|---|---|---|---|---|
| on_tpm_execution_alert | AFTER | INSERT | ROW | enabled | public.notify_loss_risk |


## Grants

| role | privilégios |
|---|---|
| anon | REFERENCES, SELECT, TRIGGER |
| authenticated | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, UPDATE |
| service_role | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE |
