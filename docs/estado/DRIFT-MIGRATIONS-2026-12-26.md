# Drift de migrations: repositório x snapshot do banco (2026-12-26)

Retrato datado, não se atualiza sozinho. Fontes:

- Repositório: `supabase/migrations/` na `main` (`012e4ec96`): **465** versões.
- Banco: `docs/contexto/supabase/migrations.md` na branch `contexto` (`98507ac58`, 2026-12-24 19:18 UTC):
  **453** versões aplicadas.

## Resultado

- No banco e fora do repositório: **nenhuma**.
- No repositório e fora do snapshot: **12**.

| versão | nome | entrou na `main` (UTC) | commit |
|---|---|---|---|
| 20261219120000 | `a23_poda_backup_por_storage_api` | 2026-12-26 01:02 | `171efb51c` |
| 20261221090000 | `a2097_exec_sql_sem_usuario_logado` | 2026-12-26 00:54 | `7d71b9878` |
| 20261223090000 | `revoga_exec_sql_de_authenticated` | 2026-12-24 21:21 | `f8f6d2d7d` |
| 20261223100000 | `user_roles_sem_escalacao_de_privilegio` | 2026-12-24 23:47 | `3c51e4261` |
| 20261223110000 | `erp_api_keys_so_manager_admin` | 2026-12-24 23:47 | `3c51e4261` |
| 20261223120000 | `teto_de_expiracao_no_request_password_reset` | 2026-12-24 23:47 | `3c51e4261` |
| 20261223140000 | `n36b_ranking_sem_gamification_settings` | 2026-12-24 23:47 | `3c51e4261` |
| 20261223150000 | `g17b_poda_backup_sem_delete_em_storage` | 2026-12-24 23:47 | `3c51e4261` |
| 20261229120000 | `bx01_agenda_sem_bitrix24` | 2026-12-24 17:41 | `25a10940d` |
| 20261230120000 | `barramento_de_eventos` | 2026-12-24 20:02 | `f61b86c8b` |
| 20261230140000 | `barramento_kit_eventos_0201` | 2026-12-25 13:04 | `1843daa35` |
| 20261231210000 | `pausa_rotinas_de_expurgo` | 2026-12-26 01:01 | `4b58f6145` |

## Como ler

- "Fora do snapshot" não prova "não aplicada". Onze das doze entraram na `main` depois das 19:18 UTC de
  2026-12-24, hora da coleta. Só `20261229120000` (17:41) já estava na `main` naquele momento.
- Para confirmar, comparar de novo com um snapshot gerado depois de 2026-12-26 01:02 UTC, ou conferir o
  job `apply-migrations` do `deploy.yml`.

## Limites

- Só compara **versões**: não detecta arquivo editado depois de aplicado.
- Mudança feita pelo painel ou SQL Editor não entra em `schema_migrations`, então não aparece aqui; para o
  estado real, ver `docs/contexto/supabase/schema.sql`.

## Refazer

```bash
git fetch origin contexto main
diff <(git show origin/contexto:docs/contexto/supabase/migrations.md | grep -o '^| [0-9][0-9]*' | tr -d '| ' | sort) \
     <(git ls-tree --name-only origin/main supabase/migrations/ | sed 's|.*/||; s|_.*||' | sort)
```
