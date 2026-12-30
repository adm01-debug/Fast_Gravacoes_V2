# Indicadores de serviço (SLI) e severidade de incidentes

As metas e os níveis abaixo são **proposta**: valem depois que o dono aprovar. As fontes já existem.

## SLIs

| SLI | Como medir (fonte que já existe) | Meta proposta |
|---|---|---|
| Disponibilidade do backend | % de coletas `status = 'pass'` em `edge_health_history` (cron `health-monitor-every-5min`; retenção 30 dias) | ≥ 99,5 % no mês |
| Latência do health check | p95 de `edge_health_history.latency_ms` | < 2 s |
| Consultas lentas | linhas `slow`/`very_slow` em `query_telemetry` (retenção 14 dias) | sem crescimento semana a semana |
| Rotinas agendadas | jobs com falha ou silenciosos em `cron_health_history` / `cron-runs.md` | zero por mais de 2 h |
| Erros do app | linhas novas em `error_logs` por dia (ver `DIAGNOSTICO-ERROR-LOGS.md`) | sem salto acima do dobro da média de 7 dias |
| Backup | run diário de `db-backup.yml` com restauração verificada | 100 % dos dias; RPO ≤ 24 h, RTO ≤ 2 h |

## Onde olhar

- `/admin/monitoring` (coordenação e gerência): violações de acesso, erros, logins falhos e saúde dos
  crons. O cartão de consultas lentas não serve para o SLI: filtra `severity` `warn`/`critical`
  (`useMonitoringData.ts`), e o app grava `slow`/`very_slow`/`error`.
- `/admin/telemetria`: telemetria de consultas e erros.
- Branch `contexto`: `cron-runs.md`, `stats.md`, `advisors.md`.

## O que avisa sozinho

| Aviso | Quem gera | Chega onde |
|---|---|---|
| Cron falhando ou silencioso | `cron-alert-email` (a cada 30 min, janela de 2 h) | e-mail e central de notificações de coordenação e gerência |
| Backend degradado | `health-monitor` (a cada 5 min) | `security_events`; Sentry só se `SENTRY_DSN` estiver configurado |
| Falha de backup ou de workflow | job `notify-failure` | issue com rótulo `falha-ci` |

`health-monitor` não manda e-mail nem push por conta própria: degradação depende de alguém olhar.

## Severidade

| Nível | Quando | Primeira resposta (proposta) | Ação |
|---|---|---|---|
| SEV1 | fábrica parada (login, OS ou apontamento), perda ou vazamento de dado | imediata, chamar o dono | rollback (`RUNBOOK.md`), depois causa raiz |
| SEV2 | função importante quebrada com contorno manual (TPM, portal do cliente, push); backup falhando 2 dias | no mesmo dia útil | correção em PR |
| SEV3 | defeito localizado, relatório ou rotina atrasada | até 3 dias úteis | entra na fila |
| SEV4 | cosmético ou melhoria | sem prazo | backlog |

Em SEV1 e SEV2, registrar na issue: início, impacto, o que foi feito e a causa.
