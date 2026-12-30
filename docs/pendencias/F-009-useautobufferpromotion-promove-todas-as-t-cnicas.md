---
tipo: pendencia
id: F-009
titulo: useAutoBufferPromotion promove todas as técnicas
prioridade: P1
status: parcial
revisado_em: 2026-12-02
fonte: BALANCO-DOCS-2026-10-28.md (secao C)
resolvida_em: 2026-11-21
pr: adm01-debug/Fast_Gravacoes_V2#243
merge_commit: 3fc37b32
---

# F-009 - useAutoBufferPromotion promove todas as técnicas

## Situação real em 02/12/2026 (revisão desta pendência)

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
Filtro por techniqueId: código na main #243 com CI verde. Aceite em produção: **pendente de uma promoção real** — a PR #244 já foi mergeada e o erro 42703 não existe mais (ver topo).