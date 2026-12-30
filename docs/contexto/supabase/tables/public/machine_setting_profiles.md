# public.machine_setting_profiles

> Biblioteca de configuracoes de maquina do Fast (DD-37): perfil de laser e arquivo de configuracao.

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
| 2 | `name` | `text` | não |  |  |  |
| 3 | `technique_id` | `text` | não |  |  |  |
| 4 | `machine_id` | `uuid` | sim |  |  |  |
| 5 | `laser_power_percent` | `numeric(5,2)` | sim |  |  |  |
| 6 | `laser_speed_mm_s` | `numeric(8,2)` | sim |  |  |  |
| 7 | `laser_frequency_khz` | `numeric(7,2)` | sim |  |  |  |
| 8 | `laser_passes` | `smallint` | sim |  |  |  |
| 9 | `laser_focus_offset_mm` | `numeric(6,2)` | sim |  |  |  |
| 10 | `config_file_ref` | `text` | sim |  |  | Nome/caminho do arquivo de configuracao carregado na maquina (ex.: .ezd). |
| 11 | `notes` | `text` | sim |  |  |  |
| 12 | `is_active` | `boolean` | não | `true` |  |  |
| 13 | `created_by` | `uuid` | sim | `auth.uid()` |  |  |
| 14 | `created_at` | `timestamp with time zone` | não | `now()` |  |  |
| 15 | `updated_at` | `timestamp with time zone` | não | `now()` |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| machine_setting_profiles_config_file_ref_check | CHECK | `CHECK (config_file_ref IS NULL OR char_length(config_file_ref) <= 300)` |  |  | sim |
| machine_setting_profiles_created_by_fkey | FOREIGN KEY | `FOREIGN KEY (created_by) REFERENCES auth.users(id)` | NO ACTION | NO ACTION | sim |
| machine_setting_profiles_laser_focus_offset_mm_check | CHECK | `CHECK (laser_focus_offset_mm >= '-50'::integer::numeric AND laser_focus_offset_mm <= 50::numeric)` |  |  | sim |
| machine_setting_profiles_laser_frequency_khz_check | CHECK | `CHECK (laser_frequency_khz > 0::numeric)` |  |  | sim |
| machine_setting_profiles_laser_passes_check | CHECK | `CHECK (laser_passes >= 1 AND laser_passes <= 50)` |  |  | sim |
| machine_setting_profiles_laser_power_percent_check | CHECK | `CHECK (laser_power_percent > 0::numeric AND laser_power_percent <= 100::numeric)` |  |  | sim |
| machine_setting_profiles_laser_speed_mm_s_check | CHECK | `CHECK (laser_speed_mm_s > 0::numeric)` |  |  | sim |
| machine_setting_profiles_machine_id_fkey | FOREIGN KEY | `FOREIGN KEY (machine_id) REFERENCES machines(id) ON DELETE SET NULL` | SET NULL | NO ACTION | sim |
| machine_setting_profiles_name_check | CHECK | `CHECK (char_length(btrim(name)) >= 1 AND char_length(btrim(name)) <= 120)` |  |  | sim |
| machine_setting_profiles_notes_check | CHECK | `CHECK (notes IS NULL OR char_length(notes) <= 2000)` |  |  | sim |
| machine_setting_profiles_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |
| machine_setting_profiles_technique_id_fkey | FOREIGN KEY | `FOREIGN KEY (technique_id) REFERENCES techniques(id)` | NO ACTION | NO ACTION | sim |


## Referenciada por (FKs de outras tabelas)

| tabela | constraint | colunas | on delete |
|---|---|---|---|
| public.technical_sheets | technical_sheets_machine_setting_profile_id_fkey | machine_setting_profile_id | NO ACTION |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| idx_machine_setting_profiles_created_by | btree | created_by | não | sim |  | `CREATE INDEX idx_machine_setting_profiles_created_by ON public.machine_setting_profiles USING btree (created_by)` |
| idx_machine_setting_profiles_machine_id | btree | machine_id | não | sim |  | `CREATE INDEX idx_machine_setting_profiles_machine_id ON public.machine_setting_profiles USING btree (machine_id)` |
| idx_machine_setting_profiles_technique_id | btree | technique_id | não | sim |  | `CREATE INDEX idx_machine_setting_profiles_technique_id ON public.machine_setting_profiles USING btree (technique_id)` |
| machine_setting_profiles_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX machine_setting_profiles_pkey ON public.machine_setting_profiles USING btree (id)` |


## Policies (RLS)

### `Active roles can view machine_setting_profiles`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `has_any_active_role()` |
| WITH CHECK |  |

### `Coordinators can insert machine_setting_profiles`

| campo | valor |
|---|---|
| comando | INSERT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING |  |
| WITH CHECK | `app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role)` |

### `Coordinators can update machine_setting_profiles`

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
| update_machine_setting_profiles_updated_at | BEFORE | UPDATE | ROW | enabled | public.update_updated_at_column |


## Grants

| role | privilégios |
|---|---|
| authenticated | INSERT, SELECT, UPDATE |
| service_role | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE |
