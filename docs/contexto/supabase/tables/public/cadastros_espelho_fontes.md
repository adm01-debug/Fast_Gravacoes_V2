# public.cadastros_espelho_fontes

> Último lote entregue pelo sistema de origem. O coletor de cada origem (Singu V2, Promo Gifts V4, DP V3) grava aqui; o Fast_Gravacoes_V2 nunca inventa cadastro.

| propriedade | valor |
|---|---|
| tipo | table |
| owner | postgres |
| RLS habilitado | sim |
| RLS forçado (owner) | não |
| policies | 0 |
| realtime (publication) | não |
| replica identity | default |
| vem de extensão | não |


## Colunas

| # | coluna | tipo | nullable | default | identity/generated | comentário |
|---|---|---|---|---|---|---|
| 1 | `origem` | `text` | não |  |  |  |
| 2 | `descricao` | `text` | não |  |  |  |
| 3 | `registros` | `jsonb` | não | `'[]'::jsonb` |  |  |
| 4 | `total` | `integer` | não | `0` |  |  |
| 5 | `entregue_em` | `timestamp with time zone` | não | `now()` |  |  |


## Constraints

| nome | tipo | definição | on delete | on update | validada |
|---|---|---|---|---|---|
| cadastros_espelho_fontes_origem_check | CHECK | `CHECK (origem = ANY (ARRAY['singu_empresas'::text, 'singu_contatos'::text, 'promo_produtos'::text, 'dp_colaboradores'::text]))` |  |  | sim |
| cadastros_espelho_fontes_pkey | PRIMARY KEY | `PRIMARY KEY (origem)` |  |  | sim |


## Índices

| nome | método | colunas | único | válido | predicado | definição |
|---|---|---|---|---|---|---|
| cadastros_espelho_fontes_pkey | btree | origem | sim | sim |  | `CREATE UNIQUE INDEX cadastros_espelho_fontes_pkey ON public.cadastros_espelho_fontes USING btree (origem)` |


## Policies (RLS)

> ⚠️ RLS habilitado **sem policies**: nenhum acesso via API (anon/authenticated).



## Triggers

_nenhum_


## Grants

| role | privilégios |
|---|---|
| authenticated | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE |
| service_role | DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE |
