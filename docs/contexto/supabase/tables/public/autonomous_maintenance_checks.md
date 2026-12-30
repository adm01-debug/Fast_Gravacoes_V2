# public.autonomous_maintenance_checks

> A.4.62: uma linha por execução de manutenção autônoma do operador. abnormality_found gera alerta no painel de manutenção.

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
| 2 | `template_id` | `uuid` | sim |  |  |  |
| 3 | `machine_id` | `uuid` | não |  |  |  |
| 4 | `operator_id` | `uuid` | não |  |  |  |
| 5 | `shift` | `text` | sim |  |  |  |
| 6 | `responses` | `jsonb` | não | `'[]'::jsonb` |  |  |
| 7 | `status` | `text` | não | `'concluido'::text` |  | A.4.62: concluido = tudo ok; abnormalidade = pelo menos um item não-ok (espelhado em abnormality_found). |
| 8 | `abnormality_found` | `boolean` | não | `false` |  |  |
| 9 | `notes` | `text` | sim |  |  |  |
| 10 | `photo_urls` | `text[]` | não | `'{}'::text[]` |  |  |
| 11 | `completed_at` | `timestamp with time zone` | não | `now()` |  |  |
| 12 | `created_at` | `timestamp with time zone` | não | `now()` |  |  |
| 13 | `updated_at` | `timestamp with time zone` | não | `now()` |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| autonomous_maintenance_checks_machine_id_fkey | FOREIGN KEY | `FOREIGN KEY (machine_id) REFERENCES machines(id) ON DELETE CASCADE` | CASCADE | NO ACTION | sim |
| autonomous_maintenance_checks_operator_id_fkey | FOREIGN KEY | `FOREIGN KEY (operator_id) REFERENCES auth.users(id) ON DELETE CASCADE` | CASCADE | NO ACTION | sim |
| autonomous_maintenance_checks_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |
| autonomous_maintenance_checks_status_check | CHECK | `CHECK (status = ANY (ARRAY['concluido'::text, 'abnormalidade'::text]))` |  |  | sim |
| autonomous_maintenance_checks_template_id_fkey | FOREIGN KEY | `FOREIGN KEY (template_id) REFERENCES autonomous_checklist_templates(id) ON DELETE SET NULL` | SET NULL | NO ACTION | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| autonomous_maintenance_checks_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX autonomous_maintenance_checks_pkey ON public.autonomous_maintenance_checks USING btree (id)` |
| idx_autonomous_checks_abnormality | btree | machine_id | não | sim | `abnormality_found` | `CREATE INDEX idx_autonomous_checks_abnormality ON public.autonomous_maintenance_checks USING btree (machine_id) WHERE abnormality_found` |
| idx_autonomous_checks_machine_completed | btree | machine_id, completed_at | não | sim |  | `CREATE INDEX idx_autonomous_checks_machine_completed ON public.autonomous_maintenance_checks USING btree (machine_id, completed_at DESC)` |
| idx_autonomous_checks_operator_completed | btree | operator_id, completed_at | não | sim |  | `CREATE INDEX idx_autonomous_checks_operator_completed ON public.autonomous_maintenance_checks USING btree (operator_id, completed_at DESC)` |


## Policies (RLS)

### `Autor ou gestao atualiza registro autonomo`

| campo | valor |
|---|---|
| comando | UPDATE |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `((operator_id = ( SELECT auth.uid() AS uid)) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |
| WITH CHECK | `(app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR (operator_id IN ( SELECT c.operator_id    FROM autonomous_maintenance_checks c   WHERE (c.id = autonomous_maintenance_checks.id))))` |

### `Operador cria o proprio registro autonomo`

| campo | valor |
|---|---|
| comando | INSERT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING |  |
| WITH CHECK | `((operator_id = ( SELECT auth.uid() AS uid)) OR app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |

### `Operador ve os proprios registros autonomos`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `((operator_id = ( SELECT auth.uid() AS uid)) OR app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |
| WITH CHECK |  |


## Triggers

| nome | timing | eventos | nível | status | função |
|---|---|---|---|---|---|
| trg_autonomous_checks_updated_at | BEFORE | UPDATE | ROW | enabled | public.tg_autonomous_touch_updated_at |


## Grants

| role | privilégios |
|---|---|
| authenticated | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE |
| service_role | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE |
