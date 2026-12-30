# Validacao das migrations num banco limpo - 2026-12-12

**O que e:** a cadeia inteira de migrations da `main` (`24343ae7d`) foi aplicada numa base
descartavel, do zero, para provar que o banco de producao pode ser reconstruido e que os itens
"presos ao bloqueio do banco" nao dependem de codigo faltando - dependem so de o Postgres voltar.

**Por que:** o Postgres de producao (`uoujzvpecohinketylud`) esta fora por disco cheio e sem
backups. Sem essa prova, o dia em que o banco voltar seria o primeiro teste real da cadeia de
migrations - o pior momento possivel para descobrir erro de DDL.

## Metodo

- Imagem `public.ecr.aws/supabase/postgres:17.11.0.018` (Postgres 17.11 com os schemas
  `auth`, `storage`, `vault`, `realtime` e `extensions` e os papeis padrao do Supabase).
- A imagem sozinha nao cria as tabelas de `storage` (isso e feito pelo storage-api). Foram criadas
  `storage.buckets` e `storage.objects` com as colunas que as migrations usam, mais os helpers
  `auth.uid()`, `auth.role()`, `auth.email()`, `auth.jwt()` e `storage.foldername/filename/extension`.
- Os **434** arquivos de `supabase/migrations` de `origin/main` foram aplicados em ordem
  lexicografica com `psql -v ON_ERROR_STOP=1`. Um erro em qualquer arquivo contaria como falha.

Reproducao (requer Docker):

```bash
docker run -d --name migval -e POSTGRES_PASSWORD=postgres public.ecr.aws/supabase/postgres:17.11.0.018
# aplicar base: helpers auth.* + tabelas storage.buckets/storage.objects
docker cp supabase/migrations migval:/mig
docker exec migval bash -c '
  for f in $(ls /mig/*.sql | sort); do
    psql -U supabase_admin -d postgres -q -v ON_ERROR_STOP=1 -f "$f" || echo "FALHOU $f"
  done'
```

## Resultado

| Medida | Valor |
|---|---:|
| Arquivos de migration aplicados | 434 |
| Falhas de DDL | **0** |
| Tabelas em `public` | 141 |
| Tabelas com RLS ligada | **141 de 141** |
| Funcoes em `public` | 125 |
| Policies em `public` | 392 |
| Indices em `public` | 446 |

Nenhum erro de ordem, nome repetido, dependencia ausente ou coluna inexistente. A cadeia - incluindo
`20261212120000_cadeia_migrations_colunas_ausentes.sql` (PR #693) - aplica limpa em banco vazio.

## Itens "presos ao bloqueio do banco": a DDL existe e chega

Conferido no banco recem-criado, depois da cadeia completa:

| Item | O que foi encontrado |
|---|---|
| G5 | Trigger `tr_audit_profile_change` existe em `public.profiles` |
| G9 | Funcao `public.resgatar_recompensa` existe (resgate atomico no banco) |
| G11 | `approve_maintenance_record` exige `coordinator`/`manager`/`admin` via `app_private.has_role`, recusa autoaprovacao e reprocessamento |
| G12 | Indice unico `uq_tpm_notification_templates_published_template` em `tpm_notification_templates_published(template_id)` |
| G13 | `inventory_movements` tem CHECK de tipo `IN/OUT/ADJUST/TRANSFER` e CHECK de sinal por tipo (este com `NOT VALID`, nao bloqueia linha antiga) |
| G15/G16 | `public.has_role`, `public.is_staff`, `public.get_user_role` e `app_private.has_role` existem; 392 policies usam essa base |
| G17 | `record_server_failure`, `list_login_lockouts` e `release_login_lockout` existem (lockout medido no servidor) |
| G20 | `error_logs` tem 3 policies: operador ativo registra, usuario ve o proprio erro, papeis elevados veem tudo |
| G22 | **141 de 141** tabelas de `public` com RLS ligada (o "1 de ~131" era a cobertura do teste de regressao, nao do banco) |

Ou seja: `supabase db push --include-all` e o unico passo pendente desses itens. Nao ha codigo a
escrever - ha banco a religar.

## O que NAO foi verificado

- **Comportamento em runtime das policies** (JWT real, `auth.uid()` resolvendo, papeis do usuario):
  a base descartavel nao tem usuarios nem sessao. Isso so se confere no banco de producao depois do
  `db push`, com um pedido autenticado real.
- **Cron e `pg_net`**: `pg_cron`/`pg_net` nao estao instalados nessa imagem. As migrations que
  agendam job sao guardadas por checagem de extensao e por isso nao falharam; o agendamento real so
  existe em producao.
- **Dados**: nada aqui fala de dado de producao (o banco esta inacessivel e nao ha backup).

## Proximo passo

Quando o Postgres de producao voltar: `supabase db push --include-all` (o `deploy.yml` faz isso no
job `Apply DB Migrations`), depois conferir em leitura as 392 policies e as RPCs acima com um
pedido autenticado real.