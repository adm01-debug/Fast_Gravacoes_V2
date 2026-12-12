# Post-mortem — Postgres fora por disco cheio (2026-12-12)

Projeto: `Fast_Gravacoes_V2` (`uoujzvpecohinketylud`, ca-central-1) · org `Promo | Aquarella` (plano **free**).

## Sintoma

- `main` parou de publicar: o job `Validate Supabase Target (dry-run)` do `deploy.yml` falha em
  `Validate canonical target and pending migrations`.
- Aplicação no ar mas sem banco: toda consulta responde `503`
  `{"code":"PGRST002","message":"Could not query the database for the schema cache. Retrying."}`.

## Diagnóstico (evidência)

| Verificação | Resultado |
| --- | --- |
| `GET /v1/projects/{ref}/health` | `db`, `auth`, `rest`, `storage` = `UNHEALTHY`; `realtime` = `ACTIVE_HEALTHY` com `db_connected: false` |
| `GET /v1/projects/{ref}/config/disk/util` | `fs_size_bytes = fs_used_bytes = 2.077.073.408`, `fs_avail_bytes = 0` |
| `GET /v1/projects/{ref}/readonly` | `connect ECONNREFUSED ...:5432` |
| log do CI | `failed to connect to postgres: ... Connection terminated unexpectedly` |
| pooler Supavisor (5432 e 6543) | `FATAL: (EAUTHQUERY) authentication query failed: connection to database not available` |
| log do projeto | `ACTIVE_HEALTHY` (status cacheado; não reflete o Postgres) |

Causa: **o volume de 2 GB do Postgres está com 0 bytes livres**, então o processo não sobe. Não é rede, não é
senha, não é pausa de projeto inativo.

## O que foi tentado

- `POST /v1/projects/{ref}/restart` → `200`, mas o disco continua com 0 bytes e o Postgres não sobe.
- `POST /v1/projects/{ref}/config/disk` com `size_gb: 8` → `402 entitlement_required`:
  *"Modify disk is not available on the Free Plan or if spend cap is enabled."*
- Autoscale de disco não configurado (`growth_percent`, `min_increment_gb`, `max_size_gb` = `null`).
- Backups listados: `0` — não há PITR nem restore point para usar como saída.

## Saída necessária (decisão do dono)

1. **Upgrade para plano Pro** na org `ociubxjrvookukkejdfm` (US$ 25/mês) — habilita
   `instances.disk_modifications`; com isso o disco sobe para 8 GB, o Postgres reinicia e o deploy da `main`
   volta a rodar a cadeia de migrations.
2. Alternativa sem upgrade: abrir chamado no suporte Supabase pedindo expansão/limpeza do volume do projeto.

## Prevenção (fazer depois que o banco voltar)

- Configurar **autoscale de disco** (`/config/disk/autoscale`) para não repetir o incidente.
- Medir o que encheu o volume e cortar na origem (`audit_logs`, filas, WAL de slot de replicação órfão) —
  a migration de `20261212` já cria as colunas ausentes; o consumo de disco precisa de `VACUUM`/retenção.
- Alerta de `fs_avail_bytes` abaixo de 20% (hoje ninguém é avisado: o sintoma só apareceu no deploy).

## Segunda tentativa de recuperação (12/12, 15:13–16:00)

Revalidado que o bloqueio persiste e que não existe saída pela API de gerenciamento:

| Ação | Resultado |
| --- | --- |
| `GET /health?services=db,rest,auth` | os três `UNHEALTHY` (status do projeto continua `ACTIVE_HEALTHY`) |
| conexão pelo pooler IPv4 (`aws-0-ca-central-1`, 5432) | `FATAL: (EAUTHQUERY) … connection to database not available` — o host direto `db.*` só resolve IPv6 |
| `POST /config/disk` com o próprio estado atual (2 GB, gp3, 3000 IOPS) | `400`: 2 GB gp3 aceita no máximo 500 IOPS/GB = 1000, abaixo do mínimo 3000 — **o resize só é aceito a partir de ~6 GB** |
| `POST /restart` | `200`; 75 s depois `db`, `rest` e `auth` seguem `UNHEALTHY` |
| `POST /pause` → aguardar → `POST /restore` | pausa ficou ~10 min em `PAUSING`; `restore` recusado (`Project is pausing`); o projeto voltou sozinho a `ACTIVE_HEALTHY` **sem** restore e o pooler continua sem banco |
| `GET /analytics/endpoints/logs` (`logs.all` agora `410`) | `{"error":"Backend error!"}` — a telemetria também está fora, não há log novo para ler |

Nenhuma dessas ações altera dados: o volume permanece intacto. Conclusão inalterada — **plano Pro (ou
chamado no suporte) é o único caminho**; reiniciar/pausar não resolve volume cheio.