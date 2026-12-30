# Diagnóstico do volume de `error_logs`

## Consultas (somente leitura)

A tabela é grande e um `SELECT` pode estourar o `statement_timeout`: mantenha o filtro por
`created_at` (há índice) e não faça `count(*)` sem janela.

**1. O que está gerando volume (últimos 7 dias).** `occurrences` é a contagem que `src/lib/logger.ts`
agrupa na janela de 60 s; uma linha pode representar várias falhas. A linha com `resumo = true` repete
o total da janela, por isso fica fora da soma de linhas novas, mas entra em `maior_rajada`: quando a
primeira linha já tinha sido gravada, o total só está nela.

```sql
select coalesce(component_name, '(sem componente)') as componente,
       metadata->>'level' as nivel,
       left(regexp_replace(message, '[0-9a-f]{8}-[0-9a-f-]{27}|[0-9]+', '?', 'gi'), 100) as mensagem,
       count(*) filter (where coalesce(metadata->>'resumo', 'false') <> 'true') as linhas,
       max((metadata->>'occurrences')::int) as maior_rajada,
       max(created_at) as ultima
from public.error_logs
where created_at >= now() - interval '7 days'
group by 1, 2, 3
order by linhas desc
limit 20;
```

**2. Volume por dia e linhas sem dono (últimos 31 dias).**

```sql
select date_trunc('day', created_at) as dia,
       count(*) as linhas,
       count(*) filter (where user_id is null) as sem_usuario
from public.error_logs
where created_at >= now() - interval '31 days'
group by 1
order by 1;
```

## Situação conhecida

| Medida | Valor | Fonte |
|---|---|---|
| Linhas (estimativa) | ~594,7 mil | `origin/contexto:docs/contexto/supabase/stats.md`, 2026-12-24 |
| Tamanho total | 1,3 GB de 1,4 GB do banco (heap 1,2 GB, índices 173 MB) | idem |
| Retenção em produção | 30 dias, um `DELETE` único em `purge_old_logs()` | `contexto/supabase/functions/public/purge_old_logs__*.md` |

- A causa do pico histórico (rede recusando chamadas e avisos repetidos) está na etapa 027 de
  `docs/qa/05-PROGRESSO.md`; o agrupamento por janela entrou na etapa 028.
- A migration `20261204010000_f029` tinha baixado a retenção para **14 dias, em lotes de 5.000**; a
  `20261207210000_a477` recriou a função com 30 dias e `DELETE` único. O `RUNBOOK.md` ainda descreve a
  versão de 14 dias. Voltar atrás é migration em produção (decisão do dono).
- As consultas acima **não foram rodadas** na produção ao escrever este documento: o resultado por
  mensagem de hoje é NÃO VERIFICADO.
- `DELETE` não devolve disco ao sistema; só `VACUUM FULL public.error_logs` (trava a tabela, fora do
  horário de uso).
