# Runbook operacional — FAST GRAVAÇÕES v2

> ## Qual é a proteção de dados hoje, em duas linhas
>
> **O que existe:** um backup do banco por dia, feito pelo próprio repositório
> (`.github/workflows/db-backup.yml`, todo dia às 05:17 UTC: dump de `public` +
> `app_private`, guardado por **35 dias** como artefato do GitHub, e um segundo
> job que restaura esse dump num Postgres descartável e confere as contagens).
> Conferido em 09/12/2026 (`gh run list --workflow db-backup.yml`): sucesso em
> 03/12, **falha em 04, 05 e 06/12** (a de 04/12: o pooler do Supabase recusou a conexão) e
> sucesso de novo em 07 e 08/12. Nenhum passo avisa quando o backup falha: quem
> confere é uma pessoa, olhando a aba Actions. Os usuários (`auth`) e as fotos
> (`storage`) **não** entram no dump, então um restore devolve os dados sem
> ninguém capaz de entrar e sem as fotos de evidência.
>
> **O que não existe:** recuperação a um ponto no tempo (PITR). Conferido na
> configuração do projeto `uoujzvpecohinketylud`: `pitr_enabled: false`.
>
> **O que isso significa num incidente:** volta-se ao último backup diário, ou
> seja, **perde-se até cerca de 24 horas** de trabalho da fábrica — ordens de
> serviço, apontamentos de produção, manutenções e fotos do período. Não há como
> voltar para "cinco minutos antes do problema".
>
> Para fechar isso é preciso ligar o PITR no plano do Supabase — é a **etapa 026**
> do plano de QA, tem custo mensal e depende do dono. Quando ligar, atualize estas
> linhas.

Guia de deploy, rollback e restore. Tudo que exige acesso a painel externo
está marcado com **[PAINEL]** — o resto é feito pelo repositório.

## Componentes

| Componente | Onde vive | Como é deployado |
|---|---|---|
| Frontend (SPA Vite) | Vercel (`juca1/fast-gravacoes-v2`) | push na `main` → deploy automático |
| Postgres + Auth + PostgREST | Supabase produção canônica `uoujzvpecohinketylud` (`supabase/ENVIRONMENTS.md`, confirmado pelo owner) | job `apply-migrations` do `deploy.yml` (`supabase db push --include-all`, push na `main`, environment `production`); `supabase db push` manual só como contingência |
| Edge Functions (37 pastas em `supabase/functions/` em 09/12/2026; a contagem muda a cada função nova, confira com `ls supabase/functions`) | mesmo projeto Supabase `uoujzvpecohinketylud` | job `deploy-edge-functions` do `deploy.yml` (push na `main`); `supabase functions deploy` só como contingência |
| Crons | **Versionados no repositório: 29 migrations chamam `cron.schedule`, agendando 16 jobs distintos** (conferido em 23/12/2026 com `git grep -l cron.schedule origin/main -- supabase/migrations`, que devolve 29 arquivos): `archive-finished-jobs-daily`, `auto-promote-jobs-fallback`, `auto-reassign-packaging-30min`, `backup-retention-weekly`, `backup-scheduler-daily`, `cron-cleanup-daily`, `dispatch-pending-push-every-minute`, `manutencao-poda-leituras-simuladas`, `operator-achievements-daily`, `purge-cron-run-details-daily`, `purge-old-logs-daily`, `refresh-machine-health-metrics`, `rollup-cron-p95-daily`, `tpm-maintenance-notifications-daily`, `tpm-notifications-every-hour`. A lista anterior ("10 agendamentos", conferida em 02/12/2026) ficou desatualizada: `snapshot-cron-health-15min`, `cron-alert-email-every-30min`, `health-monitor-every-5min` e `metrics-collector-every-5min` ainda aparecem naquele texto mas não são agendados por nenhuma migration atual. O estado real em produção (nomes, `schedule` e `active` de `cron.job`) deve ser conferido no painel; o repositório é a fonte do que é versionado. | migrations (`cron.schedule`) |
| DB Webhooks | painel **[PAINEL]** | Supabase Dashboard → Database → Webhooks |

Os gatilhos de cada function estão em `supabase/functions/REGISTRY.md` (introduzido no PR #80).

## Deploy normal

1. PR aprovado + CI verde → merge na `main`. A Vercel deploya sozinha.
2. Se o PR tem `supabase/migrations/`, o job `apply-migrations` do `deploy.yml`
   (`supabase db push --include-all`) aplica sozinho após o merge. Só se o
   workflow estiver parado, em contingência e com autorização do dono:
   ```bash
   supabase link --project-ref uoujzvpecohinketylud
   supabase db push            # aplica só migrations novas, em ordem
   ```
3. Se o PR mexe em `supabase/functions/<nome>`, o job `deploy-edge-functions` do
   `deploy.yml` publica após o merge; manualmente (contingência):
   ```bash
   supabase functions deploy <nome>
   # ou todas: supabase functions deploy
   ```
4. Verificar: `health-check` no painel + smoke manual da página tocada.

**Regra:** migration NUNCA vai sozinha. Deploy do código que depende dela
vem junto (mesma janela), senão o front chama RPC/coluna inexistente.

## Rollback

### Frontend (rápido, ~1 min) **[PAINEL]**
Vercel Dashboard → Deployments → ⋮ no deploy anterior → **Redeploy**.
Sem rebuild, volta o artefato anterior imediatamente.

### Frontend (via git)
```bash
git revert <sha-do-merge> && git push origin main
```

### Edge function
```bash
git checkout <sha-anterior> -- supabase/functions/<nome>
supabase functions deploy <nome>
```

### Migration
Migrations são forward-only: o rollback é uma **migration nova** que
desfaz (ex.: `DROP FUNCTION`/`ALTER` reverso). Nunca editar migration já
aplicada, nunca `db reset` em produção.

## Backup e restore

Sem PITR automático confirmado no projeto canônico. Backup e restore drill
são automatizados pelo workflow **`.github/workflows/db-backup.yml`**
(etapa pós-auditoria 2026-11-28, ver `docs/auditorias/`):

- **Backup diário** (cron `17 5 * * *` + `workflow_dispatch`): `supabase db
  dump` de `public,app_private` (schema + dados, exceto os dados de
  `error_logs` — log descartável, não vale o espaço). Sobe como artifact
  do GitHub Actions (retenção 35 dias), fora do Supabase.
- **Restore drill em TODA execução**, não só trimestral: um job separado
  sobe um Postgres 17 descartável no próprio runner, aplica o dump e
  confere a contagem de `jobs` contra o snapshot tirado de produção no
  momento do backup. Se não bater, o workflow falha.
  O drill prova só que o dump restaura e que os dados batem; ele **não** aplica
  `supabase/migrations`, então não prova que as migrations reconstroem o schema do zero.
- A function `backup-scheduler` é a segunda camada, complementar e **em uso**:
  roda todo dia às 06:30 UTC (job `backup-scheduler-daily`, migration
  `20261203270000_f116_agendar_backup.sql`) e sobe JSON por tabela em
  `storage.buckets.backups` (privado), registrando `backup_id`,
  `tables_backed_up`, `storage_path` e `truncated_tables` em `backup_logs`.
  Cobre 5 tabelas de negócio (`jobs`, `profiles`, `machines`,
  `lot_quality_inspections`, `maintenance_records`); **não** cobre schema,
  funções, grants nem `error_logs` — para isso existe o dump acima. Se `jobs`
  divergir entre os dois, o dump é a fonte da verdade.
  Não tem retenção automática: os arquivos antigos em `backups/` e as linhas
  de `backup_logs` precisam ser podados quando a etapa 063 for fechada.

Rodar fora do horário: Actions → DB Backup → Run workflow. O resultado
(contagens, tamanho do dump) fica no step summary e nos artifacts do run —
não precisa de arquivo manual em `docs/operacoes/drills/`.

**Metas:** RPO ≤ 24h (backup diário) | RTO ≤ 2h (restaurar o artifact mais
recente num Postgres novo + redeploy do front/functions).

**Fora do escopo deste workflow:** PITR do Supabase e os schemas internos
da plataforma (`auth`, `storage`, `extensions`) — decisão de custo do
dono, não dado de negócio que este repo controla.

## Admin perdeu o segundo fator (MFA) ? break-glass

`user_roles` e as demais tabelas de escrita exigem `aal2` no token
(migration `20260910120000_user_roles_writes_require_aal2`). Quem perde o
celular autentica com a senha, fica em `aal1` e **nao consegue escrever em
lugar nenhum** ? inclusive em `user_roles`, que daria o papel a outra pessoa.
Por isso nao existe saida pelo proprio usuario: a recuperacao e feita por
outro admin ja verificado.

**Pelo sistema (caminho normal):** outro `admin`, `coordinator` ou `manager`,
autenticado com o proprio segundo fator, abre **Configuracoes > Usuarios**,
clica no escudo cortado do usuario travado e digita `REDEFINIR`. A senha dele
e conferida de novo (reautenticacao) e a edge function `admin-reset-mfa`
remove os fatores TOTP. A pessoa entra so com a senha e cadastra o autenticador
novo em **Configuracoes > Seguranca**.

**Recusas que a funcao aplica** (todas verificadas no servidor, nao no front):

| Situacao | Resposta |
|---|---|
| Chamador sem papel admin/coordinator/manager | 403 `PAPEL_INSUFICIENTE` |
| Chamador em `aal1` (nao verificou o proprio MFA) | 403 `AAL2_NECESSARIO` |
| Chamador tentando limpar o proprio MFA | 400 `ALVO_E_CHAMADOR` |
| E-mail sem usuario | 404 `ALVO_INEXISTENTE` |

**Ultimo recurso ? nao ha nenhum admin com MFA ativo.** Nesse caso a
recuperacao e manual, pelo painel do Supabase (projeto `uoujzvpecohinketylud`):
Authentication > Users > usuario > campo MFA. Depois de recuperar, um admin
deve entrar em Configuracoes > Seguranca e recadastrar o fator.

## Incidentes comuns

| Sintoma | Provável causa | Ação |
|---|---|---|
| Página em branco pós-deploy | CSP bloqueou recurso novo | console do browser → diretiva violada → ajustar `vercel.json`/`index.html` |
| Login não abre (lockout) | `check-login-lockout` consulta `login_lockouts` por e-mail/IP | expirar o lock: `UPDATE login_lockouts SET locked_until = now() - interval '1 minute' WHERE identifier = lower('<email>') AND identifier_type = 'email';` Para lock por IP, usar `identifier = '<ip>' AND identifier_type = 'ip'`. |
| Função 401 do nada | `verify_jwt` vs. chamador sem JWT | conferir `config.toml` + quem invoca (REGISTRY.md) |
| Cron não rodou | os agendamentos vêm das migrations (`cron.schedule`) e ficam em `cron.job` | conferir `docs/contexto/supabase/cron.md` e `cron-runs.md` (branch `contexto`) e a migration que cria o job; o painel só serve para ajuste ad hoc **[PAINEL]** |
| Dados sumindo da tela | query passou de 1000 linhas (cap PostgREST) | usar `fetchAllRows` (`src/lib/fetchAllRows.ts`) |
| Cliente diz que o rastreio "não encontra o pedido" | etapa 025: o portal exige o número **e** o código de verificação (4 últimos caracteres do id, impresso na OS) ou o código da transportadora | conferir se a OS/etiqueta mostra o código e se o número digitado é idêntico ao da OS |
| Rastreio retorna `limite_excedido` | mais de 60 consultas em 10 min no endpoint `public_tracking` (contador em `rate_limit_logs`, global, não por IP) | `DELETE FROM rate_limit_logs WHERE endpoint = 'public_tracking' AND created_at < now() - interval '10 minutes';` — o limite por IP é o de borda do Supabase (rate limit de API no painel), pois o gateway não repassa o IP à função |
| `error_logs` enorme (banco sem espaço) | etapa 029: o `purge_old_logs` (cron 03:15) apaga o que tem mais de **14 dias**, em lotes de 5.000 com orçamento de 90 s por execução — para encolher mais rápido, rodar `cron.job_run` do mesmo job quantas vezes precisar (o cron é idempotente), **nunca** um `DELETE` único (estoura o `statement_timeout` de 2 min e desfaz tudo) | o `DELETE` devolve as páginas mas não devolve o disco: para devolver o espaço, `VACUUM FULL public.error_logs;` fora do horário de pico (trava a tabela enquanto roda) |
