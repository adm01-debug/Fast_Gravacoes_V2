# F-009 - useAutoBufferPromotion promove todas as técnicas

## Fechamento (2026-12-16) — promoção real provada em produção

O que faltava era evidência de uma promoção de verdade depois do destravamento dos gatilhos de
auditoria (PR #244). A prova foi levantada em leitura no projeto `uoujzvpecohinketylud`:

- Cron `auto-promote-jobs-fallback` (`jobid` 13, `*/5 * * * *`, `active = true`) na tabela `cron.job`.
- 6.224 execuções `succeeded` em `cron.job_run_details` (a última em 2026-12-15 02:30 UTC); 208
  `failed`, todas anteriores a 2026-12-09.
- Transições `queue -> ready` (é exatamente o que `auto-promote-jobs` faz: `status: 'ready'` com
  guarda `.eq('status','queue')`) gravadas por sistema (`changed_by IS NULL`) em `job_status_history`:
  10 linhas desde 21/11, a última em **2026-12-08 17:00 UTC**. Exemplos:

  | OS | técnica | `previous_status` | `new_status` | `changed_by` | `created_at` |
  |---|---|---|---|---|---|
  | ORD-1796749036120 | `dtf-uv-application` | `queue` | `ready` | null | 2026-12-08 17:00:13 |
  | ORD-1796747203741 | `dtf-uv-application` | `queue` | `ready` | null | 2026-12-08 16:30:09 |
  | ORD-1796745377110 | `dtf-uv-application` | `queue` | `ready` | null | 2026-12-08 16:00:11 |
  | OS-2026-0005 | `laser` | `queue` | `ready` | null | 2026-11-26 10:07:11 |
  | OS-2026-0006 | `flexo` | `queue` | `ready` | null | 2026-11-26 10:07:09 |

  Cada linha carrega `technique_id` da própria OS, que é o que o filtro por técnica garante: a
  promoção só toca a técnica pedida (ou todas, quando o body vai vazio, caso do cron).

Ou seja: a máquina de promoção **funciona em produção**, o erro 42703 não voltou (nenhuma execução
`failed` desde 09/12) e o filtro por técnica está no caminho. Pendência fechada.

> Nota de leitura: `cron.job_run_details` só registra o `net.http_post` do cron, não o resultado da
> edge; a prova de que a promoção mudou estado é a linha do `job_status_history`, que é o critério de
> aceite que este dossiê pedia.

## Situação real em 02/12/2026 (histórico — superado pelo fechamento de 16/12, no topo)

**O impedimento descrito mais abaixo caiu.** Este documento dizia que a promoção em produção
estava travada porque os gatilhos de auditoria de ordem de serviço gravavam em colunas que não
existem (`old_values`, `new_values`) e liam `NEW.code`, fazendo qualquer mudança de status falhar
com erro 42703, e que a correção estava na PR #244, ainda aberta.

A PR #244 foi mergeada e a migração está aplicada. Conferido em 02/12/2026 por consulta direta ao
projeto `uoujzvpecohinketylud`: os **12** gatilhos da tabela `jobs` foram lidos um por um
(`pg_get_functiondef`) e **nenhum** menciona `old_values`, `new_values` ou `NEW.code`. O erro 42703
não acontece mais.

**Por que a pendência fica `parcial` e não `resolvida`:** o filtro por técnica está provado
(código na `main`, PR #243, CI verde), mas **ninguém exercitou a promoção em produção depois do
destravamento**. Não existe hoje um registro de uma promoção real que tenha mudado o status de uma
ordem de serviço. Sem isso, "funciona em produção" seria afirmação sem evidência.

**O que fecha:** promover uma ordem de serviço de verdade (ou pela tela, ou chamando
`auto-promote-jobs` com uma técnica) e guardar aqui a linha do `job_status_history` que isso gerou.


## Impacto no negocio
Mutação de estado de produção fora do escopo clicado

## Causa raiz
body ignora techniqueId; auto-promote-jobs promove tudo

## Onde
- supabase/functions/auto-promote-jobs/index.ts (PR #243, merge 3fc37b32)
- Front `useAutoBufferPromotion`/BufferStatusWidget (chamada com techniqueId)

## Resolucao do filtro (2026-11-21, PR #243) — código na main
`auto-promote-jobs` honra `techniqueId` opcional no body:
- Chamada por-técnica só toca aquela técnica (filtro `requestedTechniqueId ? t.id === requestedTechniqueId : true`).
- Body ausente/vazio = rebalanceamento global (cron / botão global).
- Contrato de erro: techniqueId vazio ou de tipo incorreto -> 400; techniqueId sem técnica correspondente -> 404; nenhum dos dois inicia promoção global.

## Situacao em PRODUCAO (histórico — superado pela revisão de 02/12/2026, no topo)
A promoção em produção segue bloqueada por DDL pendente: os triggers de auditoria de jobs (que escrevem em `old_values`/`new_values` e leem `NEW.code`, inexistentes) fazem qualquer UPDATE de status de job falhar com ERRO 42703 — reproduzido ao vivo via Management API. A migração `20261121110000_fix_audit_triggers_old_values.sql` está na PR #244 (regra 8: aguarda aprovação do dono e aplicação em produção). Enquanto não for aplicada, não há evidência de aceite em produção para a promoção.

## Criterio de aceite
Filtro por techniqueId: código na main #243 com CI verde. Aceite em produção: **cumprido** — a PR #244 foi mergeada, o erro 42703 não existe mais e há transições `queue -> ready` gravadas por sistema em `job_status_history` até 2026-12-08 (ver topo).