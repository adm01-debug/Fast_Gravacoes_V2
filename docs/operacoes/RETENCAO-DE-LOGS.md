# Política de retenção de logs e dados operacionais

Tabelas que crescem para sempre degradam queries e backups. Regra geral:
log de segurança/telemetria tem retenção curta; dado de negócio
(jobs, lotes, manutenção) NUNCA é apagado por rotina — só via purge
manual do `cron-cleanup` (arquivação de jobs antigos).

## Implementado: `purge_old_logs()` — migration `20261002130000_csp_reports_retention.sql`

A function `purge_old_logs()` (SECURITY DEFINER, `REVOKE EXECUTE` de anon/
authenticated/PUBLIC, `GRANT` só para service_role) é agendada
**versionada** via `pg_cron` como `purge-old-logs-daily` (`15 3 * * *`),
chamada direto em SQL — não depende de HTTP/JWT. Cobertura real:

| Tabela | Retenção | Observação |
|---|---|---|
| `rate_limit_logs` | 7 dias | DELETE `< created_at - 7d` |
| `login_audit` | 90 dias | DELETE `< created_at - 90d` |
| `security_events` | 180 dias | DELETE `< created_at - 180d` |
| `webhook_logs` | 30 dias | DELETE `< created_at - 30d` |
| `error_logs` | 14 dias | DELETE `< created_at - 14d` (era 30d; encurtado em `20261231093000_retencao_error_logs_14_dias.sql` — a tabela era 1,3 GB de um banco de 1,4 GB) |
| `geo_blocking_logs` | 60 dias | DELETE `< created_at - 60d` |
| `push_notifications` | 60 dias | só `status IN ('sent','delivered','failed')` |
| `query_telemetry` | 14 dias | DELETE `< created_at - 14d` |
| `telemetry_traces` | 14 dias | DELETE `< created_at - 14d` |
| `edge_health_history` | 30 dias | DELETE `< captured_at - 30d` |
| `csp_violation_reports` | 14 dias | condicional (`to_regclass`) — tolerante a ambientes sem a tabela |
| `blocked_ips` | não expira | — |

> **Conferido em produção em 02/12/2026:** o agendamento `purge-old-logs-daily`
> (`15 3 * * *`) existe, está **ativo** e chama `purge_old_logs`; a função em
> produção apaga exatamente as janelas da tabela acima. Entre os agendamentos
> SQL puros do banco, esse é o único que faz retenção de log — os crons de
> `security_events`/`login_audit` são da Edge Function citada abaixo.
>
> A Edge Function `cleanup-security-logs` faz purge próprio sobre
> `security_events`/`login_audit` com janelas mais curtas e é também quem marca
> `unblocked_at` em `blocked_ips` quando `expires_at` passa (o `purge_old_logs()`
> não toca nessa tabela). Exige só `x-cron-secret` (o segundo cadeado `CRON_API_KEY` saiu: nunca foi provisionado).
> **Ela tem agendamento versionado**: o job `cleanup-security-logs-daily` é
> criado pela migration `20261204040000_f063_cron_rotinas_orfa.sql` às 06:00
> UTC (etapa 063). Só é agendado quando `cron_secret` existe em
> `app_private.runtime_config` — em ambiente sem esse secret a função
> responde 401 e a limpeza não roda. Confirme o estado real com
> `SELECT jobname, schedule, active FROM cron.job WHERE jobname = 'cleanup-security-logs-daily'`.
>
> Isso vale para os crons de rotina em geral: a fonte de verdade é
> `supabase/migrations/` (ver `supabase/functions/REGISTRY.md`, seção
> “Crons versionados vs. painel”). A contagem de jobs no painel muda a cada
> etapa, então não use número fixo como referência.

## As quatro tabelas que cresciam sem limite — **FEITO** (A.4.77, 06/12)

| Tabela | Risco | Retenção | Coluna de referência |
|---|---|---|---|
| `audit_log` | trilha de auditoria de negócio — cresce rápido | 12 meses (LGPD/forense) | `created_at` |
| `job_status_history` | trilha viva por job | **sem corte definido** | `created_at` |
| `machine_health_metrics` | série temporal | 12 meses | `calculated_at` |
| `webhook_deliveries` | cresce com ERP | 90 dias, **só entrega resolvida** (`entregue`/`falhou`) | `created_at` |

Implementado em `supabase/migrations/20261207210000_a477_retencao_de_quatro_tabelas.sql`,
que reescreve `purge_old_logs()` somando `audit_log`, `machine_health_metrics` e
`webhook_deliveries`.

**`job_status_audit` ficou de fora de propósito.** Desde a etapa 108 ela é
descontinuada e congelada (`20261204091000_f108_f205_f207_uma_trilha_de_os.sql:46-50`):
o trigger que escrevia saiu, as linhas antigas foram preservadas como histórico e
a tabela virou somente leitura. Apagar por idade destruiria exatamente o que a etapa
108 quis guardar. O histórico vivo é `job_status_history`, e esse **não** tem corte
definido pelo dono — quando definirem, entra aqui. Não há cron novo: o job
`purge-old-logs-daily` (03:15 UTC, `SELECT public.purge_old_logs()`) já é versionado em
`20261002130000_csp_reports_retention.sql`.

Dois cuidados que a migration documenta e trata:

- **`audit_log` é append-only.** O trigger `audit_log_no_delete`
  (`20260421004919:64-66`) levanta `42501` em qualquer DELETE. A retenção desliga o
  trigger só dentro da transação da função e religa antes de sair; se o DELETE falhar,
  o trigger volta no bloco `EXCEPTION` e a purga das outras tabelas continua.
- **`webhook_deliveries` com entrega viva não se apaga.** Linhas `pendente` ou
  `tentando` ficam, senão a fila perderia trabalho em andamento.

Pendente fora do escopo (continua como sugestão): *rollup* mensal de
`machine_health_metrics` antes de apagar o detalhe diário — hoje a tabela é consolidada
por período em `period_start`/`period_end`, então o dado mensal já é a própria linha.
