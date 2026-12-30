# public.production_inks

> Biblioteca de tintas do Fast (DD-37). A ficha tecnica aponta para uma tinta daqui.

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
| 2 | `ink_type` | `text` | não |  |  | Os 9 tipos da SPA 1958 do Bitrix (UF_CRM_378_1759843441403). |
| 3 | `brand` | `text` | não |  |  |  |
| 4 | `name` | `text` | não |  |  |  |
| 5 | `notes` | `text` | sim |  |  |  |
| 6 | `is_active` | `boolean` | não | `true` |  |  |
| 7 | `created_by` | `uuid` | sim | `auth.uid()` |  |  |
| 8 | `created_at` | `timestamp with time zone` | não | `now()` |  |  |
| 9 | `updated_at` | `timestamp with time zone` | não | `now()` |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| production_inks_brand_check | CHECK | `CHECK (char_length(btrim(brand)) >= 1 AND char_length(btrim(brand)) <= 80)` |  |  | sim |
| production_inks_created_by_fkey | FOREIGN KEY | `FOREIGN KEY (created_by) REFERENCES auth.users(id)` | NO ACTION | NO ACTION | sim |
| production_inks_ink_type_check | CHECK | `CHECK (ink_type = ANY (ARRAY['vinilica_brilhante'::text, 'vinilica_fosca'::text, 'vinilica_metalica'::text, 'epoxi'::text, 'uv'::text, 'hidrocolor'::text, 'plastisol'::text, 'plasicolor'::text, 'colorpaper'::text]))` |  |  | sim |
| production_inks_name_check | CHECK | `CHECK (char_length(btrim(name)) >= 1 AND char_length(btrim(name)) <= 120)` |  |  | sim |
| production_inks_notes_check | CHECK | `CHECK (notes IS NULL OR char_length(notes) <= 2000)` |  |  | sim |
| production_inks_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |


## Referenciada por (FKs de outras tabelas)

| tabela | constraint | colunas | on delete |
|---|---|---|---|
| public.technical_sheets | technical_sheets_ink_id_fkey | ink_id | NO ACTION |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| idx_production_inks_created_by | btree | created_by | não | sim |  | `CREATE INDEX idx_production_inks_created_by ON public.production_inks USING btree (created_by)` |
| production_inks_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX production_inks_pkey ON public.production_inks USING btree (id)` |


## Policies (RLS)

### `Active roles can view production_inks`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `has_any_active_role()` |
| WITH CHECK |  |

### `Coordinators can insert production_inks`

| campo | valor |
|---|---|
| comando | INSERT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING |  |
| WITH CHECK | `app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role)` |

### `Coordinators can update production_inks`

| campo | valor |
|---|---|
| comando | UPDATE |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role)` |
| WITH CHECK | `app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role)` |


## Triggers

| nome | timing | eventos | nível | status | função |
|---|---|---|---|---|---|
| update_production_inks_updated_at | BEFORE | UPDATE | ROW | enabled | public.update_updated_at_column |


## Grants

| role | privilégios |
|---|---|
| authenticated | INSERT, SELECT, UPDATE |
| service_role | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE |
