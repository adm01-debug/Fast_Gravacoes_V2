# public.maintenance_sensor_readings

> Leituras de telemetria por maquina. `source` separa medicao real de simulacao: nunca apresentar source=simulado como leitura de sensor.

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
| 2 | `machine_id` | `uuid` | não |  |  |  |
| 3 | `vibration` | `numeric(8,3)` | sim |  |  |  |
| 4 | `temperature` | `numeric(8,3)` | sim |  |  |  |
| 5 | `power_w` | `numeric(10,2)` | sim |  |  |  |
| 6 | `speed_rpm` | `numeric(10,2)` | sim |  |  |  |
| 7 | `source` | `text` | não | `'manual'::text` |  |  |
| 8 | `sensor_id` | `text` | sim |  |  |  |
| 9 | `recorded_by` | `uuid` | sim |  |  |  |
| 10 | `notes` | `text` | sim |  |  |  |
| 11 | `recorded_at` | `timestamp with time zone` | não | `now()` |  |  |
| 12 | `created_at` | `timestamp with time zone` | não | `now()` |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| maintenance_sensor_readings_machine_id_fkey | FOREIGN KEY | `FOREIGN KEY (machine_id) REFERENCES machines(id) ON DELETE CASCADE` | CASCADE | NO ACTION | sim |
| maintenance_sensor_readings_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |
| maintenance_sensor_readings_recorded_by_fkey | FOREIGN KEY | `FOREIGN KEY (recorded_by) REFERENCES auth.users(id)` | NO ACTION | NO ACTION | sim |
| maintenance_sensor_readings_source_check | CHECK | `CHECK (source = ANY (ARRAY['manual'::text, 'sensor'::text, 'simulado'::text]))` |  |  | sim |
| maintenance_sensor_readings_valores_check | CHECK | `CHECK (vibration IS NOT NULL OR temperature IS NOT NULL OR power_w IS NOT NULL OR speed_rpm IS NOT NULL)` |  |  | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| idx_maintenance_sensor_readings_machine_time | btree | machine_id, recorded_at | não | sim |  | `CREATE INDEX idx_maintenance_sensor_readings_machine_time ON public.maintenance_sensor_readings USING btree (machine_id, recorded_at DESC)` |
| maintenance_sensor_readings_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX maintenance_sensor_readings_pkey ON public.maintenance_sensor_readings USING btree (id)` |


## Policies (RLS)

### `Admin e gestor apagam leitura`

| campo | valor |
|---|---|
| comando | DELETE |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `(has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR has_role(( SELECT auth.uid() AS uid), 'manager'::app_role))` |
| WITH CHECK |  |

### `Equipe de manutencao e gestao leem leituras`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `(has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role))` |
| WITH CHECK |  |

### `Operador registra leitura propria`

| campo | valor |
|---|---|
| comando | INSERT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING |  |
| WITH CHECK | `(has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role) OR (recorded_by = ( SELECT auth.uid() AS uid)))` |

### `Quem lancou ou gestao corrige leitura`

| campo | valor |
|---|---|
| comando | UPDATE |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `(has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR (recorded_by = ( SELECT auth.uid() AS uid)))` |
| WITH CHECK | `(has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR (recorded_by = ( SELECT auth.uid() AS uid)))` |


## Triggers

_nenhum_


## Grants

| role | privilégios |
|---|---|
| authenticated | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE |
| service_role | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE |
