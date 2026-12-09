# public.cadastros_espelho

> Espelho somente leitura de cadastros de outros sistemas. A fonte é Singu V2 (empresas/contatos), Promo Gifts V4 (produtos) e Departamento Pessoal V3 (colaboradores). Não editar aqui: a alteração se faz na origem e volta pelo sync.

| propriedade | valor |
|---|---|
| tipo | table |
| owner | postgres |
| RLS habilitado | sim |
| RLS forçado (owner) | não |
| policies | 1 |
| realtime (publication) | não |
| replica identity | default |
| vem de extensão | não |


## Colunas

| # | coluna | tipo | nullable | default | identity/generated | comentário |
|---|---|---|---|---|---|---|
| 1 | `id` | `text` | não |  |  |  |
| 2 | `origem` | `text` | não |  |  |  |
| 3 | `id_origem` | `text` | não |  |  |  |
| 4 | `nome` | `text` | sim |  |  |  |
| 5 | `documento` | `text` | sim |  |  | CNPJ/CPF/SKU conforme a origem, só dígitos quando documento fiscal. |
| 6 | `papeis` | `text[]` | não | `'{}'::text[]` |  | Papéis da empresa no Singu: cliente, fornecedor, transportadora. Um mesmo registro pode ter mais de um. |
| 7 | `detalhe` | `jsonb` | não | `'{}'::jsonb` |  |  |
| 8 | `atualizado_em` | `timestamp with time zone` | sim |  |  |  |
| 9 | `sincronizado_em` | `timestamp with time zone` | não | `now()` |  | Quando o Fast_Gravacoes_V2 copiou o registro (≠ atualizado_em da origem). |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| cadastros_espelho_id_origem_uk | UNIQUE | `UNIQUE (origem, id_origem)` |  |  | sim |
| cadastros_espelho_origem_check | CHECK | `CHECK (origem = ANY (ARRAY['singu_empresas'::text, 'singu_contatos'::text, 'promo_produtos'::text, 'dp_colaboradores'::text]))` |  |  | sim |
| cadastros_espelho_pkey | PRIMARY KEY | `PRIMARY KEY (id)` |  |  | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| cadastros_espelho_id_origem_uk | btree | origem, id_origem | sim | sim |  | `CREATE UNIQUE INDEX cadastros_espelho_id_origem_uk ON public.cadastros_espelho USING btree (origem, id_origem)` |
| cadastros_espelho_pkey | btree | id | sim | sim |  | `CREATE UNIQUE INDEX cadastros_espelho_pkey ON public.cadastros_espelho USING btree (id)` |
| idx_cadastros_espelho_documento | btree | documento | não | sim |  | `CREATE INDEX idx_cadastros_espelho_documento ON public.cadastros_espelho USING btree (documento)` |
| idx_cadastros_espelho_origem_nome | btree | origem, nome | não | sim |  | `CREATE INDEX idx_cadastros_espelho_origem_nome ON public.cadastros_espelho USING btree (origem, nome)` |
| idx_cadastros_espelho_papeis | gin | papeis | não | sim |  | `CREATE INDEX idx_cadastros_espelho_papeis ON public.cadastros_espelho USING gin (papeis)` |


## Policies (RLS)

### `cadastros_espelho_leitura_operacional`

| campo | valor |
|---|---|
| comando | SELECT |
| tipo | PERMISSIVE |
| roles | authenticated |
| USING | `(app_private.has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'manager'::app_role) OR app_private.has_role(( SELECT auth.uid() AS uid), 'coordinator'::app_role))` |
| WITH CHECK |  |


## Triggers

| nome | timing | eventos | nível | status | função |
|---|---|---|---|---|---|
| trg_sync_fornecedor_componente | AFTER | INSERT OR UPDATE | ROW | enabled | public.sincronizar_fornecedor_componente |
| trg_sync_nome_transportadora | AFTER | INSERT OR UPDATE | ROW | enabled | public.sincronizar_nome_transportadora |


## Grants

| role | privilégios |
|---|---|
| authenticated | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE |
| service_role | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE |
