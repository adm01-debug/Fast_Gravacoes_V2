# public.first_piece_approvals

> FAST[17]: primeira peca de cada OS. Foto obrigatoria (1 a 6); so a peca aprovada libera o fechamento da gravacao e o lote. Reprovacao exige motivo e nova peca.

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
| 2 | `job_id` | `uuid` | não |  |  |  |
| 3 | `fotos` | `text[]` | não |  |  | URLs publicas (bucket de fotos de producao) da primeira peca -- no minimo uma. |
| 4 | `observacao` | `text` | sim |  |  |  |
| 5 | `status` | `text` | não | `'pendente'::text` |  |  |
| 6 | `registrado_por` | `uuid` | sim |  |  |  |
| 7 | `registrado_em` | `timestamp with time zone` | não | `now()` |  |  |
| 8 | `decidido_por` | `uuid` | sim |  |  |  |
| 9 | `decidido_em` | `timestamp with time zone` | sim |  |  |  |
| 10 | `motivo_reprovacao` | `text` | sim |  |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| first_piece_approvals_decidido_por_fkey | FOREIGN KEY | `FOREIGN KEY (decidido_por) REFERENCES auth.users(id) ON DELETE SET NULL` | SET NULL | NO ACTION | sim |
| first_piece_approvals_decisao_coerente | CHECK | `CHECK (status = 'pendente'::text AND decidido_por IS NULL AND decidido_em IS NULL OR status = 'aprovada'::text AND decidido_por IS NOT NULL AND decidido_em IS NOT NULL OR status = 'reprovada'::text AND decidido_por IS NOT NULL AND decidido_em IS NOT NULL AND length(btrim(COALESCE(motivo_reprovacao, ''::text))) > 0)` |  |  | sim |
| first_piece_approvals_fotos_obrigatorias | CHECK | `CHECK (cardinality(fotos) >= 1 AND cardinality(fotos) <= 6)` |  |  | sim |
| first_piece_approvals_job_id_fkey | FOREIGN KEY | `FOREIGN KEY (job_id) REFERENCES jobs(id) ON DELETE CASCADE` | CASCADE | NO ACTION | sim |
| first_piece_approvals_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |
| first_piece_approvals_registrado_por_fkey | FOREIGN KEY | `FOREIGN KEY (registrado_por) REFERENCES auth.users(id) ON DELETE SET NULL` | SET NULL | NO ACTION | sim |
| first_piece_approvals_status_valido | CHECK | `CHECK (status = ANY (ARRAY['pendente'::text, 'aprovada'::text, 'reprovada'::text]))` |  |  | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| first_piece_approvals_job_idx | btree | job_id, registrado_em | não | sim |  | `CREATE INDEX first_piece_approvals_job_idx ON public.first_piece_approvals USING btree (job_id, registrado_em DESC)` |
| first_piece_approvals_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX first_piece_approvals_pkey ON public.first_piece_approvals USING btree (id)` |
| first_piece_approvals_uma_aprovada_por_job | btree | job_id | sim | sim | `(status = 'aprovada'::text)` | `CREATE UNIQUE INDEX first_piece_approvals_uma_aprovada_por_job ON public.first_piece_approvals USING btree (job_id) WHERE (status = 'aprovada'::text)` |


## Policies (RLS)

### `Coordenacao decide primeira peca`

| campo | valor |
|---|---|
| comando | UPDATE |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `(has_role(auth.uid(), 'coordinator'::app_role) OR has_role(auth.uid(), 'manager'::app_role))` |
| WITH CHECK | `(has_role(auth.uid(), 'coordinator'::app_role) OR has_role(auth.uid(), 'manager'::app_role))` |

### `Perfis ativos leem primeira peca`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `has_any_active_role()` |
| WITH CHECK |  |

### `Perfis ativos registram primeira peca`

| campo | valor |
|---|---|
| comando | INSERT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING |  |
| WITH CHECK | `(has_any_active_role() AND (registrado_por = auth.uid()) AND (status = 'pendente'::text))` |


## Triggers

| nome | timing | eventos | nível | status | função |
|---|---|---|---|---|---|
| trg_fp_evento_decisao | AFTER | UPDATE | ROW | enabled | public.fp_evento_primeira_peca |
| trg_fp_evento_registro | AFTER | INSERT | ROW | enabled | public.fp_evento_primeira_peca |
| trg_fp_validar_decisao | BEFORE | UPDATE | ROW | enabled | public.fp_validar_decisao_primeira_peca |
| trg_fp_validar_registro | BEFORE | INSERT | ROW | enabled | public.fp_validar_registro_primeira_peca |


## Grants

| role | privilégios |
|---|---|
| authenticated | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE |
| service_role | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE |
