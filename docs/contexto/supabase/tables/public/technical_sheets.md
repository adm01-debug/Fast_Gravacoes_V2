# public.technical_sheets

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
| 2 | `technique_id` | `text` | não |  |  |  |
| 3 | `product_category_id` | `uuid` | sim |  |  |  |
| 4 | `material_id` | `uuid` | sim |  |  |  |
| 5 | `title` | `text` | não |  |  |  |
| 6 | `description` | `text` | sim |  |  |  |
| 7 | `estimated_time_minutes` | `integer` | sim |  |  |  |
| 8 | `recommended_machine_id` | `uuid` | sim |  |  |  |
| 9 | `is_active` | `boolean` | não | `true` |  |  |
| 10 | `created_by` | `uuid` | sim |  |  |  |
| 11 | `updated_by` | `uuid` | sim |  |  |  |
| 12 | `created_at` | `timestamp with time zone` | não | `now()` |  |  |
| 13 | `updated_at` | `timestamp with time zone` | não | `now()` |  |  |
| 14 | `machine_settings` | `jsonb` | sim | `'{}'::jsonb` |  |  |
| 15 | `ink_specifications` | `text` | sim |  |  |  |
| 16 | `tooling_specifications` | `text` | sim |  |  |  |
| 17 | `version` | `integer` | sim | `1` |  |  |
| 18 | `settings_ranges` | `jsonb` | sim | `'{}'::jsonb` |  |  |
| 19 | `gap_specifications` | `text` | sim |  |  |  |
| 20 | `challenges_notes` | `text` | sim |  |  |  |
| 21 | `failure_scenarios` | `text` | sim |  |  |  |
| 22 | `quality_requirements` | `text` | sim |  |  |  |
| 23 | `quality_checklist` | `jsonb` | sim | `'[]'::jsonb` |  |  |
| 24 | `setup_instructions` | `text` | sim |  |  |  |
| 25 | `consumables` | `jsonb` | sim | `'[]'::jsonb` |  |  |
| 26 | `status` | `sheet_status` | sim | `'draft'::sheet_status` |  |  |
| 27 | `gold_standard_image_url` | `text` | sim |  |  |  |
| 28 | `failure_standard_image_url` | `text` | sim |  |  |  |
| 29 | `view_count` | `integer` | sim | `0` |  |  |
| 30 | `gifts_product_id` | `text` | sim |  |  | Produto no Promo Gifts V4 (ficha por produto x tecnica). Nulo = ficha-mae da categoria. |
| 31 | `ink_id` | `uuid` | sim |  |  |  |
| 32 | `machine_setting_profile_id` | `uuid` | sim |  |  |  |
| 33 | `screen_size` | `text` | sim |  |  | Tamanho da tela em cm, ex.: 20x30. |
| 34 | `screen_mesh_count` | `smallint` | sim |  |  | Fios por cm da tela (ex.: 55, 75). |
| 35 | `squeegee_type` | `text` | sim |  |  |  |
| 36 | `squeegee_length_cm` | `numeric(5,1)` | sim |  |  |  |
| 37 | `squeegee_shore` | `smallint` | sim |  |  | Dureza do rodo em Shore A (60 laranja, 70 amarelo, 80 azul). |
| 38 | `squeegee_edge` | `text` | sim |  |  |  |
| 39 | `coats` | `smallint` | sim |  |  |  |
| 40 | `uv_conveyor_speed_level` | `smallint` | sim |  |  | Velocidade da esteira UV (nivel do painel: 1, 2, 3...). |
| 41 | `uv_conveyor_temperature_c` | `numeric(5,1)` | sim |  |  |  |
| 42 | `flash_cure_temperature_c` | `numeric(5,1)` | sim |  |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| technical_sheets_coats_check | CHECK | `CHECK (coats IS NULL OR coats >= 1 AND coats <= 10)` |  |  | sim |
| technical_sheets_created_by_fkey | FOREIGN KEY | `FOREIGN KEY (created_by) REFERENCES auth.users(id)` | NO ACTION | NO ACTION | sim |
| technical_sheets_flash_cure_temperature_c_check | CHECK | `CHECK (flash_cure_temperature_c IS NULL OR flash_cure_temperature_c >= 0::numeric AND flash_cure_temperature_c <= 300::numeric)` |  |  | sim |
| technical_sheets_gifts_product_id_check | CHECK | `CHECK (gifts_product_id IS NULL OR char_length(btrim(gifts_product_id)) >= 1 AND char_length(btrim(gifts_product_id)) <= 64)` |  |  | sim |
| technical_sheets_ink_id_fkey | FOREIGN KEY | `FOREIGN KEY (ink_id) REFERENCES production_inks(id)` | NO ACTION | NO ACTION | sim |
| technical_sheets_machine_setting_profile_id_fkey | FOREIGN KEY | `FOREIGN KEY (machine_setting_profile_id) REFERENCES machine_setting_profiles(id)` | NO ACTION | NO ACTION | sim |
| technical_sheets_material_id_fkey | FOREIGN KEY | `FOREIGN KEY (material_id) REFERENCES materials(id)` | NO ACTION | NO ACTION | sim |
| technical_sheets_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |
| technical_sheets_product_category_id_fkey | FOREIGN KEY | `FOREIGN KEY (product_category_id) REFERENCES product_categories(id)` | NO ACTION | NO ACTION | sim |
| technical_sheets_recommended_machine_id_fkey | FOREIGN KEY | `FOREIGN KEY (recommended_machine_id) REFERENCES machines(id)` | NO ACTION | NO ACTION | sim |
| technical_sheets_screen_mesh_count_check | CHECK | `CHECK (screen_mesh_count IS NULL OR screen_mesh_count >= 10 AND screen_mesh_count <= 200)` |  |  | sim |
| technical_sheets_screen_size_check | CHECK | `CHECK (screen_size IS NULL OR screen_size ~ '^[0-9]{1,3}x[0-9]{1,3}$'::text)` |  |  | sim |
| technical_sheets_squeegee_edge_check | CHECK | `CHECK (squeegee_edge IS NULL OR (squeegee_edge = ANY (ARRAY['reto'::text, 'chanfrado'::text])))` |  |  | sim |
| technical_sheets_squeegee_length_cm_check | CHECK | `CHECK (squeegee_length_cm IS NULL OR squeegee_length_cm > 0::numeric AND squeegee_length_cm <= 200::numeric)` |  |  | sim |
| technical_sheets_squeegee_shore_check | CHECK | `CHECK (squeegee_shore IS NULL OR squeegee_shore >= 40 AND squeegee_shore <= 100)` |  |  | sim |
| technical_sheets_squeegee_type_check | CHECK | `CHECK (squeegee_type IS NULL OR (squeegee_type = ANY (ARRAY['madeira'::text, 'aluminio'::text])))` |  |  | sim |
| technical_sheets_technique_id_fkey | FOREIGN KEY | `FOREIGN KEY (technique_id) REFERENCES techniques(id)` | NO ACTION | NO ACTION | sim |
| technical_sheets_updated_by_fkey | FOREIGN KEY | `FOREIGN KEY (updated_by) REFERENCES auth.users(id)` | NO ACTION | NO ACTION | sim |
| technical_sheets_uv_conveyor_speed_level_check | CHECK | `CHECK (uv_conveyor_speed_level IS NULL OR uv_conveyor_speed_level >= 1 AND uv_conveyor_speed_level <= 10)` |  |  | sim |
| technical_sheets_uv_conveyor_temperature_c_check | CHECK | `CHECK (uv_conveyor_temperature_c IS NULL OR uv_conveyor_temperature_c >= 0::numeric AND uv_conveyor_temperature_c <= 300::numeric)` |  |  | sim |


## Referenciada por (FKs de outras tabelas)

| tabela | constraint | colunas | on delete |
|---|---|---|---|
| public.jobs | jobs_technical_sheet_id_fkey | technical_sheet_id | SET NULL |
| public.maintenance_records | maintenance_records_technical_sheet_id_fkey | technical_sheet_id | NO ACTION |
| public.technical_documents | technical_documents_technical_sheet_id_fkey | technical_sheet_id | CASCADE |
| public.technical_sheet_audit | technical_sheet_audit_technical_sheet_id_fkey | technical_sheet_id | CASCADE |
| public.technical_sheet_audit_logs | technical_sheet_audit_logs_technical_sheet_id_fkey | technical_sheet_id | CASCADE |
| public.technical_sheet_checklist_progress | technical_sheet_checklist_progress_technical_sheet_id_fkey | technical_sheet_id | CASCADE |
| public.technical_sheet_favorites | technical_sheet_favorites_technical_sheet_id_fkey | technical_sheet_id | CASCADE |
| public.technical_sheet_materials | technical_sheet_materials_technical_sheet_id_fkey | technical_sheet_id | CASCADE |
| public.technical_sheet_steps | technical_sheet_steps_technical_sheet_id_fkey | technical_sheet_id | CASCADE |
| public.technical_sheet_tips | technical_sheet_tips_technical_sheet_id_fkey | technical_sheet_id | CASCADE |
| public.technical_sheet_versions | technical_sheet_versions_sheet_id_fkey | sheet_id | CASCADE |
| public.tpm_executions | tpm_executions_technical_sheet_id_fkey | technical_sheet_id | NO ACTION |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| idx_technical_sheets_created_by | btree | created_by | não | sim |  | `CREATE INDEX idx_technical_sheets_created_by ON public.technical_sheets USING btree (created_by)` |
| idx_technical_sheets_gifts_product_technique | btree | gifts_product_id, technique_id | não | sim | `(gifts_product_id IS NOT NULL)` | `CREATE INDEX idx_technical_sheets_gifts_product_technique ON public.technical_sheets USING btree (gifts_product_id, technique_id) WHERE (gifts_product_id IS NOT NULL)` |
| idx_technical_sheets_ink_id | btree | ink_id | não | sim |  | `CREATE INDEX idx_technical_sheets_ink_id ON public.technical_sheets USING btree (ink_id)` |
| idx_technical_sheets_machine_setting_profile_id | btree | machine_setting_profile_id | não | sim |  | `CREATE INDEX idx_technical_sheets_machine_setting_profile_id ON public.technical_sheets USING btree (machine_setting_profile_id)` |
| idx_technical_sheets_material_id | btree | material_id | não | sim |  | `CREATE INDEX idx_technical_sheets_material_id ON public.technical_sheets USING btree (material_id)` |
| idx_technical_sheets_product_category_id | btree | product_category_id | não | sim |  | `CREATE INDEX idx_technical_sheets_product_category_id ON public.technical_sheets USING btree (product_category_id)` |
| idx_technical_sheets_recommended_machine_id | btree | recommended_machine_id | não | sim |  | `CREATE INDEX idx_technical_sheets_recommended_machine_id ON public.technical_sheets USING btree (recommended_machine_id)` |
| idx_technical_sheets_technique_id | btree | technique_id | não | sim |  | `CREATE INDEX idx_technical_sheets_technique_id ON public.technical_sheets USING btree (technique_id)` |
| idx_technical_sheets_updated_by | btree | updated_by | não | sim |  | `CREATE INDEX idx_technical_sheets_updated_by ON public.technical_sheets USING btree (updated_by)` |
| technical_sheets_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX technical_sheets_pkey ON public.technical_sheets USING btree (id)` |


## Policies (RLS)

### `Authenticated users can view technical sheets`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `has_any_active_role()` |
| WITH CHECK |  |

### `Coordinators can manage technical sheets`

| campo | valor |
|---|---|
| comando | ALL |
| tipo | PERMISSIVE |
| roles | public |
| USING | `(has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |
| WITH CHECK | `(has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |

### `Role-based technical sheets visibility`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `((app_private.has_role(( SELECT auth.uid() AS uid), 'operator'::app_role) AND (status = 'published'::sheet_status)) OR app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role))` |
| WITH CHECK |  |


## Triggers

| nome | timing | eventos | nível | status | função |
|---|---|---|---|---|---|
| on_technical_sheet_save | AFTER | INSERT OR UPDATE | ROW | enabled | public.create_technical_sheet_version |
| tr_audit_technical_sheets | AFTER | INSERT OR DELETE OR UPDATE | ROW | enabled | public.audit_technical_sheet_changes |
| tr_increment_tech_sheet_version | BEFORE | UPDATE | ROW | enabled | public.increment_technical_sheet_version |
| update_technical_sheets_updated_at | BEFORE | UPDATE | ROW | enabled | public.update_updated_at_column |


## Grants

| role | privilégios |
|---|---|
| anon | REFERENCES, SELECT, TRIGGER |
| authenticated | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, UPDATE |
| service_role | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE |
