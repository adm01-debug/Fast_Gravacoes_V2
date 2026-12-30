# public.tpm_notification_templates_published

| propriedade | valor |
|---|---|
| tipo | table |
| owner | postgres |
| RLS habilitado | sim |
| RLS forçado (owner) | não |
| policies | 2 |
| realtime (publication) | não |
| replica identity | default |
| vem de extensão | não |


## Colunas

| # | coluna | tipo | nullable | default | identity/generated | comentário |
|---|---|---|---|---|---|---|
| 1 | `id` | `uuid` | não | `gen_random_uuid()` |  |  |
| 2 | `template_id` | `uuid` | sim |  |  |  |
| 3 | `channel` | `text` | não |  |  |  |
| 4 | `severity` | `text` | não |  |  |  |
| 5 | `subject` | `text` | sim |  |  |  |
| 6 | `template_body` | `text` | não |  |  |  |
| 7 | `published_at` | `timestamp with time zone` | sim | `now()` |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| tpm_notification_templates_published_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |
| tpm_notification_templates_published_template_id_fkey | FOREIGN KEY | `FOREIGN KEY (template_id) REFERENCES tpm_notification_templates(id) ON DELETE CASCADE` | CASCADE | NO ACTION | sim |


## Referenciada por (FKs de outras tabelas)

| tabela | constraint | colunas | on delete |
|---|---|---|---|
| public.tpm_notification_queue | tpm_notification_queue_template_id_fkey | template_id | NO ACTION |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| idx_tpm_notification_templates_published_template_id | btree | template_id | não | sim |  | `CREATE INDEX idx_tpm_notification_templates_published_template_id ON public.tpm_notification_templates_published USING btree (template_id)` |
| tpm_notification_templates_published_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX tpm_notification_templates_published_pkey ON public.tpm_notification_templates_published USING btree (id)` |
| uq_tpm_notification_templates_published_template | btree | template_id | sim | sim |  | `CREATE UNIQUE INDEX uq_tpm_notification_templates_published_template ON public.tpm_notification_templates_published USING btree (template_id)` |


## Policies (RLS)

### `Published templates viewable by everyone`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `has_any_active_role()` |
| WITH CHECK |  |

### `tpm_notification_templates_published_write`

| campo | valor |
|---|---|
| comando | ALL |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `(has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |
| WITH CHECK | `(has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |


## Triggers

_nenhum_


## Grants

| role | privilégios |
|---|---|
| anon | REFERENCES, SELECT, TRIGGER |
| authenticated | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, UPDATE |
| service_role | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE |
