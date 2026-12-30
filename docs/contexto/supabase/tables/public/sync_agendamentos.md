# public.sync_agendamentos

> Agenda de sincronizacao com sistemas externos; o job real vive no pg_cron.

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
| 2 | `integracao` | `text` | não |  |  |  |
| 3 | `cron_expressao` | `text` | não |  |  |  |
| 4 | `descricao_horario` | `text` | não |  |  |  |
| 5 | `ativo` | `boolean` | não | `true` |  |  |
| 6 | `criado_por` | `uuid` | sim | `auth.uid()` |  |  |
| 7 | `criado_em` | `timestamp with time zone` | não | `now()` |  |  |
| 8 | `ultima_execucao` | `timestamp with time zone` | sim |  |  |  |
| 9 | `ultimo_resultado` | `text` | sim |  |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| sync_agendamentos_integracao_check | CHECK | `CHECK (integracao = ANY (ARRAY['bitrix24'::text, 'erp'::text, 'cadastros'::text]))` |  |  | sim |
| sync_agendamentos_integracao_key | UNIQUE | `UNIQUE (integracao)` |  |  | sim |
| sync_agendamentos_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| sync_agendamentos_integracao_key | btree | integracao | sim | sim |  | `CREATE UNIQUE INDEX sync_agendamentos_integracao_key ON public.sync_agendamentos USING btree (integracao)` |
| sync_agendamentos_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX sync_agendamentos_pkey ON public.sync_agendamentos USING btree (id)` |


## Policies (RLS)

### `Gestao apaga agenda de sync`

| campo | valor |
|---|---|
| comando | DELETE |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `has_any_active_role()` |
| WITH CHECK |  |

### `Perfis ativos leem agenda de sync`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `has_any_active_role()` |
| WITH CHECK |  |

### `Staff grava sync_agendamentos`

| campo | valor |
|---|---|
| comando | ALL |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `is_staff()` |
| WITH CHECK | `is_staff()` |

### `Staff le sync_agendamentos`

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
