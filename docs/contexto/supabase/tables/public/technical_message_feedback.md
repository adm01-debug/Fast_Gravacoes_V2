# public.technical_message_feedback

> Avaliacao (👍/👎) das respostas do assistente tecnico sobre a maquina (A.11.18).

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
| 2 | `message_id` | `uuid` | não |  |  |  |
| 3 | `user_id` | `uuid` | não |  |  |  |
| 4 | `rating` | `text` | não |  |  |  |
| 5 | `created_at` | `timestamp with time zone` | não | `now()` |  |  |
| 6 | `updated_at` | `timestamp with time zone` | não | `now()` |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| technical_message_feedback_message_id_fkey | FOREIGN KEY | `FOREIGN KEY (message_id) REFERENCES technical_messages(id) ON DELETE CASCADE` | CASCADE | NO ACTION | sim |
| technical_message_feedback_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |
| technical_message_feedback_rating_check | CHECK | `CHECK (rating = ANY (ARRAY['up'::text, 'down'::text]))` |  |  | sim |
| technical_message_feedback_um_voto_por_usuario | UNIQUE | `UNIQUE (message_id, user_id)` |  |  | sim |
| technical_message_feedback_user_id_fkey | FOREIGN KEY | `FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE` | CASCADE | NO ACTION | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| idx_technical_message_feedback_message | btree | message_id | não | sim |  | `CREATE INDEX idx_technical_message_feedback_message ON public.technical_message_feedback USING btree (message_id)` |
| idx_technical_message_feedback_rating | btree | rating, created_at | não | sim |  | `CREATE INDEX idx_technical_message_feedback_rating ON public.technical_message_feedback USING btree (rating, created_at DESC)` |
| technical_message_feedback_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX technical_message_feedback_pkey ON public.technical_message_feedback USING btree (id)` |
| technical_message_feedback_um_voto_por_usuario | btree | message_id, user_id | sim | sim |  | `CREATE UNIQUE INDEX technical_message_feedback_um_voto_por_usuario ON public.technical_message_feedback USING btree (message_id, user_id)` |


## Policies (RLS)

### `Usuario atualiza o proprio feedback`

| campo | valor |
|---|---|
| comando | UPDATE |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `(user_id = auth.uid())` |
| WITH CHECK | `(user_id = auth.uid())` |

### `Usuario grava o proprio feedback`

| campo | valor |
|---|---|
| comando | INSERT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING |  |
| WITH CHECK | `(user_id = auth.uid())` |

### `Usuario remove o proprio feedback`

| campo | valor |
|---|---|
| comando | DELETE |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `(user_id = auth.uid())` |
| WITH CHECK |  |

### `Usuario ve o proprio feedback`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `(user_id = auth.uid())` |
| WITH CHECK |  |


## Triggers

_nenhum_


## Grants

| role | privilégios |
|---|---|
| authenticated | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE |
| service_role | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE |
