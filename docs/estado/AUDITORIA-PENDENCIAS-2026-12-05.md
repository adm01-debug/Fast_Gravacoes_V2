# Auditoria de pendências catalogadas × implementação — 2026-12-05

> **Histórico de varredura, não estado vigente.** Os 779 itens `- Falta:` deste arquivo foram levantados
> contra a `main` de 2026-12-05. Parte deles já foi implementada depois e o texto descreve o estado daquele
> dia, não o de hoje. Antes de "corrigir" qualquer linha, confira o código na `main` atual.
>
> Contrapontos medidos em 2026-12-12 (evidência `arquivo:linha`):
> - "Histórico e Otimizar sem onClick" (linhas 622 e 1038-1048): hoje `src/pages/EfficiencyDashboard.tsx:125`
>   troca de aba e `:129` chama `handleOptimizeAll()`.
> - "BIComparisonView sem consumidor" (linha 1002): é renderizado por `src/pages/BIDashboard.tsx:360`.
> - "`useMachineDowntime` sem consumidor / falta tela de parada de máquina" (linha 883): existe em
>   `src/components/machines/MachineDowntimeTab.tsx:30`.
> - "Página `/code-quality` com literais hardcoded" (linha 1058): a página não existe na `main`; sobrou
>   apenas `src/test/codeQualityPanel.test.ts`.
> - Varredura de símbolos em 2026-12-12: **0** hooks/consts/funções exportados em `src/` sem referência
>   externa fora de testes, ou seja, não há feature criada e nunca ligada.
>
> Recortes vigentes: `docs/estado/REVERIFICACAO-2026-12-10.md`, `docs/estado/REVERIFICACAO-2026-12-11.md` e
> `docs/estado/ORFAOS-2026-12-12.md`. O que depende de DDL segue no bloqueio do banco
> (`docs/estado/BLOQUEIO-BANCO-2026-12-05.md`).


**Commit auditado:** `a9594c30` (`main`) · **Banco:** snapshot `origin/contexto` de 2026-12-04 23:11 UTC · **Base:** `docs/estado/BALANCO-DOCS-2026-11-29.md` (2.092 entradas, commit `0292a5e`), revalidado contra o código de hoje, o snapshot de produção, as 41 PRs abertas e as 110 branches remotas.

**Método:** 10 auditores em paralelo (9 por domínio + 1 para plano de QA, PRs e branches). Itens cuja evidência não mudou desde `0292a5e` foram conferidos por amostragem. Os 39 achados mais graves passaram por verificação adversarial: 38 confirmados, 1 refutado na letra (F-007: não é "só /energy", mas só 2 permissões têm efeito). Marcadores dos docs (`[x]`, "resolvida") não foram aceitos como prova.

## Resumo

1.239 problemas distintos (2.092 entradas sem duplicatas) → **≈1.070 pendentes**.

| Situação | Qtde |
|---|---|
| Planejado e nunca iniciado | 502 |
| Iniciado e abandonado (parcial, componente sem uso, PR parada) | 394 |
| Paralisado aguardando o dono (chave, custo, aprovação de DDL) | 134 |
| Implementado errado (doc diz "feito", código não cumpre) | ~33 |
| Achados novos fora do inventário (auditoria 28/11 + 3 novos) | 13 |
| Corrigido desde 28/11 | 165 |
| Falso positivo | 15 |

| Lote | Domínios | Únicos | Corrig. | Não inic. | Parcial/aband. | Paralis. dono | Impl. errado | Falso pos. |
|---|---|---|---|---|---|---|---|---|
| 1 | A.1–A.3 Plataforma, OS, Kanban | 96 | 20 | 54 | 16 | 5 | 1 | 0 |
| 2 | A.4–A.5 Manutenção, estoque | 92 | 13 | 29 | 21 | 19 | 10 | 0 |
| 3 | A.6–A.8 Rastreio, embalagem, operadores | 85 | 22 | 39 | 4 | 18 | 1 | 1 |
| 4 | A.9–A.10 Indicadores, notificações | 132 | 31 | 51 | 35 | 12 | 2 | 1 |
| 5 | A.11–A.14 IA, docs, integrações, relatórios | 101 | 14 | 46 | 32 | 7 | 1 | 1 |
| 6 | A.15–A.17 Login, segurança, admin (+F-001..F-016) | 97 | 9 | 18 | 40 | 21 | 7 | 2 |
| 7 | A.18–A.19 Navegação, a11y, PWA | 272 | 34 | 130 | 105 | 1 | 2 | 0 |
| 8 | A.20–A.21 Banco, Edge Functions | 84 | 2 | 44 | 12 | 19 | 4 | 3 |
| 9 | A.22–A.25 Testes/CI, deploy, docs, graphify | 280 | 20 | 91 | 129 | 32 | 1 | 7 |

## Críticos confirmados (verificação adversarial)

- Deploy de produção falhando desde 04/12 (8 runs, `failed to connect to postgres`); último sucesso 02/12.
- 5 migrations aplicadas em produção que não estão na `main` (20261130090000, 20261130091000, 20261202144500, 20261203120000, 20261203140000); versão 20261204010000 duplicada entre #451 e #450/#493.
- Gate de RLS do CI sempre passa (`ci.yml:594`, `| tee` sem pipefail).
- Fotos de produção não abrem (`ProductionPhotos.tsx:80,93` usa caminho como URL).
- 12 funções SECURITY DEFINER executáveis por `anon`; `anon` com DELETE/UPDATE/TRUNCATE em todas as tabelas `public`.
- Aprovação de manutenção aceita aprovador vindo da tela (sem `auth.uid()`).
- Transição de status de OS validada só no front.
- F-002, F-016 marcados resolvidos e não estão; etapas 023, 194, 276, 286, 296 marcadas feitas sem cumprir o critério.

Detalhe item a item, com evidência arquivo:linha, nas seções abaixo (uma por lote) e na verificação adversarial ao final.

---

# d01 — A.1 (Plataforma), A.2 (Produção/OS), A.3 (Planejamento/Kanban) — revalidação em a9594c30 (2026-12-04)

Fonte: docs/estado/BALANCO-DOCS-2026-11-29.md linhas 137–852 (144 entradas). Snapshot do banco: origin/contexto (cron.md, storage.md, realtime.md, policies.md, triggers.md, stats.md, cron-runs.md).

Duplicatas agrupadas (contadas uma vez): grupo indicado entre colchetes.

## Contagem (problemas únicos; entre parênteses, entradas brutas)

| Categoria | A.1 | A.2 | A.3 | Total |
|---|---|---|---|---|
| CORRIGIDO | 6 (13) | 9 (11) | 5 (6) | 20 (30) |
| NAO_INICIADO | 14 (25) | 26 (38) | 14 (21) | 54 (84) |
| PARCIAL_ABANDONADO | 2 (2) | 11 (17) | 3 (5) | 16 (24) |
| PARALISADO_DONO | 4 (4) | 1 (1) | 0 (0) | 5 (5) |
| IMPLEMENTADO_ERRADO | 0 (0) | 1 (1) | 0 (0) | 1 (1) |
| FALSO_POSITIVO | 0 (0) | 0 (0) | 0 (0) | 0 (0) |
| **Total** | 26 (44) | 48 (68) | 22 (32) | 96 (144) |

## CORRIGIDO

- #2 A.1 L143 Persistir o caminho do arquivo em vez da URL assinada de 30  [STO01] — src/lib/storage.ts:24-44 devolve path; chamadores gravam upload.path; migration 20261129250000 aplicada
- #3 A.1 L147 Limite de tamanho e MIME nos 4 buckets — contexto storage.md: 10/20 MB + MIME nos 4 buckets
- #4 A.1 L151 Religar a publicação realtime das tabelas assinadas [RT] — contexto realtime.md: 26 tabelas; todas as 25 assinadas em src estão publicadas
- #5 A.1 L155 Remover ou trocar por refetchInterval as assinaturas sem pub [RT] — idem RT (comm código×publication sem faltas)
- #6 A.1 L159 Resolver o nome do canal fora do efeito em useRealtimeChanne — src/lib/realtimeChannel.ts:90-101 resolvedName no render
- #11 A.1 L179 Comprimir fotos antes do upload e enviar em paralelo — ProductionRegistrationModal.tsx:155-156 compressImage + mapComLimite(3); MaintenanceExecutionModal.tsx compressImage
- #17 A.1 L203 F-013 upload verificado em produção — contexto stats.md Storage: production-photos com 3 objetos (upload funciona em produção)
- #18 A.1 L207 F-013 evidência salva como URL assinada que expira [STO01] — dup STO01
- #21 A.1 L224 Tempo real do sistema nao funciona: so 2 das 15 tabelas assi [RT] — dup RT
- #22 A.1 L229 Camada realtime morta: tabelas assinadas fora da publication [RT] — dup RT (password_reset_requests agora publicada)
- #23 A.1 L234 STO-01 — fotos/evidências gravadas como link assinado que ex [STO01] — dup STO01
- #24 A.1 L239 STO-01 — link assinado de evidência/foto de produção expira  [STO01] — dup STO01 (packagingService.ts:211-219 grava path)
- #44 A.1 L349 A0092 [STO01] — dup STO01
- #47 A.2 L366 Separar a chave de cache de máquinas ativas e de todas as má — src/lib/queryConfig.ts:31-32; useSchedulingData.ts:67; TechnicalSheetEditor.tsx:53 useMachines
- #49 A.2 L374 auto-promote-jobs ler business_config.buffer_size — supabase/functions/auto-promote-jobs/index.ts:107-115
- #50 A.2 L378 BufferStatusWidget usar o alvo de buffer da configuração — BufferStatusWidget.tsx:118-135 bufferTarget + skeleton
- #52 A.2 L386 Unificar os três esquemas Zod de OS — NewJobPage.tsx:33 e JobDetailsModal.tsx:61 derivam de job.schema
- #54 A.2 L394 Estados buffer/packaging que nunca acontecem [BUF] — jobStateMachine.ts:8-23 (buffer/packaging fora do mapa); case buffer removido
- #73 A.2 L483 RN-11 — Estados 'buffer' e 'packaging' de jobs inalcançáveis [BUF] — dup BUF
- #75 A.2 L494 UI-21 — Botões de ação sem handler (parcialmente corrigido) — DigitalTwin.tsx/EfficiencyDashboard.tsx sem Button sem onClick; ShiftHandoverPage.tsx:382-387
- #82 A.2 L530 QueryClient não tem onError global (QueryCache/MutationCache — src/lib/queryConfig.ts:249 (MutationCache ainda ausente)
- #92 A.2 L580 A0830 — src/components/kiosk/KioskMode.tsx:409 (removido)
- #99 A.2 L615 A0402 [BUF] — dup BUF
- #109 A.2 L666 A0410 — src/features/production/services/ só machinesService/oeeCalculations
- #113 A.3 L691 Botões das abas de sequenciamento e balanceamento — BalancingTab.tsx sem botão morto
- #114 A.3 L695 Trocar upsert parcial de jobs por update por id — useKanbanDragDrop.ts:84 rpc apply_job_sort_order; useSmartSequencingWithActions.ts:78
- #115 A.3 L699 Botão 'Ver simulação de rebalanceamento' do OptimizationAssi — OptimizationAssistant.tsx:137-143 aplica rebalanceamento
- #119 A.3 L718 A1254 — PredictiveAnalyticsWidget.tsx:100; ShiftHandoverPage.tsx:382
- #127 A.3 L758 A0403 [BUF] — dup BUF
- #142 A.3 L836 A1184 — useSchedulingData.ts:322 (useJobsData/useMachinesData removidos)

## NAO_INICIADO

- #7 A.1 L163 Agendar as rotinas órfãs (cron) [CRON] — Funções de rotina sem pg_cron (backup, limpeza, rankings, estoque, resumo) — contexto cron.md: 10 jobs, nenhum para essas funções
- #8 A.1 L167 Policies UPDATE/DELETE dos baldes production-photos e techni [POL] — production-photos/technical-documents sem policy UPDATE/DELETE — contexto policies.md:330-344
- #9 A.1 L171 Remover policies do balde inexistente tpm_signatures [TPM] — 5 policies de storage para bucket inexistente tpm_signatures — contexto policies.md:333,337,340,343
- #10 A.1 L175 Reescrever snapshot_cron_health/get_cron_health em passada ú — snapshot_cron_health/get_cron_health ainda em laço por job — functions.md get_cron_health__12ae32cb (hash inalterado)
- #12 A.1 L183 Agendar cleanup-security-logs — cleanup-security-logs sem agendamento — contexto cron.md (10 jobs)
- #13 A.1 L187 Agendar calculate-inventory-intelligence — calculate-inventory-intelligence sem agendamento — contexto cron.md; só invoke na UI
- #14 A.1 L191 Agendar daily-maintenance-summary — daily-maintenance-summary sem agendamento — contexto cron.md
- #15 A.1 L195 Policies de UPDATE e DELETE para o balde production-photos [POL] — dup POL
- #16 A.1 L199 Policies de UPDATE e DELETE para o balde technical-documents [POL] — dup POL
- #19 A.1 L211 F-013 policies do bucket tpm_signatures sem bucket [TPM] — dup TPM
- #20 A.1 L218 Nenhum cron dispara backup/limpeza de logs de segurança/rank [CRON] — dup CRON
- #25 A.1 L244 STO-03 — cinco policies protegendo o bucket tpm_signatures,  [TPM] — dup TPM
- #26 A.1 L249 STO-04 — production-photos e technical-documents sem policy  [POL] — dup POL
- #29 A.1 L265 A1012 [WS] — WebSocketProvider montado sem consumidor, com 2 setInterval inúteis — src/contexts/WebSocketContext.tsx:40,56,101; AppProviders.tsx:88
- #30 A.1 L270 A0807 [WS] — dup WS
- #31 A.1 L275 A0365 [BACKUP] — backup-scheduler ACTIVE sem cron; backup_logs=0 — contexto cron.md; stats.md backup_logs 0
- #32 A.1 L281 A0142 [BACKUP] — dup BACKUP
- #33 A.1 L287 A0367 — cron-cleanup ACTIVE sem cron nem chamador — contexto cron.md/edge-functions.md
- #34 A.1 L293 A0380 [REG] — REGISTRY.md diz "painel — não versionado" para crons inexistentes — supabase/functions/REGISTRY.md:30-37
- #35 A.1 L299 A0032 [CRON] — dup CRON
- #36 A.1 L305 Etapa 298 — Travar com verificação automática a publicação d — Sem verificação automática da publicação realtime no CI — grep pg_publication_tables em scripts/.github fora do gerador = vazio
- #39 A.1 L322 image-optimizer real (hoje stub 501 deployado) — image-optimizer deployado é stub que responde 501 — supabase/functions/image-optimizer/index.ts:20
- #40 A.1 L327 A0845 [WS] — dup WS
- #41 A.1 L332 A0220 — Ordem dos 20 providers sem comentário — src/providers/AppProviders.tsx:72-92
- #42 A.1 L337 A1217 [REG] — dup REG
- #57 A.2 L406 Checklist pré-produção: parcial não pode contar como concluí [CHK] — "Salvar Parcial" do checklist ainda inicia produção — PreProductionChecklist.tsx:72-76,155
- #59 A.2 L414 Salvar parcial com rótulo honesto [CHK] — dup CHK
- #60 A.2 L418 Conflito de edição simultânea com escolha explícita — Sem diálogo "Manter o meu/Usar o do servidor" em conflito — grep em src vazio
- #61 A.2 L422 'Criar outro igual' após criar job — Sem ação "Criar outro igual" após criar OS — NewJobPage.tsx:221 navigate("/")
- #62 A.2 L426 Evitar duas abas no mesmo kiosk — Kiosk aberto em duas abas sem aviso — sem BroadcastChannel/claim em src
- #63 A.2 L430 F-009 aceite em produção da promoção de buffer — Aceite em produção da promoção de buffer não feito — stats.md job_status_history=0
- #64 A.2 L437 Etapa 256 — Verificar em produção o ciclo completo de uma OS — Etapa 256 ciclo completo de OS em produção não verificado — docs/qa/05-PROGRESSO.md:135
- #65 A.2 L443 RN-01 — máquina de estados da OS só no cliente; banco só val [DBSM] — Banco não valida transição de status de OS — contexto triggers.md (jobs): nenhum trigger de transição
- #67 A.2 L453 RN-01 — validação de transição de status de OS só no serviço [DBSM] — dup DBSM
- #68 A.2 L458 RN-02 — operador autorizado pode alterar qualquer coluna da  [RN02] — Operador pode alterar qualquer coluna da OS da sua máquina — contexto policies.md "Operators can update jobs on assigned machines"
- #69 A.2 L463 RN-02 — policy de operador autoriza a linha inteira de jobs, [RN02] — dup RN02
- #76 A.2 L499 A1040 [CHK] — dup CHK
- #77 A.2 L504 PreProductionChecklist: 'Salvar Parcial' ainda aciona onComp [CHK] — dup CHK
- #78 A.2 L510 A0169 — Cobertura ≥80% das regras críticas não medida — sem relatório de cobertura por regra
- #79 A.2 L515 A0421 — Tipos SequencingSuggestion/ColorGroup declarados 2x — types/sequencing.ts:3,9 × useSmartSequencing.ts:31,48
- #80 A.2 L520 A0809 — JOB_STATUSES sem import externo — src/constants/index.ts:6
- #81 A.2 L525 jobsService.getAll() baixa jobs sem paginação explícita (ris [PAG] — dup PAG (getAll sem range: truncamento em 1000)
- #83 A.2 L535 useJobInventoryCheck trata falha de query de materiais como  — Falha ao ler materiais vira "sem material necessário" — useJobInventoryCheck.ts:14,24 sem error
- #85 A.2 L545 Etapa 70 — job marcado como atrasado fora do serviço de jobs — Atraso marcado fora do serviço, divisão por zero — src/hooks/useSmartDelayAlerts.ts:32,65
- #86 A.2 L550 Etapa 77 — RPC e edge function com resposta de falha ignorad — Erro de RPC de alerta KPI ignorado — useOEEAlerts.ts:70
- #87 A.2 L555 Etapa 78 — causa real do erro descartada em drag-and-drop e  — Erro real descartado no drag-and-drop — useKanbanDragDrop.ts:91-92
- #88 A.2 L560 Etapa 79 — jobsService.getAll() truncando silenciosamente em [PAG] — dup PAG
- #90 A.2 L570 Etapa 83 — .single() onde zero linha é normal — .single() onde zero linhas é normal (57 usos) — grep src: 57 .single() × 31 .maybeSingle()
- #93 A.2 L585 A1174 — use-dirty-state-guard sem uso; rascunho sem aviso ao fechar aba — src/hooks/use-dirty-state-guard.ts
- #94 A.2 L590 A1172 [DUPH] — useRecordDuplication sem chamador — src/features/jobs/hooks/useRecordDuplication.ts:17
- #95 A.2 L595 A0406 [PAG] — dup PAG (usePaginatedJobs morto)
- #96 A.2 L600 A0407 [DUPH] — dup DUPH
- #97 A.2 L605 A0024 — Sem chave de idempotência nas edge functions de escrita — grep idempotency supabase/functions vazio
- #98 A.2 L610 A0423 — Imports profundos misturados com barrel — PendingQueue.tsx:2-3,39
- #100 A.2 L620 A1075 [DBSM] — dup DBSM
- #101 A.2 L626 A0023 [DBSM] — dup DBSM
- #103 A.2 L636 A1178 — Métodos de serviço sem chamador (getById/create/getByDateRange) — jobsService.ts:165,171,333
- #104 A.2 L641 A1171 — Utilitários de paginação sem uso — src/lib/queryConfig.ts:293,306
- #105 A.2 L646 A0176 [PAG] — dup PAG
- #107 A.2 L656 A0408 — lotSchema/lotFormSchema sem uso — src/features/jobs/types/lot.schema.ts
- #108 A.2 L661 A0409 — jobFormSchema sem uso — src/features/jobs/types/job.schema.ts
- #110 A.2 L671 A1260 — SPC sem editar/excluir parâmetro — useSPC.ts:150-338
- #111 A.2 L676 A0418 — Jobs travados no buffer só geram console.warn — auto-promote-jobs/index.ts:248-249
- #116 A.3 L703 Alternativa ao arraste no Kanban ('Mover para…') — Sem "Mover para…" como alternativa ao arraste — grep "Mover para" vazio
- #120 A.3 L723 A0571 [SKEL] — CalendarSkeleton sem uso — src/components/calendar/CalendarSkeleton.tsx:3
- #121 A.3 L728 A0568 [EXP] — Exportar PDF/iCal e onboarding inertes no calendário semanal — WeeklyCalendar.tsx:363-365
- #122 A.3 L733 Exportações inertes no calendário (PDF/iCal) [EXP] — dup EXP
- #123 A.3 L738 A0411 [SKEL] — dup SKEL
- #124 A.3 L743 A0569 — Botão "Otimizar via IA" sem ação — ConflictResolutionPanel.tsx:65-68
- #125 A.3 L748 A0396 — Toast de slot antes de gravar no arraste semanal — useWeeklyDragDrop.ts:61-80
- #126 A.3 L753 A1063 [EXP] — dup EXP
- #128 A.3 L763 A0389 — Limiares do KanbanAIAdvisor só no localStorage — KanbanAIAdvisor.tsx:361
- #129 A.3 L768 A1147 — Botão Nova OS no Kanban visível a operador sem permissão — KanbanFiltersBar.tsx:151 × AppRoutes.tsx:207
- #130 A.3 L773 A0388 — Limites WIP fixos no código — KanbanBoard.tsx:39-50
- #131 A.3 L778 A0387 — Limite WIP não bloqueia o arraste — useKanbanDragDrop.ts sem wipLimit
- #132 A.3 L784 A0455 [THR] — Limiares de técnica salvos como % mas lidos como minutos — TechniqueManagement.tsx:92-94 × useLoadBalancingWithActions.ts:112
- #134 A.3 L794 A1289 — OEE projetado "+12%" e texto inventados no agendamento — AlertScheduleModal.tsx:301-302,330
- #136 A.3 L805 A0393 — Painel de planejamento com 85/75/+2.4% fixos — PlanningEfficiencyDashboard.tsx:67,72,105
- #138 A.3 L815 A0395 — Detalhe de sugestão IA com valores fixos — AISuggestionDetails.tsx:130
- #139 A.3 L820 A1044 [THR] — dup THR
- #140 A.3 L826 A0390 [THR] — dup THR (highT sem uso)
- #141 A.3 L831 Thresholds de alerta (SettingsPage) majoritariamente sem con — Limiares de alerta da Configuração sem consumidor — SettingsPage.tsx:48 (só bottleneckRiskMinutes lido)
- #143 A.3 L841 A0214 [PAG] — dup PAG
- #144 A.3 L846 A1239 [EXP] — dup EXP

## PARCIAL_ABANDONADO

- #27 A.1 L255 A1079 [ARCH] — Arquivamento de OS roda diariamente mas nunca arquivou nada (0 linhas) — cron-runs.md job 22 succeeded; stats.md archived_jobs=0
- #28 A.1 L260 A0101 — 7 arquivos ainda abrem canal realtime direto, fora do registry — QuickChat.tsx:54, ActivityFeedWidget.tsx:53, useQuickFavorites.ts:150 etc.
- #46 A.2 L362 Arquivamento de OS concluída em archived_jobs [ARCH] — dup ARCH
- #48 A.2 L370 Toda mudança de status de OS passar pela validação de transi [BYP] — Status de OS ainda gravado sem validar transição em 3 caminhos — RecentJobsTable.tsx:94; useOfflineSync.ts:634; useSmartDelayAlerts.ts:65
- #51 A.2 L382 Um único lugar carimbando início e fim de produção [STAMP] — Carimbo início/fim de produção ainda em 4 lugares fora do serviço — QRScanner.tsx:184-185; RecentJobsTable.tsx:89-91; KioskPage.tsx:94; useOfflineSync.ts:669
- #55 A.2 L398 Paginar listagem de OS e reduzir invalidações do realtime de [PAG] — Lista de OS sem paginação; usePaginatedJobs nunca usado — jobsService.ts:137-148 sem range; useJobs.ts:64-65 (2 chaves, melhorou)
- #56 A.2 L402 Controle de concorrência otimista na gravação de OS [CONC] — Trava otimista existe mas só 1 tela usa — jobsService.ts:98-136; só ProductionRegistrationModal.tsx:240
- #58 A.2 L410 Bloquear envio duplicado do job — Envio duplicado: só botão desabilitado, sem ref/idempotência — NewJobPage.tsx:493
- #66 A.2 L448 Maquina de estados de job vive so no front e e contornada po [BYP] — dup BYP
- #70 A.2 L468 RN-03 — gravação de OS sem controle de concorrência [CONC] — dup CONC
- #71 A.2 L473 RN-03 — sem trava otimista em jobsService; dois operadores c [CONC] — dup CONC
- #72 A.2 L478 RN-07 — timestamps de produção carimbados por 4 caminhos div [STAMP] — dup STAMP
- #74 A.2 L489 UI-19 — 39/56 páginas não tratam erro de query, sem handler  — Handler global de erro existe; páginas seguem sem estado de erro — queryConfig.ts:249 QueryCache onError
- #84 A.2 L540 'Hoje' calculado em UTC erra 3h em America/Sao_Paulo; resumo — Data de falha prevista calculada em UTC — supabase/functions/ml-predictions/index.ts:226
- #89 A.2 L565 Etapa 82 — realtime sem filtro amplificando carga — Canais realtime sem filtro (feed de atividade) — ActivityFeedWidget.tsx:53
- #91 A.2 L575 Etapa 85 — consultas sem teto em tabelas que só crescem — Consultas sem teto em tabelas que crescem — jobsService.ts:333 getByDateRange; packagingService listTasks
- #102 A.2 L631 jobsService.update sem validação de transição de status [BYP] — dup BYP
- #106 A.2 L651 A1107 — Quantidade planejada contada como produzida (|| quantity) — 22 ocorrências "produced_quantity ||" em src
- #112 A.2 L682 A1268 — Telemetria do gêmeo digital sorteada (com selo DEMONSTRAÇÃO) — FactoryFloorMap.tsx:91-93
- #117 A.3 L707 Desfazer no Kanban e na fila com checagem de conflito — Desfazer no Kanban sem trava de conflito nem try/catch — KanbanBoard.tsx:185-193
- #118 A.3 L711 F-015 ações rápidas e em lote do Kanban fora do updateStatus [KB] — Retrabalho em lote no Kanban fora do updateStatus — KanbanBoard.tsx:233
- #133 A.3 L789 A1290 [142] — "Setup Estimado 142 min" fixo no assistente — OptimizationAssistant.tsx:160
- #135 A.3 L800 A0570 [142] — dup 142
- #137 A.3 L810 A0385 [KB] — dup KB

## PARALISADO_DONO

- #1 A.1 L139 Segredo RESEND_API_KEY — Alerta de cron por e-mail roda sem RESEND_API_KEY — edge-functions.md Secrets (sem RESEND); cron-alert-email/index.ts
- #37 A.1 L310 Etapa 242 — Decidir o destino de metrics-collector — Decidir destino de metrics-collector (aprovação do dono) — docs/qa/05-PROGRESSO.md:310 [ ]
- #38 A.1 L316 Etapa 246 — Decidir o destino de health-monitor — Decidir destino de health-monitor (aprovação do dono) — docs/qa/05-PROGRESSO.md:314 [ ]
- #43 A.1 L343 A1195 — Segredos ausentes (LOVABLE_API_KEY etc.) para funções de IA — contexto edge-functions.md Secrets
- #53 A.2 L390 Consolidar as quatro trilhas de auditoria da OS — 4 trilhas de auditoria de OS; dono precisa escolher a oficial — contexto triggers.md: audit_jobs, tr_audit_job_changes, tr_audit_job_status, trigger_log_job_status_change

## IMPLEMENTADO_ERRADO

- #45 A.2 L358 Diálogo de exclusão em massa informando o que será apagado — Diálogo diz que perdas/expedições são apagadas; FK é RESTRICT — PendingQueue.tsx:374-376 × jobs.md production_losses/shipments RESTRICT

## FALSO_POSITIVO

## TOP 10 críticos

1. **Banco aceita qualquer troca de status de OS** (#65/#67/#100/#101): a regra "fila → agendado → produção → finalizado" só existe na tela; script, API ou app offline pode pular etapas. Não há gatilho no banco (contexto triggers.md).
2. **Operador pode alterar qualquer campo da OS da sua máquina** (#68/#69): prazo, cliente, quantidade. A policy libera a linha inteira (policies.md "Operators can update jobs on assigned machines").
3. **"Salvar Parcial" do checklist inicia a produção** (#57/#59/#76/#77): o checklist obrigatório pode ser burlado; PreProductionChecklist.tsx:72-76 chama onComplete mesmo incompleto.
4. **Lista de OS pode cortar em 1.000 sem avisar** (#55/#81/#88): jobsService.getAll sem paginação (jobsService.ts:137-148); com o crescimento, OS somem do Kanban e dos relatórios.
5. **Status gravado sem validação em 3 caminhos** (#48/#66/#102): tabela de OS recentes, modo offline e alerta de atraso gravam direto (RecentJobsTable.tsx:94, useOfflineSync.ts:634, useSmartDelayAlerts.ts:65); o último ainda divide por zero.
6. **Dois operadores sobrescrevem um ao outro** (#56/#70/#71/#60): a trava contra edição simultânea existe, mas só a tela de registro de produção usa (ProductionRegistrationModal.tsx:240).
7. **Rotinas de backup e limpeza nunca rodam** (#7/#31/#32/#33/#12): backup-scheduler, cron-cleanup e cleanup-security-logs estão no ar sem agendamento; backup_logs = 0. Agendar exige migration (aprovação do dono).
8. **Alerta de falha de rotina por e-mail não sai** (#1): o cron roda a cada 30 min, mas falta o segredo RESEND_API_KEY. Decisão/segredo do dono.
9. **Diálogo de exclusão em massa mente** (#45): diz que apaga perdas e expedições junto, mas o banco bloqueia (FK RESTRICT); o usuário espera uma coisa e acontece outra (PendingQueue.tsx:374-376).
10. **Horário de início/fim de produção carimbado em 4 lugares diferentes** (#51/#72): QR, quiosque, offline e tabela de recentes têm regra própria; OEE e tempo de ciclo podem divergir (QRScanner.tsx:184, KioskPage.tsx:94).

Observações: STO-01 (foto com link que expirava em 30 dias), limites de upload por bucket, publicação realtime e o canal realtime que reabria sem parar estão CORRIGIDOS. Ainda pendentes no Storage: policies de UPDATE/DELETE em 2 buckets e 5 policies para o bucket inexistente tpm_signatures (DDL; item 8).

---

# d02 — A.4 Manutenção (TPM) e máquinas + A.5 Estoque e logística

Faixa: docs/estado/BALANCO-DOCS-2026-11-29.md:853–1756 (171 pendências: 119 A.4 + 52 A.5).
Checkout: origin/main a9594c30. Snapshot banco: origin/contexto de 2026-12-04 23:11 UTC.
`#N` = ordem do item na faixa (0 = linha 855). Linha do BALANCO entre parênteses quando útil.

Critério de categoria usado: "ausente" sem nada feito → NAO_INICIADO; "parcial"/"morto" (código sem uso, começado e parado) → PARCIAL_ABANDONADO;
"fabricado" (tela mostra número inventado como real) → IMPLEMENTADO_ERRADO; bloqueio por secret/DDL/decisão de negócio → PARALISADO_DONO.

## Contagem

Itens brutos (como estão no BALANCO):

| categoria | A.4 | A.5 | total |
|---|---|---|---|
| CORRIGIDO | 20 | 5 | 25 |
| NAO_INICIADO | 26 | 10 | 36 |
| PARCIAL_ABANDONADO | 18 | 11 | 29 |
| PARALISADO_DONO | 43 | 16 | 59 |
| IMPLEMENTADO_ERRADO | 12 | 10 | 22 |
| FALSO_POSITIVO | 0 | 0 | 0 |
| **total** | **119** | **52** | **171** |

Problemas únicos (duplicatas fundidas; A.5 sem contar o que já está em A.4):

| categoria | A.4 | A.5 | total |
|---|---|---|---|
| CORRIGIDO | 8 | 5 | 13 |
| NAO_INICIADO | 19 | 10 | 29 |
| PARCIAL_ABANDONADO | 13 | 8 | 21 |
| PARALISADO_DONO | 14 | 5 (+2 dup. de A.4) | 19 |
| IMPLEMENTADO_ERRADO | 5 | 5 (+1 dup. de A.4) | 10 |
| **total único** | **59** | **33** | **92** |

Nenhum FALSO_POSITIVO inteiro. Ressalva parcial: #41 (Etapa 54) pede selo de demo no VirtualSensorPanel, mas o painel já tem "Demo — sem sensor real" (VirtualSensorPanel.tsx:70,74); o defeito real que sobra é o FactoryFloorMap sem selo.

## CORRIGIDO (25 brutos / 13 únicos)

A.4
- #0 Sincronizar Tudo — TechnicalArtifacts.tsx:107 (botão removido, comentário Etapa 081)
- #1, #18 (A1251), #67 parte botões (A0431) — PredictiveAlerts.tsx onClick reais (commit 1a5343af); OEERecommendations.tsx:106 `navigate('/tpm')`
- #3, #11 (EDG-10) reprocessar 'failed' — supabase/functions/tpm-notifications/index.ts:15 `STATUS_REPROCESSAVEIS=['pending','failed']`, :134; teto via business_config (commit e953178c)
- #4, #12, #13, #39 (Etapa 282), #40 (Etapa 283), #85 (A0472), #86 (A1259) editar/desativar agendamento — useTPMLifecycleMutations.ts:279,329,360-363; TPMScheduleList.tsx:138-148; TPMDashboard.tsx:346,385
- #8 Etapa 269 erro na comparação de máquinas — MachineComparisonPage.tsx:30-31,130
- #25 (A0490), #26 (A1249), #27 (A1271), #29 (A0485), #33 (A1166) DigitalTwin botões mortos e "SECURE HASH" — DigitalTwin.tsx:80-87 (removidos), :113 (rótulo condicional)
- #58 A0436 job 35 falhando — cron-runs.md job 35: succeeded 2026-12-01/02/03
- #60 A0493 MachineDetailsModal morto — importado em MachinesPage.tsx:33

A.5
- #133 A1255 botões mortos — Filter removido (commit 0ac065ea); MasterAPIPage.tsx:156-160 link real; Maximize2 só sobra no import de BatchQRLabelModal.tsx:2
- #138 A0818 barrel hooks/utils — arquivo removido (commit cb2429be)
- #144 A0504, #147 Etapa 280 criar item de estoque — useInventory.ts:86 createItemMutation; InventoryPage.tsx:148 "Novo Item"; InventoryItemFormModal.tsx
- #158 A0534 custos fictícios (8.4%, "Expresso Veloz", CT-e 100%) — removidos de LogisticsPage.tsx (commit a9594c30)

## NAO_INICIADO (36 brutos / 29 únicos)

A.4
- #5, #24, #62 (A1258) — CRUD de máquinas inexistente; só toggle is_active — MachinesPage.tsx (commit só ligou detalhe); machinesService sem create/update
- #7 — Stepper/rascunho na execução de manutenção — MaintenanceExecutionModal.tsx (useState local)
- #19 A0394 — capacidade diária fixa 480 min — src/hooks/useTechniqueCapacityAlerts.ts:28
- #23 A1340 — job snapshot-cron-health-15min só no banco, sem migration — grep supabase/migrations = 0
- #38 Etapa 107 — nome de arquivo de evidência com Math.random — MaintenanceExecutionModal.tsx:268,289
- #42, #87, #101 (A0476) — diagnóstico TPM diz "nenhum risco" quando insert/IA falha — useTPMAlertMutations.ts:150-154,199
- #51 A0429 — healthScore é o próprio OEE — useOEE.ts:356
- #61 A0492 — manutenção autônoma inexistente — sem tabela/rota
- #63 A1068 — análise preditiva truncada em 10 máquinas — ml-predictions/index.ts:80-85
- #66 A0040, #106 A0679 — canais WhatsApp/SMS/push sem provedor — tpm-notifications/index.ts:183-186
- #67 A0431 resto — "Inteligência Preditiva" é só threshold fixo — useOEE.ts
- #68 A0349 — OpenAPI sem security nas 3 funções cron — docs/operacoes/openapi-edge-functions.yaml:251-260
- #69 A0353 — OpenAPI do health-check desatualizado — openapi-edge-functions.yaml:316-318
- #70 A0197 — p95 de queries não medido/publicado
- #72 A0074 — REGISTRY.md rotula cron-alert-email como painel — supabase/functions/REGISTRY.md:37
- #88 A0062, #89 A0022 — aprovação de manutenção aceita aprovador vindo do cliente — approve_maintenance_record (snapshot, sem auth.uid); useTPMApprovalMutations.ts:63,165
- #91 A0021 — complete_maintenance_record não valida checklist/foto/assinatura — functions/public/complete_maintenance_record (RETURNS void)
- #92 A0475, #93 A1043 — 'correction_requested' é beco sem saída — ExecutionRecordView.tsx:56; ExecutionDetailsModal.tsx:263 (só badge)
- #113 A0991 — quality_checklist_results/failure_risk_detected não vão à RPC — useTPMLifecycleMutations.ts:166-167

A.5
- #122 — históricos sem paginação (movimentos, auditoria operador) — useInventory.ts:255-275 sem limit; useOperatorAudit.ts (maintenanceService foi apagado em cb2429be)
- #124 F-003 — "Desfazer movimentação" mostra sucesso mesmo removendo 0 linhas — useInventory.ts:184-197
- #125 F-003 — transferência por operador grava movimento sem mover item — useInventory.ts:203-226; WarehouseMap.tsx sem gate
- #129 — 4 policies órfãs do bucket inexistente tpm_signatures — policies.md (4 ocorrências)
- #137 A0207 — cobertura ≥80% de useInventory/useLogistics/useTraceability não medida
- #139 A0221 — TODO de escape de prefixo CSV — src/test/exportSimulation.test.ts:198
- #140 A0514 — curva ABC de estoque inexistente
- #142 A0530 — estoque/logística sem Realtime — nenhum .channel( em inventory/Logistics/Traceability
- #149 Etapa 69 — estoque dado como disponível quando a consulta falha — src/features/jobs/hooks/useJobInventoryCheck.ts:14,24,35
- #150 Etapa 74 — transferência em 2 escritas não atômicas, onError sem invalidar — useInventory.ts:208-237

## PARCIAL_ABANDONADO (29 brutos / 21 únicos)

A.4
- #6 — editar/desativar feito, cancelar sem motivo (sem coluna) — useTPMLifecycleMutations.ts:333 só is_active=false
- #44 A0639 — external-db-bridge (224 linhas) sem chamador além de testes — src/test/externalDbBridge*.test.ts
- #47 A1343 — notify_tpm_email no-op sem trigger — functions/public/notify_tpm_email (snapshot)
- #52 A1173 — useBulkActions sem importador — src/hooks/useBulkActions.ts
- #53 A0404 — useMachineStatusHub só no barrel — src/features/production/index.ts:4
- #54 A0405 — useMachineDowntime só no barrel — src/features/production/index.ts:6
- #56 A0400, #57 A0401 — 4 triggers de auditoria redundantes em jobs — tables/public/jobs.md §Triggers
- #59 A1050 — card preditivo .maybeSingle() sem .limit(1) — PredictiveHealthCard.tsx:20-25
- #79 A0860, #80 A0862 — tpm_execution_audit_logs gravada e nunca lida — só types.ts
- #84 A0108 — testes de TPM não cobrem o fluxo pedido — TPMNotificationLogs.test.tsx
- #97 A0077, #98 A0996, #99 A0494 — fallback morto para tpm_executions — send-loss-risk-alert/index.ts:73,86
- #115 A0484 — tpm_severity_configs CRUD isolado, sem consumidor — TPMSeverityConfigs.tsx
- #116 A0482, #117 A0682 — templates de notificação TPM sem consumidor — grep supabase/functions = 0

A.5
- #121, #128, #148 (Etapa 281), #152 (A1257) — item de estoque: criar e editar feitos, desativar/excluir falta — useInventory.ts:86,123 (sem desativar); commit 64f08afd "281 parcial"
- #123 — remessa cancelada sem motivo; shipments sem limit; turno sem exclusão lógica — LogisticsPage.tsx:335
- #141 A0532 — insurance_cost/tax_cost sem input — CreateShipmentModal/EditShipmentModal
- #155 A0516 — technical_sheet_materials.inventory_item_id sem uso — só types.ts
- #159 A1157 — /logistics agora no menu e com erro; hook só create/update — sidebarNavConfig.ts:68; LogisticsPage.tsx:103
- #162 A0545 — inventory:transfer/delete nunca checados na UI — InventoryPage.tsx:50 (só inventory:adjust)
- #163 A0109 — sem teste de reserva/auditoria de estoque
- #169 A0531 — transportadoras só leitura — useLogistics.ts:38-50

## PARALISADO_DONO (59 brutos / 19 únicos)

A.4
- #2, #9, #10, #35, #37, #95, #100, #105, #107, #108, #109, #110, #111 — fila de notificação TPM sem produtor e sem cron (decidir se vive) — tpm-notifications/index.ts:106-107 placeholder; cron.md 10 jobs, nenhum TPM
- #48, #49, #50, #77, #103, #104 — process_tpm_notifications_cron/check_tpm_schedules_notifications vazias, sem cron (mesma decisão) — functions/public/*.sql (snapshot)
- #14, #15, #16, #17 (+ A.5 #130, #131, #132, #134, #164, #165) — backup-scheduler sem cron, sem BACKUP_API_KEY, bucket 'backups' inexistente, tabelas fantasmas — backup-scheduler/index.ts; storage.md (4 buckets)
- #21, #22, #34, #36, #73 — cron-cleanup/cleanup-security-logs/security-alert/send-email-report sem gatilho — cron.md; REGISTRY.md
- #20 A0428 — consumíveis sem fonte de dado — useOEE.ts:347-360
- #74 A0655, #75 A0656, #94 A0993 — e-mails TPM e de risco de perda não saem: RESEND_API_KEY ausente — edge-functions.md secrets
- #102 A0477, #112 A0478 — ml-predictions sem LOVABLE_API_KEY; machine_predictions vazia — ml-predictions/index.ts:21
- #43 Etapa 80 — publicar template sempre falha (falta UNIQUE template_id = DDL) — TPMNotificationTemplates.tsx:75; tabela só com pkey
- #46 A0018, #96 A0020 — 4 FKs NOT VALID e tpm_executions sem plano de remoção (DDL) — tables/public/tpm_execution_parts.md "validada: não"
- #64 A1046, #65 — MTBF/MTTR sobre 24h corridas (decisão de turno) — useMTBFMTTR.ts:116
- #76 A0345 — retenção de audit_log/job_status_audit/machine_health_metrics/webhook_deliveries — purge_old_logs (snapshot) sem essas tabelas
- #55 A0328 (+ A.5 #143 A0649) — image-optimizer stub 501 e pdf-generator texto puro (implementar ou remover)
- #118 A1349 — triggers fazem RETURN NEW silencioso se functions_base_url vazio
- #45 A0503 — contagem real de máquinas (52?) vs cap 48 do FactoryHeatmap — confirmar número com dono

A.5 (únicos novos)
- #119, #126 — inventory_movements.type sem CHECK e item_id nullable (DDL) — tables/public/inventory_movements.md
- #120, #127 BD-17 — shipments sem unicidade por OS (decidir reenvio + DDL) — tables/public/shipments.md (só pkey)
- #135 A0515, #167, #168 A1077 — sem tabela de fornecedores/escalas/treinamentos — tables.md
- #146 A0508 — mapa WMS com grade fixa A-D/1-4, sem tabela de locais — WarehouseMap.tsx:26-27
- #170 A0215 — useInventory carrega tudo via fetchAllRows (decidir paginação real) — useInventory.ts:62-63

## IMPLEMENTADO_ERRADO (22 brutos / 10 únicos)

A.4
- #28, #31, #41, #71, #78, #81, #82, #114 — telemetria via Math.random como "tempo real"; FactoryFloorMap sem selo de demo — FactoryFloorMap.tsx:91-93 (VirtualSensorPanel.tsx:33-42 e TechnicalTelemetryPanel.tsx:15-34 já rotulados "Demo/Demonstração")
- #30 A0487 (+ A.5 #166 A1272) — SupplyChainPanel: "Provedor {item}", ETA 4h, "Resiliência 98%" fixos — SupplyChainPanel.tsx:31,33,85
- #32 A0488 — "IA" de custo = multiplicadores fixos ×0,65/×1,1 — CostSimulationCard.tsx:16-17
- #83 A1293 — tendência de risco "simulated", sem histórico — MLRiskDistributionChart.tsx:28-38
- #90 A0480 — "Monitoramento Ativo" com OK/OK/Nominal literais — TPMDashboard.tsx:313-328

A.5
- #136 A0462, #153 A0510, #160 A0644 — acurácia 98.5 fixa na edge function — calculate-inventory-intelligence/index.ts:98
- #151 A1280, #154 A0511 — modal de acurácia com 94.2/98.5/+1.2%/0.8 dias literais — AIPredictionValidationModal.tsx:19,24
- #145 A0509 — "Sugestões de Re-alocação" texto fixo e botão só toast — InventoryPage.tsx:252-262
- #156 A0536 — KPI "Eficiência Logística 94.2%" literal — LogisticsPage.tsx:190
- #157 A0535, #161 A1284 (resto) — aba Auditoria logística: "Hash Chain SHA-256"/"21 CFR Part 11" sem trilha real — LogisticsPage.tsx:399-407

## TOP 10 críticos (para o dono)

1. **Qualquer usuário pode aprovar manutenção em nome de outro** — o sistema aceita o "aprovador" informado pela tela, sem conferir quem está logado (#88/#89). Risco de fraude no registro de qualidade.
2. **E-mails de manutenção e de risco de perda nunca são enviados** — falta a chave do provedor de e-mail (RESEND). Os alertas são gerados, mas ninguém é avisado (#74/#75/#94). Depende do dono.
3. **Notificações de manutenção programada não existem de fato** — a rotina que deveria enfileirar e disparar avisos é um esqueleto sem agendamento (#2, #9, #48 e afins, 19 itens). Depende do dono decidir manter ou remover.
4. **Backup agendado não funciona** — sem agendamento, sem chave, e grava numa pasta (bucket "backups") que não existe (10 itens). Depende do dono.
5. **Estoque pode ficar errado sem aviso** — "Desfazer movimentação" diz que desfez mesmo quando não desfez; transferência feita por operador registra o movimento sem mover o item; transferência em duas etapas pode gravar só metade (#124/#125/#150).
6. **OS pode ser liberada achando que há material** — se a consulta de estoque falha, a tela assume "disponível" (#149).
7. **Diagnóstico de manutenção diz "nenhum risco" quando na verdade falhou** — e a IA preditiva nem roda por falta da chave LOVABLE_API_KEY (#42/#87/#101, #102).
8. **Conclusão de manutenção sem trava** — o banco aceita fechar a OS sem checklist obrigatório, foto ou assinatura, e o resultado do checklist de qualidade não é salvo (#91/#113); OS devolvida para correção fica sem botão para reenviar (#92/#93).
9. **Banco aceita dado inconsistente em estoque e expedição** — tipo de movimento é texto livre e a mesma OS pode ter duas expedições (#119/#126, #120/#127). Precisa de aprovação de mudança no banco.
10. **Telas ainda mostram números inventados como reais** — "Eficiência Logística 94,2%", acurácia de IA 98,5%, auditoria "21 CFR Part 11", mapa da fábrica com carga/temperatura aleatórias, "OK/Nominal" no TPM (10 problemas únicos).

---

# d03 — Revalidação A.6 (Rastreabilidade/QR/track), A.7 (Embalagem), A.8 (Operadores/turnos/gamificação)

Base: origin/main a9594c30 · BALANCO linhas 1757–2465 (138 entradas) · snapshot origin/contexto (functions, policies, cron, stats, storage, edge-functions).
Duplicatas contadas uma vez (53 entradas eram repetição do mesmo problema) → **85 problemas únicos**.

## Contagem (problemas únicos)

| Categoria | A.6 | A.7 | A.8 | Total |
|---|---|---|---|---|
| CORRIGIDO | 7 | 3 | 12 | 22 |
| NAO_INICIADO | 9 | 6 | 24 | 39 |
| PARCIAL_ABANDONADO | 2 | 2 | 0 | 4 |
| PARALISADO_DONO | 6 | 3 | 9 | 18 |
| IMPLEMENTADO_ERRADO | 1 | 0 | 0 | 1 |
| FALSO_POSITIVO | 0 | 0 | 1 | 1 |
| **Únicos** | 25 | 14 | 46 | **85** |
| Duplicatas absorvidas | 11 | 14 | 28 | 53 |
| Entradas no BALANCO | 36 | 28 | 74 | 138 |

## CORRIGIDO (22)

A.6
- 'QR Lote' / LotLabelPrint (+dups A1067, A0525, 'QR Lote inerte', 'Botao QR Lote') — src/pages/TraceabilityPage.tsx:77,449 (estado lido + `<LotLabelPrint>` montado); teste TraceabilityPage.lote.test.tsx
- Destino dos componentes órfãos — CreateLotModal/LotLabelPrint em TraceabilityPage.tsx:40-41,449-458; MachineDetailsModal usado em src/pages/MachinesPage.tsx; OperatorCardDetailed/OperatorStatCard removidos (a9405719)
- A0513 — botão Maximize2 sem ação removido, BatchQRLabelModal.tsx:78
- A1262 (+dup A0526) — CreateLotModal usado TraceabilityPage.tsx:450; KioskModeButton removido KioskMode.tsx:409
- Etapa 291 — useProductionLot/useSearchLots removidos de useTraceability.ts; spc_capability_history gravada useSPC.ts:336-350
- A1181 — hooks órfãos removidos (diff useTraceability.ts)
- A1168 — useSPCCapability consumido em src/pages/SPCDashboard.tsx:39; gravação em useSPC.ts:350

A.7
- Validação de foto de defeito — packagingService.ts:3,202 (validateFileMagicBytes); bucket production-photos 10 MB + MIME (storage.md:8)
- Exceção de SLA por cliente/técnica (+dups 'SLA nunca aplicado', Etapa 278, Etapa 279) — computeSla com overrides em PackagingKioskPage.tsx:99-103, PackagingDashboard.tsx:45,57,189,204, usePackagingSlaHeatmap.ts:76 (resolveEffectiveSlaSettings ficou órfão, lógica inline em usePackagingSettings.ts:61)
- 'Fila zerada' em falha no quiosque de embalagem (+dup isError) — PackagingKioskPage.tsx:19,72; teste PackagingKioskPage.error.test.tsx

A.8
- Etapa 270 — OperatorHistoryPage.tsx:46,160
- EDG-07 — supabase/functions/update-operator/index.ts:53 (checkRateLimit), :86-89 (alvo precisa ser operator); ACTIVE v354
- EST-06 — useQuickFavorites.ts:75,85 (throw), :183 (isSuccess)
- A1303 (+dups A1281, A0549) — AIWorkforceAdvisor.tsx removido; teste src/components/operators/sem-diagnostico-inventado.test.ts
- A0687 — AlertCard.tsx removido (ls src/components/alerts)
- A0688 — AlertSummaryStats.tsx removido
- A0938 — useHapticButton removido (use-haptic-feedback.tsx, nota "Etapa 199")
- A0939 — useHapticInteraction removido (idem)
- A0667 — NotificationCard removido
- A0565 — OperatorCardDetailed removido
- A0566 — OperatorStatCard removido
- A0564 (+dup A1237) — OperatorsService/MaintenanceService removidos (cb2429be)

## IMPLEMENTADO_ERRADO (1)
- F-001 fotos de produção — etapa 021/022 passou a gravar caminho (storage.ts:30-46; ProductionRegistrationModal.tsx:163; migration 20261129250000 aplicada, migrations.md:286) mas ProductionPhotos.tsx:80,93 ainda usa `src={photo}` cru → fotos quebram em JobDetailsModal.tsx:540, LotDetailsModal.tsx:86, PublicTrackingPage.tsx:295 (NÃO VERIFICADO em browser; conclusão pelo código)

## PARCIAL_ABANDONADO (4)
- QR do scanner → deep link de modal — scanner ainda mostra inline, sem navigate — QRScanner.tsx:90-125
- A1167 — estados loading/erro: só MachineComparisonPage ganhou; 9 de 10 arquivos com 0 ocorrências
- Testes de embalagem — schema + service ganharam teste; 13 hooks seguem sem — src/features/packaging/**
- Etapa 112 — quiosque geral sem tela de erro (só toast) — src/pages/KioskPage.tsx:33

## PARALISADO_DONO (18)
A.6
- Rastreio público sem 2º fator (+dup SEG-03) — get_public_tracking hash 3190b676 inalterado; só limitador no navegador PublicTrackingPage.tsx:64
- get_public_tracking devolve production_photos a anônimo (+dup SEG-07) — functions/public/get_public_tracking__3190b676b3e11018.sql:24
- Editar/excluir lançamentos e exclusão lógica de lote — exige DDL (deleted_at); useTraceability.ts sem .delete()
- F-012 assinatura eletrônica só no cliente — policies.md:186 ALL sem condição de assinatura
- A0028 cadeia de hash de auditoria sem lock — process_audit_log_hashing.sql:10-13 (overload sem args de verify_audit_chain já saiu)
- Card "Blockchain" fabricado (+dups A0522, A1277, A1306/AutonomousEventLog) — TraceabilityPage.tsx:339; ExecutiveNorthStar usa AutonomousEventLog

A.7
- BD-05 SELECT true em packaging_defects (+dups A0879, A0889, A0659) — policies.md:156
- RPC get_packaging_manifest sem uso (+dups A0935, A0412, A1344) — functions.md (chamador "—")
- RPC packaging_task_sla_status sem uso (+dup A0936) — functions.md (chamador "—")

A.8
- Resgate de recompensa além do saldo / race (+dups 'Resgate race', Etapa 72) — useGamification.ts:217-245 (leituras sem checar error; insert sem RPC)
- Agendar calculate-rankings (+dups A0555, A0556, A0557, A0558, A0559, A1371, A0563, A1137) — cron.md sem job; stats.md operator_rankings 0 linhas
- Passagem de turno com links — shift_handovers sem coluna (DDL)
- Etapa 75 remoção de operador não transacional — useOperators.ts:79-82 (Promise.all)
- A0871 refresh_operator_rankings só em allowlist (+dup A1346) — external-db-bridge/index.ts
- A0560 fluxo de aprovação de resgate (+dup A1083) — policies.md:212-213 só INSERT/SELECT
- A1038 operador não marca alerta m-/p- como lido — RLS policies.md:119-121
- A0554 treinamento (cursos) inexistente — decisão de escopo
- A0553 turnos configuráveis — horários fixos shiftHandoverTypes.ts:80-90

## NAO_INICIADO (39)
A.6
- Voltar pós-QR — sem navigate nem state.from — QRScanner.tsx
- F-014 — nenhum teste de parsing do QR — src/components/qrcode sem *.test.*
- A0524 — CSV sem escape de ';'/quebra — TraceabilityPage.tsx:233
- A0520 — movimentação de lote sem performed_by — useTraceability.ts (addMovement)
- A0519 — material_id de componente nunca preenchido — LotComponentsTab.tsx:26-40
- A0518 (+dup A1078) — produced_quantity nunca escrito — LotDetailsModal.tsx:47,52
- A0512 — QR de estoque (type inventory) rejeitado — QRScanner.tsx:100
- A0528 — filtro de período sem setter — TraceabilityPage.tsx:71-72
- A0527 — TraceabilityService sem consumidor — traceabilityService.ts:3

A.7
- Teto na fila/recentOnly — listTasks e jobsService.getAll sem limit — packagingService.ts:72-84
- F-010 — sem uso real: 0 defeitos e 0 envios — stats.md
- A0969 (+dup A0934) — bulkAssign devolve contagem fixa — packagingService.ts:120-128
- A0544 (+dup A1374) — image-optimizer stub 501 sem chamador — supabase/functions/image-optimizer/index.ts
- A0026 — leitor de balança nunca ligado — PackagingTaskDetail.tsx (sem onScaleWeight)
- A1143 (+dup A0937) — cast UntypedSupabase em 7 arquivos — packagingService.ts:36,43

A.8
- Perfil operador com navegação reduzida — MainLayout.tsx sem condição de papel
- A0567 — addActivityEntry nunca chamado — src/features/admin/hooks/useActivityLog.ts:38
- AutoShiftSummary sem turno noturno (+dups A1066, A0552) — AutoShiftSummary.tsx:24-27,83
- A0779 (+dups A1019, A0781, A0834, A0847) — Celebration* sem consumidor — ui/celebration.tsx:42-270
- A0812 — useBulkActions sem importador — src/hooks/useBulkActions.ts
- A0970 (+dup A0933) — contador de SLA vencido vira 0 em erro — usePackagingOverdueCount.ts:43,47
- A0672 (+dup A0838) — useFeedback sem consumidor — FeedbackProvider.tsx
- A0561 — conquistas gravam emoji, UI espera chave — calculate-rankings/index.ts:263,288
- A0851 — useRegisterShortcut sem consumidor — KeyboardShortcuts.tsx:279
- A0551 — 4 badges decorativos no quiosque — KioskMode.tsx:334-345
- A1283 — "Recorde pessoal" = eficiência×1.1 inventada — OperatorProductivityCard.tsx
- A0684 — useNotificationPreferences sem consumidor — notifications/index.ts
- A0689 — PushNotificationManager sem consumidor — notifications/index.ts
- A0954 — interface NotificationSettings sem uso — notifications/types/index.ts:20
- A0668 (+dups A0669, A0670) — NotificationsContext só escrito, nunca lido — useSmartDelayAlerts.ts:18 etc.
- A0351 — OpenAPI de send-push sem security — docs/operacoes/openapi-edge-functions.yaml
- useOperatorRankings mistura períodos (+dup A1057) — useOperatorRankings.ts:26-30
- A0546 — lastSeen só em memória — useOperatorPresence.ts:21
- A0547 (+dup A0548) — crachá do operador rejeitado pelo scanner — QRScanner.tsx:100
- A0686 — chat sem paginação (limit 100) — QuickChat.tsx:45
- A1345 — RPC create_operator sem chamador — functions.md:52
- A0968 — 3 implementações de som — useSoundFeedback.ts
- A0671 — ToastWithUndo montado sem consumidor — ProductDesignProvider.tsx
- A0643 (+dup A1296) — VAPID fixo no código, fora do .env.example — usePushSubscription.ts:21,41

## FALSO_POSITIVO (1)
- A0562 — gamification_settings foi removida de propósito — migrations/20261001150000_drop_dead_tables_and_func*.sql:22

## TOP 10 críticos (para o dono)
1. **Fotos de produção provavelmente não abrem mais** (tela da OS, do lote e rastreio do cliente): o sistema passou a guardar o "endereço interno" da foto, mas a galeria ainda tenta exibi-lo como link direto. (ProductionPhotos.tsx:80,93)
2. **Qualquer pessoa na internet pode consultar pedidos digitando números em sequência** no rastreio público; falta um 2º dado de confirmação. Depende da sua decisão sobre qual dado pedir.
3. **O rastreio público entrega fotos de produção a visitantes sem login** (mesma função do item 2). Decisão sua: mostrar ou não fotos ao cliente.
4. **Todo usuário logado lê todos os defeitos de embalagem** de qualquer tarefa (regra de acesso aberta demais). Precisa da sua aprovação para mudar o banco.
5. **Resgate de prêmios pode passar do saldo de pontos**: a conferência acontece só no navegador; dois cliques simultâneos ou uma leitura com falha deixam passar.
6. **Gamificação parada em produção**: o ranking nunca é calculado sozinho (zero linhas no banco); só funciona se um coordenador clicar em "Recalcular". Falta você aprovar a frequência do agendamento.
7. **Assinatura eletrônica de lote vale só na tela**: coordenador/gerente consegue alterar o lote direto pelo banco, sem assinar.
8. **Trilha de auditoria pode ter a "corrente" quebrada** quando duas ações gravam ao mesmo tempo (falta trava no banco).
9. **Remover operador pode ficar pela metade**: tira as máquinas e falha ao tirar o perfil (ou o contrário), deixando cadastro inconsistente.
10. **Resumo automático de turno ignora o turno da noite** (só conhece manhã e tarde, com horários diferentes da regra oficial 06/14/22h), então relatório/PDF noturno sai errado.

---

# Revalidação A.9 (BI/OEE/KPIs) e A.10 (Notificações) — origin/main a9594c30

Fonte: docs/estado/BALANCO-DOCS-2026-11-29.md:2466-3527 (205 itens: 109 A.9 + 96 A.10). Duplicatas contadas uma vez (coluna DUP = itens que repetem outro; herdam a categoria do item-base).

| Categoria | A.9 | A.10 | Total |
|---|---|---|---|
| CORRIGIDO | 24 | 7 | 31 |
| NAO_INICIADO | 35 | 16 | 51 |
| PARCIAL_ABANDONADO | 20 | 15 | 35 |
| PARALISADO_DONO | 1 | 11 | 12 |
| IMPLEMENTADO_ERRADO | 1 | 1 | 2 |
| FALSO_POSITIVO | 0 | 1 | 1 |
| **Únicos** | 81 | 51 | 132 |
| DUP (não contados acima) | 28 | 45 | 73 |
| **Total de itens** | 109 | 96 | 205 |


## CORRIGIDO

- #1 (A.9) Gêmeo Digital OEE 92,4% sem dado — src/pages/DigitalTwin.tsx:35-36,141 (null-safe, 'OS no periodo')
- #2 (A.9) Alertas fixos do Gêmeo Digital — src/pages/DigitalTwin.tsx:158-162 (removidos)
- #3 (A.9) Projeção de prazo do BI com constantes — BIAIInsights.tsx:72-105 (cadência real + business_config.operating_hours)
- #4 (A.9) Filtro Studio com técnicas inexistentes — src/constants/biConstants.ts:46-52; BIDashboard.tsx:95 (#405)
- #5 (A.9) Estado vazio nas seis tabelas — commit 06447961 (EnergyDashboard, BINormalView, BIComparisonView, KPIMachinesTab, OEEHeatmap)
- #6 (A.9) Botões 'Configurar indicador' KPIOverviewTab — KPIOverviewTab.tsx:41 (removidos, ee2ca5c7)
- #7 (A.9) Botões Ver previsões / Agendar Intervenção — PredictiveAnalyticsWidget.tsx:101; OEERecommendations.tsx:106
- #8 (A.9) Persistir meta do executivo em business_config — src/pages/ExecutiveDashboard.tsx:55-62,123
- #14 (A.9) Etapa 266 erro KPIDashboard — src/pages/KPIDashboard.tsx:105
- #15 (A.9) Etapa 267 erro OEEDashboard — src/pages/OEEDashboard.tsx:188,238
- #16 (A.9) Etapa 268 erro + retry Executivo — src/pages/ExecutiveDashboard.tsx:155-163
- #17 (A.9) Export CSV/PDF KPIs vazio — src/pages/KPIDashboard.tsx:58 (periodJobs real)
- #21 (A.9) Badge SECURE HASH fixo — src/pages/DigitalTwin.tsx:86 (removido)
- #23 (A.9) UI-13 eficiência fixa 95% no export — commit f1e3b7fe; src/features/analytics/lib/biJobEfficiency.test.ts:27
- #26 (A.9) UI-16 Painel Qualidade de Código congelado — useCodeQualityMetrics.ts removido (aecfd078)
- #27 (A.9) UI-17 Web Vitals fixos — src/pages/AdminTelemetriaPage.tsx:536 (traços reais)
- #31 (A.9) A0442 'Insights Gerados por IA' por if/else — AIInsights.tsx removido (f78d2b92)
- #32 (A.9) A0986 AlertCard morto — src/components/alerts/AlertCard.tsx removido (f78d2b92)
- #41 (A.9) A1250 Histórico/Otimizar/Aplicar sem ação — EfficiencyDashboard.tsx:86 (removidos); 5041b293
- #42 (A.9) A1252 engrenagens + ação do insight — KPIOverviewTab.tsx:41; BIAIInsights.tsx:126 (actionHref)
- #51 (A.9) A0458 fallback 92,4% removido — src/pages/DigitalTwin.tsx:36
- #54 (A.9) A0461 Histórico/Otimizar sem onClick — src/pages/EfficiencyDashboard.tsx:86 (removidos, a9594c30)
- #93 (A.9) A1132 Gêmeo e BIAI corrigidos — DigitalTwin.tsx:36; BIAIInsights.tsx:72-105
- #99 (A.9) A0444 spc_capability_history sem escritor — useSPC.ts:338-352; SPCDashboard.tsx:114
- #113 (A.10) Push conta sucesso sem VAPID — send-push-notification/index.ts:290-309 (503)
- #114 (A.10) Fuso America/Sao_Paulo em e-mails e PDF — d96e7334; send-tpm-email/index.ts:11-16; pdf-generator/index.ts:6
- #123 (A.10) F-002 aviso realtime de reset de senha — contexto realtime.md:28 (password_reset_requests publicada)
- #132 (A.10) EDG-13 daily_summaries insert simples — send-email-report/index.ts:368-393 (upsert + erro)
- #154 (A.10) Etapa 284 preferência de avisos visuais — 0e35fe5c; src/features/notifications/components/VisualToasters.tsx
- #159 (A.10) A0340 LGPD com retenção errada — docs/operacoes/LGPD.md:14 (90/180 dias)
- #171 (A.10) A1225 divergência realtime — contexto realtime.md:28 (password_reset_requests agora publicada)

## NAO_INICIADO

- #9 (A.9) SPC sem editar/inativar parâmetro nem anular medição — src/features/analytics/hooks/useSPC.ts (só update de limites :320 e alertas :265)
- #12 (A.9) Alternativa textual (tabela) para gráficos de BI — grep 'Ver dados' em src/features/analytics vazio
- #29 (A.9) A0453 texto '3,5%' inventado no advisor financeiro — src/components/abc/AIFinancialAdvisor.tsx:44
- #36 (A.9) Fallback produced_quantity  — | quantity infla perdas|LossesTable.tsx:85; ShiftSummaryCard.tsx:25; OperatorQuickHistory.tsx:43
- #40 (A.9) A1275 ROI: economia 50% fixa, OEE=100-perda — BIPredictiveROI.tsx:21,24
- #44 (A.9) A0926 thresholds de gargalo só em memória — SettingsGeneralTab.tsx:26; useBottleneckPrediction.ts:28
- #48 (A.9) A1273 cenário otimizado custo×0,65 rotulado '(IA)' — src/components/digital-twin/CostSimulationCard.tsx:16-17,31
- #49 (A.9) Custo de perdas no tooltip com 10 e 5,5 fixos — LossesTable.tsx:185,189
- #55 (A.9) A0457 '4%' e '/15 árvores' inventados — AIEnergyAdvisor.tsx:39,49
- #56 (A.9) A0456 CO2 0,088 fixo e score 'Simplified' — useEnergy.ts:222,227
- #62 (A.9) Etapa 57 NaN sem guarda de denominador — SimulationDashboard.tsx:110; AIFinancialAdvisor.tsx:33,53
- #63 (A.9) Etapa 71 alerta SPC sem checar erro; sample_number por count — useSPC.ts:217-249
- #64 (A.9) A0491 AutonomousEventLog com Math.random no Executivo — src/components/autonomous/AutonomousEventLog.tsx:17,41
- #65 (A.9) A0439 drill-down = toast.info — ExecutiveNorthStar.tsx:15; ExecutiveChartsRow1.tsx:12,71
- #66 (A.9) A0437 eficiência top operador = jobs×100 — useExecutiveDashboard.ts:362
- #67 (A.9) A1264 4 KPIs executivos fixos em 0 — useExecutiveDashboard.ts:174-180
- #72 (A.9) A0994 heatmap slice(0,48) e ocupação /5 — src/components/machines/FactoryHeatmap.tsx:45,78
- #73 (A.9) A1276 HyperInsights array fixo (rótulo demo) — HyperInsights.tsx:16,59
- #74 (A.9) A1253 input de filtro sem value/onChange — BIPeriodFilters.tsx:168-171
- #75 (A.9) A1270 textos 'IA' fixos (15%, 4,2%, 48h, 100%) — ExecutiveNorthStar.tsx:82,94,106
- #78 (A.9) A0714 rota /kpis libera coordinator; RLS kpi_alerts só admin/manager — AppRoutes.tsx:212 vs policies.md:98
- #79 (A.9) A0957 confiança 0.9-i*0.05 — useKPIs.ts:344
- #80 (A.9) A0433 metas de KPI só em useState — src/pages/KPIDashboard.tsx:51
- #81 (A.9) A0027 literal 2,5 duplicado, sem vigência — useKPIs.ts:176-177
- #85 (A.9) A1208 metrics-collector insert sem checar erro — supabase/functions/metrics-collector/index.ts:68-71
- #88 (A.9) A0414 OEE=100 sem dado; 11h fixas — src/features/production/services/oeeCalculations.ts:19,68
- #89 (A.9) A0415 oeeTrend=100 sem tempo real — useSchedulingData.ts:240
- #91 (A.9) A0432 recomendações OEE fora do domínio (esteiras, bicos) — OEERecommendations.tsx:39,49
- #92 (A.9) A0352 OpenAPI sem security de calculate-rankings/ml-predictions — docs/operacoes/openapi-edge-functions.yaml
- #98 (A.9) A0426 simulador OEE só estado local — src/pages/OEEDashboard.tsx:166-167
- #100 (A.9) A0445 regra de tendência dispara com 6, não 7 — useSPC.ts:426-432
- #102 (A.9) A0959 lista de studios duplicada — useOEE.ts:154; src/features/analytics/constants/oee.ts:13
- #104 (A.9) A0392 medium_threshold (%) usado como minutos — useLoadBalancingWithActions.ts:112,143
- #107 (A.9) A0983 7 de 8 limites de alerta só em localStorage — src/components/settings/SettingsAlertsTab.tsx
- #109 (A.9) A0960 turnos fixos 07-15/15-23/23-07 — useOEE.ts:300
- #115 (A.10) Mecanismo único de preferências de notificação — useNotificationPreferences só no barrel (notifications/index.ts:5)
- #117 (A.10) Chat mostra mensagens antigas primeiro — src/components/chat/QuickChat.tsx:44
- #118 (A.10) Clique na notificação não navega ao contexto — src/contexts/NotificationsContext.tsx; NotificationsList sem action_url
- #120 (A.10) Toast crítico com ação 'Ver job' — src/hooks/useSmartDelayAlerts.ts
- #122 (A.10) Sincronizar contador entre abas — grep BroadcastChannel vazio
- #125 (A.10) Notificações do sistema não viram Web Push — só new-device-alert chama send-push-notification
- #126 (A.10) Regras de papel conflitantes no broadcast — send-push-notification/index.ts:239 vs :254
- #129 (A.10) Botão de teste de e-mail TPM não chama provedor — useTPMNotifications.ts:209-224
- #157 (A.10) Etapa 73 lista de notificações esconde falha — useNotifications.ts:112-113 (catch → vazio)
- #158 (A.10) Etapa 76 desativar push sem checar erro do delete — useWebPushNotifications.ts:170-175; usePushNotifications.ts:209-212
- #160 (A.10) A0043 sem fuso/quiet hours em preferências — contexto user_notification_settings.md
- #163 (A.10) A0038 outbox unificado — só tpm_notification_queue
- #164 (A.10) send-email-report sem teto de 25 destinatários — send-email-report/index.ts:83
- #165 (A.10) send-push-notification sem Zod — send-push-notification/index.ts (sem schema)
- #169 (A.10) A0708 prompt de push não faz subscribe — PushNotificationPrompt.tsx:68-69
- #194 (A.10) A0711 tpm-notifications sem cron — contexto cron.md (nenhum job aponta /tpm-notifications)

## PARCIAL_ABANDONADO

- #10 (A.9) Energia: editar/excluir leitura e metas (createTarget sem tela) — src/features/analytics/hooks/useEnergy.ts:289,321
- #11 (A.9) Parada de máquina sem tela (useMachineDowntime sem consumidor) — src/features/production/hooks/useMachineDowntime.ts (só barrel)
- #13 (A.9) Etapa 257 verificação em produção ainda [~] — docs/qa/05-PROGRESSO.md:203
- #20 (A.9) 13 hooks órfãos; spc writer feito, demais pendentes — useSPC.ts:338 (feito); useMachineDowntime/useDataImport sem uso
- #28 (A.9) UI-20 toasts sem ação (drill-down) — ExecutiveChartsRow1.tsx:12,71
- #30 (A.9) A1291 advisors com % constante — AIFinancialAdvisor.tsx:44; AIEnergyAdvisor.tsx:39
- #33 (A.9) A0958 badge 'Análise em Tempo Real' estático — src/features/analytics/components/oee/MaterialEfficiencyChart.tsx:36
- #34 (A.9) A0443 BIComparisonView sem consumidor — só src/features/analytics/index.ts
- #35 (A.9) A0440 projeção ok; texto 'Falhas... 12%' fixo — BIAIInsights.tsx:119,127
- #37 (A.9) A0441 Simulador Preditivo = OEE×1,12 — BIAIInsights.tsx:48
- #46 (A.9) A1163 DelaysAnalysis integrado; QuickActions ainda morto — FuturisticBI.tsx:391; src/components/dashboard/QuickActions.tsx
- #47 (A.9) A0863 rls_test_results sem leitor — types.ts (só gerado)
- #52 (A.9) A1150 OEE/rótulo ok; FactoryFloorMap com Math.random — src/components/digital-twin/FactoryFloorMap.tsx:91-93
- #53 (A.9) A1366 external-db-bridge sem chamador; query_telemetry vazia — supabase/functions/external-db-bridge/index.ts:26
- #70 (A.9) A1360 exportOEETabledData sem consumidor — src/lib/oeeExport.ts:22
- #76 (A.9) A0128 AIWorkforceAdvisor removido; outros 4 seguem — HyperInsights.tsx:16; TechnicalTelemetryPanel.tsx:15-34
- #82 (A.9) A0434 previsão = média repetida, confiança arbitrária — useKPIs.ts:344
- #83 (A.9) A0090 AIWorkforceAdvisor removido; KPIs literais AuthPage — src/pages/AuthPage.tsx:239
- #94 (A.9) A1071 ~30 painéis fabricados: parte removida, parte segue — TechnicalTelemetryPanel.tsx:15-34; FactoryFloorMap.tsx:91; HyperInsights.tsx:16
- #103 (A.9) A1235 kpi_alerts lido; ficha técnica/TPM audit sem leitor — types.ts (só gerado)
- #119 (A.10) Push deep link cai em /seguranca (rota inexistente) — public/sw.js:174; new-device-alert/index.ts:285
- #121 (A.10) Marcar como lida sem optimistic/desfazer — useNotifications.ts
- #138 (A.10) A1383 destinatários só via user_notification_settings (0 linhas) — send-tpm-email, send-loss-risk-alert, cron-alert-email
- #141 (A.10) A0705 UI WhatsApp sem provedor — TPMNotificationSettings.tsx:168-169,211
- #142 (A.10) A0693 sem teste dos watchers de notificação — InAppNotificationWatcher sem teste
- #143 (A.10) A0715 PushNotificationManager etc. sem consumidor — src/features/notifications/index.ts
- #144 (A.10) A0804 NotificationsContext só com produtores — useSmartDelayAlerts.ts:18; InAppNotificationWatcher.tsx:18
- #147 (A.10) A0713 sino conta só push_notifications — useNotifications.ts:118-128
- #150 (A.10) A1357 send-email-report sem chamador nem cron — grep vazio em src/ e contexto cron.md
- #156 (A.10) Etapa 292 hooks órfãos [~] — 05-PROGRESSO.md:328
- #166 (A.10) A0573 push/e-mail de ranking sem cron — contexto cron.md (sem calculate-rankings)
- #174 (A.10) A1350 realtimeChannel sem fallback de polling — src/lib/realtimeChannel.ts
- #192 (A.10) A0696 ToastWithUndo montado sem disparo real — ProductDesignProvider.tsx
- #198 (A.10) A1039 chave VAPID hardcoded, sem VITE_VAPID_PUBLIC_KEY — .env.example sem VITE_VAPID; usePushSubscription.ts:21
- #203 (A.10) A0041 dois hooks de Web Push divergentes — useWebPushNotifications.ts vs usePushSubscription.ts

## PARALISADO_DONO

- #71 (A.9) A0325 fórmulas MTBF/MTTR/kW sem regra do dono — docs/contexto/regras/manual (sem decisão)
- #110 (A.10) SMTP próprio (Resend) e limite de envio — contexto auth.md:285 smtp_host null; :239 rate_limit_email_sent=2
- #111 (A.10) Templates de e-mail de auth em PT-BR — contexto auth.md:181,188 (inglês)
- #112 (A.10) Remetente no domínio da empresa (RESEND_FROM) — 6 ocorrências 'resend.dev' em supabase/functions
- #116 (A.10) Fechar INSERT do cliente em tpm_notification_logs (DDL) — contexto policies.md:293; useTPMNotifications.ts:209,234
- #124 (A.10) F-008 Web Push nunca verificado em produção — push_subscriptions vazia; depende de dispositivo real
- #127 (A.10) F-011 inscrição real e envio em massa — depende de alguém aceitar push
- #128 (A.10) E-mail TPM/perda sem RESEND_API_KEY — contexto edge-functions.md:42-57 (sem RESEND_API_KEY)
- #130 (A.10) Canal WhatsApp sem provedor (decisão) — sem edge function de envio
- #137 (A.10) A0637 VITE_ALERT_WEBHOOK_URL vazio — .env.example:40; src/lib/logger.ts:392
- #140 (A.10) A0704 SMS/Twilio inexistente — zero código Twilio
- #184 (A.10) A0039 domínio verificado + webhook bounce do Resend — supabase/functions/_shared/emailDelivery.ts

## IMPLEMENTADO_ERRADO

- #97 (A.9) REGISTRY diz pg_cron para rankings/daily-summary; cron real não tem — supabase/functions/REGISTRY.md:33,40 vs contexto cron.md (10 jobs, nenhum)
- #155 (A.10) Etapa 286 marcada [x], mas contagem segue só push — 05-PROGRESSO.md:210 vs useNotifications.ts:118-128

## FALSO_POSITIVO

- #173 (A.10) A0697 dependência de permissão do navegador — inerente à Web Notification API (o resto corrigido)

## Duplicatas

- #18 Meta executivo não persiste → mesmo problema do #8 (CORRIGIDO)
- #19 FUN-07 meta executivo → mesmo problema do #8 (CORRIGIDO)
- #22 BIAIInsights 52 pç/h e 85 → mesmo problema do #3 (CORRIGIDO)
- #24 Studio technique_id inexistente → mesmo problema do #4 (CORRIGIDO)
- #25 UI-14 Studio Beta → mesmo problema do #4 (CORRIGIDO)
- #38 A1308 Studio Alfa/Beta/Gamma → mesmo problema do #4 (CORRIGIDO)
- #39 A1274 OEE simulado fixo → mesmo problema do #37 (PARCIAL_ABANDONADO)
- #43 A1159 Histórico/Otimizar → mesmo problema do #54 (CORRIGIDO)
- #45 A0972 /code-quality literais → mesmo problema do #26 (CORRIGIDO)
- #50 SPC só-criação → mesmo problema do #9 (NAO_INICIADO)
- #57 A1261 createTarget/resolveAlert sem UI → mesmo problema do #10 (PARCIAL_ABANDONADO)
- #58 Etapa 271 vazio BI → mesmo problema do #5 (CORRIGIDO)
- #59 Etapa 272 vazio energia → mesmo problema do #5 (CORRIGIDO)
- #60 Etapa 53 preço fixo (+ receita ×2,5) → mesmo problema do #49 (NAO_INICIADO)
- #61 Etapa 56 thresholds não persistem → mesmo problema do #44 (NAO_INICIADO)
- #68 A0438 meta executivo → mesmo problema do #8 (CORRIGIDO)
- #69 A0435 placeholders 0 → mesmo problema do #67 (NAO_INICIADO)
- #77 A0961 52/85 → mesmo problema do #3 (CORRIGIDO)
- #84 A1154 AUTONOMOUS_EVENTS fixos → mesmo problema do #64 (NAO_INICIADO)
- #86 A0764 exportOEETabledData → mesmo problema do #70 (PARCIAL_ABANDONADO)
- #87 A1176 exportOEETabledData → mesmo problema do #70 (PARCIAL_ABANDONADO)
- #90 A0430 INSIGHTS hardcoded → mesmo problema do #73 (NAO_INICIADO)
- #95 ~30 painéis com Math.random → mesmo problema do #94 (PARCIAL_ABANDONADO)
- #96 A1042 produced_quantity  → mesmo problema do #36 (NAO_INICIADO)
- #101 A1292 taxonomia Studio → mesmo problema do #4 (CORRIGIDO)
- #105 A0064 telemetria e eventos autônomos simulados → mesmo problema do #64 (NAO_INICIADO)
- #106 A0615 query_telemetry vazia → mesmo problema do #53 (PARCIAL_ABANDONADO)
- #108 Thresholds % vs minutos → mesmo problema do #104 (NAO_INICIADO)
- #131 AUT-02 reset 2/h sem SMTP → mesmo problema do #110 (PARALISADO_DONO)
- #133 Dois motores de preferências → mesmo problema do #115 (NAO_INICIADO)
- #134 INT-01 sem chave de e-mail → mesmo problema do #128 (PARALISADO_DONO)
- #135 Remetente @resend.dev → mesmo problema do #112 (PARALISADO_DONO)
- #136 INT-08 VAPID → mesmo problema do #113 (CORRIGIDO)
- #139 A1245 limites salvos só em localStorage → mesmo problema do #107 (NAO_INICIADO)
- #145 A1010 NotificationsContext → mesmo problema do #144 (PARCIAL_ABANDONADO)
- #146 A0616 cron-alert-email sem chave → mesmo problema do #128 (PARALISADO_DONO)
- #148 A1197 send-loss-risk sem chave → mesmo problema do #128 (PARALISADO_DONO)
- #149 A1196 send-tpm-email sem chave/remetente → mesmo problema do #128 (PARALISADO_DONO)
- #151 A0701 send-email-report sem chamador → mesmo problema do #150 (PARCIAL_ABANDONADO)
- #152 A1211 → mesmo problema do #150 (PARCIAL_ABANDONADO)
- #153 A0370 → mesmo problema do #150 (PARCIAL_ABANDONADO)
- #161 A0712 → mesmo problema do #144 (PARCIAL_ABANDONADO)
- #162 A0695 → mesmo problema do #144 (PARCIAL_ABANDONADO)
- #167 A0709 VAPID fallback → mesmo problema do #113 (CORRIGIDO)
- #168 A1355 só new-device-alert dispara push → mesmo problema do #125 (NAO_INICIADO)
- #170 A1149 /seguranca → mesmo problema do #119 (PARCIAL_ABANDONADO)
- #172 A0691 password_reset_requests → mesmo problema do #123 (CORRIGIDO)
- #175 A0683 → mesmo problema do #128 (PARALISADO_DONO)
- #176 A0699 → mesmo problema do #128 (PARALISADO_DONO)
- #177 A1140 → mesmo problema do #128 (PARALISADO_DONO)
- #178 A0585 → mesmo problema do #128 (PARALISADO_DONO)
- #179 A0586 → mesmo problema do #128 (PARALISADO_DONO)
- #180 A0632 → mesmo problema do #128 (PARALISADO_DONO)
- #181 A0700 trigger chama função sem chave → mesmo problema do #128 (PARALISADO_DONO)
- #182 A0702 → mesmo problema do #128 (PARALISADO_DONO)
- #183 A0703 → mesmo problema do #128 (PARALISADO_DONO)
- #185 Secrets ausentes RESEND/BITRIX/TWILIO → mesmo problema do #128 (PARALISADO_DONO)
- #186 A0465 → mesmo problema do #150 (PARCIAL_ABANDONADO)
- #187 A0499 → mesmo problema do #128 (PARALISADO_DONO)
- #188 A1353 VAPID → mesmo problema do #113 (CORRIGIDO)
- #189 A0498 → mesmo problema do #128 (PARALISADO_DONO)
- #190 A0710 WhatsApp na UI → mesmo problema do #141 (PARCIAL_ABANDONADO)
- #191 A1070 limites só localStorage → mesmo problema do #107 (NAO_INICIADO)
- #193 A0974 sem agendamento → mesmo problema do #194 (NAO_INICIADO)
- #195 A0497 → mesmo problema do #194 (NAO_INICIADO)
- #196 A0981 Twilio → mesmo problema do #140 (PARALISADO_DONO)
- #197 Duas chaves VAPID não verificáveis → mesmo problema do #124 (PARALISADO_DONO)
- #199 A1354 → mesmo problema do #198 (PARCIAL_ABANDONADO)
- #200 A1136 → mesmo problema do #198 (PARCIAL_ABANDONADO)
- #201 A0308 → mesmo problema do #198 (PARCIAL_ABANDONADO)
- #202 A0707 → mesmo problema do #198 (PARCIAL_ABANDONADO)
- #204 A0698 prompt usa hook sem subscribe → mesmo problema do #169 (NAO_INICIADO)
- #205 A1135 WhatsApp fabricado → mesmo problema do #141 (PARCIAL_ABANDONADO)

## TOP 10 críticos (linguagem de negócio)

1. **Nenhum e-mail do sistema sai** (#128 + 17 duplicatas): alertas de manutenção, risco de perda, relatórios e aviso de novo dispositivo dependem de uma chave do Resend que não existe em produção. Depende do dono criar a conta/chave.
2. **Recuperar senha trava em 2 e-mails por hora e chega em inglês** (#110, #111): o Supabase usa o servidor de e-mail padrão, sem SMTP próprio. Depende do dono.
3. **Contador de notificações mente** (#155, #147): o progresso marca a etapa 286 como feita, mas o sino só conta um dos quatro tipos de aviso; alertas de manutenção e previsões não aparecem no número.
4. **Lista de notificações em branco quando o banco falha** (#157): o erro vira "nenhuma notificação", e o gestor acha que está tudo bem.
5. **Painel executivo mostra textos de "IA" e eventos inventados** (#75, #64, #65): "15% acima da média", "pico em 48h", "100% auditado" e uma lista de eventos sorteados. Clicar nos cards só mostra um aviso.
6. **Quatro indicadores do executivo sempre em zero** (#67): tempo de ciclo, manutenções feitas/pendentes e tempo parado nunca são calculados.
7. **OEE mostra 100% quando não há dado** (#88, #89): um dia sem produção aparece como desempenho perfeito.
8. **Coordenador abre /kpis, mas a aba de alertas vem vazia** (#78): a rota libera coordinator e o banco só mostra os alertas para admin/manager.
9. **Desativar o push pode falhar sem aviso** (#158), e **o aceite do push não inscreve o aparelho** (#169): a pessoa acha que ligou ou desligou, e nada muda.
10. **Perdas e receita do BI usam preço fixo, e a quantidade planejada conta como produzida** (#49, #60, #36): o custo de perda usa R$10 e R$5,50 fixos, a receita usa ×2,5 e uma OS não finalizada conta como produzida.

---

## A.9. Indicadores: BI, OEE, KPIs e painéis (109 pendências)

- **Gêmeo Digital mostra OEE 92,4% sem dado** — ausente
  - Falta: Trocar `|| 92.4` por `?? null` e mostrar estado vazio sem veredito quando não houver dado; corrigir o rótulo 'Frota Ativa'.
  - Evidência: src/pages/DigitalTwin.tsx:35 `const oee = kpiData?.productivityByTechnique?.[0]?.occupancyRate || 92.4;`; :110 `{oee > 90 ? 'Excelente' : 'Abaixo da Meta'}`; :119 'Frota Ativa'; rota /digital-twin em src/routes/AppRoutes.tsx:228
  - Fontes: docs/qa/04-PLANO.md:1356 Etapa 068 (UI-11)
- **Alertas fixos do Gêmeo Digital** — fabricado
  - Falta: Remover o bloco 'Alertas de Espelhamento', que gera cartões fixos ('MÁQUINA {i+2} / Variação térmica detectada / SINCRO OK') a partir de [1,2], ou ligá-lo a maintenance_alerts se o dono quiser manter a área.
  - Evidência: src/pages/DigitalTwin.tsx:157-169 `{[1, 2].map(i => ( ... MÁQUINA {i + 2} ... Variação térmica detectada ... SINCRO OK`
  - Fontes: docs/qa/04-PLANO.md:1379 Etapa 069 (UI-11)
- **Projeção de prazo do BI com constantes inventadas** — fabricado
  - Falta: Somar a quantity das OS pendentes de biMetrics.periodJobsList, derivar a cadência da produção concluída no período, tirar a jornada de business_config se existir e mostrar 'sem base para projeção' quando faltar histórico.
  - Evidência: src/features/analytics/components/bi/BIAIInsights.tsx:57-60 `const avgPiecesPerHour = 52; const totalRemainingPieces = biMetrics.toDoJobs * 85; ... (hoursToClear / 7.5)`
  - Fontes: docs/qa/04-PLANO.md:1402 Etapa 070 (UI-12)
- **Filtro por Studio do BI com técnicas inexistentes** — ausente
  - Falta: Falta o dono confirmar se a segmentação por Studio existe. Se existir: corrigir o de-para para os slugs reais (fiber-laser, silk-textile, laser-co2...) e deixar uma única fonte em biConstants.ts, usada pelas 3 telas. Se não existir: remover o filtro. Hoje o de-para está triplicado: BIDashboard com mapa local, biConstants.STUDIO_MAP e FuturisticBI por includes('Laser'/'UV').
  - Evidência: src/pages/BIDashboard.tsx:91-95 studioMap local com 'uv-print','sublimation','pad-printing','silkscreen','embroidery','laser-fiber'; src/constants/biConstants.ts:44-48 STUDIO_MAP igual; src/features/analytics/components/bi/FuturisticBI.tsx:86-89,114-116 por includes('Laser'/'UV'); nas migrations só 
  - Fontes: docs/qa/04-PLANO.md:1448 Etapa 072 (UI-14)
- **Estado vazio nas seis tabelas que mostram só o cabeçalho** — ausente
  - Falta: Falta uma linha de estado vazio (colSpan com mensagem específica) ou EmptyState em EnergyDashboard 'Últimas Leituras', na tabela de utilização do BINormalView, no BIComparisonView, no KPIMachinesTab (inclusive com o filtro de busca sem resultado) e nas outras duas do módulo BI. O plano não as nomeia e não as localizei.
  - Evidência: src/pages/EnergyDashboard.tsx:153-166: `consumption.slice(0, 15).map(...)` sem ramo vazio; BIComparisonView.tsx:137 `biMetrics.machineUtilization.map(` sem ramo vazio; KPIMachinesTab.tsx:86-88 `.filter(...).map(` sem ramo vazio; BINormalView.tsx:99-102 só tem BIEmptyState para a tela inteira, e a ta
  - Fontes: docs/qa/04-PLANO.md:2150 (Etapa 110, UI-23); 05-PROGRESSO.md:267
- **Botões 'Configurar indicador' em KPIOverviewTab** — ausente
  - Falta: Os dois botões de ícone seguem sem onClick. Falta ligar à ação de configurar/detalhar o indicador, se existir, ou removê-los e registrar em Achados novos.
  - Evidência: src/features/analytics/components/bi/executive/KPIOverviewTab.tsx:43 e :83 '<Button variant="ghost" size="icon" className="h-6 w-6" aria-label="Configurar indicador"><Settings2 .../></Button>', sem onClick.
  - Fontes: docs/qa/04-PLANO.md:3355 Etapa 172
- **Botões 'Ver todas as previsões' (PredictiveAnalyticsWidget) e 'Agendar Intervenção' (OEERecommendations)** — ausente
  - Falta: Os dois botões seguem sem onClick. Falta navegar para a lista de previsões e ligar 'Agendar Intervenção' à criação de manutenção, se houver mutation para isso. Se não houver, falta remover os botões e registrar em Achados novos.
  - Evidência: src/components/dashboard/PredictiveAnalyticsWidget.tsx:95 '<Button variant="ghost" size="sm" ...>Ver todas as {predictions.length} previsões', sem onClick. src/features/analytics/components/oee/OEERecommendations.tsx:100 '<Button variant="ghost" ...>Agendar Intervenção', sem onClick.
  - Fontes: docs/qa/04-PLANO.md:3415 Etapa 175
- **Persistir a meta do painel executivo em business_config** — ausente
  - Falta: Gravar e ler a meta via useBusinessConfig, com 85 como reserva, e mostrar erro se a gravação falhar. Falta o dono decidir se a meta é única ou por técnica.
  - Evidência: src/pages/ExecutiveDashboard.tsx:43 tem `useState<number>(85)`. handleSaveGoal (:95-104) só faz setGlobalGoal e toast 'Meta global atualizada'. Não há referência a business_config nem a useBusinessConfig no arquivo.
  - Fontes: docs/qa/04-PLANO.md:3846 (Etapa 197, FUN-07)
- **SPC: editar/inativar parâmetro e corrigir/anular medição com trilha** — ausente
  - Falta: Falta mutation e tela para editar limites e inativar parâmetro; a coluna is_active já existe. Para corrigir ou anular medição com trilha (quem e por quê) falta policy de UPDATE em spc_measurements, que hoje não existe, e provavelmente colunas de anulação e motivo. Isso é DDL em produção.
  - Evidência: src/features/analytics/hooks/useSPC.ts:153-169 tem createParameter (insert); :179-224 addMeasurement (insert); :261-265 acknowledgeAlert (update de alerta); :281-320 calculateControlLimits só regrava os limites calculados. Não há mutation de edição, inativação ou correção. src/pages/SPCDashboard.tsx
  - Fontes: docs/plano-190-etapas-261122.md:1110 (etapa 164)
- **Energia: editar/excluir leitura e gestão de metas** — morto
  - Falta: Falta mutation e tela para editar e excluir leitura com trilha; as policies de UPDATE e DELETE já existem. Falta também uma tela de metas que use createTarget, ou então remover o createTarget.
  - Evidência: src/features/analytics/hooks/useEnergy.ts:247-260 addConsumption (insert); :272-276 resolveAlert (update em alertas); :289-293 createTarget, exportado em :321. No grep em src/**/*.tsx, createTarget não tem nenhum chamador; src/pages/EnergyDashboard.tsx:30 só usa addConsumption. Snapshot energy_consu
  - Fontes: docs/plano-190-etapas-261122.md:1122 (etapa 166)
- **Registro de perda e de parada de máquina na interface** — parcial
  - Falta: A perda já é registrada pela aba Perdas do JobDetailsModal (PR #325). Falta: (a) tela para registrar e encerrar parada de máquina, porque o useMachineDowntime continua sem nenhum consumidor; (b) filtro e limite na consulta de perdas, porque OEELossesChart chama useProductionLosses() sem filtro e baixa todas as perdas; (c) entrada de perda na tela do operador.
  - Evidência: src/components/jobs/JobLossesTab.tsx:33 e :50 chamam recordLossAsync; JobDetailsModal.tsx:330 tem a aba 'losses'. O snapshot production_losses.md tem a policy INSERT 'Active roles can insert losses'. useMachineDowntime só aparece em src/features/production/index.ts:6 e na própria definição. src/feat
  - Fontes: docs/plano-190-etapas-261122.md:1134 (etapa 168)
- **Alternativa textual para gráficos de BI** — ausente
  - Falta: Os gráficos de BI/OEE/executivo não têm <details> 'Ver dados' com tabela acessível nem aria-label de resumo no container. Também não há e2e/axe dedicado.
  - Evidência: grep 'Ver dados|<details|ChartDataTable|accessibilityLayer' em src/**/*.tsx sem resultado; não há role="img" com aria-label em containers de gráfico
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:863 etapa 93

### Achados da rodada de continuação (15 trechos novos + revalidação dos 1.384 achados herdados)

- **Etapa 257 — Verificar em produção que painéis não mostram número inventado** — ausente
  - Falta: Nenhum ajuste.
  - Evidência: Nenhuma entrada '### 257' na seção Evidências. | docs/qa/05-PROGRESSO.md:202 — caixa '[ ]'.
  - Fontes: docs/qa/04-PLANO.md:5058-5076
  - Verificação: 2/2 confirmaram
  - Depende do dono: sim
- **Etapa 266 — Estado de erro em o painel de indicadores (KPIDashboard)** — ausente
  - Falta: Igual ao reportado.
  - Evidência: grep -n isError src/pages/KPIDashboard.tsx → 0. | sed -n '45,60p' src/pages/KPIDashboard.tsx confirmado.
  - Fontes: docs/qa/04-PLANO.md:5237-5254
  - Verificação: 2/2 confirmaram
- **Etapa 267 — Estado de erro em o painel de eficiência de máquina (OEEDashboard)** — ausente
  - Falta: Igual ao reportado.
  - Evidência: grep -n isError src/pages/OEEDashboard.tsx → 0. | sed -n '180,195p' e grep -n SectionErrorBoundary src/pages/OEEDashboard.tsx confirmados.
  - Fontes: docs/qa/04-PLANO.md:5256-5273
  - Verificação: 2/2 confirmaram
- **Etapa 268 — Estado de erro em o painel executivo (ExecutiveDashboard)** — parcial
  - Falta: Separar 'if (error)' de 'if (!kpis)' como estados distintos e adicionar ação de retry (onClick chamando refetch de useExecutiveDashboard) no Card de erro, como já descrito pelo auditor.
  - Evidência: src/pages/ExecutiveDashboard.tsx:60 ('const { data: kpis, isLoading, error } = useExecutiveDashboard(...)'); linhas 127-138 (Card estático sem botão de retry, disparado também quando '!kpis'). | grep -n "onClick" src/pages/ExecutiveDashboard.tsx → só linhas 295, 298, 301 (export/metas); nenhum onClick dentro do bloco de erro L127-138.
  - Fontes: docs/qa/04-PLANO.md:5275-5292
  - Verificação: 2/2 confirmaram
- **Exportacao CSV/PDF do painel de KPIs sempre vazia (periodJobsList: [])** — ausente
  - Falta: Mesmo do achado original: passar a lista real de jobs do período em KPIDashboard.tsx:57, como FuturisticBI.tsx já faz.
  - Evidência: src/pages/KPIDashboard.tsx:57 ainda `useBIExport({ periodJobsList: [] })`; useBIExport.ts:45,96 continuam lendo esse array vazio. | src/pages/KPIDashboard.tsx:57 'const { handleExport } = useBIExport({ periodJobsList: [] });'.
  - Fontes: docs/qa/03-ACHADOS.md:1154-1161 (FUN-03)
  - Verificação: 2/2 confirmaram
- **Meta do Dashboard Executivo nao e persistida (volta a 85% a cada recarga)** — ausente
  - Falta: Igual ao achado original: persistir a meta em business_config via useBusinessConfig e inicializar globalGoal a partir dela.
  - Evidência: src/pages/ExecutiveDashboard.tsx:43 ainda `const [globalGoal, setGlobalGoal] = useState<number>(85)`; nenhuma referencia a business_config/useBusinessConfig nesse arquivo. | grep -n 'globalGoal|business_config|useBusinessConfig' src/pages/ExecutiveDashboard.tsx só retorna as linhas 43 e 155, ambas do estado local em memória.
  - Fontes: docs/qa/03-ACHADOS.md:1262-1269 (FUN-07)
  - Verificação: 2/2 confirmaram
- **FUN-07 — meta do painel executivo não persiste; volta a 85% ao recarregar** — ausente
  - Falta: Igual ao relatado: persistir a meta em alguma tabela (ex.: configurações/metas) e carregá-la no mount, em vez de useState local com valor hardcoded 85.
  - Evidência: src/pages/ExecutiveDashboard.tsx:45,96-104. | src/pages/ExecutiveDashboard.tsx:43,45,96-105.
  - Fontes: 02-CENARIOS.md G10
  - Verificação: 2/2 confirmaram
- **Treze hooks/componentes exportados e nunca integrados; spc_capability_history sem escritor** — morto
  - Falta: Igual ao achado original: decidir item a item entre integrar (useDataImport e o escritor de spc_capability_history) e remover os demais.
  - Evidência: Confirmados ainda sem consumidor real: useDataImport, useSavedFilters, useDashboardSettings, useVersionHistory, useSPCCapability, useToggleCountryRule, useProductionLot, useSearchLots (so a propria definicao em cada grep); AuditTrailDrawer/DelaysAnalysis/NotificationCard/CreateLotModal sem import algum (confirmado tambem por docs/contexto/codigo/baseline.json->alertas.componentes_orfaos de hoje, que ainda lista todos). src/features/analytics/hooks/useSPC.ts:131-141 (useSPCCapability) continua so com `.select('*')`, nenhum insert em spc_capability_history. | useDataImport: só define (admin/hooks/useDataImport.ts:43) + re-export no barril (admin/index.ts:10), 0 consumidores. useSearchLots/useProductionLot: só aparecem na própria definição em useTraceability.ts e no arquivo de teste useTraceability.test.ts (renderHook isolado), sem uso em componente/rota. LotLabelPrint: só a definição (components/traceability/LotLabelPrint.tsx:30) e uma menção em COMENTÁRIO (JobQRCode.tsx:104, '... como em LotLabelPrint'), não é import/uso. useSPCCapability/useToggleCountryRule/useSavedFilters/useDashboardSettings/useVersionHistory: 1-2 ocorrências, todas na própria definição/teste. grep -rn spc_capability_history não mostra nenhum .insert/.upsert, só SELECTs e DDL/policies de migration.
  - Fontes: docs/qa/03-ACHADOS.md:1280-1287 (FUN-09)
  - Verificação: 2/2 confirmaram
- **Gêmeo Digital: badge 'SECURE HASH: 100% OK' fixo, sem verificação** — parcial
  - Falta: Nenhuma mudança necessária; item já está correto como 'parcial' com o residual isolado na linha 64.
  - Evidência: src/pages/DigitalTwin.tsx:64: `<Sparkles .../> SECURE HASH: 100% OK` — literal fixo, sem hook nem query associada (grep 'SECURE HASH' só essa linha). | Grep -i 'hash' em src/pages/DigitalTwin.tsx retorna apenas a linha 64.
  - Fontes: 03-ACHADOS.md:562-569 (UI-11)
  - Verificação: 2/2 confirmaram
- **BIAIInsights projeta prazo de entrega a partir de 3 constantes de capacidade inventadas (52 peças/h, 85 peças/pedido, 7,5h)** — ausente
  - Falta: Nenhuma mudança necessária; item já está correto como 'ausente'.
  - Evidência: src/features/analytics/components/bi/BIAIInsights.tsx:57-96 — constantes e textos idênticos aos citados no achado original (grep 'avgPiecesPerHour\|bicos injetores\|Studio Alfa' confirma presença). | Leitura direta de BIAIInsights.tsx linhas 1-100 confirma as constantes e os textos citados, idênticos ao achado original.
  - Fontes: 03-ACHADOS.md:571-578 (UI-12)
  - Verificação: 2/2 confirmaram
- **UI-13 — BI grava eficiência fixa de 95% exportada em CSV** — ausente
  - Falta: Igual ao reportado: remover os literais '95%' e o multiplicador fixo *15, já que os consumidores de tela recalculam a eficiência por conta própria.
  - Evidência: Linhas 168 e 175 continuam literalmente `avgEfficiency: '95%'` e `periodJobsList: filteredJobs.map(j => ({...j, efficiency: '95%'}))`. | Linhas exatas confirmadas por grep: 168 avgEfficiency, 169 lossImpact, 175 efficiency.
  - Fontes: src/pages/BIDashboard.tsx:168,175
  - Verificação: 2/2 confirmaram
- **Filtro de Studio no BI usa technique_id que não existe no banco** — ausente
  - Falta: Nenhuma mudança necessária; item já está correto como 'ausente'.
  - Evidência: src/pages/BIDashboard.tsx:90-98 — bloco studioMap idêntico ao citado no achado original. | supabase/migrations/20251212212803...sql:80-95 e 20261124111000...sql:10-13 listam os ids reais; nenhuma tabela 'studios' aparece no índice docs/contexto/supabase/README.md.
  - Fontes: 03-ACHADOS.md:580-588 (UI-14)
  - Verificação: 2/2 confirmaram
  - Depende do dono: sim
- **UI-14 — filtro "Studio Beta" do BI aponta para técnicas que não existem no banco real** — ausente
  - Falta: Corrigir STUDIO_MAP para apontar aos ids reais (ex.: 'laser-uv', 'dtf-uv', 'dtf-uv-application', 'silk-vinyl-flat', 'sublimation-mug') ou renomear/criar as técnicas no banco real via migration.
  - Evidência: src/constants/biConstants.ts:37-45; snapshot docs/contexto/supabase/tables/public/techniques.md sem ocorrência de 'uv-print' nem 'sublimation'. | src/constants/biConstants.ts:43-47; src/pages/BIDashboard.tsx:92-94; supabase/migrations/20251212212803_e2782029-230e-4f88-9202-4824107dd660.sql:80-91 (ids reais).
  - Fontes: 02-CENARIOS.md G6
  - Verificação: 2/2 confirmaram
- **UI-16 — Painel de Qualidade de Código com métricas congeladas (11 testes, 18 edge functions, type safety 99,8%, build passing)** — ausente
  - Falta: Nada mudou: dado teria que vir de telemetria real de build/CI (ex. artifact do workflow, contagem real de arquivos de teste) em vez de constantes no código.
  - Evidência: Código idêntico ao achado original, mesmo conteúdo confirmado por leitura direta. | useCodeQualityMetrics.ts:69-192 (leitura direta); AppRoutes.tsx:265-266 (rota + menuitem).
  - Fontes: src/features/admin/hooks/useCodeQualityMetrics.ts:69-192; src/routes/AppRoutes.tsx:265
  - Verificação: 2/2 confirmaram
- **UI-17 — Telemetria do admin com Web Vitals fixos ditos "amostras reais"** — ausente
  - Falta: Nada mudou: precisaria de PerformanceObserver/web-vitals real alimentando esses três valores.
  - Evidência: grep getEntriesByType|web-vitals|PerformanceObserver no arquivo não retorna nada; os três valores e a frase ainda estão lá (linhas 471-485). | grep sem matches; AdminTelemetriaPage.tsx:468-485 (leitura direta).
  - Fontes: src/pages/AdminTelemetriaPage.tsx:468-485
  - Verificação: 2/2 confirmaram
- **UI-20 — Toast de sucesso sem escrita real (parcialmente corrigido)** — parcial
  - Falta: Mesmo do auditor: InventoryPage.tsx:242 e os 3 toast.info de drill-down continuam sem ação real.
  - Evidência: grep toast. nos 4 arquivos confirma toast.success/toast.info sem leitura/escrita/navegação associada. | InventoryPage.tsx:242; ExecutiveNorthStar.tsx:15; ExecutiveChartsRow1.tsx:12,71; TechnicalArtifacts.tsx:102 (comentário Etapa 081).
  - Fontes: src/pages/InventoryPage.tsx:242; src/features/analytics/components/executive/ExecutiveNorthStar.tsx:15; src/features/analytics/components/executive/ExecutiveChartsRow1.tsx:12,71
  - Verificação: 2/2 confirmaram
- **A0453** — fabricado
  - Falta: Mesmo texto inventado continua na tela: afirma que reduzir 10% no setup baixa o custo unitário em ~3,5%, número sem cálculo real a partir dos dados de `useABCCosts` (é string fixa, não deriva de `averageUnitCost` nem de nenhuma métrica de setup).
  - Evidência: `src/components/abc/AIFinancialAdvisor.tsx:44` — `Redução de 10% no tempo de setup pode baixar o custo unitário em aproximadamente 3.5%.`
  - Fontes: achado antigo A0453
  - Verificação: revalidado: ainda vale
  - Depende do dono: sim
- **A1291** — parcial
  - Falta: Os dois advisors (financeiro e energia) ainda partem de dados reais (averageUnitCost, stats.peakDemand) mas o percentual de impacto prometido continua uma constante no texto ('10%'/'3.5%' e '4%'), sem cálculo. Mesmas linhas de hoje.
  - Evidência: src/components/abc/AIFinancialAdvisor.tsx:44 'Redução de 10%... aproximadamente 3.5%'; src/features/analytics/components/energy/AIEnergyAdvisor.tsx:39 'reduzir a fatura em aproximadamente 4%'; usados em src/pages/ABCCostingDashboard.tsx:168 (/abc-costing) e src/pages/EnergyDashboard.tsx:143 (/energy)
  - Fontes: achado antigo A1291
  - Verificação: revalidado: ainda vale
- **A0442** — parcial
  - Falta: Card "Insights Gerados por IA" continua gerado por regras if/else determinísticas sobre `periodLossRate`, `productionTrend`, `techniquePerformance` e `machineUtilization` (linhas 16-57), sem chamada a nenhum modelo de IA; apenas o rótulo do título (linha 69) sugere IA.
  - Evidência: src/features/analytics/components/bi/AIInsights.tsx:69 ("Insights Gerados por IA"); lógica if/else em :16-57, sem import de cliente de IA/edge function no arquivo
  - Fontes: achado antigo A0442
  - Verificação: revalidado: ainda vale
- **A0986** — morto
  - Falta: Igual: src/components/alerts/AlertCard.tsx segue sem nenhum importador em src/. Os dois 'AlertCard' vivos continuam sendo componentes locais homônimos em BottleneckWidget.tsx e SecurityAlertsPanel.tsx, não este arquivo.
  - Evidência: grep -rln 'alerts/AlertCard' src/ --include=*.tsx --include=*.ts → só o próprio arquivo src/components/alerts/AlertCard.tsx (0 importadores externos)
  - Fontes: achado antigo A0986
  - Verificação: revalidado: ainda vale
- **A0958** — parcial
  - Falta: Badge "Análise em Tempo Real" continua texto estático e incondicional (não deriva de nenhum estado de conexão). Os dados de `materials` chegam via `useOEE`→`useSchedulingData`, que usa `useQueries` com `staleTime: STALE_TIMES.DYNAMIC` (não há canal realtime próprio); o próprio código documenta que um canal 'app-core-sync' foi removido porque colidia com outros hooks, deixando a atualização em tempo real dependente de hooks (`useJobs`/`useMachines`/`useTechniques`) que podem ou não estar montados em outra tela.
  - Evidência: src/features/analytics/components/oee/MaterialEfficiencyChart.tsx:36 (badge fixo); src/features/jobs/hooks/useSchedulingData.ts:90 (`staleTime: STALE_TIMES.DYNAMIC`) e comentário nas linhas 97-101 sobre remoção do canal realtime dedicado
  - Fontes: achado antigo A0958
  - Verificação: revalidado: ainda vale
- **A0443** — morto
  - Falta: BIComparisonView.tsx continua sem nenhum consumidor: só aparece na própria definição e no barrel export de src/features/analytics/index.ts. Nenhum componente de rota importa ou renderiza o componente.
  - Evidência: grep "BIComparisonView" em src/**/*.tsx retorna só src/features/analytics/components/bi/BIComparisonView.tsx:29 (definição) e src/features/analytics/index.ts:18 (export); nenhum outro arquivo usa o import
  - Fontes: achado antigo A0443
  - Verificação: revalidado: ainda vale
- **A0440** — parcial
  - Falta: BIAIInsights segue com constantes fabricadas em vez de dados reais: `avgPiecesPerHour = 52` fixo, `totalRemainingPieces = biMetrics.toDoJobs * 85` (85 peças/job inventado), e texto hardcoded "Falhas de micro-paradas não reportadas estão drenando 12% da performance" + "Studio Alfa" citado sem relação com o studio real do usuário.
  - Evidência: src/features/analytics/components/bi/BIAIInsights.tsx:57 (avgPiecesPerHour=52), :58 (toDoJobs*85), :77 ("12%" fixo), :82 ("Studio Alfa" fixo) — linhas idênticas às do achado original A0440
  - Fontes: achado antigo A0440
  - Verificação: revalidado: ainda vale
- **BI de perdas com fallback produced_quantity || quantity (infla métricas)** — ausente
  - Falta: Trocar `|| quantity` por `?? 0` (ou campo correto) nos 8 pontos citados.
  - Evidência: FuturisticBI.tsx:93; LossesTable.tsx:87; KPIDashboard.tsx:87; MachineComparisonPage.tsx:67; ShiftSummaryCard.tsx:24; shiftReportPdf.ts:53; OperatorQuickHistory.tsx:43; supabase/functions/bitrix24-sync/index.ts:699. | grep -n produced_quantity em todos os arquivos citados, saída reproduzida linha a linha.
  - Fontes: auditorias-anteriores.md §3.4 l.355
  - Verificação: 2/2 confirmaram
- **A0441** — parcial
  - Falta: "Simulador Preditivo" continua sendo `setTimeout` + multiplicação fixa `OEE atual × 1,12` (não é modelo preditivo); a UI agora rotula como "Estimativa, não medição" (disclaimer explícito), mas o cálculo em si não mudou.
  - Evidência: src/features/analytics/components/bi/BIAIInsights.tsx:42 (setTimeout), :44 (oeeData.overallOEE * 1.12), :311 (rótulo "Estimativa, não medição: OEE = atual × 1,12") — mesmas linhas do achado original
  - Fontes: achado antigo A0441
  - Verificação: revalidado: ainda vale
- **A1308** — fabricado
  - Falta: BIDashboard e biConstants continuam com 'Studio Alfa/Beta/Gamma' hardcoded. Confirmado hoje no snapshot (tables/public/techniques.md) que não existe tabela/coluna de studio ou setor no banco real — a tabela techniques só tem id/name/short_name/color/setup_time/thresholds. Os ids do mapa (laser-fiber, uv-print, sublimation, pad-printing, silkscreen, embroidery) continuam incompatíveis com os ids reais do seed (laser-co2, laser-uv, silk-decal, sublimation-mug), e FuturisticBI continua comparando technique_id com 'Laser'/'UV' maiúsculo contra ids minúsculos — Beta/Gamma seguem filtrando quase vazio. STUDIO_MAP/STUDIO_LIST/getStudioName continuam sem importador (só PIE_COLORS/CHART_COLORS/GRADIENTS de biConstants são usados pelos dois arquivos).
  - Evidência: src/pages/BIDashboard.tsx:92-94,250; src/features/analytics/components/bi/FuturisticBI.tsx:80,87-89,114-115; src/constants/biConstants.ts:34-46 (getStudioName/STUDIO_LIST/STUDIO_MAP sem importador fora do próprio arquivo); git show origin/contexto:docs/contexto/supabase/tables/public/techniques.md (sem coluna de studio); supabase/migrations/20251212212803_e2782029-230e-4f88-9202-4824107dd660.sql:84-109 (ids reais do seed)
  - Fontes: achado antigo A1308
  - Verificação: revalidado: ainda vale
  - Depende do dono: sim
- **A1274** — parcial
  - Falta: Parcialmente corrigido: o 'Simulador Preditivo' agora calcula 'Custo Produzido' com averageUnitCost real (useABCCosts) em vez de receita fixa, e o 'risk' usa periodLossRate real; mas OEE simulado ainda é 'overallOEE × 1.12' capado em 98.5 (sem modelo real) e os insights continuam com constantes fabricadas: avgPiecesPerHour=52 e 85 peças/pedido fixas, além de textos de 'remedy'/'details' totalmente inventados ('cadência de processamento neural', 'Studio Alfa', 'reduzir o tempo de setup em até 22%', 'drenando 12% da performance', 'Reduza a velocidade... 15%').
  - Evidência: src/features/analytics/components/bi/BIAIInsights.tsx:44 'Math.min(98.5, oeeData.overallOEE * 1.12)'; :46 productionCost agora usa averageUnitCost real (correção); :57-58 'avgPiecesPerHour = 52' e 'toDoJobs * 85' fixos; :65 'cadência de processamento neural'; :70 'setup em até 22%'; :77 '12% da performance'; :82 'Studio Alfa'; :96 'Reduza a velocidade nominal em 15%'. Usado em src/features/analytics/components/bi/FuturisticBI.tsx (via BIAIInsights), rota /bi em src/routes/AppRoutes.tsx:218. HEAD 70e63261c.
  - Fontes: achado antigo A1274
  - Verificação: revalidado: parcialmente corrigido
- **A1275** — fabricado
  - Falta: Sem mudança: economia potencial continua sempre 50% da perda (constante), 'OEE atual' continua calculado como 100 − periodLossRate (métrica incorreta, mistura taxa de perda com OEE) e meta é +2pp fixo capado em 98. O 'Insight de Performance' (técnica Laser, setup 8%, retorno em 42 dias) continua texto fixo sem base em dado real.
  - Evidência: src/features/analytics/components/bi/BIPredictiveROI.tsx:21 'potentialSaving = currentLossCost * 0.5'; :24 'currentOEE = 100 - biMetrics.periodLossRate'; :25 'targetOEE = Math.min(98, currentOEE + 2)'; :102 texto fixo 'Reduzindo a variabilidade térmica na técnica Laser... retorno de capital em 42 dias'. Usado dentro do mesmo módulo BI, rota /bi em src/routes/AppRoutes.tsx:218. HEAD 70e63261c.
  - Fontes: achado antigo A1275
  - Verificação: revalidado: ainda vale
- **A1250** — parcial
  - Falta: Histórico e Otimizar (cabeçalho) continuam sem handler. 'Aplicar' do Balanceamento foi removido da tela (BalancingTab.tsx só lista sugestões e um estado vazio, sem botão de ação) — balanceamento continua não aplicável. Já corrigido: 'Aplicar Sequenciamento' agora chama applySequencing/useSmartSequencingWithActions, que executa supabase.rpc('apply_job_sequence') (RPC real existente em produção).
  - Evidência: src/pages/EfficiencyDashboard.tsx:65 (Histórico, sem onClick), :67 (Otimizar, sem onClick); src/features/analytics/components/efficiency/BalancingTab.tsx (82 linhas, nenhum <Button>, grep 'Aplicar'/'onApply' vazio); src/features/analytics/components/efficiency/SequencingTab.tsx:59 onClick={() => onApply?.(suggestion)} ligado em src/pages/EfficiencyDashboard.tsx:104 a applySequencing; src/features/jobs/hooks/useSmartSequencingWithActions.ts:81 supabase.rpc('apply_job_sequence', ...); função confirmada em docs/contexto/supabase/functions.md:26
  - Fontes: achado antigo A1250
  - Verificação: revalidado: parcialmente corrigido
- **A1252** — parcial
  - Falta: Os três ícones de engrenagem 'Configurar indicador' continuam sem onClick, e o botão de ação do insight de IA no BI continua sem handler próprio (ainda só herda o clique do card pai).
  - Evidência: src/features/analytics/components/bi/executive/KPIOverviewTab.tsx:43, :83, :121 <Button variant="ghost" size="icon" aria-label="Configurar indicador"> sem onClick; src/features/analytics/components/bi/BIAIInsights.tsx:212 <Button size="sm" variant="outline" ...> sem onClick próprio
  - Fontes: achado antigo A1252
  - Verificação: revalidado: ainda vale
- **A1159** — parcial
  - Falta: Sem alteração. Os botões 'Histórico' (src/pages/EfficiencyDashboard.tsx:65) e 'Otimizar' (:67) continuam sem onClick, enquanto o Badge na mesma área (linha 61) tem onClick, confirmando que são exceção. A página agora também tem uma aba 'history' (TabsTrigger, :101) que exibe os mesmos dados de allAlertHistory/resolvedAlerts, mas o botão 'Histórico' do cabeçalho não está ligado a ela nem a essa aba.
  - Evidência: src/pages/EfficiencyDashboard.tsx:65 (<Button>Histórico</Button> sem onClick); :67 (<Button>Otimizar</Button> sem onClick); :61 (Badge com onClick, por contraste); :101 (TabsTrigger value='history', não ligado ao botão do cabeçalho).
  - Fontes: achado antigo A1159
  - Verificação: revalidado: ainda vale
- **A0926** — parcial
  - Falta: `saveThresholds` (SettingsGeneralTab.tsx:25-28) chama `setBottleneckThresholds`, que só reatribui as variáveis de módulo WARNING_THRESHOLD/CRITICAL_THRESHOLD (useBottleneckPrediction.ts:23-24,28-31); não há escrita em localStorage, tabela ou settings persistente. Toast de sucesso aparece mas um reload do app volta aos valores default (75/90). Falta persistir (ex.: tabela de settings ou localStorage) e carregar o valor salvo no mount.
  - Evidência: src/components/settings/SettingsGeneralTab.tsx:25-28; src/features/analytics/hooks/useBottleneckPrediction.ts:23-24,28-31 (variáveis `let` de módulo, sem fonte externa)
  - Fontes: achado antigo A0926
  - Verificação: revalidado: ainda vale
- **A0972** — fabricado
  - Falta: Mesmos literais hardcoded na tela `/code-quality`: `totalPages: 30` (L159), `edgeFunctions: 18` (L160), `lighthouseScore: 85` (L166), `typeSafetyScore: 99.8` (L187), `anyUsageCount: 0` (L189) — enquanto `.any-baseline.json` tem baseline real `2`.
  - Evidência: src/features/admin/hooks/useCodeQualityMetrics.ts:159,160,166,187,189; .any-baseline.json (`{"baseline": 2, ...}`)
  - Fontes: achado antigo A0972
  - Verificação: revalidado: ainda vale
- **A1163** — morto
  - Falta: DelaysAnalysis.tsx e dashboard/QuickActions.tsx continuam sem nenhum importador em src/ (confirmado por grep hoje). O detalhe específico antigo (navigate para rota inexistente /job/:id) não existe mais no arquivo atual — DelaysAnalysis.tsx hoje (126 linhas) usa `useNavigate()` (linha 19) mas não chama `navigate(...)` em lugar nenhum do arquivo; o clique na linha da tabela não dispara navegação. O defeito de fundo (componentes mortos, nunca renderizados por rota ou página) continua.
  - Evidência: grep -rln "DelaysAnalysis" src tests → só o próprio arquivo (src/features/analytics/components/bi/delays/DelaysAnalysis.tsx); grep -rn "QuickActions" src | grep import → só JobQuickActions e MobileQuickActions, nenhum é dashboard/QuickActions; grep -n "navigate" DelaysAnalysis.tsx → só linha 19 `const navigate = useNavigate();`, sem chamada subsequente (a navegação para '/job/${job.id}' do achado antigo não existe mais no arquivo).
  - Fontes: achado antigo A1163
  - Verificação: revalidado: ainda vale
- **A0863** — parcial
  - Falta: `gamification_settings` e `shipment_costs` seguem dropadas (confirmadas ausentes do snapshot/migrations de drop). `kpi_alerts` DEIXOU de ser órfã: agora tem leitor real (`src/features/analytics/hooks/useKPIAlerts.ts:47` faz `.from('kpi_alerts')`, consumido por `PersistedKPIAlerts.tsx`, usado em `KPIAlertsTab.tsx:31` e integrado na página `src/pages/KPIDashboard.tsx`). `rls_test_results` continua sem leitor (só gera tipo em types.ts:3865).
  - Evidência: src/features/analytics/hooks/useKPIAlerts.ts:47; src/features/analytics/components/bi/executive/PersistedKPIAlerts.tsx:14-17,102; src/features/analytics/components/bi/executive/KPIAlertsTab.tsx:11,31; src/pages/KPIDashboard.tsx (usa KPIAlertsTab); grep "rls_test_results" em src/ → só types.ts:3865
  - Fontes: achado antigo A0863
  - Verificação: revalidado: parcialmente corrigido
- **A1273** — fabricado
  - Falta: Sem mudança relevante: o cenário 'otimizado' continua sendo apenas custo×0.65 e receita×1.1, constantes fixas sem modelo nem parâmetro do usuário. Título ainda exibe '(IA)' para o que é só uma regra de 3 multiplicação.
  - Evidência: src/components/digital-twin/CostSimulationCard.tsx:15-17 comentário 'Simulation: IA optimization reduces losses by 35% and increases revenue by 10%' com optimizedCost = currentCost*0.65, optimizedRevenue = currentRevenue*1.1; :31 título 'What-If Cost Analyzer (IA)'; :44 label 'Custo de Perda (IA)'. Usado em src/pages/DigitalTwin.tsx:143. HEAD 70e63261c.
  - Fontes: achado antigo A1273
  - Verificação: revalidado: ainda vale
- **Custo de perdas com preço fixo hardcoded** — parcial
  - Falta: O card principal de custo já é real (averageUnitCost via ABC costing); falta substituir as duas constantes do tooltip de breakdown (material 10, hora-máquina 5.5) por valores reais de custo de material/máquina, ou remover o breakdown se não há dado granular disponível.
  - Evidência: src/features/analytics/components/bi/losses/LossesTable.tsx:185 `R$ {((job.lost_pieces || 0) * 10).toFixed(2)}` e :189 `* 5.5` | src/features/analytics/components/bi/losses/LossesTable.tsx:22 (useABCCosts), :173 (averageUnitCost real), :185 e :189 (constantes hardcoded ainda presentes)
  - Fontes: Diagnóstico item 2 (LossesTable custo hardcoded)
  - Verificação: 2/2 confirmaram
- **SPC cria parâmetro e medição sem editar nem excluir** — ausente
  - Falta: Sem mudança: SPC continua só-criação — falta editar/excluir parâmetro e excluir/corrigir medição lançada por erro.
  - Evidência: `find src/features/analytics/components/spc -iname '*.tsx'` retorna só SPCCreateParameterModal.tsx, QualityHistogram.tsx, SPCControlChart.tsx — nenhum 'Edit'/'Delete' | src/features/analytics/hooks/useSPC.ts:150-343 (apenas as 4 mutations citadas, nenhuma com 'update'/'delete' para spc_parameters/spc_measurements); find em src/features/analytics/components/spc retorna só os 3 arquivos citados.
  - Fontes: Diagnóstico item 5 (SPC sem editar/excluir)
  - Verificação: 2/2 confirmaram
- **A0458** — parcial
  - Falta: O fallback fixo "92,4% / Excelente" sem dado foi removido (há comentário explícito 'Etapa 068' confirmando a correção): hoje, sem `occupancyRate` numérico válido, o card mostra '--' e 'Sem leitura de ocupação'. Mas os dois botões do cabeçalho — 'Resetar Simulação' e 'Iniciar "What-If"' — continuam sem `onClick`/handler: são `<Button>` decorativos, sem qualquer ação ligada.
  - Evidência: Fallback corrigido: `src/pages/DigitalTwin.tsx:35-38` (`oee === null` → '--'). Botões sem onClick ainda: `src/pages/DigitalTwin.tsx:66-69` (Resetar Simulação) e `:70-73` (Iniciar "What-If"), nenhum dos dois `<Button>` tem prop `onClick`
  - Fontes: achado antigo A0458
  - Verificação: revalidado: parcialmente corrigido
  - Depende do dono: sim
- **A1150** — fabricado
  - Falta: OEE (agora '--' quando sem dado, src/pages/DigitalTwin.tsx:95-102) e a contagem de OS (relabelada 'OS no periodo', não mais 'Frota Ativa', :126-134) foram corrigidos, e os cards fixos 'Insight Espacial IA' e 'Alertas de Espelhamento' foram removidos (comentário Etapa 069, :142-147). Ainda restam fabricados: selo 'SECURE HASH: 100% OK' fixo (:64), botões 'Resetar Simulação' (:66-69) e 'Iniciar "What-If"' (:70-73) sem onClick, e a telemetria de carga/temperatura/eficiência da FactoryFloorMap continua Math.random a cada 3s (comentário 'Simulated live telemetry tick' em src/components/digital-twin/FactoryFloorMap.tsx:81, valores em :91-93).
  - Evidência: src/pages/DigitalTwin.tsx:64 (SECURE HASH fixo); :66-73 (botões sem onClick); :95-102 (oee === null ? '--' : ...); :126-134 ('OS no periodo' + inProgressJobs); :142-147 (comentário Etapa 069 removendo os cards falsos). src/components/digital-twin/FactoryFloorMap.tsx:81 (comentário 'Simulated live telemetry tick'), :91-93 (Math.random). Rota ativa: src/routes/AppRoutes.tsx:228; menu: sidebarNavConfig.ts:87.
  - Fontes: achado antigo A1150
  - Verificação: revalidado: parcialmente corrigido
  - Depende do dono: sim
- **A1366** — morto
  - Falta: external-db-bridge continua sem nenhum chamador real (flagged 'edge-sem-chamador' no baseline.json atual) e é o único writer de query_telemetry; a tabela continua com 0 linhas e AdminTelemetriaPage/useMonitoringData continuam lendo-a vazia
  - Evidência: scripts/audit/baseline.json:64 ('edge-sem-chamador|supabase/functions/external-db-bridge|9a0e4242'); supabase/functions/external-db-bridge/index.ts:67 (insert em query_telemetry); git show origin/contexto:docs/contexto/supabase/stats.md → public.query_telemetry = 0 linhas; src/pages/AdminTelemetriaPage.tsx:105 e src/features/admin/hooks/useMonitoringData.ts:50,64 (leituras de query_telemetry)
  - Fontes: achado antigo A1366
  - Verificação: revalidado: ainda vale
- **A0461** — ausente
  - Falta: Botões "Histórico" e "Otimizar" no header do EfficiencyDashboard continuam sem `onClick`, nas mesmas linhas.
  - Evidência: src/pages/EfficiencyDashboard.tsx:65 (`<Button ...>Histórico</Button>` sem onClick); src/pages/EfficiencyDashboard.tsx:67 (`<Button ...>Otimizar</Button>` sem onClick)
  - Fontes: achado antigo A0461
  - Verificação: revalidado: ainda vale
- **A0457** — fabricado
  - Falta: Insights de IA continuam com constantes inventadas embutidas no texto: "reduzir a fatura em aproximadamente 4%" ao ajustar o pico, e divisão por 15 kg/CO₂ por árvore para estimar árvores de compensação — nenhum dos dois vem de dado real ou config.
  - Evidência: `src/features/analytics/components/energy/AIEnergyAdvisor.tsx:39` (`reduzir a fatura em aproximadamente 4%`) e `:49` (`Math.ceil(stats.carbonFootprintKg / 15)` árvores)
  - Fontes: achado antigo A0457
  - Verificação: revalidado: ainda vale
  - Depende do dono: sim
- **A0456** — fabricado
  - Falta: Fator de conversão de CO₂ continua uma constante fixa (0,088 kg CO₂/kWh) sem fonte/configuração, e o `energyScore` continua combinando pesos arbitrários com um termo explicitamente marcado como `// Simplified` no próprio código, sem base estatística real.
  - Evidência: `src/features/analytics/hooks/useEnergy.ts:222` (`totalConsumption * 0.088`) e `:226-229` (`powerFactorBonus`, `peakDemandPenalty > ... : 30; // Simplified`, `energyScore`)
  - Fontes: achado antigo A0456
  - Verificação: revalidado: ainda vale
  - Depende do dono: sim
- **A1261** — morto
  - Falta: useEnergy ainda exporta createTarget e resolveAlert (metas de energia e resolução de alertas), mas EnergyDashboard.tsx continua consumindo só consumption/stats/isLoading/addConsumption. Não há UI de metas nem de resolução de alerta de energia; grep por `createTarget` em .tsx não retorna nada.
  - Evidência: src/features/analytics/hooks/useEnergy.ts:272 (resolveAlert), :289 (createTarget), :320-321 (ambos no objeto retornado); src/pages/EnergyDashboard.tsx:30 `const { consumption, stats, isLoading, addConsumption } = useEnergy(dateRange);`; `grep -rln createTarget src --include=*.tsx` → vazio
  - Fontes: achado antigo A1261
  - Verificação: revalidado: ainda vale
- **Etapa 271 — Dar estado vazio às três listas do módulo de inteligência de negócio** — ausente
  - Falta: Mesmo do audit original: adicionar EmptyState (ou equivalente) junto à tabela de utilização de máquinas em BINormalView.tsx, e em BIComparisonView.tsx e KPIMachinesTab.tsx.
  - Evidência: grep 'EmptyState' em BIComparisonView.tsx e KPIMachinesTab.tsx = 0 ocorrências; BINormalView.tsx usa `BIEmptyState` só na linha 102, não perto da tabela da linha 344. | src/features/analytics/components/bi/BINormalView.tsx:98-104 (guard) vs :344 (tabela sem guard); grep sem match nos outros dois arquivos.
  - Fontes: src/features/analytics/components/bi/BINormalView.tsx:332-345
  - Verificação: 2/2 confirmaram
- **Etapa 272 — Dar estado vazio às três listas restantes (energia e indicadores)** — ausente
  - Falta: Mesmo do audit original.
  - Evidência: grep 'EmptyState|empty-state' em EnergyDashboard.tsx = 0 ocorrências. | src/pages/EnergyDashboard.tsx:147-166.
  - Fontes: src/pages/EnergyDashboard.tsx:148-170
  - Verificação: 2/2 confirmaram
- **Etapa 53 — Receita e custo de perdas com preço hardcoded** — parcial
  - Falta: Nenhuma mudança: substituir os literais * 10 e * 5.5 do tooltip por valores reais de custo (ex.: parâmetros de business_config), e trocar o *2.5 de BINormalView por receita real.
  - Evidência: src/features/analytics/components/bi/BINormalView.tsx:114 (`*2.5` fixo); src/features/analytics/components/bi/losses/LossesTable.tsx:183,187 (`*10` e `*5.5` no tooltip) | src/features/analytics/components/bi/BINormalView.tsx:114 (`*2.5`); src/features/analytics/components/bi/losses/LossesTable.tsx:183 (`*10`) e :187 (`*5.5`).
  - Fontes: docs/plano-190-etapas-261122.md:404-408
  - Verificação: 2/2 confirmaram
- **Etapa 56 — Thresholds "salvos" que não persistem** — ausente
  - Falta: Nenhuma mudança: persistir os thresholds em tabela (ex.: business_config) e carregar o valor salvo no mount, em vez de variável de módulo em memória.
  - Evidência: src/components/settings/SettingsGeneralTab.tsx:20-26 (useState fixo + toast sem escrita em banco); src/features/analytics/hooks/useBottleneckPrediction.ts:28 (setBottleneckThresholds é só variável de módulo) | src/components/settings/SettingsGeneralTab.tsx:20-26; src/features/analytics/hooks/useBottleneckPrediction.ts:22-30 (setBottleneckThresholds só muda let de módulo); grep -rn business_config nos dois arquivos = vazio.
  - Fontes: docs/plano-190-etapas-261122.md:422-426
  - Verificação: 2/2 confirmaram
- **Etapa 57 — Taxas de sucesso e utilização exibindo NaN/undefined** — ausente
  - Falta: Nenhuma mudança: adicionar guarda explícita de denominador zero/undefined nos três pontos citados.
  - Evidência: src/pages/SimulationDashboard.tsx:110; src/components/abc/AIFinancialAdvisor.tsx:33,53,105; src/features/maintenance/components/TPMReports.tsx:326 | grep -n confirmou: AIFinancialAdvisor.tsx linhas 33,53,105 (totalBudget sem guarda); SimulationDashboard.tsx:110; TPMReports.tsx:326.
  - Fontes: docs/plano-190-etapas-261122.md:428-432
  - Verificação: 2/2 confirmaram
- **Etapa 71 — alerta de SPC fora de controle sem gravação garantida** — ausente
  - Falta: Checar erro nas 3 leituras/escritas; recusar registro sem limites de controle; sample_number por sequência no banco.
  - Evidência: useSPC.ts:197-201 lê spc_control_parameters sem checar error (isInControl fica true por padrão se param vier undefined); L217-220 conta spc_measurements sem checar error (sample_number = (count||0)+1, pode gravar 1 fora da ordem); L243-250 insere spc_alerts sem capturar/checar error. | Arquivo correto é src/features/analytics/hooks/useSPC.ts.
  - Fontes: docs/plano-190-etapas-261122.md:516-520
  - Verificação: 2/2 confirmaram
- **A0491** — parcial
  - Falta: `AutonomousEventLog` continua gerando eventos com `Math.random()` (dado fabricado, não vem do banco) e ainda é renderizado no painel Executivo.
  - Evidência: `src/components/autonomous/AutonomousEventLog.tsx:41` (`Math.floor(Math.random() * AUTONOMOUS_EVENTS.length)`); importado em `src/features/analytics/components/executive/ExecutiveNorthStar.tsx:4,13`
  - Fontes: achado antigo A0491
  - Verificação: revalidado: ainda vale
- **A0439** — ausente
  - Falta: Drill-down dos cards do Dashboard Executivo continua sendo apenas um `toast.info('Drill-down: ...')` ao clicar; nenhum modal, navegação ou detalhamento real foi implementado.
  - Evidência: src/features/analytics/components/executive/ExecutiveNorthStar.tsx:15 (`onClick={() => toast.info('Drill-down: OEE Global')}`); src/features/analytics/components/executive/ExecutiveChartsRow1.tsx:12 (`Drill-down: Tendência de Produção`) e :71 (`Drill-down: Eficiência Temporal`)
  - Fontes: achado antigo A0439
  - Verificação: revalidado: ainda vale
- **A0437** — parcial
  - Falta: Eficiência do top operador continua assumindo arbitrariamente 100 peças por job como denominador (`stats.jobs * 100`), não a meta real do job/produto.
  - Evidência: src/features/analytics/hooks/useExecutiveDashboard.ts:362 (`efficiency: stats.jobs > 0 ? Math.min(100, (stats.produced / (stats.jobs * 100)) * 100) : 0`), dentro de `calculateTopOperators` (linhas 342-364)
  - Fontes: achado antigo A0437
  - Verificação: revalidado: ainda vale
- **A1264** — fabricado
  - Falta: averageCycleTime, maintenanceCompleted, maintenancePending e averageDowntime continuam fixos em 0 no cálculo do dashboard executivo (as linhas do placeholder mudaram levemente por edições no arquivo).
  - Evidência: src/features/analytics/hooks/useExecutiveDashboard.ts:174 `averageCycleTime: 0, // Placeholder`, :178 `maintenanceCompleted: 0, // Placeholder`, :179 `maintenancePending: 0, // Placeholder`, :180 `averageDowntime: 0, // Placeholder`
  - Fontes: achado antigo A1264
  - Verificação: revalidado: ainda vale
- **A0438** — parcial
  - Falta: Meta global do Dashboard Executivo continua em `useState(85)` local; `handleSaveGoal` só chama `setGlobalGoal` + toast de sucesso, sem nenhuma chamada a serviço/Supabase para persistir.
  - Evidência: src/pages/ExecutiveDashboard.tsx:43 (`const [globalGoal, setGlobalGoal] = useState<number>(85)`), :96-104 (`handleSaveGoal`: valida, `setGlobalGoal(val)`, `toast.success(...)`, sem persistência)
  - Fontes: achado antigo A0438
  - Verificação: revalidado: ainda vale
- **A0435** — fabricado
  - Falta: Mesmos 4 campos do Dashboard Executivo continuam fixos em 0 com o comentário '// Placeholder', nenhuma lógica real foi implementada para calculá-los.
  - Evidência: src/features/analytics/hooks/useExecutiveDashboard.ts:174 (`averageCycleTime: 0, // Placeholder`), :178-180 (`maintenanceCompleted: 0, // Placeholder`, `maintenancePending: 0, // Placeholder`, `averageDowntime: 0, // Placeholder`)
  - Fontes: achado antigo A0435
  - Verificação: revalidado: ainda vale
- **A1360** — morto
  - Falta: exportOEETabledData continua exportada em src/lib/oeeExport.ts e sem nenhum importador fora de testes — nenhum componente/página chama a função.
  - Evidência: src/lib/oeeExport.ts:22 (export const exportOEETabledData); grep 'oeeExport' src → só src/lib/oeeExport.test.ts, src/test/exportRegression.test.ts, src/test/exportSimulation.test.ts (todos testes), 0 código de produção
  - Fontes: achado antigo A1360
  - Verificação: revalidado: ainda vale
- **A0325** — nao_verificavel
  - Falta: O dono ainda não decidiu nem registrou em docs/contexto/regras/manual/ as fórmulas de MTBF/MTTR (janela operacional), useEnergy (kW vs kWh), base de utilization do executivo e fuso BR do useKPIs. useMTBFMTTR.ts continua com periodHours = periodDays * 24 sem ajuste documentado. Depende de decisão de negócio, não é bug de código.
  - Evidência: src/features/production/hooks/useMTBFMTTR.ts:116,129,137 (periodHours = periodDays * 24; usado em operatingHours e availabilityRaw); ls docs/contexto/regras/manual/ → README.md, TEMPLATE-regras-de-negocio.md, regras-implementadas-2026-11.md; grep -ni 'mtbf|energy|energia|kwh|executivedashboard|usekpis|fuso' docs/contexto/regras/manual/regras-implementadas-2026-11.md → nenhuma ocorrência
  - Fontes: achado antigo A0325
  - Verificação: revalidado: ainda vale
  - Depende do dono: sim
- **A0994** — parcial
  - Falta: Heatmap continua limitado a `machines.slice(0, 48)` (corta máquinas acima de 48 sem paginação/scroll) e a ocupação continua uma fórmula hardcoded `(todayCount / 5) * 100` sem relação com capacidade real da máquina ou turno.
  - Evidência: src/components/machines/FactoryHeatmap.tsx:45 (`occupancy: ... Math.min(100, (todayCount / 5) * 100)`) e :78 (`machines.slice(0, 48).map(...)`)
  - Fontes: achado antigo A0994
  - Verificação: revalidado: ainda vale
- **A1276** — fabricado
  - Falta: Sem mudança: array INSIGHTS continua com 3 objetos literais fixos ('OEE 12% superior', refugo '+2.1%', setup '+18min', impactos '+8.5%'/'-15%'/'+22min'). Os botões de ação ('Ajustar Roteiro', 'Checklist de Qualidade', 'Agrupar OPs') continuam sem onClick (são <button> puro sem handler). O selo 'Demonstração — dados ilustrativos' está presente, mas o componente roda normalmente na rota /oee (visível a coordenadores/gerentes).
  - Evidência: src/features/analytics/components/oee/HyperInsights.tsx:16-44 array INSIGHTS literal; :59 badge 'Demonstração — dados ilustrativos'; :88-91 <button> sem onClick. Usado em src/pages/OEEDashboard.tsx:100 (lazy import) e :543 <HyperInsights/>; rota /oee em src/routes/AppRoutes.tsx:215. HEAD 70e63261c.
  - Fontes: achado antigo A1276
  - Verificação: revalidado: ainda vale
- **A1253** — parcial
  - Falta: O Input de filtro continua sem value e sem onChange; digitar não filtra nada.
  - Evidência: src/features/analytics/components/bi/BIPeriodFilters.tsx:166-169 <Input placeholder="Filtrar visão geral por OS ou Produto..." className="..." /> sem value/onChange
  - Fontes: achado antigo A1253
  - Verificação: revalidado: ainda vale
- **A1270** — fabricado
  - Falta: Textos de 'insight IA' continuam fixos e idênticos ao commit antigo: '15% acima da média', 'elevar o OEE global em até 4.2%', 'pico de demanda nas próximas 48h', 'Integridade de dados auditada em 100% dos processos... orquestração 11/10'. Só técnica/máquina/contagem de jobs são reais (interpolados via kpis.*). O card de OEE ainda só dispara toast, sem drill-down real.
  - Evidência: src/features/analytics/components/executive/ExecutiveNorthStar.tsx:15 onClick={() => toast.info('Drill-down: OEE Global')}; :82 '15% acima da média... em até 4.2%'; :94 'próximas 48h'; :106 '100% dos processos... orquestração 11/10'. Rota /executive ativa em src/routes/AppRoutes.tsx:217. HEAD 70e63261c327876a8640e3cc5fb50177915e02b7.
  - Fontes: achado antigo A1270
  - Verificação: revalidado: ainda vale
- **A0128** — ausente
  - Falta: Todos os 5 pontos de dado simulado apresentado como real continuam no código, integrados em rotas reais: INSIGHTS hardcoded em HyperInsights (usado em OEEDashboard), insights hardcoded em AIWorkforceAdvisor (usado em OperatorProductivityPage), uptime fixo '99.9' em AuthPage, telemetria com Math.random em FactoryFloorMap e TechnicalTelemetryPanel, e VirtualSensorPanel (TPM) rotulado 'Simulação' mas ainda com Math.random.
  - Evidência: src/features/analytics/components/oee/HyperInsights.tsx:16 'const INSIGHTS: HyperInsight[] = ['; src/pages/OEEDashboard.tsx:100,543 (import e uso de HyperInsights); src/components/operators/AIWorkforceAdvisor.tsx:7 'const insights = ['; src/pages/OperatorProductivityPage.tsx:26,137 (import e uso); src/pages/AuthPage.tsx:239 "{ label: 'Uptime', value: '99.9', suffix: '%' }"; src/components/digital-twin/FactoryFloorMap.tsx:81,91-93 (Math.random em tick simulado); src/components/technical-assistant/TechnicalTelemetryPanel.tsx:14-17,30-33 (Math.random); src/features/maintenance/components/VirtualSensorPanel.tsx:33-42,70 (Math.random + rótulo 'Telemetria (Simulação)').
  - Fontes: achado antigo A0128
  - Verificação: revalidado: ainda vale
- **A0961** — parcial
  - Falta: `BIAIInsights` ainda usa constantes fabricadas `avgPiecesPerHour = 52` e `toDoJobs * 85` para estimar peças/hora e horas restantes, em vez de dado real de produção.
  - Evidência: src/features/analytics/components/bi/BIAIInsights.tsx:57-58 (mesmas linhas do achado antigo; `BIPredictiveROI` já havia sido corrigido antes)
  - Fontes: achado antigo A0961
  - Verificação: revalidado: ainda vale
- **A0714** — parcial
  - Falta: Alinhar rota e RLS: ou (a) restringir `allowedRoles` de `/kpis` (ou especificamente a renderização da aba de alertas) a `['manager']` — já que `admin` sempre passa pelo bypass em `ProtectedRoute.tsx:169` —, ou (b) adicionar `coordinator` à policy SELECT de `kpi_alerts` em `policies.md`/migration nova, se o negócio quiser que coordenadores vejam alertas de KPI. Sem isso, coordenadores continuam com uma funcionalidade 'quase': acessível na UI mas sempre vazia por RLS, sem aviso.
  - Evidência: supabase/migrations/20261129231500_kpi_alerts_resolve.sql (existe, cria resolve_kpi_alert); docs/contexto/supabase/migrations.md:282 (20261129231500 aplicada em produção); docs/contexto/supabase/functions.md:100 (public.resolve_kpi_alert real no banco); src/features/analytics/hooks/useKPIAlerts.ts:39-85 (SELECT + RPC reais); src/features/analytics/components/bi/executive/PersistedKPIAlerts.tsx:17-100 (loading/erro/vazio/botão Resolver reais); src/features/analytics/hooks/useKPIAlerts.test.ts (4 testes passando na leitura do código); src/routes/AppRoutes.tsx:213 (allowedRoles=['coordinator','manager'] na rota /kpis); src/pages/KPIDashboard.tsx:306,336-341 (aba 'alerts' sem gate de role, acessível a coordinator); docs/contexto/supabase/policies.md:98 (SELECT em kpi_alerts só admin OR manager — coordinator fora); src/components/auth/ProtectedRoute.tsx:169-187 (coordinator passa pelo allowedRoles da rota mas não tem bypass de RLS).
  - Fontes: achado antigo A0714
  - Verificação: contraprova derrubou o "corrigido"
- **A0957** — parcial
  - Falta: A "Confiança do Modelo" da previsão de KPI continua uma reta fixa (`0.9 - (i * 0.05)`), sem relação com erro real do modelo/histórico; mesma linha da auditoria antiga.
  - Evidência: src/features/analytics/hooks/useKPIs.ts:338 (`confidence: 0.9 - (i * 0.05)`), campo tipado em useKPIs.ts:69
  - Fontes: achado antigo A0957
  - Verificação: revalidado: ainda vale
- **A0433** — parcial
  - Falta: Metas de KPI editáveis (`customTargets`) continuam em `useState` local, sem nenhuma chamada de mutation/insert para persistir em tabela; ao recarregar a página os valores voltam ao padrão.
  - Evidência: src/pages/KPIDashboard.tsx:50 (`const [customTargets, setCustomTargets] = useState<Partial<KPITargets>>({})`), :254,264,274 (onBlur só chama `setCustomTargets`, nenhuma chamada a serviço/Supabase)
  - Fontes: achado antigo A0433
  - Verificação: revalidado: ainda vale
- **A0027** — parcial
  - Falta: O literal 2.5 continua duplicado (fallback do getConfig e validação do valor calculado) em useKPIs.ts; business_config/abc_cost_pools continuam sem histórico de vigência (valid_from/valid_to) ou fluxo de aprovação.
  - Evidência: src/features/analytics/hooks/useKPIs.ts:170-171 'getConfig("price_per_piece", 2.5)' e 'Number.isFinite(n) && n > 0 ? n : 2.5'
  - Fontes: achado antigo A0027
  - Verificação: revalidado: ainda vale
- **A0434** — parcial
  - Falta: O ruído senoidal fabricado foi removido (comentário explícito na linha 328-329: 'Removido random para manter integridade' / 'no sinusoidal noise that would fabricate a meaningful pattern'), e agora é uma média móvel simples repetida para os 7 dias — mais honesto, mas ainda não é previsão real (mesmo valor todo dia). O `confidence: 0.9 - (i * 0.05)` continua uma fórmula arbitrária sem base estatística (não deriva de variância, histórico de erro ou nº de amostras).
  - Evidência: src/features/analytics/hooks/useKPIs.ts:328-340 (bloco de previsão: `dailyAvgPieces` repetido em `estimatedVolume`, e `confidence: 0.9 - (i * 0.05)` na linha 338, inalterado)
  - Fontes: achado antigo A0434
  - Verificação: revalidado: parcialmente corrigido
- **A0090** — fabricado
  - Falta: Trocar o array hardcoded do AIWorkforceAdvisor por dados reais (ou rotular como demo, como já faz o HyperInsights) e remover/buscar de dados reais os KPIs literais do AuthPage. Mesmos 3 pontos do achado antigo, linhas praticamente inalteradas.
  - Evidência: src/components/operators/AIWorkforceAdvisor.tsx:7-32 (array `insights` hardcoded, sem rótulo de demo/fonte); src/pages/AuthPage.tsx:238-239 (`{ label: 'OEE Médio', value: '87' }`, `{ label: 'Uptime', value: '99.9' }`, literais); src/features/analytics/components/oee/HyperInsights.tsx:16-44 (`INSIGHTS` hardcoded) e :59 (Badge 'Demonstração — dados ilustrativos' — este já está rotulado, único que mudou de forma positiva).
  - Fontes: achado antigo A0090
  - Verificação: revalidado: ainda vale
- **A1154** — fabricado
  - Falta: Sem alteração estrutural. AUTONOMOUS_EVENTS continua lista fixa de 7 eventos inventados ('Máquina 4', 'Tinta Azul', 'R$ 1.250', '12 novas ordens Bitrix24' — src/components/autonomous/AutonomousEventLog.tsx:15-21), com horários retroativos fabricados para os 4 primeiros (:29-34) e um evento sorteado inserido a cada 10s (:36-40). O card mantém DemoDataBadge ao lado do badge 'LIVE' e do título 'Orquestração Autônoma (IA)' (:51-58). Está incluído incondicionalmente em ExecutiveNorthStar.tsx:13, usado em ExecutiveDashboard.tsx:309, na rota /executive (menu 'Produção 10/10', sidebarNavConfig.ts:45). Os textos fixos de insight '15% acima da média... até 4.2%' (:82) e 'orquestração 11/10' (:106) continuam em ExecutiveNorthStar.tsx, assim como o onClick do card OEE que só dispara toast.info('Drill-down: OEE Global') (:15).
  - Evidência: src/components/autonomous/AutonomousEventLog.tsx:15-21 (AUTONOMOUS_EVENTS fixo); :29-34 (horários retroativos); :36-40 (setInterval + Math.random); :51-58 (DemoDataBadge + badge LIVE). src/features/analytics/components/executive/ExecutiveNorthStar.tsx:13 (<AutonomousEventLog/> incondicional); :15 (toast.info Drill-down); :82 e :106 (textos de insight fixos). src/pages/ExecutiveDashboard.tsx:309 (<ExecutiveNorthStar kpis={kpis} />). Rota: AppRoutes.tsx:217; menu: sidebarNavConfig.ts:45.
  - Fontes: achado antigo A1154
  - Verificação: revalidado: ainda vale
  - Depende do dono: sim
- **A1208** — parcial
  - Falta: supabase/functions/metrics-collector/index.ts:68-71 — trocar 'await supabase.from("system_metrics").insert(...)' por uma chamada que capture '{ error }' e logue/retorne falha quando o insert não persistir, em vez de devolver success:true (linha 73) sem saber se a linha foi gravada. Sem isso, uma falha de insert (ex.: RLS, constraint, timeout) passa despercebida tanto no monitoramento quanto na UI, que continuaria mostrando o snapshot anterior como se estivesse atualizado.
  - Evidência: git show origin/contexto:docs/contexto/supabase/cron.md:14 (job 41 ativo); git show origin/contexto:docs/contexto/supabase/cron-runs.md:87-93 (3x succeeded); git show origin/contexto:docs/contexto/supabase/functions.md:49-50 (RPCs existem, chamador único metrics-collector/index.ts); supabase/functions/metrics-collector/index.ts:44-49 (RPC error→null, correto), :68-71 e :73 (insert sem checar error, success:true incondicional); src/features/admin/hooks/useSystemMetrics.ts:70-78; src/pages/SystemMonitoringPage.tsx:230; src/routes/AppRoutes.tsx:267; git show origin/contexto:docs/contexto/supabase/policies.md:253 (RLS manager/admin).
  - Fontes: achado antigo A1208
  - Verificação: contraprova derrubou o "corrigido"
- **A0764** — morto
  - Falta: `exportOEETabledData` (src/lib/oeeExport.ts:22) continua sem nenhum chamador em componente/página — só aparece em `src/lib/oeeExport.test.ts`, `src/test/exportRegression.test.ts` e `src/test/exportSimulation.test.ts`. Falta um botão/handler em alguma tela de OEE que invoque a função.
  - Evidência: grep 'exportOEETabledData' em src/ → só os 3 arquivos de teste citados; src/lib/oeeExport.ts:22
  - Fontes: achado antigo A0764
  - Verificação: revalidado: ainda vale
- **A1176** — morto
  - Falta: src/lib/oeeExport.ts:22 (exportOEETabledData) continua sem consumidor em produção; OEEDashboard.tsx:59 continua importando exportOeeCsv/exportOeePdf de @/features/analytics/lib/oeeReportExport, caminho separado.
  - Evidência: grep -rln "oeeExport|OEETabled" src supabase scripts (excl. src/test) só retorna src/lib/oeeExport.ts e src/lib/oeeExport.test.ts; src/pages/OEEDashboard.tsx:59 importa de '@/features/analytics/lib/oeeReportExport'.
  - Fontes: achado antigo A1176
  - Verificação: revalidado: ainda vale
- **A0414** — parcial
  - Falta: PLANNED_MINUTES_PER_DAY continua fixo em 11*60 (linha 19) e calculateRealOEE ainda retorna oee=100 quando finishedJobs.length === 0 (linha 68), mascarando ausência de dado real como desempenho perfeito.
  - Evidência: src/features/production/services/oeeCalculations.ts:19 (const PLANNED_MINUTES_PER_DAY = 11 * 60), linha 68 (const oee = finishedJobs.length > 0 ? ... : 100)
  - Fontes: achado antigo A0414
  - Verificação: revalidado: ainda vale
  - Depende do dono: sim
- **A0415** — parcial
  - Falta: oeeTrend em useSchedulingData continua atribuindo oee=100 quando totalActual é 0 (dia sem tempo real registrado), mesmo defeito do achado original.
  - Evidência: src/features/jobs/hooks/useSchedulingData.ts:241 (const oee = totalActual > 0 ? Math.min(100, (totalEstimated / totalActual) * 100) : 100)
  - Fontes: achado antigo A0415
  - Verificação: revalidado: ainda vale
  - Depende do dono: sim
- **A0430** — fabricado
  - Falta: Array `INSIGHTS` com 3 insights de IA totalmente inventados (percentuais, técnicas, máquinas) continua hardcoded e é renderizado de verdade na aba Insights do OEE. A única mudança desde a auditoria antiga foi um badge 'Demonstração — dados ilustrativos' adicionado ao lado do título (linha 59), mas os cards continuam exibindo os números fabricados como se fossem recomendações.
  - Evidência: src/features/analytics/components/oee/HyperInsights.tsx:16-44 (array INSIGHTS fixo), :59 (badge nova 'Demonstração'), :63 (map renderiza o array); src/pages/OEEDashboard.tsx:100,543 (componente importado e montado na rota /oee)
  - Fontes: achado antigo A0430
  - Verificação: revalidado: ainda vale
- **A0432** — parcial
  - Falta: Recomendações de OEE continuam com texto fixo fora do domínio de gravação a laser/UV/serigrafia ('esteiras', 'bicos injetores'), herdado de outro tipo de fábrica (linha de produção industrial genérica).
  - Evidência: src/features/analytics/components/oee/OEERecommendations.tsx:35 ('Verifique o alinhamento das esteiras e lubrificação'), :45 ('calibração preventiva nos sensores de visão e bicos injetores')
  - Fontes: achado antigo A0432
  - Verificação: revalidado: ainda vale
- **A0352** — parcial
  - Falta: OpenAPI ainda não declara security para calculate-rankings (cronSecret/CRON_API_KEY OU bearerAuth admin/coordinator) nem para ml-predictions (bearerAuth coordinator/manager/admin).
  - Evidência: docs/operacoes/openapi-edge-functions.yaml:97-102 (dois endpoints sem `security:`). calculate-rankings/index.ts:11 (ALLOWED_RANKING_ROLES = admin, coordinator — note: lista reduzida a 2 papéis, não 3 como no achado antigo), :34-50 (isCronKey OU requireCronSecret; senão authenticate+requireRole). ml-predictions/index.ts:25-46 (authenticate + requireRole coordinator/manager/admin).
  - Fontes: achado antigo A0352
  - Verificação: revalidado: ainda vale
- **A1132** — parcial
  - Falta: Parte do que a auditoria de hoje (docs/estado/BALANCO-DOCS-2026-11-29.md, seção A.9) também achou já foi corrigida no código atual: DigitalTwin.tsx não mostra mais o OEE fixo de 92,4% (agora null-safe) nem os cards fabricados 'Alertas de Espelhamento' (removidos, com comentário explicando a remoção). Mas BIAIInsights.tsx ainda projeta prazo do BI com constantes inventadas (avgPiecesPerHour=52, 85 peças por OS) sem base em dado real de cadência de produção — esse ponto específico continua fabricado.
  - Evidência: src/pages/DigitalTwin.tsx:35-38 (oee agora é null quando falta dado) e :144-150 (comentário 'eram maquete ... Removidos'); src/features/analytics/components/bi/BIAIInsights.tsx:57-58 'const avgPiecesPerHour = 52; const totalRemainingPieces = biMetrics.toDoJobs * 85;'
  - Fontes: achado antigo A1132
  - Verificação: revalidado: parcialmente corrigido
- **A1071** — fabricado
  - Falta: Mesmos painéis com dados fabricados persistem: HyperInsights (array literal), BIAIInsights (52pç/h e 85pç/pedido fixos), TechnicalTelemetryPanel (8x Math.random), FactoryFloorMap (3x Math.random), VirtualSensorPanel (6x Math.random, rotulado 'Simulação'), BlockchainIntegrityCard (hashes literais), MasterAPIPage (0 referências a supabase), AIWorkforceAdvisor ('Ricardo Silva' fixo no texto), useKPIs com confidence = 0.9 - i*0.05, calculate-inventory-intelligence com accuracy:98.5 fixo, e o toast 'Relatório SPC gerado com sucesso' continua falso (sem geração real de PDF).
  - Evidência: HyperInsights.tsx:16+; BIAIInsights.tsx:57-58; TechnicalTelemetryPanel.tsx (8 ocorrências de Math.random); FactoryFloorMap.tsx (3 ocorrências); VirtualSensorPanel.tsx:70 (6 ocorrências); BlockchainIntegrityCard.tsx:23-25; MasterAPIPage.tsx (grep 'supabase' = 0); AIWorkforceAdvisor.tsx:23; useKPIs.ts:338; calculate-inventory-intelligence/index.ts:98; TechnicalAssistantPage.tsx:175-176
  - Fontes: achado antigo A1071
  - Verificação: revalidado: ainda vale
- **~30 painéis com dados fabricados (Math.random, literais)** — fabricado
  - Falta: Substituir os valores Math.random/hardcoded por cálculos reais a partir de dados do banco (telemetria real de sensores/máquina, taxa de peças/hora calculada por histórico, confiança estatística real) ou remover os painéis até existir fonte de dados real.
  - Evidência: HyperInsights.tsx:16+; BIAIInsights.tsx:57-58; AIWorkforceAdvisor.tsx:23; BlockchainIntegrityCard.tsx:23-25; src/hooks/useKPIs.ts:338; supabase/functions/calculate-inventory-intelligence/index.ts:98. | Caminhos reais confirmados: src/components/technical-assistant/TechnicalTelemetryPanel.tsx, src/components/digital-twin/FactoryFloorMap.tsx, src/features/maintenance/components/VirtualSensorPanel.tsx, src/components/traceability/BlockchainIntegrityCard.tsx, src/components/operators/AIWorkforceAdvisor.tsx, src/features/analytics/hooks/useKPIs.ts, src/features/analytics/components/bi/BIAIInsights.tsx, supabase/functions/calculate-inventory-intelligence/index.ts.
  - Fontes: auditorias-anteriores.md §3.5 l.374
  - Verificação: 2/2 confirmaram
- **A1042** — ausente
  - Falta: O padrão `produced_quantity || quantity` (quantidade planejada usada como se fosse produzida quando o job ainda não finalizou) continua nos mesmos pontos citados na auditoria antiga, com +1 ocorrência nova (OperatorQuickHistory, confirmada também pelo achado antigo) e inclui o payload enviado ao Bitrix24 (UF_CRM_PRODUCED_QTY).
  - Evidência: src/features/analytics/components/bi/FuturisticBI.tsx:93; src/features/analytics/components/bi/losses/LossesTable.tsx:85; src/pages/KPIDashboard.tsx:87; src/pages/MachineComparisonPage.tsx:67; src/components/operator/ShiftSummaryCard.tsx:25; src/lib/shiftReportPdf.ts:53; src/components/operator/OperatorQuickHistory.tsx:43; supabase/functions/bitrix24-sync/index.ts:699
  - Fontes: achado antigo A1042
  - Verificação: revalidado: ainda vale
- **REGISTRY.md: daily-maintenance-summary, calculate-rankings, calculate-inventory-intelligence descritos como 'frontend + pg_cron (painel)'** — parcial
  - Falta: Igual ao proposto: confirmar no painel do Supabase se o cron pg_cron realmente existe (não é coletável do repo), já que o segundo gatilho alegado na doc não aparece no catálogo real.
  - Evidência: src/features/notifications/hooks/useDailySummaryNotifications.ts:51, src/hooks/useGamification.ts:133 e src/features/inventory/hooks/useInventory.ts:65 confirmam o invoke() frontend; nenhum dos 3 nomes aparece em git show origin/contexto:docs/contexto/supabase/cron.md (10 jobs listados, nenhum bate). | Nenhuma adicional necessária; achado já bem fundamentado pelo auditor.
  - Fontes: REGISTRY.md:32-33,40
  - Verificação: 2/2 confirmaram
  - Depende do dono: sim
- **A0426** — parcial
  - Falta: Simulador OEE continua em estado local (showSimulator, simValues), sem persistência nem comparação salva entre sessões — mesmo comportamento do achado antigo, só mudou de linha.
  - Evidência: src/pages/OEEDashboard.tsx:163-164 (useState('showSimulator') e useState('simValues', { availability: 85, performance: 90, quality: 98 })), antes citado como linhas 126/483.
  - Fontes: achado antigo A0426
  - Verificação: revalidado: ainda vale
- **A0444** — parcial
  - Falta: `spc_capability_history` continua só lida: useSPC.ts faz apenas `.select('*')` (linhas 136-142); não há nenhum `.insert`/`.upsert` nessa tabela em src/ nem em supabase/functions/ — a tabela é alimentada só por quem a criou (migrations), nunca em runtime.
  - Evidência: src/features/analytics/hooks/useSPC.ts:137 (.from('spc_capability_history')), :138 (.select('*')); grep "spc_capability_history" em supabase/functions/ não retorna nenhum resultado
  - Fontes: achado antigo A0444
  - Verificação: revalidado: ainda vale
- **A0445** — parcial
  - Falta: Regra de tendência (Western Electric/Run Rules) continua disparando com 6 pontos consecutivos em vez de 7: `countTrend` inicia em 1 e o gatilho é `>= 6`; o próprio comentário do código diz "Seven points in a row" mas a condição e a mensagem ("6 ou mais pontos") contradizem isso — comportamento não corrigido.
  - Evidência: src/features/analytics/hooks/useSPC.ts:398 (comentário "Seven points in a row"), :399 (countTrend = 1), :405 (if (countTrend >= 6)), :406 (mensagem "6 ou mais pontos consecutivos") — mesmas linhas do achado original
  - Fontes: achado antigo A0445
  - Verificação: revalidado: ainda vale
- **A1292** — parcial
  - Falta: A taxonomia 'Studio Alfa/Beta/Gamma' continua inventada por substring de texto (não há tabela/cadastro real), duplicada entre FuturisticBI.tsx e BIDashboard.tsx, e exibida como segmento real no BI e no filtro de segmento.
  - Evidência: src/constants/biConstants.ts:34-46 (regras 'laser'→Alfa, 'uv'→Beta, resto→Gamma); src/features/analytics/components/bi/FuturisticBI.tsx:86-89,114-127; src/pages/BIDashboard.tsx:92-94,250; `git show origin/contexto:docs/contexto/supabase/tables.md` sem tabela studio/sector
  - Fontes: achado antigo A1292
  - Verificação: revalidado: ainda vale
- **A0959** — parcial
  - Falta: Lista de studios ainda duplicada em dois módulos sem import entre eles: `STUDIOS_MAP` em useOEE.ts (5 itens, campo `name`) e `STUDIOS` em constants/oee.ts (6 itens incluindo 'all', campo `label`) carregam o mesmo conjunto de 5 studios com dados redigitados; nenhum importa do outro.
  - Evidência: src/features/production/hooks/useOEE.ts:154-160 (`const STUDIOS_MAP = [...]`); src/features/analytics/constants/oee.ts:13-19 (`export const STUDIOS: StudioConfig[] = [...]`)
  - Fontes: achado antigo A0959
  - Verificação: revalidado: ainda vale
- **A1235** — parcial
  - Falta: kpi_alerts ganhou leitor real e integrado: src/features/analytics/hooks/useKPIAlerts.ts lê e resolve alertas, usado por PersistedKPIAlerts.tsx dentro de KPIAlertsTab.tsx, que está montado em src/pages/KPIDashboard.tsx:337. Mas technical_sheet_versions, technical_sheet_audit_logs e tpm_execution_audit_logs continuam só-escrita: nenhum consumidor fora de src/integrations/supabase/types.ts (gerado), sem tela de versões de ficha técnica nem de auditoria de execução TPM (a UI de auditoria de ficha técnica continua lendo technical_sheet_audit, tabela diferente).
  - Evidência: Leitura corrigida: src/features/analytics/hooks/useKPIAlerts.ts:46-48 (.from('kpi_alerts')...); uso em src/features/analytics/components/bi/executive/PersistedKPIAlerts.tsx e KPIAlertsTab.tsx:31, montado em src/pages/KPIDashboard.tsx:337. Ainda sem leitor: grep -rln 'technical_sheet_versions|technical_sheet_audit_logs|tpm_execution_audit_logs' src supabase/functions scripts tests → só src/integrations/supabase/types.ts.
  - Fontes: achado antigo A1235
  - Verificação: revalidado: parcialmente corrigido
- **A0392** — parcial
  - Falta: Mesma colisão semântica: `technique.medium_threshold` (percentual 70% por padrão no banco) continua sendo tratado como `dailyCapacity` em minutos (fallback DAILY_CAPACITY_MINUTES) para calcular occupancyRate e availableMinutes.
  - Evidência: src/features/analytics/hooks/useLoadBalancingWithActions.ts:112 `const dailyCapacity = technique.medium_threshold || DAILY_CAPACITY_MINUTES;` e linha 143 (mesma expressão via `load.technique.medium_threshold`)
  - Fontes: achado antigo A0392
  - Verificação: revalidado: ainda vale
- **A0064** — parcial
  - Falta: TechnicalTelemetryPanel.tsx: substituir generateMockData() (linha 11, Math.random() para temp/pressure/speed/efficiency, recalculado a cada 3s no useEffect linha ~25) por dados reais de alguma tabela/edge function de telemetria industrial — hoje não existe integração nenhuma, só o badge 'DADOS SIMULADOS' (linhas 47,50). AutonomousEventLog.tsx: AUTONOMOUS_EVENTS é um array estático de 7 mensagens fixas (linhas 17-24) sorteado aleatoriamente a cada 10s (linha ~40) para simular 'eventos autônomos de IA'; não há chamada a nenhuma edge function, cron ou tabela — só exibe <DemoDataBadge/> (linha 63) ao lado de um badge 'LIVE' enganoso (linha 65). Enquanto esses dois componentes não forem religados a dados reais (ou removidos/isolados de produção), o achado permanece só parcialmente mitigado (transparência visual, não correção de fundo).
  - Evidência: src/components/technical-assistant/TechnicalTelemetryPanel.tsx:11-19 (generateMockData com Math.random()), :47,50 (Badge 'DADOS SIMULADOS'); src/components/autonomous/AutonomousEventLog.tsx:17-24 (AUTONOMOUS_EVENTS array estático), :34-41 (setInterval sorteando evento aleatório a cada 10s), :10,63 (import e uso de <DemoDataBadge/>), :65 (Badge 'LIVE' ao lado do selo de demo); src/components/ui/demo-data-badge.tsx:1-14 (componente do selo); confirmado uso real em rota via grep: src/pages/TechnicalAssistantPage.tsx e src/features/analytics/components/executive/ExecutiveNorthStar.tsx importam esses componentes, ou seja, dados fabricados chegam à UI de produção.
  - Fontes: achado antigo A0064
  - Verificação: contraprova derrubou o "corrigido"
- **A0615** — parcial
  - Falta: A telemetria de performance (`telemetry_traces`) passou a ter produtor e consumidor reais (usePerformanceMetrics grava, AdminTelemetriaPage lê com polling de 10-15s) e tem ~7,1k linhas com captura em 2026-11-28. Mas a telemetria de queries (`query_telemetry`, a tabela do achado original) continua zerada — único produtor ainda é `external-db-bridge`, que o próprio REGISTRY.md marca como **órfã** (sem chamador em src/). Realtime via publicação Postgres continua não publicado para nenhuma das duas tabelas; o botão 'Realtime' da página é só polling, não subscription real.
  - Evidência: src/pages/AdminTelemetriaPage.tsx:105,131,172 (lê `query_telemetry` e `telemetry_traces` com refetchInterval, não realtime); src/features/production/hooks/usePerformanceMetrics.ts (grava `telemetry_traces`); supabase/functions/external-db-bridge/index.ts:65 (único insert em `query_telemetry`); supabase/functions/REGISTRY.md:43 ('external-db-bridge | órfã — ... sem chamador em src/'); contexto:supabase/stats.md (query_telemetry = 0 linhas; telemetry_traces ~7,1k linhas, captado em 2026-11-28); contexto:supabase/realtime.md sem menção a telemetry_traces/query_telemetry
  - Fontes: achado antigo A0615
  - Verificação: revalidado: parcialmente corrigido
- **A0983** — parcial
  - Falta: Igual: dos 8 campos de limite em SettingsAlertsTab (lowBuffer, criticalBuffer, delayedJobMinutes, oeeWarning, oeeCritical, energyPeakKw, bottleneckRiskMinutes, estimatedLoadLimitPercentage), só bottleneckRiskMinutes é consumido fora da tela de configuração; os outros 7 só existem em SettingsAlertsTab.tsx e no default/localStorage de SettingsPage.tsx — UI e persistência sem efeito no app.
  - Evidência: src/components/settings/SettingsAlertsTab.tsx:13-38 (8 campos); src/pages/SettingsPage.tsx:37-58 (useAlertThresholds, chave localStorage 'alert-thresholds'); consumo real só em src/components/kanban/KanbanMetricsBar.tsx:20,27-28,70 e src/components/kanban/DroppableColumn.tsx:77,86-87 (bottleneckRiskMinutes); grep de cada outra chave fora desses dois arquivos = 0
  - Fontes: achado antigo A0983
  - Verificação: revalidado: ainda vale
  - Depende do dono: sim
- **Thresholds com unidade ambígua (% vs minutos)** — ausente
  - Falta: Nenhuma correção; apenas ajuste de caminho do terceiro arquivo de evidência (está em src/features/jobs/hooks/, não src/features/analytics/hooks/) e das linhas (259-262, não 279-280).
  - Evidência: src/components/settings/TechniqueManagement.tsx:93-94,225; src/features/analytics/hooks/useLoadBalancingWithActions.ts:112,143; src/features/analytics/hooks/useSmartSequencingWithActions.ts:279-280. | src/features/jobs/hooks/useSmartSequencingWithActions.ts:259-262 (caminho e linhas corrigidos em relação ao achado original).
  - Fontes: auditorias-anteriores.md §3.4 l.348
  - Verificação: 2/2 confirmaram
  - Depende do dono: sim
- **A0960** — parcial
  - Falta: Faixas de turno continuam hardcoded em 3 blocos fixos (07-15/15-23/23-07), sem configuração por empresa/linha.
  - Evidência: src/features/production/hooks/useOEE.ts:291-303 (array `shifts = ['1','2','3']` com `hour>=7&&hour<15`, `hour>=15&&hour<23`, `hour<7||hour>=23`)
  - Fontes: achado antigo A0960
  - Verificação: revalidado: ainda vale
  - Depende do dono: sim

<a id="a10-notificacoes-alertas-email-push"></a>
## A.10. Notificações, alertas, e-mail e push (96 pendências)

- **SMTP próprio (Resend) no Supabase Auth e limite de envio** — ausente
  - Falta: Configurar o SMTP (smtp.resend.com, porta 465, usuário resend, senha = chave fornecida pelo dono) com um remetente de domínio verificado, e subir rate_limit_email_sent para algo como 30/h. Sem isso, nenhum e-mail de autenticação chega, e as etapas 005, 006 e 009 não podem ser verificadas.
  - Evidência: git show origin/contexto:docs/contexto/supabase/auth.md → linhas 284-290: smtp_admin_email null, smtp_host null, smtp_pass null, smtp_port null, smtp_user null; linha 239 '"rate_limit_email_sent": 2'
  - Fontes: docs/qa/04-PLANO.md:179-196 (Etapa 008, AUT-02); 05-PROGRESSO.md:19
- **Templates de e-mail de autenticação em PT-BR** — ausente
  - Falta: Trocar assunto e corpo dos templates Recovery, Confirmation e Invite por texto em português com o nome FAST GRAVAÇÕES, mantendo {{ .ConfirmationURL }}. Deve ser feito depois da etapa 008.
  - Evidência: auth.md (snapshot) linha 188 '"mailer_subjects_recovery": "Reset your password"', linha 161 '"mailer_subjects_confirmation": "Confirm your email address"', linha 181 'mailer_subjects_invite: "You've been invited"', linha 216 corpo '<h2>Reset your password</h2>...'
  - Fontes: docs/qa/04-PLANO.md:198-215 (Etapa 009, AUT-02); 05-PROGRESSO.md:20
- **Remetente de e-mail no domínio da empresa (RESEND_FROM)** — ausente
  - Falta: Criar um helper em _shared que leia RESEND_FROM e trocar as 6 ocorrências. Depende do dono: domínio verificado no Resend (etapa 008), RESEND_API_KEY e RESEND_FROM provisionados e o endereço de remetente escolhido.
  - Evidência: grep 'resend.dev' acha tpm-notifications/index.ts:88, send-loss-risk-alert/index.ts:177, send-email-report/index.ts:347, send-tpm-email/index.ts:135, new-device-alert/index.ts:172 e cron-alert-email/index.ts:50. grep RESEND_FROM em supabase/functions não acha nada. O snapshot de secrets não tem RESE
  - Fontes: docs/qa/04-PLANO.md:2458 (Etapa 127, INT-06)
- **Push conta sucesso sem chaves VAPID** — ausente
  - Falta: Sem as chaves VAPID, devolver erro de configuração antes de buscar as inscrições, ou ao menos não incrementar successCount e gravar a notificação como falha.
  - Evidência: supabase/functions/send-push-notification/index.ts:348-350 tem o comentário 'Fallback: log that push would be sent (VAPID not configured)', registra no console e faz successCount++. Em :376, status 'sent' quando successCount > 0. Os segredos VAPID existem (edge-functions.md:55-57), então hoje o defe
  - Fontes: docs/qa/04-PLANO.md:2496 (Etapa 129, INT-08)
- **Fuso America/Sao_Paulo em e-mails e PDF** — parcial
  - Falta: metrics-collector já calcula o início do dia no fuso operacional. Falta passar { timeZone: 'America/Sao_Paulo' } nos três toLocaleString.
  - Evidência: Sem timeZone: pdf-generator/index.ts:121, send-tpm-email/index.ts:119 e send-loss-risk-alert/index.ts:151 ainda usam toLocaleString('pt-BR'). Já corrigido: metrics-collector/index.ts:16-20 usa startOfOperationalDayUtc(new Date()). Referência: new-device-alert/index.ts:165-166.
  - Fontes: docs/qa/04-PLANO.md:2610 (Etapa 135, EDG-12)
- **Mecanismo único de preferências de notificação** — morto
  - Falta: Montar useNotificationPreferences em SettingsNotificationsTab, ligar shouldNotify no ponto de exibição e remover PushNotificationManager, que usa a mesma chave de localStorage.
  - Evidência: Os dois só aparecem nos próprios arquivos e no barril src/features/notifications/index.ts:5,18. Os dois usam a chave 'notification-preferences': useNotificationPreferences.ts:79 e PushNotificationManager.tsx:32,37. SettingsNotificationsTab.tsx só importa usePushSubscription (:8).
  - Fontes: docs/qa/04-PLANO.md:3860 (Etapa 198, FUN-08)
- **Fechar a escrita direta do cliente em tpm_notification_logs** — ausente
  - Falta: Mover a gravação feita pelo botão de teste (useTPMNotifications.ts:209/234) para a função tpm-notifications ou send-tpm-email e depois remover a policy de INSERT do cliente. É DDL em produção e precisa de aprovação do dono.
  - Evidência: policies.md:293 mostra a policy de INSERT com `(user_id IS NULL)`. src/features/notifications/hooks/useTPMNotifications.ts:209 faz `.from('tpm_notification_logs').insert` no navegador.
  - Fontes: docs/qa/04-PLANO.md:4374 (Etapa 223, BD-12); 05-PROGRESSO.md:83 [ ] aprovação do dono
- **Chat mostrando as mensagens mais recentes** — ausente
  - Falta: Buscar as mensagens mais recentes (ascending:false com limit), inverter na exibição e paginar para trás ao rolar.
  - Evidência: src/components/chat/QuickChat.tsx:44-45 faz .order('created_at', { ascending: true }).limit(100). O componente está montado em src/pages/Index.tsx.
  - Fontes: docs/plano-190-etapas-261122.md:1146 (etapa 170)
- **Notificação navega ao contexto exato** — ausente
  - Falta: Usar o action_url (que já é mapeado de push_notifications.data.route) para navegar ao clicar no item de NotificationsList, com state {from:'/notifications'} e deep link do job (?modal=job&id=). O NotificationsContext guarda href, mas ninguém lê nem renderiza essa lista.
  - Evidência: useNotifications.ts:101 monta action_url a partir de metadata.route, e NotificationsPage.tsx:148 o repassa em metadata. NotificationsList.tsx:62,104,113 só tem markAsRead, delete e dismiss, sem navigate. Grep por 'navigate(' em src/features/notifications e em src/contexts/NotificationsContext.tsx: n
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1563 (etapa 179)
- **Push abre o deep link correto** — parcial
  - Falta: O handler notificationclick existe e usa matchAll+navigate, mas o destino quebra: o fallback do SW e os payloads mandam '/seguranca', rota que não existe (a rota real é /security) e cai em NotFound. É preciso corrigir a URL e enviar deep link por job/alerta. Também falta o teste manual documentado.
  - Evidência: public/sw.js:155-181 trata notificationclick com urlToOpen = data?.url || '/seguranca'. supabase/functions/new-device-alert/index.ts:285 manda url: '/seguranca'. src/features/notifications/hooks/useWebPushNotifications.ts:197 também manda data:{url:'/seguranca'}. src/routes/AppRoutes.tsx:262 registr
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1571 (etapa 180)
- **Toast de alerta crítico com ação 'Ver job'** — ausente
  - Falta: Os alertas de useSmartDelayAlerts, useTechniqueCapacityAlerts e usePriorityEscalation viram toast com action para navegar e sem auto-dismiss quando críticos. Hoje eles vão para o NotificationsContext em memória, cuja lista nenhum componente lê: o alerta crítico 'Job Excedeu Tempo' não aparece na tela.
  - Evidência: Em src/hooks/useSmartDelayAlerts.ts:41-46 e 56-61, add({... href:'/alerts'}) é chamado via useNotificationsContext (linha 18). src/contexts/NotificationsContext.tsx:25-38 só guarda em useState. Grep por 'useNotificationsContext': todos os consumidores (useSmartDelayAlerts, useTechniqueCapacityAlerts
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1579 (etapa 181)
- **Marcar como lida sem perder lugar + desfazer** — parcial
  - Falta: O item não some, porque a lista não filtra por lida. Faltam o optimistic update (hoje há invalidate e refetch completo) e o 'desfazer'. Falta o e2e.
  - Evidência: src/features/notifications/hooks/useNotifications.ts:147-185: o mutation de markAsRead invalida 4 queries no onSuccess, sem onMutate e sem undo. NotificationsPage.tsx:156-161 filtra só por tab, severidade e busca.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1595 (etapa 183)
- **Sincronizar contadores de notificação entre abas** — ausente
  - Falta: Publicar 'notifications:changed' entre abas e invalidar a query nas demais. Falta o teste com duas abas.
  - Evidência: Não há BroadcastChannel nem tabSync em src (grep sem resultado). O contador vem de useNotifications por aba (MainLayout.tsx:57, 177, 205).
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1611 (etapa 185)
- **F-002 — gestor não recebe aviso em tempo real de nova solicitação** — parcial
  - Falta: useRealtimeResetRequests assina postgres_changes em password_reset_requests, mas a tabela não está na publication supabase_realtime, então o aviso nunca dispara. Falta uma migration adicionando a tabela à publication. É DDL em produção (item 8), fica com o dono.
  - Evidência: src/hooks/useRealtimeResetRequests.tsx:13 `useRealtimeChannel('password-reset-notifications', [{ table: 'password_reset_requests' }]`; realtime.md 'Tabelas publicadas' lista só blocked_ips, packaging_defects, packaging_tasks, push_notifications, security_events; tables/public/password_reset_requests
  - Fontes: docs/pendencias/F-002-reset-de-senha-inacess-vel.md:26 (fluxo de aprovação do gestor)
- **F-008 — Web Push nunca verificado em produção** — nao_verificavel
  - Falta: Não há nenhuma assinatura em push_subscriptions, então o envio cifrado nunca rodou em produção. A chave pública VAPID está fixa no front e não dá para comparar com o segredo VAPID_PUBLIC_KEY, cujo valor fica oculto. Falta: um navegador real assinar, disparar send-push-notification e confirmar a entrega (resposta 201 do push service). VITE_VAPID_PUBLIC_KEY também não está em env nenhum.
  - Evidência: stats.md:60 public.push_subscriptions 0 linhas; src/features/notifications/hooks/useWebPushNotifications.ts:15 e usePushSubscription.ts:21 (chave fixa); edge-functions.md Secrets: VAPID_PRIVATE_KEY, VAPID_PUBLIC_KEY, VAPID_SUBJECT (valores ocultos); docs/agentes/vercel-deploy.md:65-66
  - Fontes: docs/pendencias/F-008-web-push-sem-criptografia.md:21-31 (ressalva de produção e critério de aceite)
- **F-008 — notificações do sistema não viram Web Push automaticamente** — parcial
  - Falta: Os ~1,7 mil registros de push_notifications são gravados, mas nenhum trigger, cron ou função do banco chama send-push-notification. Só new-device-alert e os botões de teste em Configurações disparam push. Falta um dispatcher (trigger com pg_net ou cron) para entregar push_notifications como Web Push, se for esse o comportamento esperado.
  - Evidência: stats.md:24 push_notifications ~1.7k; functions.md: `grep -c send-push` → 0; triggers.md sem trigger de envio; cron.md sem job de push; único chamador servidor: supabase/functions/new-device-alert/index.ts:293
  - Fontes: docs/pendencias/F-008-web-push-sem-criptografia.md:12-13 (impacto: push nunca funcionou)
- **F-008 — regras de papel conflitantes para broadcast** — parcial
  - Falta: O primeiro guard exige coordinator ou admin; o segundo exige admin ou manager. Na prática só admin (ou quem tem coordinator e manager ao mesmo tempo) consegue broadcast, contrariando os dois comentários. Falta unificar a regra.
  - Evidência: supabase/functions/send-push-notification/index.ts:225-244 (['coordinator','admin']) e :246-261 (.in('role',['admin','manager']))
  - Fontes: docs/pendencias/F-008-web-push-sem-criptografia.md:15-19
- **F-011 push com inscrição real e envio em massa** — parcial
  - Falta: Ninguém se inscreveu em push em produção. Falta inscrever ao menos um dispositivo real, o que exige alguém permitir notificações no navegador ou celular. Depois, falta disparar send-push-notification e conferir sent>0.
  - Evidência: stats.md:60 mostra public.push_subscriptions com 0 linhas. Os secrets VAPID_* existem (edge-functions.md:55-57).
  - Fontes: docs/pendencias/F-011...md:41-42 (Critério push)
- **F-011 envio real de e-mail TPM e risco de perda** — ausente
  - Falta: Criar a conta Resend e configurar o secret RESEND_API_KEY no Supabase. Hoje send-tpm-email e send-loss-risk-alert devolvem success:false com reason email_provider_not_configured.
  - Evidência: A lista de secrets em edge-functions.md:42-57 não tem RESEND_API_KEY. O retorno está em send-tpm-email/index.ts:148-151 e send-loss-risk-alert/index.ts:201-204.
  - Fontes: docs/pendencias/F-011...md:37 (Pendente: envio real por email)
- **F-011 botão de teste de e-mail no painel TPM** — parcial
  - Falta: Hoje o teste de email/whatsapp só grava log 'provider_not_configured' e não chama provedor nenhum. Falta fazer sendTestNotification invocar a edge function send-tpm-email no canal email, tratando a resposta success:false. Mesmo com a chave Resend, o botão continuaria sem entregar.
  - Evidência: Em useTPMNotifications.ts:207-224, email e whatsapp fazem só um insert em tpm_notification_logs, um toast.error e retornam success:false. Nenhuma chamada a functions.invoke('send-tpm-email') existe em src (grep vazio).
  - Fontes: docs/pendencias/F-011...md:38 (Pendente: teste manual no painel)
- **F-011 canal WhatsApp** — ausente
  - Falta: Falta uma decisão de negócio: contratar e prover um provedor WhatsApp Business API (credencial e edge function de envio). Sem isso o canal só falha de forma explícita.
  - Evidência: Não há secret de WhatsApp (edge-functions.md:42-57). useTPMNotifications.ts:207 trata whatsapp junto com email, sem provedor.
  - Fontes: docs/pendencias/F-011...md:39 e :42 (WhatsApp)

### Achados da rodada de continuação (15 trechos novos + revalidação dos 1.384 achados herdados)

- **AUT-02 — e-mail de reset tem limite de 2/hora e não há SMTP próprio configurado** — ausente
  - Falta: Igual ao reportado: configurar SMTP próprio (ex.: Resend) no projeto Supabase Auth.
  - Evidência: snapshot docs/contexto/supabase/auth.md:239,284-290. | docs/contexto/supabase/auth.md:239 (rate_limit_email_sent: 2) e :285 (smtp_host: null).
  - Fontes: 02-CENARIOS.md A6
  - Verificação: 2/2 confirmaram
  - Depende do dono: sim
- **EDG-13 — send-email-report grava em daily_summaries com insert simples sobre índice único** — ausente
  - Falta: Igual ao original: trocar insert por upsert com onConflict:'date,summary_type' e capturar/logar o erro.
  - Evidência: Bloco ainda é `await supabase.from('daily_summaries').insert({...})` sem onConflict e sem desestruturar error. | Confirmado índice único `idx_daily_summaries_date_type` (date, summary_type) no banco real — torna o insert simples não apenas sem log de erro, mas ativamente propenso a falhar em reexecuções no mesmo dia.
  - Fontes: supabase/functions/send-email-report/index.ts:368-379
  - Verificação: 2/2 confirmaram
- **Preferencias de notificacao existem em dois motores orfaos e incompativeis (mesma chave de localStorage)** — morto
  - Falta: Igual ao achado original: escolher um motor, integrá-lo em SettingsNotificationsTab.tsx e remover o outro.
  - Evidência: `grep -rn useNotificationPreferences\b src/` fora do proprio arquivo/barril so acha a exportacao em index.ts; `grep -rn PushNotificationManager src/` fora do proprio arquivo/barril -> 0 ocorrencias. | grep -rn '\buseNotificationPreferences\b' src/ -> só a linha do próprio hook e a re-exportação no barril; grep -rn PushNotificationManager src/ -> só a definição (components/PushNotificationManager.tsx:27) e a re-exportação no barril (index.ts:18), zero consumidores.
  - Fontes: docs/qa/03-ACHADOS.md:1271-1278 (FUN-08)
  - Verificação: 2/2 confirmaram
- **INT-01 — nenhuma chave de e-mail (Resend ou similar) configurada; alertas 'enviados' nunca saem** — ausente
  - Falta: Igual ao relatado: provisionar RESEND_API_KEY (ou outro provedor) e configurar via supabase secrets set / painel.
  - Evidência: snapshot docs/contexto/supabase/edge-functions.md — lista de Secrets (12 itens) não inclui nenhuma chave de provedor de e-mail. | docs/contexto/supabase/edge-functions.md seção Secrets (12 itens, nenhum de e-mail); supabase/functions/tpm-notifications/index.ts:66,76,96-100.
  - Fontes: 00-RESUMO.md risco 4; 02-CENARIOS.md A5,A6,F3
  - Verificação: 2/2 confirmaram
  - Depende do dono: sim
- **Todo e-mail de alerta/relatório sai de remetente @resend.dev (domínio não controlado pela empresa)** — ausente
  - Falta: Nenhuma mudança necessária; item já está correto como 'ausente'.
  - Evidência: grep -rn resend.dev supabase/functions/*/index.ts → 6 ocorrências, mesmos arquivos/linhas do achado original (cron-alert-email/index.ts:50, new-device-alert/index.ts:172, send-email-report/index.ts:347, send-loss-risk-alert/index.ts:185, send-tpm-email/index.ts:143, tpm-notifications/index.ts:88). | Saída do grep reproduz literalmente as 6 linhas com remetente @resend.dev.
  - Fontes: 03-ACHADOS.md:481-489 (INT-06)
  - Verificação: 2/2 confirmaram
  - Depende do dono: sim
- **INT-08 — send-push-notification conta como 'enviado' quando VAPID não configurado** — ausente
  - Falta: Igual ao original: fail-closed — devolver 503 sem as chaves VAPID, ou ao menos não incrementar successCount e gravar status='failed' no fallback.
  - Evidência: Linha 348-350 ainda loga '[VAPID not configured]' e incrementa successCount; linha 376 grava status 'sent' baseado nesse contador. | O response final (linha 390) já expõe `vapid_configured: !!(vapidPublicKey && vapidPrivateKey)` ao chamador, mostrando que o próprio código sabe quando VAPID está ausente, mas ainda assim reporta sucesso em successCount/status.
  - Fontes: supabase/functions/send-push-notification/index.ts:333-390
  - Verificação: 2/2 confirmaram
- **A0637** — parcial
  - Falta: Mesma lacuna do achado antigo, só mudou a linha: VITE_ALERT_WEBHOOK_URL continua vazia no template (.env.example:40) e src/lib/logger.ts:392 (antes 341) ainda lê `import.meta.env.VITE_ALERT_WEBHOOK_URL` para decidir se dispara o webhook de alertas críticos. Variável VITE_* configurada só no Vercel, não verificável por este snapshot/repo se está preenchida em produção.
  - Evidência: src/lib/logger.ts:392; .env.example:40
  - Fontes: achado antigo A0637
  - Verificação: revalidado: ainda vale
  - Depende do dono: sim
- **A1383** — parcial
  - Falta: send-tpm-email, send-loss-risk-alert, cron-alert-email e a função handle_parameter_alert_notification continuam só notificando quem tem linha em user_notification_settings, e a tabela permanece com 0 linhas em produção hoje — fan-out de alertas continua vazio por padrão até algum usuário abrir a tela de preferências e salvar.
  - Evidência: git show origin/contexto:docs/contexto/supabase/stats.md → public.user_notification_settings 0 linhas. src/features/notifications/hooks/useNotificationSettings.ts:30,40,59 (leitura/escrita da tabela). supabase/functions/send-tpm-email/index.ts:68; supabase/functions/send-loss-risk-alert/index.ts:105; supabase/functions/cron-alert-email/index.ts:203 — todos fazem .from('user_notification_settings'). git show origin/contexto:docs/contexto/supabase/functions/public/handle_parameter_alert_notification__12ae32cb1ec02d01.sql:21 → FOR rec_user IN SELECT ... FROM user_notification_settings.
  - Fontes: achado antigo A1383
  - Verificação: revalidado: ainda vale
  - Depende do dono: sim
- **A1245** — parcial
  - Falta: Continua igual: onSave só dispara toast.success('Limites de alerta salvos!'); a persistência real é via useEffect gravando em localStorage ('alert-thresholds'/'entity-thresholds'), por navegador/usuário, sem tabela no banco nem edge function de alerta lendo esses valores (grep por essas chaves só aparece em componentes de UI do Kanban/dashboard, nunca em supabase/).
  - Evidência: src/pages/SettingsPage.tsx:124 `onSave={() => toast.success('Limites de alerta salvos!')}`; src/pages/SettingsPage.tsx:41,50 (localStorage.getItem) e :57-58 (useEffect com localStorage.setItem); grep -rl 'alert-thresholds|entity-thresholds' supabase/ = nenhum resultado
  - Fontes: achado antigo A1245
  - Verificação: revalidado: ainda vale
- **A0704** — ausente
  - Falta: Zero código Twilio no repo hoje; nenhum canal SMS implementado.
  - Evidência: `grep -rni twilio src supabase` (HEAD 70e63261) → 0 resultados
  - Fontes: achado antigo A0704
  - Verificação: revalidado: ainda vale
  - Depende do dono: sim
- **A0705** — parcial
  - Falta: UI (`src/features/maintenance/components/TPMNotificationSettings.tsx:168-184,211,423-424`) ainda expõe toggle, número e seleção de canal WhatsApp, mas não há provedor de envio real: `supabase/functions/tpm-notifications/index.ts:88-98` trata explicitamente canais fora de `email` (ex. whatsapp) como `provider_not_configured` e nunca marca como enviado — comentário no próprio código confirma ausência de integração.
  - Evidência: src/features/maintenance/components/TPMNotificationSettings.tsx:168-184,211,423-424; supabase/functions/tpm-notifications/index.ts:88-98 (`logStatus = 'provider_not_configured'`)
  - Fontes: achado antigo A0705
  - Verificação: revalidado: ainda vale
  - Depende do dono: sim
- **A0693** — parcial
  - Falta: Push (criptografia) e e-mail (lógica de envio) agora têm teste unitário, e a fila TPM também passou a ser testada. Ainda falta cobertura para os 'watchers' que disparam notificação (InAppNotificationWatcher, SmartAlertsWatcher, BIAlertsWatcher) e para o canal Web Push ponta a ponta (assinatura/VAPID no frontend).
  - Evidência: Hoje existem `src/features/notifications/hooks/useNotifications.test.ts`, `src/features/notifications/hooks/useTPMNotifications.test.ts` (fila TPM), `supabase/functions/_shared/webpushEncrypt.test.ts` (push) e `supabase/functions/_shared/emailDelivery.test.ts` (e-mail/Resend). `find src -iname '*Watcher*test*'` não retorna nada para InAppNotificationWatcher/SmartAlertsWatcher/BIAlertsWatcher.
  - Fontes: achado antigo A0693
  - Verificação: revalidado: parcialmente corrigido
- **A0715** — parcial
  - Falta: 3 de 9 itens resolvidos desde o achado antigo (ToastWithUndo e AlertCard passaram a ter consumidor real; CelebrationMoment foi removido do código). Seguem mortos: PushNotificationManager (só barrel export, 0 uso em JSX), useNotificationPreferences (0 consumidor fora do próprio hook), NotificationCard (0 consumidor), AlertSummaryStats (0 consumidor), FeedbackProvider (montado em AppProviders.tsx mas o hook useFeedback() não tem nenhum chamador fora do próprio arquivo); as edge functions send-email-report e security-alert continuam sem nenhum chamador em src/ ou supabase/.
  - Evidência: ToastWithUndo: src/components/design-system/ProductDesignProvider.tsx:5,52 (`<ToastContainer />` via `enableToastWithUndo`) ligado em src/providers/AppProviders.tsx:67. AlertCard: usado em src/components/dashboard/BottleneckWidget.tsx e src/features/admin/components/security/SecurityAlertsPanel.tsx. CelebrationMoment: `find src -iname '*Celebration*'` → só src/components/ui/celebration.tsx (nome diferente, componente antigo não existe mais). Mortos confirmados por grep sem segundo consumidor: PushNotificationManager, useNotificationPreferences, NotificationCard, AlertSummaryStats (cada um só aparece no próprio arquivo/barrel); FeedbackProvider montado em src/providers/AppProviders.tsx:15,95 mas `useFeedback` (FeedbackProvider.tsx:108) sem import em outro arquivo; `grep -rn "'send-email-report'\|'security-alert'"` em src/supabase (fora das próprias pastas) → 0 chamadas reais (as únicas ocorrências de 'security-alert' são a query key string 'security-alerts', não a função).
  - Fontes: achado antigo A0715
  - Verificação: revalidado: parcialmente corrigido
- **A0804** — morto
  - Falta: NotificationsContext continua só com produtores. 4 chamadores usam exclusivamente `const { add } = useNotificationsContext()` para empurrar notificação; nenhum lê `notifications`, `unreadCount`, `markAsRead`, `markAllAsRead`, `remove` ou `clear`.
  - Evidência: src/contexts/NotificationsContext.tsx:66-70 (useNotificationsContext); chamadores com `const { add }`: src/hooks/useTechniqueCapacityAlerts.ts:24, src/hooks/useSmartDelayAlerts.ts:18, src/features/jobs/hooks/usePriorityEscalation.ts:19, src/features/notifications/components/InAppNotificationWatcher.tsx:18 — 4 produtores, 0 leitores, igual ao achado original
  - Fontes: achado antigo A0804
  - Verificação: revalidado: ainda vale
- **A1010** — morto
  - Falta: NotificationsContext expõe notifications, unreadCount, markAsRead, markAllAsRead, remove, clear — nenhum tem consumidor. Os únicos 4 usos (useTechniqueCapacityAlerts.ts:24, useSmartDelayAlerts.ts:18, usePriorityEscalation.ts:19, InAppNotificationWatcher.tsx:18) só destructuram `add` e chamam para empilhar notificação; nenhuma UI lê `notifications`/`unreadCount` (sem bell/dropdown). Continua side-effect-only.
  - Evidência: src/contexts/NotificationsContext.tsx:13-21 (interface) e L66 (useNotificationsContext); grep confirma 4 consumidores só com `const { add } = useNotificationsContext()` em src/hooks/useTechniqueCapacityAlerts.ts:24, src/hooks/useSmartDelayAlerts.ts:18, src/features/jobs/hooks/usePriorityEscalation.ts:19, src/features/notifications/components/InAppNotificationWatcher.tsx:18
  - Fontes: achado antigo A1010
  - Verificação: revalidado: ainda vale
- **A0616** — parcial
  - Falta: O cron `cron-alert-email-every-30min` existe e dispara a função, e o opt-out por usuário (email_enabled / 'cron_alerts_off' em user_notification_settings) foi implementado de fato. Mas o envio real continua quebrado: `RESEND_API_KEY` não aparece na lista de secrets do projeto no snapshot de hoje, então a função não consegue enviar e-mail mesmo passando pela lógica de opt-out.
  - Evidência: contexto:supabase/cron.md (job id 39, `cron-alert-email-every-30min`, `*/30 * * * *`, ativo); supabase/functions/cron-alert-email/index.ts:169 (`Deno.env.get("RESEND_API_KEY")`), 198-215 (bloco de opt-out via `user_notification_settings`); contexto:supabase/edge-functions.md seção 'Secrets (apenas nomes)' (lista 12 secrets, sem RESEND_API_KEY)
  - Fontes: achado antigo A0616
  - Verificação: revalidado: ainda vale
  - Depende do dono: sim
- **A0713** — parcial
  - Falta: Igual (página ≠ badge): o sino no header só reflete `push_notifications` não lidas; a Central de Notificações agrega mais 3 fontes (maintenance_alerts, machine_predictions, daily_summaries) via canal realtime próprio, sem refletir no badge.
  - Evidência: src/components/layout/MainLayout.tsx:57 (`const { unreadCount } = useNotifications()`) e :174-180,202-208 (badge usa só esse valor); src/features/notifications/hooks/useNotifications.ts:118-131 (unreadCount só conta `push_notifications` do usuário); src/pages/NotificationsPage.tsx:70-74 (mesmo hook) e :96-105 (canal `notifications-page-realtime-*` que também escuta maintenance_alerts/machine_predictions/daily_summaries, fora do badge).
  - Fontes: achado antigo A0713
  - Verificação: revalidado: ainda vale
- **A1197** — parcial
  - Falta: O caso 'sem RESEND_API_KEY' foi corrigido: supabase/functions/send-loss-risk-alert/index.ts:209-212 devolve `{success:false, notified:0, reason:'email_provider_not_configured'}` (antes era success:true fabricado). Mas o caso de falha parcial de lote continua igual ao da auditoria antiga: linha 215 sempre devolve `notified: subscriberEmails.length`, mesmo quando `sentCount < subscriberEmails.length` por lotes que falharam (sendErrors, linhas 192-206) — o número de notificados ainda não reflete sentCount real. O remetente de teste notifications@resend.dev (linha 185) também não foi trocado.
  - Evidência: supabase/functions/send-loss-risk-alert/index.ts:56 (resendApiKey), :173-198 (loop de chunks com sentCount e sendErrors), :201-203 (só falha total se sentCount===0), :209-212 (ramo sem chave corrigido), :215 (`notified: subscriberEmails.length` — não usa sentCount), :185 (from ...@resend.dev).
  - Fontes: achado antigo A1197
  - Verificação: revalidado: parcialmente corrigido
  - Depende do dono: sim
- **A1196** — parcial
  - Falta: 1) Cadastrar RESEND_API_KEY em produção (supabase secrets set). 2) Trocar o remetente notifications@resend.dev (index.ts:143) por domínio verificado. Sem isso, alertas TPM por e-mail continuam não chegando a ninguém — só parou de mentir sobre isso.
  - Evidência: supabase/functions/send-tpm-email/index.ts:44 (resendApiKey), :115 (if (resendApiKey) só então tenta enviar), :143 (from: ...@resend.dev — ainda domínio de teste), :156-159 (ramo success:false quando falta a chave), :162 (success:true só com envio real). git show origin/contexto:docs/contexto/supabase/edge-functions.md linhas 42-57: secrets reais = CRON_SECRET, CSP_REPORT_ALLOWED_HOSTS, SUPABASE_ANON_KEY, SUPABASE_DB_URL, SUPABASE_JWKS, SUPABASE_PUBLISHABLE_KEYS, SUPABASE_SECRET_KEYS, SUPABASE_SERVICE_ROLE_KEY, SUPABASE_URL, VAPID_PRIVATE_KEY, VAPID_PUBLIC_KEY, VAPID_SUBJECT — sem RESEND_API_KEY.
  - Fontes: achado antigo A1196
  - Verificação: contraprova derrubou o "corrigido"
  - Depende do dono: sim
- **A1357** — morto
  - Falta: send-email-report continua sem nenhum chamador (grep por 'send-email-report' em src/ e supabase/functions além do próprio arquivo → vazio; nenhum job em cron.md). Continua retornando só preview (sent:false, html) quando RESEND_API_KEY falta, que continua ausente em produção. Nenhuma tela de agendamento de relatório por e-mail existe.
  - Evidência: grep -rln 'send-email-report' src supabase → só o próprio supabase/functions/send-email-report/index.ts; git show origin/contexto:docs/contexto/supabase/cron.md → sem job send-email-report; supabase/functions/send-email-report/index.ts:390-404 (branch 'else' loga 'RESEND_API_KEY not configured, returning preview' e retorna sent:false/preview:true); RESEND_API_KEY ausente dos secrets (ver A1351)
  - Fontes: achado antigo A1357
  - Verificação: revalidado: ainda vale
  - Depende do dono: sim
- **A0701** — morto
  - Falta: `send-email-report` continua sem nenhum chamador real: aparece só em `supabase/config.toml:98` (registro da function) e em `docs/operacoes/openapi-edge-functions.yaml` (documentação), nenhum cron, trigger SQL ou código em `src/` invoca `functions.invoke('send-email-report')`. Código morto.
  - Evidência: grep -rln "send-email-report" (exclui a própria function) → só `supabase/config.toml:98` e `docs/operacoes/openapi-edge-functions.yaml`; grep -rn "invoke('send-email-report'" src → 0 resultados; contexto cron.md e triggers.md não citam `email-report`/`email_report`
  - Fontes: achado antigo A0701
  - Verificação: revalidado: ainda vale
- **A1211** — morto
  - Falta: send-email-report continua sem chamador em src/, config.toml ou cron.md. RESEND_API_KEY continua ausente do projeto (não está na lista de secrets do snapshot), então o fluxo real cai sempre no ramo de preview (sem envio). O insert em daily_summaries (linha 369) continua sem checar o campo error do retorno.
  - Evidência: grep -rn "send-email-report" src/ supabase/functions → 0 chamadas (fora da própria pasta); supabase/functions/send-email-report/index.ts:30 (resendApiKey), :336 (if resendApiKey), :369 (insert sem check de error), :391-399 (preview:true, 'Email não enviado'); git show origin/contexto:docs/contexto/supabase/edge-functions.md seção Secrets → lista 12 secrets, sem RESEND_API_KEY.
  - Fontes: achado antigo A1211
  - Verificação: revalidado: ainda vale
  - Depende do dono: sim
- **A0370** — morto
  - Falta: Mesma lacuna: decidir entre criar agendamento versionado (cron.schedule em migration) para send-email-report ou remover a função. Hoje o snapshot cron.md lista só os jobs 3,7,9,12,13,22,35,39,40,41 (nenhum chama send-email-report); REGISTRY.md:52 continua classificando-a como 'pg_cron (painel — não versionado)', o que o cron.md real contradiz (não existe nem no painel nem versionada). grep em src, supabase/migrations, scripts e .github continua sem nenhuma chamada.
  - Evidência: supabase/functions/REGISTRY.md:52 'send-email-report | pg_cron (painel — não versionado)'; git show origin/contexto:docs/contexto/supabase/cron.md → 10 jobs (3,7,9,12,13,22,35,39,40,41), nenhum send-email-report; git show origin/contexto:docs/contexto/supabase/edge-functions.md linha 31 → 'send-email-report | ACTIVE | 323'; grep -rln 'send-email-report' src supabase/migrations scripts .github vercel.json → só scripts/audit/baseline.json.
  - Fontes: achado antigo A0370
  - Verificação: revalidado: ainda vale
  - Depende do dono: sim
- **Etapa 284 — Ligar a preferência de avisos visuais** — ausente
  - Falta: Igual ao original.
  - Evidência: grep 'settings.notifications|app-settings-.*notifications' em src/, excluindo SettingsPage.tsx, só encontra a própria escrita em SettingsNotificationsTab.tsx:53 e a leitura de `sounds` (chave diferente) em soundFeedback.ts:63. | src/schemas/settingsSchema.ts (campo homônimo não ligado) — grep -rln 'settingsSchema' só retorna settingsSchema.ts e schemas/index.ts, sem import em SettingsPage.tsx/SettingsNotificationsTab.tsx.
  - Fontes: src/components/settings/SettingsNotificationsTab.tsx:53; src/pages/SettingsPage.tsx:62-96
  - Verificação: 2/2 confirmaram
- **Etapa 286 — Mostrar as notificações reais na contagem e no 'marcar todas como lidas'** — ausente
  - Falta: Igual ao original, com a ressalva de que markAsRead (individual) já cobre parcialmente maintenance_alerts/machine_predictions — falta estender unreadCount e markAllAsRead às mesmas fontes.
  - Evidência: src/features/notifications/hooks/useNotifications.ts:118-134 (`unreadCount` só consulta `push_notifications`); linhas 192-208 (`markAllAsRead` só faz `update` em `push_notifications`); src/components/layout/AppSidebar.tsx:49 (`const { unreadCount } = useNotifications()`). | src/features/notifications/hooks/useNotifications.ts:192-201 (markAllAsRead só .from('push_notifications').update) e :118-138 (unreadCount só conta push_notifications); src/pages/NotificationsPage.tsx:185 (onClick={() => markAllAsRead()}).
  - Fontes: src/components/layout/AppSidebar.tsx:49; src/features/notifications/hooks/useNotifications.ts:118-134,192-212; src/pages/NotificationsPage.tsx:162-185
  - Verificação: 2/2 confirmaram
- **Etapa 292 — Decidir o destino dos hooks órfãos de notificação** — ausente
  - Falta: Igual ao auditor.
  - Evidência: grep 'useNotificationPreferences' em src/ só encontra a própria definição e o re-export em features/notifications/index.ts. | grep -n 'useNotificationPreferences' src/ retorna só a definição e o re-export; docs/qa/05-PROGRESSO.md:201 = '- [ ] 198 — Escolher um único mecanismo de preferências de notificação — onda 4 — Média'.
  - Fontes: src/features/notifications/hooks/useNotificationPreferences.ts; src/features/notifications/index.ts
  - Verificação: 2/2 confirmaram
- **Etapa 73 — lista de notificações que esconde a falha** — ausente
  - Falta: Propagar erro ao useQuery e exibir estado de erro com 'tentar de novo' em vez de lista vazia.
  - Evidência: useNotifications.ts:66-79 lê push_notifications sem checar `error`; L111-113 `catch { return EMPTY_NOTIFICATIONS; }` — falha de RLS/rede ainda aparece como 'nenhuma notificação'. | Caminho correto é src/features/notifications/hooks/useNotifications.ts.
  - Fontes: docs/plano-190-etapas-261122.md:528-532
  - Verificação: 2/2 confirmaram
- **Etapa 76 — push 'desativado' que continua recebendo** — ausente
  - Falta: Capturar {error} do delete e só marcar desativado/mostrar sucesso se error for null; em falha, manter isSubscribed e avisar o usuário.
  - Evidência: useWebPushNotifications.ts:167-172 — `await supabase.from('push_subscriptions').delete().eq(...).eq(...)` sem capturar `{error}`, seguido de `setIsSubscribed(false)` e toast de sucesso incondicional. usePushNotifications.ts:206-210 tem o mesmo padrão exato. | src/features/notifications/hooks/useWebPushNotifications.ts:167-175; src/features/notifications/hooks/usePushNotifications.ts:206-214.
  - Fontes: docs/plano-190-etapas-261122.md:546-550
  - Verificação: 2/2 confirmaram
- **A0340** — parcial
  - Falta: LGPD.md:14 ainda promete 30 dias para login_audit/security_events via cleanup-security-logs "quando agendado", mas a retenção real executada é 90 dias (login_audit) e 180 dias (security_events) via purge_old_logs (cron purge-old-logs-daily, id 7, ativo). cleanup-security-logs continua sem cron (ver A0344). Resolver: agendar cleanup-security-logs OU corrigir o texto da LGPD.md (decisão do dono).
  - Evidência: docs/operacoes/LGPD.md:14 (texto inalterado: '30 dias (cleanup-security-logs — quando agendado...)'); git show origin/contexto:docs/contexto/supabase/functions/public/purge_old_logs__12ae32cb1ec02d01.sql:14 (INTERVAL '90 days', login_audit), :18 (INTERVAL '180 days', security_events); git show origin/contexto:docs/contexto/supabase/cron.md linha 'purge-old-logs-daily' ativo, sem linha para cleanup-security-logs
  - Fontes: achado antigo A0340
  - Verificação: revalidado: ainda vale
  - Depende do dono: sim
- **A0043** — parcial
  - Falta: A tabela user_notification_settings continua com as mesmas 11 colunas (sem timezone, quiet hours ou frequência); o tipo NotificationSettings em src/features/notifications/types/index.ts continua descrevendo campos (desktop_enabled, in_app_enabled, quiet_hours_start/end, categories) que não existem no banco real.
  - Evidência: git show origin/contexto:docs/contexto/supabase/tables/public/user_notification_settings.md → 11 colunas (id, user_id, email_enabled, push_enabled, whatsapp_enabled, whatsapp_number, notification_types, machine_filters, created_at, updated_at, event_configs), 3 policies RLS; src/features/notifications/types/index.ts:25-29 (desktop_enabled, in_app_enabled, quiet_hours_start, quiet_hours_end, categories); grep -rn quiet_hours src → só esse arquivo de tipos
  - Fontes: achado antigo A0043
  - Verificação: revalidado: ainda vale
- **A0712** — morto
  - Falta: Igual: continua sem leitor. O comentário em InAppNotificationWatcher.tsx:12-14 afirma alimentar 'o sino + dropdown', mas nenhum componente lê `notifications`/`unreadCount` do contexto — fica em memória e nunca aparece na UI.
  - Evidência: src/contexts/NotificationsContext.tsx (estado React em memória, nunca persistido/lido fora do próprio hook); `grep -rn "useNotificationsContext()" src/` → só 4 produtores que destructuram `add`: src/hooks/useTechniqueCapacityAlerts.ts:24, src/hooks/useSmartDelayAlerts.ts:18, src/features/jobs/hooks/usePriorityEscalation.ts:19, src/features/notifications/components/InAppNotificationWatcher.tsx:18 — nenhum lê `notifications` ou `unreadCount`.
  - Fontes: achado antigo A0712
  - Verificação: revalidado: ainda vale
- **A0695** — morto
  - Falta: Dar um leitor de UI ao `NotificationsContext` (um sino/dropdown que renderize `notifications`/`unreadCount`) ou remover o contexto e mover os 4 chamadores para o canal persistido (`push_notifications`/`useNotifications`). Hoje é só um sumidouro: 4 hooks chamam `add()` e nada no app lê `notifications`/`unreadCount`/`markAsRead` desse contexto.
  - Evidência: src/contexts/NotificationsContext.tsx (estado em memória, sem persistência); escritores: src/hooks/useTechniqueCapacityAlerts.ts:24, src/hooks/useSmartDelayAlerts.ts:18, src/features/jobs/hooks/usePriorityEscalation.ts:19, src/features/notifications/components/InAppNotificationWatcher.tsx:18 — todos só usam `add`. `grep -rn "useNotificationsContext"` não traz nenhum leitor de `notifications`/`unreadCount`; os badges/listas reais (MainLayout.tsx:57, AppSidebar.tsx:49, NotificationsPage.tsx:74) usam `useNotifications()` (tabela `push_notifications`), hook diferente.
  - Fontes: achado antigo A0695
  - Verificação: revalidado: ainda vale
- **A0038** — ausente
  - Falta: Outbox unificado (tabela com RLS + worker agendado + retry/dead-letter) continua sem existir; só tpm_notification_queue específica.
  - Evidência: `grep -rli outbox src supabase` → vazio. `git show origin/contexto:docs/contexto/supabase/tables.md | grep -ci outbox` → 0. `git show origin/contexto:docs/contexto/supabase/README.md` não lista nenhuma tabela outbox; tables/public tem tpm_notification_queue.md e push_notifications.md, nenhuma outbox.
  - Fontes: achado antigo A0038
  - Verificação: revalidado: ainda vale
  - Depende do dono: sim
- **send-email-report: teto de 25 em recipients** — ausente
  - Falta: Adicionar `.length <= 25` (ou equivalente) na validação de recipients e traduzir as mensagens de erro para PT-BR, mantendo o resto do diff mínimo.
  - Evidência: supabase/functions/send-email-report/index.ts:77-86 ('Invalid report_type', 'recipients must be a non-empty array...') | supabase/functions/send-email-report/index.ts:83-86
  - Fontes: etapa 31 (A.3)
  - Verificação: 2/2 confirmaram
- **send-push-notification: Zod no payload** — ausente
  - Falta: Adicionar schema Zod (ou validação manual equivalente) para o body, com `.max()` em title/body, validação de `icon` (https + allowlist ou remoção do campo livre), `UUID_RE` para `user_id`, e teto de tamanho no payload serializado antes do envio.
  - Evidência: supabase/functions/send-push-notification/index.ts:6-11 (interface), :224 (desestruturação sem Zod) | supabase/functions/send-push-notification/index.ts:6-11 (interface), :224 (desestruturação sem validação), :322-328 (payload sem teto de tamanho)
  - Fontes: etapa 32 (A.3)
  - Verificação: 2/2 confirmaram
- **A0573** — parcial
  - Falta: Os segredos de push (VAPID_PUBLIC_KEY/VAPID_PRIVATE_KEY/VAPID_SUBJECT) já existem em produção, mas a feature de push/e-mail para turno/ranking continua sem código: não há cron para calculate-rankings (cron.md lista só 10 jobs, nenhum de ranking/push/e-mail de turno) nem chamada a send-push-notification a partir de ranking/turno — `calculate-rankings` só é invocada manualmente pelo cliente. RESEND_API_KEY (exigido por emailDelivery.ts para qualquer e-mail) continua ausente da lista de secrets em produção, então e-mail nem funcionaria.
  - Evidência: docs/contexto/supabase/edge-functions.md §Secrets (VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT presentes; RESEND_API_KEY ausente); docs/contexto/supabase/cron.md (nenhum job de ranking/push/turno); supabase/functions/_shared/emailDelivery.ts:18 (`MOTIVO_SEM_CREDENCIAL = "RESEND_API_KEY ausente"`); src/hooks/useGamification.ts (única chamada a calculate-rankings, client-side)
  - Fontes: achado antigo A0573
  - Verificação: revalidado: parcialmente corrigido
  - Depende do dono: sim
- **A0709** — parcial
  - Falta: O bug de código ainda existe: `supabase/functions/send-push-notification/index.ts:347-350` — quando `vapidPublicKey`/`vapidPrivateKey` não estão setados, o fallback só faz `console.log` e `successCount++` sem tentar enviar nada. Porém a premissa de que 'VAPID está ausente em produção' está desatualizada: o snapshot de hoje mostra `VAPID_PUBLIC_KEY` e `VAPID_PRIVATE_KEY` configurados como secrets reais (edge-functions.md:55-56), então esse fallback hoje normalmente não é acionado. `useWebPushNotifications.ts:188-207` (`sendTestNotification`) continua mostrando `toast.success` incondicional sempre que `supabase.functions.invoke` não retorna `error`, sem checar `sent`/`vapid_configured` do corpo da resposta.
  - Evidência: supabase/functions/send-push-notification/index.ts:333-350 (fallback em 347-350); src/features/notifications/hooks/useWebPushNotifications.ts:188-207; contexto:docs/contexto/supabase/edge-functions.md:55-56 (VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY presentes como secret hoje)
  - Fontes: achado antigo A0709
  - Verificação: revalidado: parcialmente corrigido
- **A1355** — parcial
  - Falta: A afirmação central ('alertas do sistema nunca geram web push') não é mais verdadeira: supabase/functions/new-device-alert/index.ts:289-304 chama send-push-notification de verdade (com o JWT do usuário) ao detectar novo dispositivo, e essa função é invocada em login real via src/hooks/useDeviceDetection.ts:104 dentro de src/features/auth/components/AuthProvider.tsx — não é botão de teste. O que ainda vale do achado: a contradição no gate de broadcast continua idêntica (1º bloco exige coordinator/admin para broadcast/cross-user, 2º bloco exige admin/manager especificamente para broadcast → só 'admin' passa nos dois), e broadcastNotification (usePushSubscription.ts:204) continua sem consumidor na UI.
  - Evidência: supabase/functions/new-device-alert/index.ts:274-304 (fetch real a send-push-notification com Authorization do usuário); src/hooks/useDeviceDetection.ts:104 (invoke 'new-device-alert'); src/features/auth/components/AuthProvider.tsx (usa useDeviceDetection no fluxo de login); supabase/functions/send-push-notification/index.ts:227-245 (gate coordinator/admin) e :247-260 (gate admin/manager para broadcast) — interseção só 'admin'; grep 'functions.invoke(.send-push-notification.' src → usePushSubscription.ts:178,204 e useWebPushNotifications.ts:192 continuam sendo as únicas chamadas do front (teste/broadcast sem consumidor)
  - Fontes: achado antigo A1355
  - Verificação: revalidado: parcialmente corrigido
- **A0708** — ausente
  - Falta: `PushNotificationPrompt.tsx:69` (`handleAccept`) ainda só chama `await requestPermission()`. `usePushNotifications.ts` continua sem expor nenhuma função `subscribe`: o objeto retornado (linhas 226-239) só tem `permission, isSupported, isSubscribed, isLoading, requestPermission, unsubscribe, sendNotification, send*Alert`. Ou seja, aceitar o prompt só pede permissão do navegador; nunca cria nem registra a `PushSubscription` (pushManager.subscribe) no backend.
  - Evidência: src/features/notifications/components/PushNotificationPrompt.tsx:69; src/features/notifications/hooks/usePushNotifications.ts:226-239 (sem `subscribe` no retorno)
  - Fontes: achado antigo A0708
  - Verificação: revalidado: ainda vale
- **A1149** — parcial
  - Falta: 1 dos 3 pontos foi corrigido: `useWebPushNotifications.ts:197` já envia `url: '/security'`. Os outros dois ainda usam `/seguranca`: a função `new-device-alert` (payload real de alerta de novo dispositivo) e o fallback padrão do service worker quando o push não traz `url`. Ou seja, o caso que mais importa — o alerta real de novo dispositivo — continua levando ao 404. Ressalva original também persiste: `/security` ainda só libera `coordinator` e `manager`.
  - Evidência: supabase/functions/new-device-alert/index.ts:285 (`url: '/seguranca'`, dentro do `pushPayload` enviado em produção); public/sw.js:174 (`const urlToOpen = event.notification.data?.url || '/seguranca';`); src/features/notifications/hooks/useWebPushNotifications.ts:197 (`data: { url: '/security' }`, já corrigido); src/routes/AppRoutes.tsx:262 (`/security` com `allowedRoles={['coordinator','manager']}`). HEAD 70e63261.
  - Fontes: achado antigo A1149
  - Verificação: revalidado: parcialmente corrigido
- **A1225** — parcial
  - Falta: Divergência reduziu drasticamente: hoje 25 tabelas estão na publicação supabase_realtime (antes só 2: packaging_tasks e packaging_defects). Todas as tabelas citadas no achado antigo (jobs, machines, techniques, maintenance_records/schedules/alerts, machine_predictions, daily_summaries, efficiency_alert_history, operator_goals/machines, tpm_parameter_alerts, technical_sheets/conversations, chat_messages, qr_scan_history, user_favorites, security_events, blocked_ips, push_notifications, shift_handovers/pending_tasks) já estão publicadas e os assinantes do front (QuickChat.tsx:58, useJobs.ts, InAppNotificationWatcher, ShiftHandoverPage, useSecurityEvents.ts:15) voltaram a funcionar. Resta 1 gap real: password_reset_requests é assinado em src/hooks/useRealtimeResetRequests.tsx:13 e usado em src/components/settings/PasswordResetRequests.tsx mas não está na publicação. error_logs e query_telemetry do achado antigo não têm mais nenhuma assinatura realtime no código atual (eram .from() simples, não canal). packaging_defects continua publicado sem nenhum assinante no front.
  - Evidência: git show origin/contexto:docs/contexto/supabase/realtime.md → 25 tabelas publicadas em supabase_realtime; grep -rn "table: '" src/ → só password_reset_requests (useRealtimeResetRequests.tsx:13) não está nessa lista de 25; grep -rn channel\|postgres_changes src/pages/AdminTelemetriaPage.tsx e useSecurityEvents.ts → sem assinatura a error_logs/query_telemetry, só .from() e um canal em security_events (hoje publicada)
  - Fontes: achado antigo A1225
  - Verificação: revalidado: parcialmente corrigido
- **A0691** — ausente
  - Falta: Publicar `public.password_reset_requests` na publication `supabase_realtime` (ou trocar o canal por polling/edge function). Sem isso, `useRealtimeResetRequests` nunca recebe o INSERT e o toast de 'nova solicitação de reset' jamais aparece para coordenador/gestor.
  - Evidência: src/hooks/useRealtimeResetRequests.tsx:13 (`useRealtimeChannel('password-reset-notifications', [{ table: 'password_reset_requests' }], ...)`); `git show origin/contexto:docs/contexto/supabase/realtime.md` — `password_reset_requests` não aparece na lista de 25 tabelas publicadas em `supabase_realtime` (confirmado mesmo após a republicação de tabelas do PR #347/commit 44d5d2c9, que não a incluiu).
  - Fontes: achado antigo A0691
  - Verificação: revalidado: ainda vale
  - Depende do dono: sim
- **A0697** — parcial
  - Falta: A parte 'eventos realtime que não chegam' foi corrigida (jobs/efficiency_alert_history publicados — ver A0690). A dependência de permissão do navegador (`Notification.permission === 'granted'`) continua — é inerente à Web Notification API, não um bug a corrigir; o usuário precisa aceitar o prompt (A0698 cobre o problema de o prompt atual não fazer subscribe real).
  - Evidência: src/features/notifications/hooks/usePushNotifications.ts:126 (`new Notification(options.title, ...)`), gate em linha ~118 (`if (permission !== 'granted') return null;`); eventos chegam via NotificationIntegrator.tsx:84/129, cujas tabelas já estão em `supabase_realtime` (realtime.md).
  - Fontes: achado antigo A0697
  - Verificação: revalidado: parcialmente corrigido
- **A1350** — parcial
  - Falta: A publication supabase_realtime hoje cobre quase todas as tabelas antes faltantes (push_notifications full, maintenance_alerts, machine_predictions, efficiency_alert_history, jobs, security_events, blocked_ips, tpm_parameter_alerts, chat_messages, machines, profiles, qr_scan_history etc.) — os toasts de TPM/ML/eficiência e o sino (push_notifications) agora recebem eventos reais. Ainda faltam error_logs e query_telemetry (usadas só via .from direto em AdminTelemetriaPage.tsx:105,152,172, sem useRealtimeChannel, então não são um caso de 'evento nunca chega' hoje). useRealtimeChannel (src/lib/realtimeChannel.ts) continua sem fallback de polling: se o canal cair, não há retry/poll automático.
  - Evidência: git show origin/contexto:docs/contexto/supabase/realtime.md → 25 tabelas em supabase_realtime incl. push_notifications(full), maintenance_alerts, machine_predictions, efficiency_alert_history, jobs, security_events, blocked_ips, tpm_parameter_alerts, chat_messages; src/features/notifications/components/InAppNotificationWatcher.tsx:32,80,95; src/features/notifications/hooks/useNotifications.ts:273-277 (push_notifications); src/features/maintenance/components/TPMParameterAlerts.tsx (tpm_parameter_alerts); src/lib/realtimeChannel.ts sem 'fallback'/'polling'/'setInterval' (grep vazio); src/pages/AdminTelemetriaPage.tsx:105,152,172 usa .from('query_telemetry'/'error_logs') sem subscribe
  - Fontes: achado antigo A1350
  - Verificação: revalidado: parcialmente corrigido
- **A0683** — parcial
  - Falta: Cron ativo (cron-alert-email-every-30min, */30 * * * *) chama a função, mas RESEND_API_KEY continua fora da lista de secrets reais; sem a chave, cron-alert-email/index.ts:169 não envia e-mail nenhum.
  - Evidência: git show origin/contexto:docs/contexto/supabase/cron.md (linha 39: cron-alert-email-every-30min ativo); git show origin/contexto:docs/contexto/supabase/edge-functions.md:42-54 (lista de secrets não inclui RESEND_API_KEY); supabase/functions/cron-alert-email/index.ts:169
  - Fontes: achado antigo A0683
  - Verificação: revalidado: ainda vale
  - Depende do dono: sim
- **A0699** — ausente
  - Falta: Configurar `RESEND_API_KEY` nos secrets de produção da Edge Function (painel Supabase ou `supabase secrets set`). Sem ela, todo envio de e-mail (TPM, risco de perda, relatórios, novo dispositivo, alertas de cron) falha silenciosamente/cai no fallback de 'sem credencial'.
  - Evidência: `git show origin/contexto:docs/contexto/supabase/edge-functions.md` §Secrets não lista `RESEND_API_KEY` (lista atual: CRON_SECRET, CSP_REPORT_ALLOWED_HOSTS, SUPABASE_ANON_KEY, SUPABASE_DB_URL, SUPABASE_JWKS, SUPABASE_PUBLISHABLE_KEYS, SUPABASE_SECRET_KEYS, SUPABASE_SERVICE_ROLE_KEY, SUPABASE_URL, VAPID_PRIVATE_KEY, VAPID_PUBLIC_KEY, VAPID_SUBJECT). Dependentes: supabase/functions/tpm-notifications/index.ts, send-loss-risk-alert/index.ts, send-email-report/index.ts, send-tpm-email/index.ts, new-device-alert/index.ts, cron-alert-email/index.ts e _shared/emailDelivery.ts usam `Deno.env.get('RESEND_API_KEY')`.
  - Fontes: achado antigo A0699
  - Verificação: revalidado: ainda vale
  - Depende do dono: sim
- **A1140** — parcial
  - Falta: As funções NÃO são órfãs (achado original estava impreciso nesse ponto): `public.trigger_send_tpm_email` (trigger `on_maintenance_alert_insert` em `maintenance_alerts`) e `public.notify_loss_risk` (trigger `on_tpm_execution_alert` em `tpm_execution_alerts`) chamam `net.http_post` para `send-tpm-email` e disparam o fluxo que aciona `send-loss-risk-alert`. O problema real que persiste: `RESEND_API_KEY` continua fora da lista de secrets do projeto de produção, então as duas Edge Functions caem no ramo `if (!resendApiKey)` e nenhum e-mail é enviado de fato.
  - Evidência: git show origin/contexto:docs/contexto/supabase/functions/public/trigger_send_tpm_email__12ae32cb1ec02d01.sql → corpo chama net.http_post(url := v_base_url || '/send-tpm-email', ...); git show origin/contexto:docs/contexto/supabase/functions.md → trigger_send_tpm_email ligado a public.maintenance_alerts.on_maintenance_alert_insert, notify_loss_risk ligado a public.tpm_execution_alerts.on_tpm_execution_alert; git show origin/contexto:docs/contexto/supabase/edge-functions.md (seção Secrets) → 12 secrets listados (CRON_SECRET, CSP_REPORT_ALLOWED_HOSTS, SUPABASE_*, VAPID_*), sem RESEND_API_KEY; supabase/functions/send-tpm-email/index.ts:157-158 e supabase/functions/send-loss-risk-alert/index.ts:210-211 → console.error('RESEND_API_KEY ausente: nenhum e-mail foi enviado.'). HEAD 70e63261.
  - Fontes: achado antigo A1140
  - Verificação: revalidado: ainda vale
  - Depende do dono: sim
- **A0585** — parcial
  - Falta: O código já trata a ausência do secret sem quebrar (classifyResendSend/MOTIVO_SEM_CREDENCIAL loga e segue em vez de falhar), mas RESEND_API_KEY continua fora da lista de secrets de produção — o e-mail de alerta de novo dispositivo nunca chega a ser enviado de fato.
  - Evidência: supabase/functions/new-device-alert/index.ts:51,251,272; supabase/functions/_shared/emailDelivery.ts:18 (MOTIVO_SEM_CREDENCIAL = 'RESEND_API_KEY ausente'); contexto:supabase/edge-functions.md:42-57 (lista de Secrets de produção não inclui RESEND_API_KEY)
  - Fontes: achado antigo A0585
  - Verificação: revalidado: ainda vale
  - Depende do dono: sim
- **A0586** — ausente
  - Falta: RESEND_API_KEY continua ausente dos secrets de produção (mesma raiz de A0585) — qualquer Edge Function que dependa de envio de e-mail via Resend fica sem efeito real em produção.
  - Evidência: contexto:supabase/edge-functions.md:42-57 (Secrets de produção, sem RESEND_API_KEY); supabase/functions/_shared/emailDelivery.ts:18
  - Fontes: achado antigo A0586
  - Verificação: revalidado: ainda vale
  - Depende do dono: sim
- **A0632** — parcial
  - Falta: RESEND_API_KEY continua fora da lista de secrets das edge functions em produção. Código em 6 funções ainda depende dela: cron-alert-email/index.ts:169, new-device-alert/index.ts:51, send-email-report/index.ts:30 (com fallback: linhas 392/399 retornam preview em vez de 500 quando ausente), send-loss-risk-alert/index.ts:56,211 (loga erro e não envia), send-tpm-email/index.ts:44,158 (idem) e tpm-notifications/index.ts:66.
  - Evidência: git show origin/contexto:docs/contexto/supabase/edge-functions.md §Secrets (lista não contém RESEND_API_KEY); supabase/functions/cron-alert-email/index.ts:169; supabase/functions/send-email-report/index.ts:30,392,399; supabase/functions/send-loss-risk-alert/index.ts:56,211; supabase/functions/send-tpm-email/index.ts:44,158; supabase/functions/tpm-notifications/index.ts:66
  - Fontes: achado antigo A0632
  - Verificação: revalidado: ainda vale
  - Depende do dono: sim
- **A0700** — parcial
  - Falta: Trigger `on_tpm_execution_alert` (tabela `tpm_execution_alerts`) ainda chama `public.notify_loss_risk()`, que faz `net.http_post` para `/send-loss-risk-alert` (contexto triggers.md:90; functions/public/notify_loss_risk sql:15-16). A edge function lê `RESEND_API_KEY` (supabase/functions/send-loss-risk-alert/index.ts:56) e, se ausente, loga erro e não envia nenhum e-mail (linhas 210-211). O secret `RESEND_API_KEY` continua fora da lista real de secrets do projeto (contexto edge-functions.md:42-57, só lista CRON_SECRET, CSP_REPORT_ALLOWED_HOSTS, SUPABASE_*, VAPID_*). Falta o dono configurar `RESEND_API_KEY` via `supabase secrets set`.
  - Evidência: supabase/functions/send-loss-risk-alert/index.ts:56,210-211; contexto:docs/contexto/supabase/triggers.md:90; contexto:docs/contexto/supabase/functions/public/notify_loss_risk__12ae32cb1ec02d01.sql:15-16; contexto:docs/contexto/supabase/edge-functions.md:42-57 (RESEND_API_KEY não listado)
  - Fontes: achado antigo A0700
  - Verificação: revalidado: ainda vale
  - Depende do dono: sim
- **A0702** — parcial
  - Falta: Cron `cron-alert-email-every-30min` (id 39, `*/30 * * * *`, ativo=sim) continua chamando `net.http_post` (contexto cron.md linha 13). A edge function `cron-alert-email/index.ts:169` lê `RESEND_API_KEY`, que ainda não está nos secrets reais (edge-functions.md:42-57). Mesma causa raiz de A0700/A0703: falta configurar o secret.
  - Evidência: contexto:docs/contexto/supabase/cron.md (linha `39 | cron-alert-email-every-30min | */30 * * * * | sim | ... | chama: net.http_post`); supabase/functions/cron-alert-email/index.ts:169; contexto:docs/contexto/supabase/edge-functions.md:42-57
  - Fontes: achado antigo A0702
  - Verificação: revalidado: ainda vale
  - Depende do dono: sim
- **A0703** — parcial
  - Falta: Trigger `on_maintenance_alert_insert` (tabela `maintenance_alerts`) continua chamando `public.trigger_send_tpm_email()`, que faz `net.http_post` para `/send-tpm-email` usando `app_private.runtime_config_get` (contexto triggers.md:41; functions/public/trigger_send_tpm_email sql:15-20). A edge function `send-tpm-email/index.ts:44,158` continua exigindo `RESEND_API_KEY`, ainda ausente dos secrets reais. Caminho de chamada integrado; só falta o secret.
  - Evidência: contexto:docs/contexto/supabase/triggers.md:41; contexto:docs/contexto/supabase/functions/public/trigger_send_tpm_email__12ae32cb1ec02d01.sql:15-20; supabase/functions/send-tpm-email/index.ts:44,158; contexto:docs/contexto/supabase/edge-functions.md:42-57
  - Fontes: achado antigo A0703
  - Verificação: revalidado: ainda vale
  - Depende do dono: sim
- **A0039** — parcial
  - Falta: Domínio próprio verificado (em vez de resend.dev) continua faltando nas 6 funções. Webhook do Resend para bounce/complaint/delivery com tabela de status continua ausente. O que mudou: agora existe supabase/functions/_shared/emailDelivery.ts, mas é um classificador de sucesso/falha do envio (resultado do SDK/HTTP do Resend), não um client central que unifique domínio/from-address — cada função ainda monta seu próprio `from: '...@resend.dev'` e chama o Resend diretamente.
  - Evidência: `grep -rl resend.com supabase/functions` → 6 arquivos (tpm-notifications, send-loss-risk-alert, send-email-report, send-tpm-email, cron-alert-email, _shared/emailDelivery.ts). From ainda @resend.dev: cron-alert-email/index.ts:50, new-device-alert/index.ts:172, send-email-report/index.ts:347, send-loss-risk-alert/index.ts:185, send-tpm-email/index.ts:143, tpm-notifications/index.ts:88. supabase/functions/_shared/emailDelivery.ts (114 linhas) só classifica `classifyResendSend`/`classifyResendHttp`, não envia nem centraliza domínio. `grep -rli 'bounce|complain|email.delivered' supabase/functions` → vazio.
  - Fontes: achado antigo A0039
  - Verificação: revalidado: parcialmente corrigido
  - Depende do dono: sim
- **Secrets ausentes em produção: RESEND_API_KEY, BITRIX24_*, TWILIO_*** — ausente
  - Falta: Mesmo do item: cadastrar RESEND_API_KEY e BITRIX24_* via supabase secrets set. Ajuste: não há evidência de uso atual de TWILIO_* no código (grep não retornou nenhum arquivo); se a menção a TWILIO era apenas precaução de auditoria anterior, remover essa parte da lista ou marcar como não aplicável no código atual.
  - Evidência: origin/contexto:docs/contexto/supabase/edge-functions.md §Secrets lista só CRON_SECRET, CSP_REPORT_ALLOWED_HOSTS, SUPABASE_* e VAPID_*; grep 'RESEND_API_KEY' em supabase/functions retorna uso sem o secret correspondente cadastrado. | grep 'RESEND_API_KEY' supabase/functions/ → 7 arquivos; grep 'BITRIX24_' → bitrix24-sync/index.ts; grep 'TWILIO_' supabase/functions/ → nenhum resultado.
  - Fontes: auditorias-anteriores.md §2 D14 Seção A; regras-de-negocio.md 'Chaves e Segredos'/'Integrações'
  - Verificação: 2/2 confirmaram
  - Depende do dono: sim
- **A0465** — morto
  - Falta: Continua sem nenhum chamador em `src/` (grep vazio) e sem `RESEND_API_KEY` nos secrets reais; o cron.md real de hoje lista 10 jobs ativos e nenhum corresponde a `send-email-report` (apenas `REGISTRY.md` afirma, sem versionamento, que haveria um job no painel). Sem a chave, a própria função só devolve preview (index.ts:392).
  - Evidência: grep -rn "send-email-report" src/ sem resultado; `contexto:supabase/cron.md` (10 jobs ativos, nenhum send-email-report); `contexto:supabase/edge-functions.md` §Secrets sem `RESEND_API_KEY`; supabase/functions/send-email-report/index.ts:392 `'[send-email-report] RESEND_API_KEY not configured, returning preview'`
  - Fontes: achado antigo A0465
  - Verificação: revalidado: ainda vale
- **A0499** — parcial
  - Falta: O trigger `on_tpm_execution_alert` (AFTER INSERT em `tpm_execution_alerts`, função `notify_loss_risk`) continua `enabled` e sendo alimentado pela RPC `complete_maintenance_record`, que insere em `tpm_execution_alerts`; `notify_loss_risk` faz `net.http_post` para `/send-loss-risk-alert`. A edge function checa `RESEND_API_KEY` e `WEBHOOK_API_KEY`, nenhuma das duas está na lista real de secrets — então mesmo disparando, não envia e-mail de verdade.
  - Evidência: `git show origin/contexto:docs/contexto/supabase/tables/public/tpm_execution_alerts.md` seção Triggers (`on_tpm_execution_alert ... enabled ... notify_loss_risk`); `git show origin/contexto:docs/contexto/supabase/functions/public/complete_maintenance_record__d2762f2fe9095c6b.sql:35` (INSERT INTO tpm_execution_alerts); `supabase/functions/send-loss-risk-alert/index.ts:44,56,211` (WEBHOOK_API_KEY / RESEND_API_KEY / log de erro); Secrets reais (`edge-functions.md`) não listam nenhuma das duas chaves
  - Fontes: achado antigo A0499
  - Verificação: revalidado: ainda vale
  - Depende do dono: sim
- **A1353** — parcial
  - Falta: O código-defeito não foi removido (ainda existe o branch 'else' que faz console.log('[VAPID not configured] Would send...') e successCount++ mesmo sem enviar nada de verdade — supabase/functions/send-push-notification/index.ts:347-350), mas hoje VAPID_PUBLIC_KEY e VAPID_PRIVATE_KEY existem nos secrets de produção (ver A1351), então o branch `if (vapidPublicKey && vapidPrivateKey)` passa a ser o caminho real executado e o fallback fabricado fica inativo em produção. Risco latente permanece: se os secrets VAPID forem removidos/rotacionados sem atualização do código, volta a fabricar 'sent'.
  - Evidência: supabase/functions/send-push-notification/index.ts:211-213 (lê VAPID_PUBLIC_KEY/PRIVATE_KEY/SUBJECT), :336-351 (if vapidPublicKey&&vapidPrivateKey → sendWebPush real; else → log fabricado + successCount++); edge-functions.md Secrets já lista VAPID_PRIVATE_KEY/VAPID_PUBLIC_KEY/VAPID_SUBJECT (ver evidência A1351)
  - Fontes: achado antigo A1353
  - Verificação: revalidado: parcialmente corrigido
- **A0498** — parcial
  - Falta: `send-tpm-email` continua com auth via `requireCronSecret` e checagem de `RESEND_API_KEY`, mas a secret continua ausente da lista real do projeto — sem ela a função não envia e-mail (loga erro e retorna sem enviar). Linhas mudaram desde o commit antigo.
  - Evidência: `supabase/functions/send-tpm-email/index.ts:3,26` (`requireCronSecret`); linha 44 (`Deno.env.get('RESEND_API_KEY')`); linha 158 (log de erro "RESEND_API_KEY ausente: nenhum e-mail foi enviado"); `git show origin/contexto:docs/contexto/supabase/edge-functions.md` não lista `RESEND_API_KEY` em Secrets
  - Fontes: achado antigo A0498
  - Verificação: revalidado: ainda vale
  - Depende do dono: sim
- **A0710** — ausente
  - Falta: Igual ao achado antigo: a UI de preferências tem whatsapp_enabled/whatsapp_number (src/features/notifications/hooks/useNotificationSettings.ts:11-12) mas não existe nenhum provedor real de SMS/WhatsApp (Twilio ou qualquer outro) integrado. Contratar/implementar um provedor é decisão de custo do dono.
  - Evidência: grep 'twilio' (case-insensitive) em src/ e supabase/ → 0 ocorrências; `ls supabase/functions/` só tem `tpm-notifications` e `send-push-notification` como funções de notificação, nenhuma de SMS/WhatsApp; supabase/functions/tpm-notifications/index.ts:96-100 lança 'Canal \'<canal>\' sem provedor de envio configurado' para qualquer canal != email.
  - Fontes: achado antigo A0710
  - Verificação: revalidado: ainda vale
  - Depende do dono: sim
- **A1070** — parcial
  - Falta: Só bottleneckRiskMinutes é lido fora do Settings; lowBuffer, criticalBuffer, delayedJobMinutes, oeeWarning, oeeCritical, energyPeakKw e estimatedLoadLimitPercentage ficam presos ao localStorage da SettingsPage, sem nenhum consumidor em outro componente (grep confirma 0 ocorrências de thresholds.<esses campos> fora de SettingsPage.tsx).
  - Evidência: SettingsPage.tsx:38-44,124; KanbanMetricsBar.tsx:20-28,70; DroppableColumn.tsx:77-95,171; AlertsWidget.tsx:35-56,89
  - Fontes: achado antigo A1070
  - Verificação: revalidado: ainda vale
- **A0696** — morto
  - Falta: Conectar algum fluxo real (ex.: exclusão/arquivamento reversível) a `window.__toastManager.addToast`, ou remover `ToastContainer`/`ToastWithUndo` do bundle. Hoje o container é montado (`enableToastWithUndo` em AppProviders.tsx:67) mas nada no código chama `addToast`.
  - Evidência: src/components/design-system/ProductDesignProvider.tsx:5,52 monta `<ToastContainer />` quando `enableToastWithUndo` (ligado em src/providers/AppProviders.tsx:67); `grep -rn "addToast\b" src --include=*.tsx --include=*.ts` só retorna ocorrências dentro de src/features/notifications/components/ToastWithUndo.tsx — nenhum chamador externo.
  - Fontes: achado antigo A0696
  - Verificação: revalidado: ainda vale
- **A0974** — parcial
  - Falta: O teste de canal foi corrigido: `useTPMNotifications.ts:166-224` agora grava `status: 'provider_not_configured'` (não mais `'success'`) para email/whatsapp quando não há provedor, com comentário explícito no código sobre a correção. Mas ainda não há cron para `tpm-notifications`/`send-tpm-email` em `docs/contexto/supabase/cron.md` (lista de 10 jobs não inclui TPM/notificações), não há secret `RESEND_API_KEY` em `edge-functions.md` (seção Secrets), e WhatsApp continua sem provedor de envio real (mesma lógica 'provider_not_configured').
  - Evidência: src/features/notifications/hooks/useTPMNotifications.ts:166-224 (status corrigido); docs/contexto/supabase/cron.md (sem job de TPM); docs/contexto/supabase/edge-functions.md seção Secrets (sem RESEND_API_KEY)
  - Fontes: achado antigo A0974
  - Verificação: revalidado: parcialmente corrigido
  - Depende do dono: sim
- **A0711** — parcial
  - Falta: A parte 'falso sucesso' já estava corrigida no achado antigo e continua corrigida (nunca marca 'sent' sem tentar enviar; grava status 'provider_not_configured' em tpm_notification_logs). Falta o agendador: nenhum cron job real chama a função — ela só roda via invocação manual/HTTP.
  - Evidência: supabase/functions/tpm-notifications/index.ts:66-100 (fila processada só quando a função é chamada; comentário linha 70-71 confirma o fix do falso-sucesso); `git show origin/contexto:docs/contexto/supabase/cron.md` lista 11 jobs ativos (ids 3,7,9,12,13,22,35,39,40,41 + health-monitor) e nenhum chama tpm-notifications.
  - Fontes: achado antigo A0711
  - Verificação: revalidado: ainda vale
- **A0497** — parcial
  - Falta: Continua sem caller de frontend e sem cron apontando para `/tpm-notifications` (o cron `cron-alert-email-every-30min` chama `/cron-alert-email`, não `/tpm-notifications` — confirmado nas migrations de reagendamento de cron); `RESEND_API_KEY` continua fora da lista de secrets reais. Porém a frase "sem produtor de fila" do achado antigo está desatualizada: existe sim um produtor real — o trigger `tr_parameter_alert_notification` (AFTER INSERT em `tpm_parameter_alerts`, função `handle_parameter_alert_notification`) insere linhas em `tpm_notification_queue` para canal email. Na prática a fila de hoje tem 0 linhas (stats.md) porque `tpm_parameter_alerts` também está com 0 linhas — ou seja, o produtor existe mas nunca foi acionado em produção, e mesmo que fosse, a função que processaria a fila (`tpm-notifications`) não tem nenhum disparador (cron ou chamador) que a invoque.
  - Evidência: `supabase/functions/tpm-notifications/index.ts:1-163` (requireCronSecret failClosed, sem caller); `git show origin/contexto:docs/contexto/supabase/cron.md` não lista `tpm-notifications`; `supabase/migrations/20261126120000_restore_internal_cron_calls.sql:110` e `20261129190000_realtime_seguranca_e_crons_por_url_derivada.sql:56` mostram que `cron-alert-email-every-30min` chama `/cron-alert-email`, não `/tpm-notifications`; `git show origin/contexto:docs/contexto/supabase/edge-functions.md` (seção Secrets) não lista `RESEND_API_KEY`; produtor real em `supabase/migrations/20261002120000_fix_notify_loss_risk_and_tpm_alerts_rls.sql:76-88` (INSERT INTO tpm_notification_queue); `stats.md`: `tpm_parameter_alerts | 0` e `tpm_notification_queue | 0` linhas hoje
  - Fontes: achado antigo A0497
  - Verificação: revalidado: parcialmente corrigido
  - Depende do dono: sim
- **A0981** — ausente
  - Falta: Igual: zero linhas reais de Twilio no código-fonte. A única ocorrência da palavra 'twilio' é o título de um item de requisito ('Implementar Twilio SMS/WhatsApp') em graphify-out/requirements-traceability.json, artefato gerado/ignorado pelo git, não código.
  - Evidência: grep -ril twilio . (fora node_modules) → graphify-out/requirements-traceability.json e graphify-out/architecture.json apenas; 0 em src/, supabase/
  - Fontes: achado antigo A0981
  - Verificação: revalidado: ainda vale
  - Depende do dono: sim
- **Web Push: duas chaves VAPID hardcoded no cliente podem não casar com o secret real do servidor** — nao_verificavel
  - Falta: Nada a corrigir — status e evidência já descrevem corretamente a limitação de verificação (valor do secret é oculto).
  - Evidência: src/features/notifications/hooks/useWebPushNotifications.ts:15 e usePushSubscription.ts:21 têm a mesma string 'BNqegy2GmfICoO05Urf9cuBPcEBFBUXhZSQQbQUvT0xta8hOQU3iZOwUnLh4ahv0qA5hELrJCkPf7xE4B99psuo'; o secret VAPID_PUBLIC_KEY em edge-functions.md não expõe valor. | src/features/notifications/hooks/useWebPushNotifications.ts:15; src/features/notifications/hooks/usePushSubscription.ts:21,41; edge-functions.md lista VAPID_PUBLIC_KEY só como nome de secret, sem valor; grep -rn VITE_VAPID_PUBLIC_KEY no repo não retorna nenhuma definição.
  - Fontes: auditorias-anteriores.md §3.3 l.329 (resíduo sobre o achado de criptografia)
  - Verificação: 2/2 confirmaram
  - Depende do dono: sim
- **A1039** — parcial
  - Falta: Criptografia RFC 8291/8188 continua implementada (supabase/functions/_shared/webpushEncrypt.ts). O problema de DUAS CHAVES VAPID DIFERENTES foi corrigido no commit 2a1a4337 'fix: ativa notificações push reais (par VAPID configurado)' (2026-11-22, posterior ao commit auditado a3d0c08 de 2026-11-19): hoje useWebPushNotifications.ts:15 e usePushSubscription.ts:21 usam a MESMA chave pública hardcoded ('BNqegy2...'), não mais chaves divergentes. Os secrets VAPID_PRIVATE_KEY/VAPID_PUBLIC_KEY/VAPID_SUBJECT também já existem na produção hoje. O que ainda falta: a chave pública continua hardcoded no client em dois arquivos (antipadrão de duplicação) em vez de vir de env/config, e não há confirmação de que o valor hardcoded é de fato o par correspondente à VAPID_PUBLIC_KEY cadastrada no secret do servidor — só o dono pode confirmar isso comparando os valores reais (chave do client vs. secret VAPID_PUBLIC_KEY), que o agente não pode ler.
  - Evidência: src/features/notifications/hooks/useWebPushNotifications.ts:14-15; src/features/notifications/hooks/usePushSubscription.ts:20-21,40-41; git log --oneline -- src/features/notifications/hooks/usePushSubscription.ts mostra 2a1a4337 (2026-11-22) como fix mais recente; git show origin/contexto:docs/contexto/supabase/edge-functions.md:55-57 (VAPID_PRIVATE_KEY, VAPID_PUBLIC_KEY, VAPID_SUBJECT presentes)
  - Fontes: achado antigo A1039
  - Verificação: revalidado: parcialmente corrigido
  - Depende do dono: sim
- **A1354** — parcial
  - Falta: A divergência entre as duas chaves hardcoded foi corrigida: useWebPushNotifications.ts e usePushSubscription.ts agora usam a MESMA chave hardcoded ('BNqegy2...'), não mais chaves diferentes. Mas continua hardcoded no front (não vem de variável de ambiente por padrão) e .env.example continua sem VITE_VAPID_PUBLIC_KEY documentada; não há confirmação de que essa chave pública corresponde ao par VAPID_PRIVATE_KEY real do servidor (valor do secret não é legível). push_subscriptions continua com 0 linhas em produção, consistente com nenhuma inscrição real funcionando.
  - Evidência: src/features/notifications/hooks/useWebPushNotifications.ts:15 (VAPID_PUBLIC_KEY='BNqegy2...'); src/features/notifications/hooks/usePushSubscription.ts:21,41 (DEFAULT_VAPID_PUBLIC_KEY mesma string 'BNqegy2...', override por VITE_VAPID_PUBLIC_KEY); grep 'VAPID' .env.example → vazio; git show origin/contexto:docs/contexto/supabase/stats.md → public.push_subscriptions 0 linhas
  - Fontes: achado antigo A1354
  - Verificação: revalidado: parcialmente corrigido
  - Depende do dono: sim
- **A1136** — parcial
  - Falta: A divergência entre as duas chaves hardcoded no client foi corrigida: useWebPushNotifications.ts e usePushSubscription.ts agora usam exatamente a mesma string fixa como fallback. Mas o fallback hardcoded em si continua existindo em usePushSubscription.ts:41 (usado quando VITE_VAPID_PUBLIC_KEY não está definida no ambiente), sem garantia de que esse valor corresponda à VAPID_PUBLIC_KEY real guardada como secret da Edge Function send-push-notification (não verificável aqui, pois é segredo).
  - Evidência: src/features/notifications/hooks/useWebPushNotifications.ts:15 e src/features/notifications/hooks/usePushSubscription.ts:20-21,41 — mesma string 'BNqegy2GmfICoO05Urf9cuBPcEBFBUXhZSQQbQUvT0xta8hOQU3iZOwUnLh4ahv0qA5hELrJCkPf7xE4B99psuo' nos dois arquivos; git show origin/contexto:docs/contexto/supabase/edge-functions.md lista secret VAPID_PUBLIC_KEY (valor não comparável)
  - Fontes: achado antigo A1136
  - Verificação: revalidado: parcialmente corrigido
- **A0308** — parcial
  - Falta: Declarar VITE_VAPID_PUBLIC_KEY em .env.example e no env da Vercel com a mesma chave pública do secret VAPID_PUBLIC_KEY da edge function, e remover o fallback DEFAULT_VAPID_PUBLIC_KEY (linha 21) e o aviso de 'modo simulado' (linha 193) do código. Se o env da Vercel já tem a variável, isso continua NÃO VERIFICÁVEL no repo (chave de produção não aparece em código, como esperado).
  - Evidência: src/features/notifications/hooks/usePushSubscription.ts:20-21 (DEFAULT_VAPID_PUBLIC_KEY hardcoded), :41 (vapidPublicKey = import.meta.env.VITE_VAPID_PUBLIC_KEY || DEFAULT_VAPID_PUBLIC_KEY), :193 (toast.warning('VAPID keys não configuradas. Notificações em modo simulado.')); .env.example sem ocorrência de VAPID (grep vazio); supabase/functions/send-push-notification/index.ts:211-213 lê VAPID_PUBLIC_KEY/VAPID_PRIVATE_KEY/VAPID_SUBJECT via Deno.env.get
  - Fontes: achado antigo A0308
  - Verificação: revalidado: ainda vale
  - Depende do dono: sim
- **A0707** — parcial
  - Falta: A divergência original (uma chave sendo a demo pública `BEl62…`) foi corrigida: hoje `usePushSubscription.ts:21` e `useWebPushNotifications.ts:15` usam a MESMA chave hardcoded (`BNqegy2G…`); `grep -rn BEl62 src` → 0. Mas o problema de fundo continua: a chave pública VAPID ainda é um fallback hardcoded no front, não vem de nenhum env/secret real — `docs/agentes/vercel-deploy.md:63-65` confirma que `VITE_VAPID_PUBLIC_KEY` 'não está em nenhum arquivo de env nem em secret', apesar de o backend já ter `VAPID_PUBLIC_KEY`/`VAPID_PRIVATE_KEY` configurados (edge-functions.md:55-56). Falta ler a chave do backend/env em vez de hardcode.
  - Evidência: src/features/notifications/hooks/usePushSubscription.ts:21,41; src/features/notifications/hooks/useWebPushNotifications.ts:15,116; grep -rn BEl62 src → 0; docs/agentes/vercel-deploy.md:63-65; contexto:docs/contexto/supabase/edge-functions.md:55-56 (VAPID_PUBLIC_KEY/VAPID_PRIVATE_KEY existem como secret)
  - Fontes: achado antigo A0707
  - Verificação: revalidado: parcialmente corrigido
- **A0041** — parcial
  - Falta: Continuam dois hooks de Web Push divergentes (usePushSubscription para o usuário, useWebPushNotifications para o admin) e .env.example sem VITE_VAPID_PUBLIC_KEY; o toast 'modo simulado' também continua. A chave hardcoded, porém, já está igual nos dois arquivos (não há mais divergência de chaves como no achado antigo).
  - Evidência: src/features/notifications/hooks/useWebPushNotifications.ts:15 (`VAPID_PUBLIC_KEY='BNqegy2Gmf...'`) e src/features/notifications/hooks/usePushSubscription.ts:21 (`DEFAULT_VAPID_PUBLIC_KEY='BNqegy2Gmf...'`) — mesma chave hoje, ponto específico do achado antigo ('chaves diferentes') não se confirma mais; usePushSubscription.ts:41 (`import.meta.env.VITE_VAPID_PUBLIC_KEY || DEFAULT_VAPID_PUBLIC_KEY`); usePushSubscription.ts:193 (toast.warning 'VAPID keys não configuradas. Notificações em modo simulado.'); grep VAPID .env.example → vazio; consumidores: src/components/settings/SettingsNotificationsTab.tsx:16 (usePushSubscription) e src/features/admin/components/security/PushNotificationSettings.tsx:30 (useWebPushNotifications)
  - Fontes: achado antigo A0041
  - Verificação: revalidado: parcialmente corrigido
- **A0698** — parcial
  - Falta: VAPID_PUBLIC_KEY/VAPID_PRIVATE_KEY/VAPID_SUBJECT já existem como secrets de produção (corrigido). Ainda restam: (1) o prompt de ativação (`PushNotificationPrompt`, montado em src/App.tsx) usa `usePushNotifications().requestPermission`, que só chama `Notification.requestPermission()` — nunca faz `pushManager.subscribe` nem grava em `push_subscriptions`, então o usuário 'ativa' notificações locais mas não a assinatura Web Push real; (2) 2 chaves VAPID públicas ainda hardcoded no frontend, independentes do secret do backend.
  - Evidência: Secrets de produção: `git show origin/contexto:docs/contexto/supabase/edge-functions.md` §Secrets lista `VAPID_PRIVATE_KEY`, `VAPID_PUBLIC_KEY`, `VAPID_SUBJECT`. Prompt sem subscribe: src/features/notifications/components/PushNotificationPrompt.tsx:6,25-30,69 chama `usePushNotifications` → src/features/notifications/hooks/usePushNotifications.ts:92 (`Notification.requestPermission()`), sem qualquer `pushManager.subscribe`. Chaves hardcoded: src/features/notifications/hooks/useWebPushNotifications.ts:15 e src/features/notifications/hooks/usePushSubscription.ts:21 (mesma string `BNqegy2Gmf...`), sem `VITE_VAPID_PUBLIC_KEY` documentada em `.env.example`.
  - Fontes: achado antigo A0698
  - Verificação: revalidado: parcialmente corrigido
  - Depende do dono: sim
- **A1135** — fabricado
  - Falta: TPMNotificationSettings.tsx continua com toggle 'WhatsApp', texto 'Alertas críticos via WhatsApp Business', campo de número e botão Salvar, gravando whatsapp_enabled/whatsapp_number em notification_settings — mas não existe nenhuma integração Twilio (ou qualquer API de WhatsApp) no repositório. O toggle liga uma preferência que nenhum backend usa para enviar mensagem real.
  - Evidência: src/features/maintenance/components/TPMNotificationSettings.tsx:167-174,177-184; grep -rln 'twilio' --include=*.ts --include=*.tsx . → vazio (nenhum arquivo)
  - Fontes: achado antigo A1135
  - Verificação: revalidado: ainda vale
  - Depende do dono: sim

<a id="a11-ia-assistente-ml"></a>

---

# d05 — Revalidação A.11–A.14 (BALANCO linhas 3528–4628, 207 itens) — HEAD a9594c30

Método: 207 itens extraídos; 165 citavam arquivo alterado desde 0292a5e → verificados no código/snapshot `origin/contexto`; demais por amostragem (grep). Duplicatas agrupadas (contadas uma vez; "itens" = linhas do BALANCO, "únicos" = problemas distintos).

## Contagem

| Categoria | A.11 IA | A.12 Docs | A.13 Integrações | A.14 Relatórios | Total únicos | Total itens |
|---|---|---|---|---|---|---|
| CORRIGIDO | 4 (9) | 1 (2) | 5 (17) | 4 (4) | 14 | 32 |
| NAO_INICIADO | 6 (12) | 7 (7) | 23 (28) | 10 (10) | 46 | 57 |
| PARCIAL_ABANDONADO | 13 (27) | 4 (9) | 11 (19) | 4 (15) | 32 | 70 |
| PARALISADO_DONO | 1 (14) | 1 (1) | 4 (23) | 1 (3) | 7 | 41 |
| IMPLEMENTADO_ERRADO | 0 | 0 | 1 (4) | 0 | 1 | 4 |
| FALSO_POSITIVO | 0 | 0 | 1 (1) | 0 | 1 | 1 |
| Duplicata entre domínios | — | — | 1 (A0046=A0630) | 1 (A0625=A1177) | — | 2 |
| **Total** | 24 (62) | 13 (19) | 45 (93) | 19 (33) | **101** | **207** |

Formato: únicos (itens).

## CORRIGIDO
- A.11 Painel de IA inventado + Cartões IA “Expresso Veloz” (2 itens) — AIWorkforceAdvisor.tsx apagado (d0a90124); src/components/operators/sem-diagnostico-inventado.test.ts:20; src/pages/LogisticsPage.test.tsx:116
- A.11 Rate limit technical-assistant (+INT-07) — supabase/functions/technical-assistant/index.ts:417 (30/h por usuário, checkRateLimit)
- A.11 ml-predictions desativava antes de inserir — supabase/functions/ml-predictions/index.ts:262 (insere antes, `.neq("id", newPrediction.id)`)
- A.11 A1247 (+A0725, A0724, A0726) botões mortos do chat — ChatArea.tsx (Copiar Tudo com handler; mic/PDF removidos); ChatMessage.tsx (Share/JSON/Aplicar removidos); ChatArea.test.tsx
- A.12 A0747 (+A0541 itens 1–2) signed URL expirando — src/hooks/useDocuments.ts:100,177 (grava `upload.path`); DocumentViewer.tsx (useStoredFileUrl)
- A.13 Verificação única do webhook Bitrix (+INT-02 dois segredos) — supabase/functions/_shared/bitrixWebhookAuth.ts (timing-safe, fail-closed); bitrix24-sync/index.ts sem BITRIX24_WEBHOOK_TOKEN
- A.13 Sync registra sucesso com falha (+histórico de erros descartados) — bitrix24-sync/index.ts:642-648, 784-788 (`{ error }` conferido)
- A.13 Master API (VITE key, rotas falsas, 12.482/42ms, sem gestão de chaves): itens 87, INT-09, A1302, A0629, A1151, A0973, A1278, “MasterAPIPage sem integração”, A1008, A0076 — src/pages/MasterAPIPage.tsx:38-58 (rotas reais), :89-90/239 (erp_api_keys real) (31f4d998)
- A.13 A0626, A1363 IntegrationsService morto — arquivo removido (cb2429be)
- A.13 A0386 Kanban undo/bulk fora do jobsService — src/pages/KanbanBoard.tsx:178,216
- A.14 Eficiência 95% fixa no BI/CSV — src/pages/BIDashboard.tsx:172-174
- A.14 send-email-report insert não idempotente — supabase/functions/send-email-report/index.ts (upsert onConflict + erro conferido, cf455bcf)
- A.14 Export do KPI com lista vazia — src/pages/KPIDashboard.tsx:58 (`periodJobsList: periodJobs`)
- A.14 /code-quality com métricas fixas — painel e rota removidos (aecfd078); useCodeQualityMetrics.ts não existe

## PARALISADO_DONO
- A.11 LOVABLE_API_KEY ausente: assistente e ml-predictions falham (itens: Destino do assistente, A0771, A1370, A1201, A1200, A0634, A1002, A0989, A0446, A0447, A0716, A0754, A0757, A1304) — technical-assistant/index.ts:506; ml-predictions/index.ts:22; edge-functions.md Secrets sem a chave; menu sidebarNavConfig.ts:91 e botão MainLayout.tsx:18 ainda ativos
- A.12 A1336 increment_sheet_view_count executável por anon (REVOKE = DDL) — contexto functions.md:72; lints.md:129
- A.13 Bitrix24 sem segredos/decisão (81, linha de base, INT-01, A0419, A1000, A1312, A1361, A1202, A1295, A1033, A1203) — edge-functions.md Secrets sem BITRIX24_*/RESEND/WEBHOOK_SECRET_*
- A.13 Decisão API ERP (x-api-key, Etapa 296, A0377, A0420, A1141, A0035, A1365) — erp_api_keys existe; consumo externo não comprovável
- A.13 Policies bitrix24_oauth_tokens/states não RESTRICTIVE (2 itens) — contexto policies.md:22-23 (PERMISSIVE false)
- A.13 external-db-bridge órfã com service_role (A0280, A0868, A1142) — 0 refs em src/; decisão remover/manter
- A.14 Relatório por e-mail sem gatilho (A0654, A0454, A1256) — depende de RESEND_API_KEY; ReportSourcePanel.tsx:242 botão desabilitado fixo

## NAO_INICIADO
- A.11 Menções viram deep links — ChatMessage.tsx:72 só customiza code/mermaid
- A.11 Assistente sem base de conhecimento real/RAG (A0756, A0755, A0758, A0717) — technical-assistant/index.ts:475,530 aceita customKnowledge; 0 clientes enviam
- A.11 Etapa 37 schema messages sem enum de role — technical-assistant/index.ts:475-498
- A.11 Prompt nunca pede mermaid (A0765, A0719) — technical-assistant/index.ts
- A.11 A0449 prediction_history nunca gravada — só leitura em useMLPredictions.ts:82
- A.11 SSE perde fragmentos (+A1062, A0718) — TechnicalAssistantPage.tsx:100 split sem buffer
- A.12 Edição de materiais/dicas da ficha — useTechnicalSheetMutations.ts só insert/delete (:156,181,198)
- A.12 A0738 progresso do checklist só em memória — TechnicalSheetViewer.tsx:36
- A.12 A0748 (+A0541 item 3) excluir documento não apaga arquivo — useDocuments.ts sem storage.remove
- A.12 A0740 referência visual só URL digitada — sem upload
- A.12 A0744 versão da ficha não incrementa — TechnicalSheetEditor.tsx
- A.12 A0743 sem UI para status da ficha — KnowledgeStatusBadge.tsx só exibe
- A.12 A0745 canEdit só coordinator (manager pode docs pela RLS) — TechnicalKnowledgeBase.tsx:96
- A.13 Paginação crm.deal.list (+item repetido) — bitrix24-sync/index.ts:594 sem start/next
- A.13 Voltar padrão/links externos Bitrix — sem alteração
- A.13 bitrix24-sync pública sem rate limit (+item verify_jwt=false) — sem checkRateLimit no arquivo
- A.13 A0282 ARCHITECTURE.md lista tabelas desatualizada — docs/ARCHITECTURE.md:134-136
- A.13 A1265/A1362 mapeamento Bitrix sem edição — só save/list/delete
- A.13 A0327 estado mutável de módulo — bitrix24-sync/index.ts:92,330
- A.13 A0030 .strict() nos contratos — _shared/contracts.ts:65 só 1 schema
- A.13 A1220 auth.getUser inline — bitrix24-sync/index.ts:841,857
- A.13 Etapa 49 versionamento v1/v2 — erp-api, webhook-handler
- A.13 A1076 Idempotency-Key — 0 ocorrências
- A.13 A0348/A0350 OpenAPI sem security/erros (external-db-bridge, send-email-report) — openapi-edge-functions.yaml
- A.13 webhook-handler schemas órfãos — _shared/validation.ts
- A.13 bitrix24-sync responde 200 em erro — switch sem status
- A.13 Zod por ação + payload webhook Bitrix (2 itens) — bitrix24-sync sem z.
- A.13 erp-api JSON inválido → 500 — erp-api/index.ts:225,279,328 req.json() sem try
- A.13 erp-api limites de tamanho — _shared/contracts.ts
- A.13 erp-api validar query/UUID — erp-api/index.ts
- A.13 erp-api GET /jobs/:id inexistente → 500 — erp-api/index.ts:185 `.single()`
- A.13 erp-api import morto ERPListResponseSchema — erp-api/index.ts:6
- A.13 external-db-bridge Zod — validação manual
- A.13 external-db-bridge allowlist de colunas em match — external-db-bridge/index.ts:149,156
- A.13 external-db-bridge clamp limit/offset/data[] — external-db-bridge/index.ts:133-134
- A.13 A1298 Twilio documentado sem uso — .env.example:17-18; vercel-deploy.md:61
- A.13 A0129 testes por function fora do CI — ci.yml:220 só _shared
- A.14 Relatório agregado no banco — send-email-report
- A.14 Templates/presets sem excluir/renomear — ReportBuilderPage.tsx:25 Trash2 importado sem uso
- A.14 Painel de navegação em docs/ — inexistente
- A.14 Relatório com link de volta ao recorte — inexistente
- A.14 Impressão sem chrome (@media print) — inexistente
- A.14 send-email-report sem limit/aviso de truncamento — sem .limit/.range
- A.14 A0209 cobertura dos exports não medida
- A.14 Etapa 35 excel-export allowlist de colunas
- A.14 Etapa 36 pdf-generator Zod e eco do payload
- A.14 A1231 Report Builder cita colunas inexistentes — src/lib/reportBuilder.ts:17 (profiles.display_name)

## PARCIAL_ABANDONADO
- A.11 Widget flutuante duplicado sem persistência + parser SSE duplicado (A0733, A0759, A0766) — components/assistant/TechnicalAssistant.tsx:72 (vivo via AssistantButton, não órfão como dizia o BALANCO)
- A.11 A0628 AuditAIAdvisor com 4 “insights de IA” fixos — features/admin/components/audit/AuditAIAdvisor.tsx:7
- A.11 A0728 “Diagnostic Mode” só muda cor — ChatArea.tsx:329-332
- A.11 A0727 👍/👎 não grava nada — ChatMessage.tsx:21
- A.11 A0729/A1287 “CPU 4%/LAT 12ms/ELITE 10/10” fixos — ChatArea.tsx:124-129
- A.11 A0720/A0767 ParameterTable e VoiceFeedbackButton sem consumidor — TechnicalArtifacts.tsx; VoiceCommands.tsx:363
- A.11 A0730/A0731 “Exportar SPC” toast falso e “Sincronizado com SPC” fixo — TechnicalAssistantPage.tsx:166,175-181
- A.11 A0723 anexo nunca é lido — ChatArea/FileAnalyzer só nome
- A.11 A0630 (=A0046) circuitBreaker/retryWithBackoff sem uso — src/lib/circuitBreaker.ts, retryWithBackoff.ts
- A.11 ML fabricado: `|| 50`, confidence 60, versão fixa (A0045, A0448, A1313) — ml-predictions/index.ts:208,241,245; MLPredictionsDashboard.tsx:301
- A.11 Alerta “Bypass autorizado” por texto '800 mm/s' (A0722, A1288, A0760) — ChatMessage.tsx:85-89
- A.11 Telemetria Math.random (A1248, A1153, A1266, A0732, A1305) — TechnicalTelemetryPanel.tsx:15-31
- A.11 AutonomousEventLog “LIVE”+demo e VirtualSensorPanel (A1263, A1269) — AutonomousEventLog.tsx:40-41
- A.12 approve/reject sem UI (A0749, A0542, A0761) — useDocuments.ts
- A.12 versões de documento sem UI (A0750, A0543, A1165) — useDocuments.ts:289
- A.12 A0739 consumables salvo e nunca exibido
- A.12 technical_sheet_audit_logs/versions sem leitor (A0741, A0861)
- A.13 Update Bitrix grava só status (EDG-06; parte do erro corrigida) — bitrix24-sync/index.ts:642
- A.13 A0360 Bitrix cancela OS sem cancel_reason — bitrix24-sync/index.ts:446-447
- A.13 Refresh OAuth sem cron/lock (A1126, A0036)
- A.13 Comparação timing-safe (A0192, A0165, A0230): webhook ok, HMAC do state ainda `!==` — bitrix24-sync/index.ts:206
- A.13 A0322 functions sem chamador (3/14 agendadas)
- A.13 A1204 image-optimizer stub 501
- A.13 IntegrationHub “ERP conectado” fixo (A1246, A1300, A1364) — IntegrationHub.tsx:42-44
- A.13 A1177 (=A0625) ReportsService/TraceabilityService sem consumidor
- A.13 A1156 simulador: menu e sort corrigidos; ainda dispara até 1000 chamadas reais ao webhook-handler de produção
- A.13 webhook-handler stub logged_only/Stripe (A1297, A1367, A0638) — webhook-handler/index.ts:175-193
- A.14 excel-export órfã + exports client-side (A0372, A1214, A0752, A0648, A1359, A0467, A0044, A1124, A0763)
- A.14 pdf-generator devolve text/plain (A0313, A0468, A1081, item 202)
- A.14 A0427 “Excel” do OEE não gera arquivo e mostra sucesso — useOEE.ts:533-536; OEEDashboard.tsx:215-217
- A.14 A0751 src/lib/oeeExport.ts morto (tela usa features/analytics/lib/oeeReportExport)

## IMPLEMENTADO_ERRADO
- A.13 Docs dizem verify_jwt=true em todas exceto csp-report (A0347, A0346, A0231, README) — supabase/functions/README.md:3-5 e openapi-edge-functions.yaml:22,184,197 vs supabase/config.toml:34-35 (bitrix24-sync verify_jwt=false)

## FALSO_POSITIVO
- A.13 “Tirar o segredo do Bitrix da query string” — o webhook de saída do Bitrix só aceita URL; ?token= é o único canal — _shared/bitrixWebhookAuth.ts:8-13

## TOP 10 críticos
1. Assistente de IA e Previsões de manutenção quebram em toda chamada (falta a chave LOVABLE_API_KEY), mas continuam no menu e no botão flutuante de todas as telas. Decisão do dono: ligar (custo) ou esconder.
2. Integração Bitrix24 parada (sem credenciais): negócio fechado no CRM não vira OS. Decisão do dono.
3. Chat técnico mostra alerta “Bypass autorizado” sempre que a resposta contém “800 mm/s” — aviso de segurança operacional inventado (ChatMessage.tsx:85).
4. Função external-db-bridge no ar com acesso total ao banco (service_role) e nenhum uso no sistema; sem validação de colunas/limites.
5. bitrix24-sync é pública e sem limite de chamadas; quem tiver o link pode martelar a função.
6. Bitrix atualiza só o status da OS (ignora outros campos) e cancela sem motivo — dados do CRM e do sistema divergem.
7. Telas com números inventados apresentados como reais: telemetria aleatória, “CPU 4%/LAT 12ms”, eventos “LIVE” aleatórios no Executivo, “insights de IA” fixos na auditoria, “ERP conectado” fixo nas Configurações.
8. Previsões de manutenção gravam confiança 50/60 e versão fixas quando a IA falha — o gestor vê palpite como previsão.
9. “Exportar Excel” do OEE diz “sucesso” e não gera arquivo; Report Builder oferece colunas que não existem (relatório falha).
10. Excluir documento técnico deixa o arquivo para sempre no storage (custo e dado que deveria sumir).

Memória: nada usado.

---

## A.11. IA: assistente técnico e previsões (62 pendências)

- **Destino do assistente técnico (LOVABLE_API_KEY ausente)** — ausente
  - Falta: Falta a decisão do dono. Se o assistente for ativado: escolher o provedor e criar o segredo. Se for desativado: tirar a rota /assistant e o item 'Assistente IA' do menu. Hoje cada pergunta falha.
  - Evidência: supabase/functions/technical-assistant/index.ts:469-472 'const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY"); if (!LOVABLE_API_KEY) { throw new Error("LOVABLE_API_KEY is not configured");'; Secrets do snapshot sem LOVABLE_API_KEY; src/routes/AppRoutes.tsx:248 rota '/assistant'; sidebarNavConfig.
  - Fontes: docs/qa/04-PLANO.md:369-386 (Etapa 018, INT-01); 05-PROGRESSO.md:29
- **Painel de IA com diagnóstico inventado e nome de operador** — fabricado
  - Falta: Falta o dono escolher entre (a) remover os blocos de OperatorProductivityPage e LogisticsPage e apagar AIWorkforceAdvisor ou (b) aplicar DemoDataBadge. Hoje nenhum dos dois foi feito, e a LogisticsPage ainda mostra 'Margem Logística 8.4%' e uma recomendação fixa de transportadora.
  - Evidência: src/components/operators/AIWorkforceAdvisor.tsx:23 'O operador Ricardo Silva demonstra alta aptidão em Laser...'; :29 'alocação de 3 operadores extras na Sexta-feira...'; src/pages/OperatorProductivityPage.tsx:137 `<AIWorkforceAdvisor />` sem DemoDataBadge; src/pages/LogisticsPage.tsx:388-393 '8.4%'
  - Fontes: docs/qa/04-PLANO.md:1471 Etapa 073 (UI-15)
- **Rate limit por usuário no technical-assistant** — ausente
  - Falta: Aplicar checkRateLimit com a identidade do usuário logo após authenticate(). O teto por hora precisa ser combinado com o dono. Fazer antes de ligar a chave de IA (etapa 018).
  - Evidência: supabase/functions/technical-assistant/index.ts:426-435 só autentica. A única ocorrência de 429 (:518-520) repassa o 429 do provedor externo. grep checkRateLimit no arquivo não acha nada.
  - Fontes: docs/qa/04-PLANO.md:2477 (Etapa 128, INT-07)
- **ml-predictions desativa antes de inserir, sem transação** — ausente
  - Falta: Fazer uma função transacional no banco (exige aprovação do dono, DDL) ou inverter a ordem para inserir antes de desativar. Checar o erro da desativação.
  - Evidência: supabase/functions/ml-predictions/index.ts:229-234 faz update is_active=false sem checar o erro e só depois insere (:236-250). Com insertError, faz 'continue' (:252-255) e a máquina fica sem previsão ativa.
  - Fontes: docs/qa/04-PLANO.md:2648 (Etapa 137, EDG-14)
- **Assistente técnico: menções viram deep links** — ausente
  - Falta: Renderizar menções de job/máquina como Link com state {from:'/assistant'}. O ReactMarkdown só customiza code/mermaid. Achado colateral (fora do escopo da etapa): há um bloco hardcoded que mostra SafetyAlert 'Bypass autorizado' quando o texto contém '800 mm/s'.
  - Evidência: src/components/technical-assistant/ChatMessage.tsx:70-84 tem components={{ code(...) }} sem 'a' nem Link. As linhas 85-94 têm content.includes('800 mm/s') && <SafetyAlert ... onConfirm={() => toast.success("Bypass autorizado")}>.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1683 (etapa 194)

### Achados da rodada de continuação (15 trechos novos + revalidação dos 1.384 achados herdados)

- **INT-07 — technical-assistant sem rate limit por usuário** — ausente
  - Falta: Igual ao original: aplicar checkRateLimit (_shared/rateLimit.ts) com identity:{userId} após authenticate(). O filtro de `messages` para aceitar só role em ['user','assistant'] também não existe hoje (só há `.filter(m => m.role === 'user').pop()` para detectar a última mensagem do usuário, sem sanitizar roles antes de repassar ao gateway) — mantido como parte do que falta.
  - Evidência: grep checkRateLimit no arquivo não retorna nenhuma ocorrência; a função continua só com authenticate() como proteção de custo. | Nenhuma outra camada (ex.: middleware em _shared/auth.ts) aplica rate limit — grep em _shared/auth.ts por checkRateLimit/rateLimit não retorna nada, então authenticate() não cobre esse controle.
  - Fontes: supabase/functions/technical-assistant/index.ts
  - Verificação: 2/2 confirmaram
- **Cartões 'IA' exibem diagnósticos/recomendações 100% inventados, inclusive nomes (Ricardo Silva, Expresso Veloz)** — ausente
  - Falta: Única correção fatual: a linha do achado 'Expresso Veloz' está em LogisticsPage.tsx:392 no HEAD atual, não 383-388 como citado (pequeno desvio de número de linha, sem impacto no veredito de 'ausente').
  - Evidência: grep -rn "Ricardo Silva\|Expresso Veloz" src/ → src/components/operators/AIWorkforceAdvisor.tsx:23 e src/pages/LogisticsPage.tsx:383, confirmando texto idêntico ao achado original. | Grep confirma ausência de useQuery/supabase.from em ambos os arquivos, reforçando que os dados são hardcoded sem integração real.
  - Fontes: 03-ACHADOS.md:589-597 (UI-15)
  - Verificação: 2/2 confirmaram
  - Depende do dono: sim
- **A0771** — parcial
  - Falta: Rota /assistant continua integrada (componente, hook, edge function), mas a função principal (IA) permanece inoperante: a secret `LOVABLE_API_KEY` não está na lista de secrets do projeto no snapshot de hoje.
  - Evidência: supabase/functions/technical-assistant/index.ts:469-472 — `const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY"); if (!LOVABLE_API_KEY) { throw new Error(...) }`; `git show origin/contexto:docs/contexto/supabase/edge-functions.md` (seção Secrets, linhas 42-54) não lista `LOVABLE_API_KEY` entre as 13 secrets configuradas. Rota ainda em src/routes/AppRoutes.tsx:248.
  - Fontes: achado antigo A0771
  - Verificação: revalidado: ainda vale
  - Depende do dono: sim
- **A0733** — parcial
  - Falta: AssistantButton→TechnicalAssistant chama a mesma edge function technical-assistant (sem persistir em technical_conversations/technical_messages; estado só em useState local, sem useTechnicalConversations/useTechnicalMessages). A função ainda exige LOVABLE_API_KEY (supabase/functions/technical-assistant/index.ts:469-473, lança erro e retorna 500 se ausente) e esse secret não aparece na lista de secrets do projeto hoje.
  - Evidência: src/components/assistant/TechnicalAssistant.tsx:44-145 (useState<Message[]> local, sem chamada a hooks de persistência); src/components/assistant/AssistantButton.tsx:4,59 (integração confirmada); supabase/functions/technical-assistant/index.ts:469-473 (LOVABLE_API_KEY obrigatório); git show origin/contexto:docs/contexto/supabase/edge-functions.md seção Secrets (LOVABLE_API_KEY não listado, apenas CRON_SECRET, SUPABASE_*, VAPID_*)
  - Fontes: achado antigo A0733
  - Verificação: revalidado: ainda vale
  - Depende do dono: sim
- **A1247** — parcial
  - Falta: Continua igual: os 5 botões renderizam sem handler. Mic (ChatArea.tsx) e Copiar Tudo/Gerar PDF Técnico continuam só com título/ícone, sem onClick; Gerar JSON e Aplicar Parâmetros em ChatMessage.tsx idem.
  - Evidência: src/components/technical-assistant/ChatArea.tsx:280-286 (Button Mic sem onClick); :326-328 (Copiar Tudo sem onClick); :329-331 (Gerar PDF Técnico sem onClick); src/components/technical-assistant/ChatMessage.tsx:129-132 (Gerar JSON sem onClick); :133-136 (Aplicar Parâmetros sem onClick)
  - Fontes: achado antigo A1247
  - Verificação: revalidado: ainda vale
- **A0756** — parcial
  - Falta: Base de conhecimento por técnica continua em blocos de texto fixos no próprio arquivo da função — hoje são 12 blocos (fiber_laser, laser_uv, silk_textil, silk_vinilico, tampografia, hot_stamping, prensa_termica, sublimacao, decalque_forno, dtf_textil, dtf_uv, corte_midia), não 13 como no achado antigo (o número mudou, a estrutura hardcoded não).
  - Evidência: supabase/functions/technical-assistant/index.ts:9-334 (`const techniqueKnowledge: Record<string,string> = {...}` com as 12 chaves acima); uso em index.ts:486-487.
  - Fontes: achado antigo A0756
  - Verificação: revalidado: ainda vale
- **A0755** — ausente
  - Falta: Nenhum mecanismo de RAG/grounding (busca vetorial, embeddings, recuperação de documentos reais) alimenta o assistente técnico; o único canal para 'conhecimento adicional' é o campo `customKnowledge`, texto livre opcional no corpo da requisição, que o frontend nunca preenche.
  - Evidência: supabase/functions/technical-assistant/index.ts:438,462,493-494 (customKnowledge tratado como string livre concatenada ao prompt); grep 'customKnowledge' em src/ → 0 ocorrências (nunca enviado pelo frontend, src/components/assistant/TechnicalAssistant.tsx e src/pages/TechnicalAssistantPage.tsx são os únicos consumidores da função e não o usam).
  - Fontes: achado antigo A0755
  - Verificação: revalidado: ainda vale
  - Depende do dono: sim
- **A0758** — ausente
  - Falta: Base de conhecimento (documentos reais do módulo 'Documentos') e assistente de IA continuam desconectados: o assistente só usa os 12 blocos fixos de techniqueKnowledge; não há busca em `documents`/storage nem embedding, e `customKnowledge` nunca é preenchido pelo frontend.
  - Evidência: supabase/functions/technical-assistant/index.ts:9-334,486-494 (única fonte de conhecimento é o objeto hardcoded + customKnowledge opcional nunca usado); grep 'customKnowledge' em src/ → 0.
  - Fontes: achado antigo A0758
  - Verificação: revalidado: ainda vale
  - Depende do dono: sim
- **A0759** — parcial
  - Falta: Componente `TechnicalAssistant.tsx` continua sendo só a casca de chat (UI 'industrial') sem lógica própria de negócio: não referencia documentos, conhecimento customizado nem qualquer fonte dinâmica — delega tudo ao backend hardcoded descrito em A0756/A0758.
  - Evidência: src/components/assistant/TechnicalAssistant.tsx (279 linhas) — grep 'DocumentsList|knowledge|customKnowledge|Document' → 0 ocorrências; mesma evidência de backend em supabase/functions/technical-assistant/index.ts:9-334,486-494.
  - Fontes: achado antigo A0759
  - Verificação: revalidado: ainda vale
  - Depende do dono: sim
- **A0628** — fabricado
  - Falta: AuditAIAdvisor continua sendo um array literal de 4 'insights' de texto fixo (sem nenhuma chamada a IA, API ou query), renderizado tal qual na AuditTrailPage como se fosse análise forense real em tempo real.
  - Evidência: src/features/admin/components/audit/AuditAIAdvisor.tsx:7-32 (array `insights` hardcoded, sem fetch/IA); src/pages/AuditTrailPage.tsx:12,164 (import e render do componente).
  - Fontes: achado antigo A0628
  - Verificação: revalidado: ainda vale
- **A0725** — ausente
  - Falta: "Copiar Tudo" e "Gerar PDF Técnico", na barra abaixo do campo de input, continuam sem `onClick`.
  - Evidência: src/components/technical-assistant/ChatArea.tsx:326-331.
  - Fontes: achado antigo A0725
  - Verificação: revalidado: ainda vale
  - Depende do dono: sim
- **A0728** — fabricado
  - Falta: "Diagnostic Mode" continua só alternando `className` (ring/bg do rodapé) e o texto do próprio botão ("Diagnostic Active"/"Diagnostic Mode"); não há nenhum comportamento de diagnóstico real associado ao estado.
  - Evidência: src/components/technical-assistant/ChatArea.tsx:48 (`const [diagnosticMode, setDiagnosticMode] = useState(false)`), 243-246 (className condicional), 318-323 (toggle e troca de texto, sem outro efeito).
  - Fontes: achado antigo A0728
  - Verificação: revalidado: ainda vale
  - Depende do dono: sim
- **A0727** — parcial
  - Falta: 👍/👎 continuam só `useState<'up'|'down'|null>` local (`setFeedback`); nada é enviado ou gravado no banco, não há tabela de feedback.
  - Evidência: src/components/technical-assistant/ChatMessage.tsx:21 (`const [feedback, setFeedback] = useState...`), 113-124 (botões ThumbsUp/ThumbsDown só chamam `setFeedback('up'|'down')`).
  - Fontes: achado antigo A0727
  - Verificação: revalidado: ainda vale
- **A0729** — fabricado
  - Falta: Cabeçalho do chat continua exibindo "CPU: 4%", "LAT: 12ms" e badge "ELITE 10/10" como literais fixos no JSX, não métricas reais de sistema.
  - Evidência: src/components/technical-assistant/ChatArea.tsx:107 (badge "ELITE 10/10"), 111 (`CPU: 4%`), 112 (`LAT: 12ms`) — todos strings fixas, sem fonte de dados.
  - Fontes: achado antigo A0729
  - Verificação: revalidado: ainda vale
  - Depende do dono: sim
- **A0726** — ausente
  - Falta: "Compartilhar diagnóstico" (Share2), "Gerar JSON" e "Aplicar Parâmetros", nas ações de cada mensagem do assistente, continuam sem `onClick`.
  - Evidência: src/components/technical-assistant/ChatMessage.tsx:111 (botão Share2 sem onClick), 129-132 ("Gerar JSON" sem onClick), 133-136 ("Aplicar Parâmetros" sem onClick).
  - Fontes: achado antigo A0726
  - Verificação: revalidado: ainda vale
  - Depende do dono: sim
- **A0724** — ausente
  - Falta: Botão de microfone ("Entrada por Voz") continua sem `onClick`; clicar não faz nada.
  - Evidência: src/components/technical-assistant/ChatArea.tsx:280-287 (`<Button ... title="Entrada por Voz (Industrial Mode)"><Mic .../></Button>` sem handler).
  - Fontes: achado antigo A0724
  - Verificação: revalidado: ainda vale
  - Depende do dono: sim
- **A0720** — morto
  - Falta: `ParameterTable` continua definido e exportado em TechnicalArtifacts.tsx, mas nenhum outro arquivo do repo o importa (só `MermaidDiagram`, do mesmo arquivo, é usado em ChatMessage.tsx:8). Componente 100% morto.
  - Evidência: src/components/technical-assistant/TechnicalArtifacts.tsx:72-138 (define e exporta `ParameterTable`); `grep -rn "ParameterTable" src/` só retorna as 2 linhas do próprio arquivo (72 e 76) — zero importadores.
  - Fontes: achado antigo A0720
  - Verificação: revalidado: ainda vale
- **A0766** — parcial
  - Falta: Duas implementações do parser de SSE (`streamChat`/`getReader`/`decoder.decode`/`JSON.parse`) continuam existindo: `src/pages/TechnicalAssistantPage.tsx:85-107` (rota real `/assistant`, registrada em `AppRoutes.tsx:248`) e `src/components/assistant/TechnicalAssistant.tsx:56-98`. A diferença hoje é que o segundo arquivo é órfão — só é citado em `useCodeQualityMetrics.ts:125` como item de métrica, sem import real — então a duplicação é código vivo + código morto, não dois caminhos ativos; mas o dead code com lógica duplicada ainda está no repo.
  - Evidência: src/pages/TechnicalAssistantPage.tsx:85-107; src/components/assistant/TechnicalAssistant.tsx:56-98; src/features/admin/hooks/useCodeQualityMetrics.ts:125 (único lugar que referencia o segundo arquivo)
  - Fontes: achado antigo A0766
  - Verificação: revalidado: ainda vale
- **A1370** — parcial
  - Falta: LOVABLE_API_KEY continua ausente dos secrets do projeto; ml-predictions lança erro imediato (linha 22) antes de qualquer chamada, technical-assistant idem (linhas 469-472). Ambas as tabelas de saída continuam com 0 linhas no snapshot de hoje.
  - Evidência: supabase/functions/ml-predictions/index.ts:22,129; supabase/functions/technical-assistant/index.ts:469,471-472; docs/contexto/supabase/edge-functions.md:42-52 (lista de secrets, sem LOVABLE_API_KEY); docs/contexto/supabase/stats.md:99 (prediction_history 0), :115 (machine_predictions 0)
  - Fontes: achado antigo A1370
  - Verificação: revalidado: ainda vale
  - Depende do dono: sim
- **A1201** — parcial
  - Falta: Continua faltando configurar LOVABLE_API_KEY (ou trocar o provedor) nos secrets de produção. Toda mensagem ao assistente ainda cai em HTTP 500 'Erro interno do servidor' (index.ts:543), tanto na página /assistant (rota em AppRoutes.tsx:248) quanto no botão flutuante (MainLayout.tsx:281 monta AssistantButton). A function está integrada na UI, só falta a dependência externa.
  - Evidência: supabase/functions/technical-assistant/index.ts:471-472 (throw LOVABLE_API_KEY is not configured), :497 (fetch ai.gateway.lovable.dev), :543 (retorno 500 'Erro interno do servidor'). git show origin/contexto:docs/contexto/supabase/edge-functions.md (secrets sem LOVABLE_API_KEY; technical-assistant ACTIVE v326). src/routes/AppRoutes.tsx:248 (rota /assistant). src/components/layout/MainLayout.tsx:18,281 (AssistantButton).
  - Fontes: achado antigo A1201
  - Verificação: revalidado: ainda vale
  - Depende do dono: sim
- **A1200** — fabricado
  - Falta: LOVABLE_API_KEY continua fora dos secrets de produção (snapshot de hoje, edge-functions.md, seção Secrets, não lista o nome). Em supabase/functions/ml-predictions/index.ts:22 a function lança 'LOVABLE_API_KEY not configured' e devolve 500, então o botão 'Gerar Previsões' em /ml-predictions só mostra o toast genérico de erro. Quando a IA responde algo que não é JSON válido, o fallback heurístico (confidence fixo 60, index.ts:198-220) continua sendo gravado com model_version 'v1.0-lovable-ai' (index.ts:245), a mesma marca de uma predição real da IA — sem diferenciação. Nada mudou desde o achado antigo, só as linhas (22, 208, 245 em vez de 23, 203-224, 247).
  - Evidência: supabase/functions/ml-predictions/index.ts:22 (throw LOVABLE_API_KEY not configured), :208 (confidence: 60 no catch do parse), :245 (model_version: 'v1.0-lovable-ai' fixo, sem diferenciar fallback). git show origin/contexto:docs/contexto/supabase/edge-functions.md linhas 42-55 (secrets reais: sem LOVABLE_API_KEY). src/routes/AppRoutes.tsx:227 registra /ml-predictions. src/features/analytics/hooks/useMLPredictions.ts:113 invoca a function, onError em :126. src/features/maintenance/hooks/useTPMAlertMutations.ts:112 faz o segundo invoke.
  - Fontes: achado antigo A1200
  - Verificação: revalidado: ainda vale
  - Depende do dono: sim
- **Etapa 37 — technical-assistant: fechar o schema de messages** — parcial
  - Falta: Igual ao reportado: falta enum/allowlist para role e checagem de tamanho para content não-string antes do spread `...messages`.
  - Evidência: supabase/functions/technical-assistant/index.ts:440-459 (sem validação de role, content não-string não checado), :506-512 (`...messages` sem filtro) | supabase/functions/technical-assistant/index.ts:438-460 (validações de tamanho, sem checagem de role/content não-string), fetch com '...messages' dentro do body JSON enviado ao gateway logo após o bloco de validação
  - Fontes: docs/plano-190-etapas-261122.md:298-302
  - Verificação: 2/2 confirmaram
- **A0730** — fabricado
  - Falta: Botão "Exportar SPC" só dispara toast.info fixo ("Relatório SPC gerado com sucesso" + nome de arquivo fictício REL_SPC_<data>.pdf); nenhuma geração ou download real ocorre.
  - Evidência: src/pages/TechnicalAssistantPage.tsx:174-181 (onClick só chama toast.info com descrição fabricada; sem chamada a jsPDF, Blob ou edge function)
  - Fontes: achado antigo A0730
  - Verificação: revalidado: ainda vale
- **A0723** — fabricado
  - Falta: `FileAnalyzer.onFileProcessed` só devolve o objeto `File` para o callback do ChatArea, que concatena `[DOCUMENTO TÉCNICO: ${file.name}]` no texto do input; o conteúdo do arquivo nunca é lido, enviado ao backend ou processado pela IA.
  - Evidência: src/components/technical-assistant/FileAnalyzer.tsx:9-11 (handleFile só repassa o File); src/components/technical-assistant/ChatArea.tsx:275-277 (`onFileProcessed={(file) => onInputChange(...[DOCUMENTO TÉCNICO: ${file.name}])}`).
  - Fontes: achado antigo A0723
  - Verificação: revalidado: ainda vale
  - Depende do dono: sim
- **A0630** — parcial
  - Falta: RateLimiter (src/lib/rateLimiter.ts) hoje TEM caller real em produção: `trackingLimiter` em src/pages/PublicTrackingPage.tsx:5 e `apiLimiter` em src/components/navigation/GlobalSearch.tsx:14 (import direto do arquivo, não do barrel). Já CircuitBreaker (src/lib/circuitBreaker.ts) e retryWithBackoff (src/lib/retryWithBackoff.ts) continuam sem nenhum chamador de produção: só aparecem em src/test/*.test.ts e no barrel src/lib/index.ts, que por sua vez não é importado por ninguém (grep por `from '@/lib'`/`from './index'` só encontra o próprio arquivo). Ou seja, 1 dos 3 itens do achado foi corrigido, 2 continuam mortos.
  - Evidência: src/lib/rateLimiter.ts usado em src/pages/PublicTrackingPage.tsx:5 e src/components/navigation/GlobalSearch.tsx:14; src/lib/circuitBreaker.ts e src/lib/retryWithBackoff.ts só em src/lib/index.ts:13-15 (barrel sem importador) e em src/test/circuitBreaker*.test.ts, src/test/retryWithBackoff.test.ts, src/test/retryBackoffAdvanced.test.ts, src/test/loadStress.test.ts
  - Fontes: achado antigo A0630
  - Verificação: revalidado: parcialmente corrigido
- **A0634** — parcial
  - Falta: LOVABLE_API_KEY continua fora da lista de secrets das edge functions em produção. ml-predictions/index.ts:17,22,133 e technical-assistant/index.ts:469,471-472,501 ainda lançam erro ('LOVABLE_API_KEY not configured'/'is not configured') quando a variável está ausente, resultando em falha ao chamar o Lovable AI Gateway.
  - Evidência: git show origin/contexto:docs/contexto/supabase/edge-functions.md §Secrets (sem LOVABLE_API_KEY); supabase/functions/ml-predictions/index.ts:17,22,133; supabase/functions/technical-assistant/index.ts:469,471-472,501
  - Fontes: achado antigo A0634
  - Verificação: revalidado: ainda vale
  - Depende do dono: sim
- **A1002** — ausente
  - Falta: LOVABLE_API_KEY continua fora da lista de secrets de produção; `technical-assistant` (chat IA) e `ml-predictions` lançam erro ao chamar o provedor de IA sem essa chave.
  - Evidência: supabase/functions/technical-assistant/index.ts:469-472 (`throw new Error('LOVABLE_API_KEY is not configured')`); supabase/functions/ml-predictions/index.ts:17,22 (mesmo padrão); `git show origin/contexto:docs/contexto/supabase/edge-functions.md` linhas 42-54 (Secrets de hoje) não lista `LOVABLE_API_KEY`
  - Fontes: achado antigo A1002
  - Verificação: revalidado: ainda vale
  - Depende do dono: sim
- **A0765** — parcial
  - Falta: `MermaidDiagram` (TechnicalArtifacts.tsx:34-61) renderiza corretamente e é acionado por fences ```` ```mermaid ```` em `ChatMessage.tsx:76-78`, mas o system prompt da edge function `technical-assistant` nunca instrui o modelo a gerar mermaid (`grep -i mermaid supabase/functions/technical-assistant/index.ts` → 0 ocorrências), então o caminho praticamente nunca dispara em uso real.
  - Evidência: src/components/technical-assistant/TechnicalArtifacts.tsx:34-61; src/components/technical-assistant/ChatMessage.tsx:76-78; grep 'mermaid' supabase/functions/technical-assistant/index.ts → vazio
  - Fontes: achado antigo A0765
  - Verificação: revalidado: ainda vale
- **A0045** — parcial
  - Falta: ml-predictions continua com o fallback fabricado '|| 50' e model_version hardcoded 'v1.0-lovable-ai'; technical-assistant continua sem requireRole (qualquer usuário autenticado acessa) e nenhum dos dois tem sanitização/mascaramento de PII ou defesa contra prompt injection.
  - Evidência: supabase/functions/ml-predictions/index.ts:241 (`prediction.confidence || 50`), :245 (`model_version: 'v1.0-lovable-ai'`), :43 (requireRole presente em ml-predictions); supabase/functions/technical-assistant/index.ts:424-426 (authenticate() sem requireRole); grep -ni 'sanitiz|injection|mask' nos dois arquivos → vazio
  - Fontes: achado antigo A0045
  - Verificação: revalidado: ainda vale
- **A1313** — fabricado
  - Falta: MLPredictionsDashboard.tsx:282 ainda mostra 'Versão: v1.0-lovable-ai' fixo, não vindo do modelo nem da edge function. ml-predictions/index.ts:17,22 continua lançando erro sem LOVABLE_API_KEY, secret ausente da lista de produção.
  - Evidência: src/pages/MLPredictionsDashboard.tsx:282 'Versão: v1.0-lovable-ai'; supabase/functions/ml-predictions/index.ts:17,22; git show origin/contexto:docs/contexto/supabase/edge-functions.md (secrets sem LOVABLE_API_KEY)
  - Fontes: achado antigo A1313
  - Verificação: revalidado: ainda vale
- **A0448** — parcial
  - Falta: Fallback determinístico (quando o parse da resposta de IA falha) continua com `confidence: 60` fixo (linha 208) e grava o mesmo `model_version: "v1.0-lovable-ai"` (linha 245) usado no caminho real de IA, não diferenciando previsão real de fallback; e todo esse bloco é inalcançável em produção hoje porque a function aborta antes (A0446/A0447) por falta do secret.
  - Evidência: supabase/functions/ml-predictions/index.ts:208 (confidence: 60 fixo no catch de parse), :245 (model_version: "v1.0-lovable-ai" fixo, usado tanto no sucesso quanto no fallback); linha 22 do mesmo arquivo bloqueia a execução antes de chegar aqui enquanto LOVABLE_API_KEY não existir
  - Fontes: achado antigo A0448
  - Verificação: revalidado: ainda vale
- **A0989** — ausente
  - Falta: Igual: código inalterado nas mesmas linhas, e o secret LOVABLE_API_KEY continua fora da lista de secrets do projeto hoje — ml-predictions ainda lança 'LOVABLE_API_KEY not configured' em runtime.
  - Evidência: supabase/functions/ml-predictions/index.ts:17,22,133; docs/contexto/supabase/edge-functions.md seção 'Secrets (apenas nomes)' lista CRON_SECRET, CSP_REPORT_ALLOWED_HOSTS, SUPABASE_ANON_KEY, SUPABASE_DB_URL, SUPABASE_JWKS, SUPABASE_PUBLISHABLE_KEYS, SUPABASE_SECRET_KEYS, SUPABASE_SERVICE_ROLE_KEY, SUPABASE_URL, VAPID_PRIVATE_KEY — sem LOVABLE_API_KEY
  - Fontes: achado antigo A0989
  - Verificação: revalidado: ainda vale
  - Depende do dono: sim
- **A0446** — ausente
  - Falta: Edge function `ml-predictions` continua abortando com `throw new Error("LOVABLE_API_KEY not configured")` logo no início, porque o secret `LOVABLE_API_KEY` ainda não existe na lista de secrets de produção do snapshot de hoje.
  - Evidência: supabase/functions/ml-predictions/index.ts:22 (if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY not configured")); `git show origin/contexto:docs/contexto/supabase/edge-functions.md` seção "## Secrets (apenas nomes)" lista CRON_SECRET, CSP_REPORT_ALLOWED_HOSTS, SUPABASE_ANON_KEY, SUPABASE_DB_URL, SUPABASE_JWKS, SUPABASE_PUBLISHABLE_KEYS, SUPABASE_SECRET_KEYS, SUPABASE_SERVICE_ROLE_KEY, SUPABASE_URL, VAPID_PRIVATE_KEY/PUBLIC_KEY/SUBJECT — sem LOVABLE_API_KEY
  - Fontes: achado antigo A0446
  - Verificação: revalidado: ainda vale
  - Depende do dono: sim
- **A0447** — ausente
  - Falta: Mesma causa de A0446: sem `LOVABLE_API_KEY` configurado em produção, a function nunca chega a chamar o Lovable AI Gateway — a integração com o gateway de IA está implementada no código mas é inatingível em runtime.
  - Evidência: supabase/functions/ml-predictions/index.ts:22 (guard que aborta antes de qualquer chamada ao gateway); ausência de LOVABLE_API_KEY confirmada em `docs/contexto/supabase/edge-functions.md` §Secrets (ver evidência de A0446)
  - Fontes: achado antigo A0447
  - Verificação: revalidado: ainda vale
  - Depende do dono: sim
- **A0767** — parcial
  - Falta: `BiometricSecurity.tsx` foi removido (commit 4c66dcfb, 'remove 13 componentes mortos', #367, 2026-11-28) — não existe mais no repo. `ParameterTable` (TechnicalArtifacts.tsx:76) e `VoiceFeedbackButton` (VoiceCommands.tsx:363) continuam sem nenhum importador. Tabela `technical_sheet_audit_logs` continua sem trigger ou código de app que grave/leia nela (só aparece em `types.ts` gerado).
  - Evidência: git show 4c66dcfb --stat → delete BiometricSecurity.tsx; grep 'ParameterTable' src/ → só a definição em TechnicalArtifacts.tsx:76; grep 'VoiceFeedbackButton' src/ → só VoiceCommands.tsx:363; grep 'technical_sheet_audit_logs' src/ → só types.ts:4805; snapshot triggers.md sem menção à tabela
  - Fontes: achado antigo A0767
  - Verificação: revalidado: parcialmente corrigido
- **A0449** — morto
  - Falta: `prediction_history` continua só lida pelo front (useMLPredictions.ts faz `.select('*')`); não há nenhum insert/upsert nessa tabela em src/ nem em supabase/functions/ — não existe mecanismo real que grave acurácia de previsões passadas, então a tabela nunca ganha linhas em produção.
  - Evidência: src/features/analytics/hooks/useMLPredictions.ts:82 (.from('prediction_history')), :83 (.select('*')); grep "prediction_history" em supabase/functions/ não retorna nenhum arquivo (só migrations de schema/RLS)
  - Fontes: achado antigo A0449
  - Verificação: revalidado: ainda vale
- **A0722** — fabricado
  - Falta: O alerta de segurança só dispara quando a resposta da IA contém literalmente a substring '800 mm/s' (regex/includes de texto, não validação de parâmetro real), e o botão de confirmar "bypass" apenas chama `toast.success("Bypass autorizado")` — nenhum valor é de fato alterado ou registrado.
  - Evidência: src/components/technical-assistant/ChatMessage.tsx:85-93 (`content.includes('800 mm/s')` e `onConfirm={() => toast.success("Bypass autorizado")}`).
  - Fontes: achado antigo A0722
  - Verificação: revalidado: ainda vale
  - Depende do dono: sim
- **A1288** — fabricado
  - Falta: O alerta de segurança no chat continua disparado apenas se o texto da resposta contiver o literal '800 mm/s', com limite fixo '500 mm/s' hardcoded (não vem de nenhuma tabela de regras de segurança). O botão 'Confirmar' apenas chama toast.success('Bypass autorizado'), sem registrar nada em audit_logs ou qualquer tabela.
  - Evidência: src/components/technical-assistant/ChatMessage.tsx:85 "content.includes('800 mm/s')"; :89 "suggestedValue=\"800 mm/s\""; :90 "limit=\"500 mm/s\""; :91 'onConfirm={() => toast.success("Bypass autorizado")}'. Rota /assistant.
  - Fontes: achado antigo A1288
  - Verificação: revalidado: ainda vale
  - Depende do dono: sim
- **A0760** — parcial
  - Falta: Gatilho do alerta de segurança continua sendo um literal fixo: `content.includes('800 mm/s')` dispara o `SafetyAlert` com parâmetro/limite hardcoded ("Velocidade", "800 mm/s", "500 mm/s") e `onConfirm` só chama `toast.success("Bypass autorizado")` — não há checagem real contra limites de máquina. Precisa de fonte de dados real (limites por `parameter_id`/máquina) para validar a sugestão do assistente, decisão que depende do dono (quais limites valem e de onde vêm).
  - Evidência: src/components/technical-assistant/ChatMessage.tsx:85-93 (gatilho por string literal); src/components/technical-assistant/SafetyAlert.tsx:37-41 (onConfirm só dá toast)
  - Fontes: achado antigo A0760
  - Verificação: revalidado: ainda vale
  - Depende do dono: sim
- **SSE do assistente técnico perde fragmentos** — ausente
  - Falta: Nada a corrigir — status e evidência do achado original já descrevem o problema com precisão.
  - Evidência: src/pages/TechnicalAssistantPage.tsx:99-100 — split sem acumular resto do chunk anterior. | src/pages/TechnicalAssistantPage.tsx:92-122 (loop de reader.read() sem buffer persistente entre iterações); git log -- src/pages/TechnicalAssistantPage.tsx mostra último commit tocando o arquivo sem relação com streaming/SSE.
  - Fontes: auditorias-anteriores.md §3.3 l.335
  - Verificação: 2/2 confirmaram
- **A1062** — parcial
  - Falta: Cada chamada a reader.read() ainda é decodificada e splitada em '\n' isoladamente, sem buffer de linha incompleta entre chunks: uma linha 'data: {...}' que atravessa a fronteira de dois chunks TCP é cortada em dois pedaços e falha no JSON.parse (silenciosamente ignorado pelo catch), perdendo fragmento da resposta do assistente.
  - Evidência: src/pages/TechnicalAssistantPage.tsx:96-121 (while(true) decoder.decode(value,{stream:true}) + chunk.split('\n') sem acumular restante entre iterações; linhas 99-100 exatamente como no achado original)
  - Fontes: achado antigo A1062
  - Verificação: revalidado: ainda vale
- **A0731** — ausente
  - Falta: Badge "Status: Online" e texto "Sincronizado com SPC" continuam estáticos (markup fixo, sem estado/fetch), sem qualquer indicador real de conectividade com um sistema SPC.
  - Evidência: src/pages/TechnicalAssistantPage.tsx:163-166 (Badge e span com texto fixo em JSX, sem binding a dado)
  - Fontes: achado antigo A0731
  - Verificação: revalidado: ainda vale
- **A1287** — fabricado
  - Falta: Cabeçalho do chat do Assistente Técnico continua mostrando 'System Online', 'CPU: 4%' e 'LAT: 12ms' como literais estáticos no JSX, sem nenhuma medição real de CPU/latência.
  - Evidência: src/components/technical-assistant/ChatArea.tsx:110 'System Online'; :111 'CPU: 4%'; :112 'LAT: 12ms'. Usado em src/pages/TechnicalAssistantPage.tsx:215. Rota /assistant em src/routes/AppRoutes.tsx:248.
  - Fontes: achado antigo A1287
  - Verificação: revalidado: ainda vale
- **A0717** — morto
  - Falta: Igual: nenhum dos dois clientes do assistente envia `customKnowledge`; `technical_sheets`/base de conhecimento nunca chega ao prompt por esse caminho.
  - Evidência: supabase/functions/technical-assistant/index.ts:438 (`const { messages, customKnowledge } = body`), :462-465 (valida tamanho), :493-494 (injeta no prompt se vier) — backend aceita; `grep -rn "customKnowledge" src/` → 0 ocorrências (nem src/pages/TechnicalAssistantPage.tsx nem src/components/assistant/TechnicalAssistant.tsx enviam esse campo no body do POST).
  - Fontes: achado antigo A0717
  - Verificação: revalidado: ainda vale
- **A0716** — ausente
  - Falta: Igual: toda pergunta ao assistente técnico (página e widget flutuante) lança 'LOVABLE_API_KEY is not configured' e falha em produção, porque o secret não existe. Criar/obter a chave é decisão de custo do dono.
  - Evidência: supabase/functions/technical-assistant/index.ts:469 (`Deno.env.get("LOVABLE_API_KEY")`), :471-472 (`throw new Error("LOVABLE_API_KEY is not configured")`), :497,501 (fetch para ai.gateway.lovable.dev com esse bearer) — linhas idênticas às do achado antigo; `git show origin/contexto:docs/contexto/supabase/edge-functions.md` §Secrets lista 12 secrets (CRON_SECRET, CSP_REPORT_ALLOWED_HOSTS, SUPABASE_*, VAPID_*) e LOVABLE_API_KEY não está entre eles.
  - Fontes: achado antigo A0716
  - Verificação: revalidado: ainda vale
  - Depende do dono: sim
- **A0719** — parcial
  - Falta: Igual: o renderer de mermaid existe e funciona no front, mas o system prompt enviado ao modelo nunca pede diagramas mermaid — o caminho só é acionado se o modelo decidir sozinho responder com um bloco ```mermaid, o que não é solicitado.
  - Evidência: `grep -n "mermaid" supabase/functions/technical-assistant/index.ts` → 0 ocorrências; o prompt é montado em index.ts:505-511 (`role: "system", content: systemPrompt + contextualKnowledge`) sem nenhuma instrução sobre mermaid; o componente que renderizaria existe em src/components/technical-assistant/TechnicalArtifacts.tsx (MermaidDiagram) e é acionado em src/components/technical-assistant/ChatMessage.tsx:76-77 só quando o bloco de código vem marcado 'mermaid'.
  - Fontes: achado antigo A0719
  - Verificação: revalidado: ainda vale
- **A0754** — ausente
  - Falta: Secret `LOVABLE_API_KEY` continua fora da lista de secrets reais de produção; `technical-assistant` lança erro ao não encontrá-la (linha 471-472), então a função nunca completa uma chamada de IA em produção.
  - Evidência: `docs/contexto/supabase/edge-functions.md:42-57` (lista de 11 secrets reais, sem LOVABLE_API_KEY); supabase/functions/technical-assistant/index.ts:469-472 (`Deno.env.get('LOVABLE_API_KEY')` + `throw` se ausente).
  - Fontes: achado antigo A0754
  - Verificação: revalidado: ainda vale
  - Depende do dono: sim
- **A0757** — ausente
  - Falta: Mesma causa raiz de A0754: sem `LOVABLE_API_KEY` configurada em produção, o fluxo lança erro antes de chegar ao `fetch` do gateway (linha 497) — a chamada de IA nunca é concluída com sucesso em produção hoje.
  - Evidência: supabase/functions/technical-assistant/index.ts:469-472 (throw sem a chave) e :497 (fetch ao `https://ai.gateway.lovable.dev/v1/chat/completions`, inalcançável sem a chave); `docs/contexto/supabase/edge-functions.md:42-57` confirma ausência do secret.
  - Fontes: achado antigo A0757
  - Verificação: revalidado: ainda vale
  - Depende do dono: sim
- **A1304** — parcial
  - Falta: O botão flutuante do Assistente Técnico (rotulado 'Beta') continua ativo em todas as telas via MainLayout, e a edge function technical-assistant continua lançando erro quando LOVABLE_API_KEY não existe. Confirmado no snapshot de hoje (edge-functions.md) que essa secret NÃO está entre as secrets reais de produção (só CRON_SECRET, CSP_REPORT_ALLOWED_HOSTS, SUPABASE_*, VAPID_*) — ou seja, o chat do assistente falha em produção hoje.
  - Evidência: src/components/assistant/TechnicalAssistant.tsx:166 (<Badge>Beta</Badge>); src/components/layout/MainLayout.tsx:18,281 (import/uso do AssistantButton); supabase/functions/technical-assistant/index.ts:469-472,501 (lança erro sem LOVABLE_API_KEY); git show origin/contexto:docs/contexto/supabase/edge-functions.md secção Secrets (sem LOVABLE_API_KEY)
  - Fontes: achado antigo A1304
  - Verificação: revalidado: ainda vale
  - Depende do dono: sim
- **A0718** — parcial
  - Falta: Igual: a página principal (`TechnicalAssistantPage`) ainda faz split ingênuo do chunk SSE por '\n' sem buffer entre leituras do stream, e engole silenciosamente qualquer JSON cortado no meio por um chunk de rede; o widget flutuante (`TechnicalAssistant.tsx`) já acumula em `textBuffer` e só processa linhas completas, reencaixando o restante se o `JSON.parse` falhar.
  - Evidência: src/pages/TechnicalAssistantPage.tsx:100 (`const lines = chunk.split('\n');`) e :119 (`catch (e) { /* Ignore partial JSON */ }`) — mesmas linhas do achado antigo; contraste em src/components/assistant/TechnicalAssistant.tsx:78-103 (`textBuffer += decoder.decode(...)`, processa só até o próximo '\n', e no catch devolve a linha ao buffer em vez de descartar).
  - Fontes: achado antigo A0718
  - Verificação: revalidado: ainda vale
- **A1248** — fabricado
  - Falta: Continua igual: temperatura, pressão, velocidade e eficiência do painel são geradas por Math.random() no estado inicial e a cada tick de setInterval; o botão 'Visualizar Logs Completos' continua sem onClick.
  - Evidência: src/components/technical-assistant/TechnicalTelemetryPanel.tsx:14-17 (estado inicial com Math.random); :26,30-33 (setInterval com Math.random); :200-202 (Button 'Visualizar Logs Completos' sem onClick); usado em src/pages/TechnicalAssistantPage.tsx:237
  - Fontes: achado antigo A1248
  - Verificação: revalidado: ainda vale
- **A1153** — fabricado
  - Falta: Sem alteração. TechnicalTelemetryPanel continua gerando temperatura, pressão, velocidade e eficiência com Math.random, tanto na carga inicial (generateMockData, :11-18) quanto no setInterval de 3s (:25-35). O próprio componente ainda se rotula 'Telemetria Industrial (Demonstração)' e 'DADOS SIMULADOS' (:44-48). Continua renderizado por padrão (showTelemetry=true, TechnicalAssistantPage.tsx:43) na rota /assistant, que está no menu para ALL_ROLES (sidebarNavConfig.ts:88). Nenhuma fonte real de telemetria foi conectada.
  - Evidência: src/components/technical-assistant/TechnicalTelemetryPanel.tsx:11-18 (generateMockData com Math.random); :25-35 (setInterval com Math.random); :44-48 ('Telemetria Industrial (Demonstração)' / 'DADOS SIMULADOS'). src/pages/TechnicalAssistantPage.tsx:43 (useState(true) para showTelemetry); :237 (<TechnicalTelemetryPanel />). Rota: AppRoutes.tsx:248; menu: sidebarNavConfig.ts:88 (ALL_ROLES).
  - Fontes: achado antigo A1153
  - Verificação: revalidado: ainda vale
  - Depende do dono: sim
- **A1263** — fabricado
  - Falta: Os dados continuam fabricados (Math.random), mas desde o audit antigo foi adicionado um <DemoDataBadge/> ("Dados de demonstração") no AutonomousEventLog — que agora convive, contraditoriamente, com o badge "LIVE" ao lado. O VirtualSensorPanel de manutenção não ganhou nenhum selo de demonstração visível na UI (só um comentário no código). Falta: (1) remover o badge "LIVE" que contradiz o selo de demo, ou trocar por dado real; (2) adicionar aviso visível também no VirtualSensorPanel.
  - Evidência: src/components/autonomous/AutonomousEventLog.tsx:16-24 (AUTONOMOUS_EVENTS fixo), :34-41 (setInterval 10000 + Math.random), :60-65 (<DemoDataBadge/> e badge "LIVE" juntos); src/features/maintenance/components/VirtualSensorPanel.tsx:14-19 (comentário admitindo simulação), :31-45 (Math.random + setInterval 2000), sem DemoDataBadge
  - Fontes: achado antigo A1263
  - Verificação: revalidado: parcialmente corrigido
- **A1266** — fabricado
  - Falta: Sem mudança relevante: generateMockData + setInterval(3000) com Math.random continuam alimentando temp/pressão/velocidade/eficiência; '12ms', '4 active' e o alerta de vibração seguem texto fixo. O selo 'DADOS SIMULADOS' já existia e persiste, mas o painel continua na rota /assistant (não é um painel de demonstração isolado).
  - Evidência: src/components/technical-assistant/TechnicalTelemetryPanel.tsx:11 (generateMockData), :26 (setInterval), :50 ('DADOS SIMULADOS'), :174 ('12ms'), :182 ('4 active'), :193 (alerta fixo); usado em src/pages/TechnicalAssistantPage.tsx:237; rota /assistant em src/routes/AppRoutes.tsx:248
  - Fontes: achado antigo A1266
  - Verificação: revalidado: ainda vale
- **A1269** — fabricado
  - Falta: Os 7 eventos fixos e o setInterval(10000)+Math.random continuam injetando evento aleatório com horário/selo 'LIVE' falsos no Dashboard Executivo. Mudança desde o audit antigo: foi adicionado <DemoDataBadge/> ('Dados de demonstração') ao lado do badge 'LIVE' — disclosure parcial, mas contraditória (um badge diz demo, o outro diz live), e a fonte continua fabricada em vez de ler eventos reais (audit/alertas/sync).
  - Evidência: src/components/autonomous/AutonomousEventLog.tsx:16-24 (AUTONOMOUS_EVENTS fixo), :34-41 (setInterval 10000 + Math.random), :60-65 (DemoDataBadge + badge 'LIVE' juntos); importado em src/features/analytics/components/executive/ExecutiveNorthStar.tsx:4,13 → src/pages/ExecutiveDashboard.tsx:33,309; rota /executive em src/routes/AppRoutes.tsx:217
  - Fontes: achado antigo A1269
  - Verificação: revalidado: parcialmente corrigido
- **A0732** — fabricado
  - Falta: Painel de telemetria continua 100% sintético: generateMockData() com Math.random(), "API Latency 12ms" e "GPU Clusters: 4 active" hardcoded. O componente agora rotula a si mesmo "Telemetria Industrial (Demonstração)" e badge "DADOS SIMULADOS", mas nenhuma fonte real foi conectada.
  - Evidência: src/components/technical-assistant/TechnicalTelemetryPanel.tsx:11-18 (generateMockData), :47-51 (título+badge "Demonstração"/"DADOS SIMULADOS"), :174 ("12ms" fixo), :182 ("4 active" fixo)
  - Fontes: achado antigo A0732
  - Verificação: revalidado: ainda vale
- **A1305** — fabricado
  - Falta: TechnicalTelemetryPanel continua gerando temperatura, pressão, velocidade e eficiência com generateMockData()/Math.random a cada 3s (setInterval), sem fonte real e sem selo de demonstração, renderizado na página real do Assistente Técnico.
  - Evidência: src/components/technical-assistant/TechnicalTelemetryPanel.tsx:11-18 (generateMockData),25-31 (setInterval com Math.random); src/pages/TechnicalAssistantPage.tsx:237 (uso, sem DemoDataBadge ao redor)
  - Fontes: achado antigo A1305
  - Verificação: revalidado: ainda vale

<a id="a12-conhecimento-documentos"></a>
## A.12. Base de conhecimento e documentos (19 pendências)

- **Edição de materiais e dicas da ficha técnica** — ausente
  - Falta: Falta mutation de update para technical_sheet_materials e technical_sheet_tips, e a edição inline na ficha.
  - Evidência: src/hooks/technical-sheets/useTechnicalSheetMutations.ts tem materiais com insert em :157 e delete em :182, e dicas com insert em :199 e delete em :222. O único update é de passos (:123).
  - Fontes: docs/plano-190-etapas-261122.md:1170 (etapa 174)

### Achados da rodada de continuação (15 trechos novos + revalidação dos 1.384 achados herdados)

- **A0749** — morto
  - Falta: `approveDocument`/`rejectDocument` ainda não têm nenhum consumidor em componentes; documentos continuam nascendo `pending` (useDocuments.ts:105) e a RLS real continua só exibindo `approved` para quem não é coordinator/manager (policies.md:258/385).
  - Evidência: src/hooks/useDocuments.ts:207,232 definem as mutations; `grep -rn 'approveDocument\|rejectDocument' src/` só retorna a própria definição/exportação em useDocuments.ts (nenhum componente chama); policies.md:258 "Active roles can view approved documents". HEAD 70e63261.
  - Fontes: achado antigo A0749
  - Verificação: revalidado: ainda vale
- **A0738** — parcial
  - Falta: Progresso do checklist de execução continua só em useState (completedSteps: Set<string>); recarregar a página zera o progresso, sem persistência em banco.
  - Evidência: src/components/knowledge/TechnicalSheetViewer.tsx:36 — `const [completedSteps, setCompletedSteps] = useState<Set<string>>(new Set());` sem leitura/gravação em tabela
  - Fontes: achado antigo A0738
  - Verificação: revalidado: ainda vale
- **A0739** — parcial
  - Falta: Campo consumables continua editável e salvo no form (EditorBasicInfo/TechnicalSheetEditor), mas nunca renderizado no viewer ou nas tabs de visualização da ficha técnica.
  - Evidência: src/components/knowledge/editor/EditorBasicInfo.tsx:38,364-428 (campo editável, persistido via formData.consumables); src/components/knowledge/TechnicalSheetEditor.tsx:45,90,127 (salvo no payload); grep "consumables" src/components/knowledge/TechnicalSheetViewer.tsx e TechnicalSheetTab.tsx não retorna nenhuma ocorrência
  - Fontes: achado antigo A0739
  - Verificação: revalidado: ainda vale
- **A0750** — morto
  - Falta: `useDocumentVersions`/`createVersion` (src/hooks/useDocuments.ts:128,289) continuam sem nenhum componente consumidor. A página de documentos (DocumentsPage.tsx) só renderiza `DocumentsList`, que apenas mostra o número da versão atual (`v{doc.version}`), sem histórico, sem upload de nova versão e sem aprovação — promete 'versionamento e aprovação' no texto (DocumentsPage.tsx:17) mas não entrega.
  - Evidência: grep 'useDocumentVersions|createVersion' em src/**/*.tsx → 0 ocorrências fora de src/hooks/useDocuments.ts; src/components/documents/DocumentsList.tsx:111,208 (só exibe `v{doc.version}`); src/pages/DocumentsPage.tsx:17 (texto promete versionamento/aprovação).
  - Fontes: achado antigo A0750
  - Verificação: revalidado: ainda vale
  - Depende do dono: sim
- **A0761** — morto
  - Falta: `useDocuments.ts` já expõe `createVersion`, `approveDocument`, `rejectDocument` e o hook `useDocumentVersions`, mas nenhum componente de UI os usa: `DocumentsList.tsx` só desestrutura `deleteDocument`, `DocumentUploadModal.tsx` só `uploadDocument`, `JobInstructionsTab.tsx` só lê `documents`. `DocumentViewer.tsx` mostra `status`/`version` como badges somente leitura (linhas 37-43), sem ação de aprovar/rejeitar/nova versão. Fluxo de aprovação e versionamento é código morto por falta de tela. (A ressalva antiga de "bucket inexistente" não vale mais — ver A0768: o bucket existe e está privado.)
  - Evidência: src/hooks/useDocuments.ts:128-257 (mutations nunca importadas fora do arquivo); src/components/documents/DocumentViewer.tsx:37-43; grep por approveDocument|rejectDocument|createVersion|useDocumentVersions em src/components e src/pages → 0 ocorrências fora do hook
  - Fontes: achado antigo A0761
  - Verificação: revalidado: ainda vale
- **A0747** — parcial
  - Falta: 1) Trocar a estratégia de armazenamento: ou gravar o path do objeto (não a signed URL) e gerar a signed URL on-demand/no fetch (ex.: dentro de documentsQuery em src/hooks/useDocuments.ts:46-68, chamando storage.createSignedUrl a cada leitura), ou usar bucket público, ou implementar renovação automática antes da expiração. 2) Tratar estado de erro quando a URL expirar em DocumentViewer.tsx e DocumentsList.tsx (hoje não há onError nem fallback para link morto). Arquivos: src/hooks/useDocuments.ts, src/lib/storage.ts, src/components/documents/DocumentViewer.tsx, src/components/documents/DocumentsList.tsx.
  - Evidência: src/lib/storage.ts:7,13,26 (signed URL, TTL 30 dias, `createSignedUrl`); src/hooks/useDocuments.ts:90,99,169,175 (file_url = signedUrl, gravado no banco); src/components/documents/DocumentViewer.tsx:54,60,84,90 (usa file_url sem renovar); src/components/documents/DocumentsList.tsx:230 (idem); git show origin/contexto:docs/contexto/supabase/cron.md (nenhum cron relacionado a renovação de signed URL ou documentos); grep em src/ por 'createSignedUrl' mostra única renovação implementada é em src/features/packaging/services/packagingService.ts:208 (feature distinta), não em documentos técnicos.
  - Fontes: achado antigo A0747
  - Verificação: contraprova derrubou o "corrigido"
- **A0542** — morto
  - Falta: approveDocument/rejectDocument continuam retornados por useDocuments() mas sem nenhum componente que os chame (nenhum botão Aprovar/Rejeitar em DocumentsList.tsx ou DocumentViewer.tsx); UI não expõe fluxo de aprovação de documento.
  - Evidência: src/hooks/useDocuments.ts:207-257,283-284 (mutations definidas); grep 'approveDocument|rejectDocument' em src/**/*.tsx não retorna nenhum caller fora de useDocuments.ts
  - Fontes: achado antigo A0542
  - Verificação: revalidado: ainda vale
- **A0541** — parcial
  - Falta: 1) Regenerar a Signed URL no momento da leitura/visualização (ou trocar por bucket com URL pública/longa duração), em vez de persistir uma URL que expira em 30 dias — afeta useDocuments.ts e src/lib/storage.ts. 2) Tratar erro de link expirado/quebrado em DocumentViewer.tsx (img/iframe sem onError) e no botão de download de DocumentsList.tsx. 3) Fazer deleteDocument (useDocuments.ts:260-276) também remover o objeto do storage, para não deixar arquivo órfão.
  - Evidência: src/lib/storage.ts:9-30 (uploadOwnedFile, expiresInSeconds padrão 2.592.000s = 30 dias); src/hooks/useDocuments.ts:90,99,169,175 (file_url gravado direto no banco a partir do signedUrl); src/components/documents/DocumentViewer.tsx:50-67,81-96 e DocumentsList.tsx:225-233 (usam doc.file_url sem renovar); grep 'createSignedUrl' em src/ só retorna storage.ts:26 e packagingService.ts:208 (nenhuma chamada em useDocuments/DocumentViewer/DocumentsList); useDocuments.ts:260-268 (deleteDocument só faz supabase.from('technical_documents').delete(), sem supabase.storage...remove); storage.md e policies.md confirmam bucket/policies reais.
  - Fontes: achado antigo A0541
  - Verificação: contraprova derrubou o "corrigido"
- **A0543** — morto
  - Falta: createVersion e useDocumentVersions continuam sem nenhum caller na UI (sem botão 'Nova versão' em DocumentsList.tsx, sem tela que liste document_versions); versionamento de documento é código morto.
  - Evidência: src/hooks/useDocuments.ts:128-204,282,289-308; grep 'createVersion\(|useDocumentVersions\(' em src/ só retorna a própria definição em useDocuments.ts
  - Fontes: achado antigo A0543
  - Verificação: revalidado: ainda vale
- **A0748** — parcial
  - Falta: Excluir documento continua apagando só a linha de `technical_documents`; nenhuma chamada a `supabase.storage.from(...).remove(...)` para apagar o objeto correspondente no bucket.
  - Evidência: src/hooks/useDocuments.ts:260-267 (`deleteDocument` mutationFn só faz `.from('technical_documents').delete()`), sem remoção de storage. HEAD 70e63261.
  - Fontes: achado antigo A0748
  - Verificação: revalidado: ainda vale
- **A0740** — parcial
  - Falta: Referência visual (padrão ouro/falha) continua só URL digitada em texto; não há upload de arquivo nem leitura de `supabase.storage` em nenhum componente de `src/components/knowledge/`.
  - Evidência: src/components/knowledge/editor/EditorBasicInfo.tsx:449-459 (inputs de texto `gold_standard_image_url`/`failure_standard_image_url`); `grep -rn storage src/components/knowledge/` → 0 ocorrências. HEAD 70e63261.
  - Fontes: achado antigo A0740
  - Verificação: revalidado: ainda vale
- **A0744** — parcial
  - Falta: Ainda não há bump de versão da ficha técnica; o campo `version` é só exibido (input `disabled`) e nem é enviado no payload de `handleSave` (antes ao menos era ecoado).
  - Evidência: src/components/knowledge/TechnicalSheetEditor.tsx:93 (`version: sheet.version?.toString() || '1'` só no estado local), payload de `handleSave` em linhas 100-128 não inclui `version`; src/components/knowledge/editor/EditorBasicInfo.tsx:114 (`<Input value={formData.version} disabled .../>`). HEAD 70e63261.
  - Fontes: achado antigo A0744
  - Verificação: revalidado: ainda vale
- **A0743** — parcial
  - Falta: Ainda não há UI para alterar `technical_sheets.status` (draft/published/review_needed); só existe exibição via `KnowledgeStatusBadge`, sem handler de mudança em nenhum componente de edição.
  - Evidência: `grep -rn status src/components/knowledge/editor/` → 0; `KnowledgeStatusBadge` só lê a prop em TechnicalSheetHeader.tsx:48 e KnowledgeSheetList.tsx:201; nenhum `.update({status:...})` para `technical_sheets` em src/. HEAD 70e63261.
  - Fontes: achado antigo A0743
  - Verificação: revalidado: ainda vale
- **A1336** — parcial
  - Falta: Ganhou chamador real e integrado: src/hooks/technical-sheets/useRegisterSheetView.ts chama supabase.rpc('increment_sheet_view_count', ...) e é usado em src/pages/TechnicalKnowledgeBase.tsx:41 (antes não havia nenhuma chamada no front). Mas a função segue exposta a anon em produção (functions.md EXECUTE='anon, authenticated, service_role'; lints.md ALTA rpc_anon_executable lista increment_sheet_view_count) — a migration nova de hoje (20261129230000_restore_increment_sheet_view_count_execute.sql) só restaura o GRANT para 'authenticated', sem tratar o grant residual para anon feito fora do versionamento, então o drift de permissão continua.
  - Evidência: src/hooks/technical-sheets/useRegisterSheetView.ts:21 `.rpc('increment_sheet_view_count', ...)`; src/pages/TechnicalKnowledgeBase.tsx:14,41; supabase/migrations/20261129230000_restore_increment_sheet_view_count_execute.sql:5 `GRANT EXECUTE ... TO authenticated`; functions.md:71 EXECUTE='anon, authenticated, service_role'
  - Fontes: achado antigo A1336
  - Verificação: revalidado: parcialmente corrigido
  - Depende do dono: sim
- **A0745** — parcial
  - Falta: Edição da base de conhecimento continua restrita a `role === 'coordinator'` no front (exclui manager/admin) e a rota `/knowledge` continua sem `allowedRoles`. RLS real de `technical_sheets` (regras de negócio, policies.md) também só libera escrita para coordinator, então o gate do front está alinhado ao banco para fichas — mas o mesmo `canEdit` bloqueia manager mesmo onde a RLS de `technical_documents` permite manager gerenciar documentos (policies.md:259).
  - Evidência: src/pages/TechnicalKnowledgeBase.tsx:95 (`const canEdit = role === 'coordinator'`); src/routes/AppRoutes.tsx:249 (`/knowledge` sem `allowedRoles`); src/components/documents/DocumentsList.tsx:41 (`canManage = role === 'coordinator'`) apesar de policies.md:259 permitir manager em `technical_documents`. HEAD 70e63261.
  - Fontes: achado antigo A0745
  - Verificação: revalidado: ainda vale
- **A0741** — morto
  - Falta: `technical_sheet_audit_logs` continua sem leitor/escritor na aplicação; só aparece em `types.ts` (gerado) e em migrations antigas (histórico).
  - Evidência: `grep -rln technical_sheet_audit_logs --include=*.ts --include=*.tsx .` → só `src/integrations/supabase/types.ts` e arquivos em `supabase/migrations/`; nenhum arquivo de `src/` fora de types.ts a usa. HEAD 70e63261.
  - Fontes: achado antigo A0741
  - Verificação: revalidado: ainda vale
- **A0861** — morto
  - Falta: `technical_sheet_audit_logs` e `technical_sheet_versions` seguem gravadas só por trigger (`tr_audit_technical_sheets`/`tr_log_technical_sheet_changes` e `on_technical_sheet_save` em `public.technical_sheets`) e sem leitor no app.
  - Evidência: grep nas duas tabelas em src/ → só `src/integrations/supabase/types.ts:4805` e `:4990` (tipos gerados); `triggers.md` lista os 5 triggers em `public.technical_sheets`
  - Fontes: achado antigo A0861
  - Verificação: revalidado: ainda vale
- **A1165** — morto
  - Falta: Sem alteração estrutural: useDocumentVersions (agora em src/hooks/useDocuments.ts:289, antes :305) continua sem nenhum consumidor fora do próprio arquivo, e createVersion (agora linha 128, antes :158-168) também não é chamado por nenhum componente. Falta a UI completa: botão/modal de nova versão ligado a createVersion e aba 'Versões' usando useDocumentVersions com estados de loading/erro/vazio. Tabela document_versions e suas policies no banco real continuam como antes (confirmado no snapshot de hoje).
  - Evidência: grep -n 'useDocumentVersions|createVersion' src/hooks/useDocuments.ts → createVersion:128, useDocumentVersions:289 (linhas mudaram desde o commit antigo, mas função idêntica); grep -rn 'useDocumentVersions|createVersion' src tests, excluindo useDocuments.ts → vazio; git show origin/contexto:docs/contexto/supabase/policies.md linhas 48-49 confirmam as mesmas duas policies de document_versions (SELECT condicional a documento aprovado, ALL restrito a coordinator) hoje.
  - Fontes: achado antigo A1165
  - Verificação: revalidado: ainda vale

<a id="a13-integracoes-bitrix-erp-webhooks"></a>
## A.13. Integrações: Bitrix24, ERP e webhooks (93 pendências)

- **Destino da integração Bitrix24 (sem segredos)** — ausente
  - Falta: Falta a decisão do dono. Se a integração for mantida: criar as 8 credenciais BITRIX24_* e provar com uma sincronização manual que grava em bitrix24_sync_history. Se for desativada: tirar a chamada do front, o item de menu e a rota. Hoje a tela continua no menu e mostra histórico antigo sem credencial alguma.
  - Evidência: Secrets do snapshot sem nenhum BITRIX24_*; src/routes/AppRoutes.tsx:260 rota '/integrations/bitrix24'; src/components/layout/sidebar/sidebarNavConfig.ts:112 item 'Bitrix24'; front ainda chama bitrix24-sync em src/features/admin/hooks/useBitrix24Sync.ts, src/features/admin/services/integrationsServic
  - Fontes: docs/qa/04-PLANO.md:350-367 (Etapa 017, INT-01); 05-PROGRESSO.md:28
- **Autenticação x-api-key do erp-api** — parcial
  - Falta: A tabela foi recriada (PR #277) e a função grava last_used_at (PR #333). Faltam: (1) a decisão do dono sobre se existe um ERP consumindo a API; (2) as colunas expires_at e scopes previstas no plano; (3) uma RLS que negue tudo para authenticated: hoje existe a policy 'Managers can manage API keys' (ALL, role public, has_role manager), contrariando a armadilha do plano; (4) algum jeito de emitir chave: não há tela nem rota, e a tabela tem 0 linhas, então toda chamada com x-api-key ainda é recusada; (5) a verificação 200/401 com chave válida e inválida, que não foi registrada. O 05-PROGRESSO:113 segue [ ].
  - Evidência: origin/contexto tables/public/erp_api_keys.md: colunas id,name,key_hash,is_active,created_by,created_at,last_used_at (sem expires_at/scopes); policies.md:69 'Managers can manage API keys | ALL | PERMISSIVE | public | app_private.has_role(...,'manager')'; stats.md:73 erp_api_keys 0 linhas; `grep -rln
  - Fontes: docs/qa/04-PLANO.md:1219 Etapa 062 (EDG-04)
- **bitrix24-sync atualiza só status na OS existente** — ausente
  - Falta: O ramo de atualização ainda grava apenas status e updated_at e não verifica o { error }; o insert também não verifica. Faltam: reaproveitar o jobData com os campos que o dono aceitar sobrescrever, desestruturar o error nas duas chamadas e devolver o erro para logSyncHistory. Depende antes da decisão da etapa 017 sobre a integração.
  - Evidência: supabase/functions/bitrix24-sync/index.ts:746-754 `await supabase.from('jobs').update({ status, updated_at: ... }).eq('id', existingJob.id); return { updated: orderNumber };` e :778 `await supabase.from('jobs').insert(jobData);` sem checar o erro
  - Fontes: docs/qa/04-PLANO.md:1265 Etapa 064 (EDG-06)
- **Verificação única de assinatura no webhook do Bitrix** — ausente
  - Falta: Remover o segundo bloco, que usa BITRIX24_WEBHOOK_TOKEN, e deixar só verifyBitrixWebhookSecret. Exigir o segredo no cabeçalho. Antes disso o dono precisa decidir sobre a integração (etapa 017) e provisionar BITRIX24_WEBHOOK_SECRET; nenhum dos dois segredos existe hoje.
  - Evidência: supabase/functions/bitrix24-sync/index.ts:870-878 tem verifyBitrixWebhookSecret, chamada em :901. Em :993-1006, no case 'webhook', há uma segunda checagem com Deno.env.get('BITRIX24_WEBHOOK_TOKEN') e aceita url.searchParams.get('token'). A seção Secrets de origin/contexto edge-functions.md (linhas 4
  - Fontes: docs/qa/04-PLANO.md:2382 (Etapa 123, INT-02)
- **Sync do Bitrix registra sucesso mesmo quando a gravação falha** — ausente
  - Falta: Desestruturar { error } nos insert/update de jobs da sync em lote e do webhook. No erro, mandar o item para errors (ou devolver { error } no webhook), para que logSyncHistory grave 'error'.
  - Evidência: bitrix24-sync/index.ts:641-649 faz 'await supabase.from("jobs").update(...)' e 'insert(jobData)' sem checar o retorno, e em seguida synced.push(orderNumber) em :651. Em :747-754 e :779 o webhook faz update/insert sem checar e retorna { updated } ou { created }. Em :1011-1019, logSyncHistory grava 's
  - Fontes: docs/qa/04-PLANO.md:2401 (Etapa 124, INT-03)
- **Paginação de crm.deal.list no Bitrix** — ausente
  - Falta: Fazer um laço com 'start' e 'next' e um teto de páginas, acumulando os negócios e registrando o total da API contra o total importado.
  - Evidência: bitrix24-sync/index.ts:596-598 chama callBitrix('crm.deal.list', { filter, select }) sem start. Em :600, 'const deals = result.result || []' ignora result.next.
  - Fontes: docs/qa/04-PLANO.md:2439 (Etapa 126, INT-05)
- **Master API exibe chave VITE_* e documenta rotas inexistentes** — ausente
  - Falta: Remover o campo 'API Secret Key' que lê VITE_MASTER_API_DISPLAY_KEY e alinhar a lista de rotas ao que erp-api serve. Depende do dono: conferir se a variável existe na Vercel e, se existir, rotacionar a chave (exige aprovação).
  - Evidência: src/pages/MasterAPIPage.tsx:27 tem 'useState(import.meta.env.VITE_MASTER_API_DISPLAY_KEY ?? '')'; :74 tem o rótulo 'API Secret Key'; :36-39 anuncia /api/v1/jobs, /api/v1/inventory e /api/v1/machines/:id. A rota fica ativa em src/routes/AppRoutes.tsx:264 (/master-api).
  - Fontes: docs/qa/04-PLANO.md:2515 (Etapa 130, INT-09)
- **Tornar RESTRICTIVE o bloqueio em bitrix24_oauth_tokens** — ausente
  - Falta: Recriar a policy como AS RESTRICTIVE. É DDL em produção e precisa de aprovação do dono.
  - Evidência: policies.md:23 mostra `public.bitrix24_oauth_tokens | Service role only access | ALL | PERMISSIVE | public | false | false`.
  - Fontes: docs/qa/04-PLANO.md:4475 (Etapa 228, BD-13); 05-PROGRESSO.md:165 [ ] aprovação do dono
- **Tornar RESTRICTIVE o bloqueio em bitrix24_oauth_states** — ausente
  - Falta: Recriar a policy como AS RESTRICTIVE. É DDL em produção e precisa de aprovação do dono.
  - Evidência: policies.md:22 mostra `public.bitrix24_oauth_states | Service role only access | ALL | PERMISSIVE | public | false | false`.
  - Fontes: docs/qa/04-PLANO.md:4494 (Etapa 229, BD-13); 05-PROGRESSO.md:166 [ ] aprovação do dono
- **Bitrix24/Integrações: Voltar padrão e links externos sinalizados** — ausente
  - Falta: Trocar o botão manual '← Voltar para Integrações' pelo BackButton/Link padrão e marcar links externos com ícone, target=_blank, rel=noopener e aria-label 'abre em nova aba'. Faltam axe e e2e.
  - Evidência: src/components/integrations/IntegrationHub.tsx:60-62 tem <Button variant="ghost" onClick={() => setShowBitrix24(false)}>← Voltar para Integrações. Grep por 'target="_blank"' em Bitrix24ConfigPage.tsx e src/components/integrations: nenhum resultado.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1675 (etapa 193)
- **Linha de base — integração Bitrix24 inoperante (webhook-handler logged_only, bitrix24-sync sem segredos)** — parcial
  - Falta: webhook-handler só registra a chamada (logged_only) e é chamado apenas pelo SimulationDashboard. bitrix24-sync tem verify_jwt=false por design e valida BITRIX24_WEBHOOK_SECRET de forma fail-closed, mas nenhum segredo BITRIX24_* está configurado: o webhook rejeita tudo e o push/OAuth não tem credenciais. O dono precisa fornecer os segredos Bitrix24 e o webhook-handler precisa ser removido ou redirecionado.
  - Evidência: supabase/functions/webhook-handler/index.ts:175,187,199 'logged_only'; src/lib/simulation.ts:117 (único chamador); supabase/config.toml:34-36 verify_jwt=false; supabase/functions/bitrix24-sync/index.ts:7-17 e :871-876 (sem segredo → rejeita); edge-functions.md Secrets sem nenhum BITRIX24_*
  - Fontes: docs/pendencias/_linha-de-base.md:34,38 (webhook-handler logged_only; PENDENCIAS.md item 2 Bitrix verify_jwt)

### Achados da rodada de continuação (15 trechos novos + revalidação dos 1.384 achados herdados)

- **EDG-06 — bitrix24-sync: update só propaga status e ignora erro de gravação** — ausente
  - Falta: Igual ao original: montar jobData completo também no branch de update e desestruturar `{ error }` nas duas chamadas (update e insert), propagando para logSyncHistory.
  - Evidência: Linhas 746-753: update grava só `{ status, updated_at }`; linha 778: `await supabase.from('jobs').insert(jobData);` sem capturar error — ambos exatamente como descrito no achado. | Nenhuma captura de erro em nenhum dos dois `await supabase.from('jobs')...` (update linha 747, insert linha 778); função de log (786-811) depende de receber error_message explicitamente.
  - Fontes: supabase/functions/bitrix24-sync/index.ts:746-779
  - Verificação: 2/2 confirmaram
- **INT-01 — e-mail/Bitrix24/assistente técnico desligados por falta de secret, registrando 'enviado' sem enviar** — parcial
  - Falta: Mesmo do achado: configurar RESEND_API_KEY, APP_URL, BITRIX24_* e LOVABLE_API_KEY como secrets do projeto.
  - Evidência: docs/contexto/supabase/edge-functions.md seção Secrets lista os mesmos 12 nomes de antes (sem RESEND_API_KEY/BITRIX24_*/LOVABLE_API_KEY). Corrigido: supabase/functions/tpm-notifications/index.ts:66-93 agora grava logStatus='provider_not_configured' em vez de sucesso (migration 20261129234500_tpm_log_status_provider_not_configured.sql); supabase/functions/cron-alert-email/index.ts:303-336 usa decidirRegistroAlerta para nunca marcar e-mail como enviado quando motivoSemEmail=MOTIVO_SEM_CREDENCIAL (o texto grava explicitamente 'e-mail não enviado (<motivo>)'). | grep -n LOVABLE_API_KEY supabase/functions/technical-assistant/index.ts:469-501 (lança erro se ausente, não finge sucesso, mas continua sem funcionar); supabase/functions/bitrix24-sync/index.ts:7-22 lê 6 secrets BITRIX24_* todos ausentes do projeto.
  - Fontes: docs/qa/03-ACHADOS.md:83-92
  - Verificação: 2/2 confirmaram
  - Depende do dono: sim
- **action=webhook do bitrix24-sync exige dois segredos diferentes no mesmo parâmetro token** — ausente
  - Falta: Igual ao achado: as duas portas de autenticação continuam ativas e nenhuma foi removida/unificada; BITRIX24_WEBHOOK_TOKEN continua fora da documentação de .env.example.
  - Evidência: supabase/functions/bitrix24-sync/index.ts:870-880 e :990-1006 — ambos os blocos presentes e idênticos ao citado; .env.example:13-14 continua sem BITRIX24_WEBHOOK_TOKEN. | supabase/functions/bitrix24-sync/index.ts:870-876 e :990-1006 lidos integralmente nesta sessão, idênticos ao citado. grep -n "BITRIX24_WEBHOOK_TOKEN" .env.example → sem saída.
  - Fontes: 03-ACHADOS.md:445-452 (INT-02)
  - Verificação: 2/2 confirmaram
- **Erros de insert/update em jobs descartados no sync Bitrix24 — histórico grava 'success' indevido** — ausente
  - Falta: Nenhuma mudança necessária na avaliação; item já está correto como 'ausente'.
  - Evidência: supabase/functions/bitrix24-sync/index.ts:639-659 e :745-779 — `await supabase.from('jobs').update(...)`/`.insert(...)` sem capturar error, igual ao citado. | supabase/functions/bitrix24-sync/index.ts: bloco if(existingJob){ await supabase.from('jobs').update({status, updated_at...}).eq('id', existingJob.id); } else { await supabase.from('jobs').insert(jobData); } — sem captura de error em ambos os ramos, repetido em handleBitrixWebhook.
  - Fontes: 03-ACHADOS.md:454-462 (INT-03)
  - Verificação: 2/2 confirmaram
- **bitrix24-sync pública (verify_jwt=false) com service_role e sem rate limit em 13 ações** — ausente
  - Falta: Nenhuma mudança necessária; item já está correto como 'ausente'.
  - Evidência: grep -n checkRateLimit supabase/functions/bitrix24-sync/index.ts → vazio; supabase/config.toml bloco [functions.bitrix24-sync] ainda documenta verify_jwt=false sem rate limit compensatório. | supabase/config.toml:34-36: comentário explica verify_jwt=false mas não há menção/implementação de rate limit no arquivo da function.
  - Fontes: 03-ACHADOS.md:463-471 (INT-04)
  - Verificação: 2/2 confirmaram
- **pullFromBitrix ignora paginação — importa só a 1ª página de deals, reporta total truncado como completo** — ausente
  - Falta: Nenhuma mudança necessária; item já está correto como 'ausente'.
  - Evidência: grep -n "start\b|'next'|result.total" supabase/functions/bitrix24-sync/index.ts: única ocorrência relevante é linha 946 `{ total: result.total, synced: result.synced }`, sem parâmetro start no payload nem laço de next. | supabase/functions/bitrix24-sync/index.ts:596 (chamada sem start) e :946 (uso isolado de result.total, sem next/laço).
  - Fontes: 03-ACHADOS.md:472-480 (INT-05)
  - Verificação: 2/2 confirmaram
- **INT-09 — Master API Page expõe chave via VITE_* e documenta endpoints que não existem** — ausente
  - Falta: Igual ao reportado: (a) rotação/remoção da VITE_MASTER_API_DISPLAY_KEY é decisão do dono; (b) trocar ENDPOINTS pelos caminhos reais do API_DOCS de erp-api/index.ts (sem prefixo /api/v1, sem 'inventory').
  - Evidência: MasterAPIPage.tsx ainda lê VITE_MASTER_API_DISPLAY_KEY e lista /api/v1/jobs, /api/v1/inventory, /api/v1/machines/:id; erp-api/index.ts resolve apiPath sem prefixo /api/v1 e não tem case 'inventory'. | erp-api/index.ts linha ~110: 'const apiPath = erpIndex !== -1 ? pathParts.slice(erpIndex + 1) : [];' — sem /api/v1; switch(endpoint) não tem case 'inventory'.
  - Fontes: src/pages/MasterAPIPage.tsx:27,35-39; supabase/functions/erp-api/index.ts:81-148
  - Verificação: 2/2 confirmaram
  - Depende do dono: sim
- **A0282** — parcial
  - Falta: docs/ARCHITECTURE.md:132-137 (seção 4.3, 'Tabelas Permitidas') continua listando job_status_audit, machine_event_audit, query_telemetry, production_losses — lista inventada, diferente da ALLOWED_TABLES real (hoje 13 tabelas, sem machine_event_audit/production_losses, com job_status_audit também ausente). Faltam documentar ALLOWED_RPCS (7 RPCs), o gate admin/manager para acessar o bridge e a regra extra (nova desde a auditoria antiga): escrita (insert/update/upsert/delete) exige papel 'admin' especificamente, não só admin/manager; e update/delete exigem 'match' não vazio.
  - Evidência: supabase/functions/external-db-bridge/index.ts:106-120 (ALLOWED_TABLES: jobs, machines, operators, profiles, inventory_items, inventory_movements, technical_sheets, maintenance_records, maintenance_schedules, push_subscriptions, query_telemetry, webhook_logs, bitrix24_sync_history — 13 tabelas, nenhuma das 4 citadas no doc exceto query_telemetry); :125-133 (ALLOWED_RPCS, 7 RPCs); :210 requireRole(auth.ctx, ['admin','manager']) para acessar o bridge; :231-237 escrita exige role 'admin' (regra nova, não documentada); :241-250 'match' não vazio em update/delete. git show origin/contexto:docs/contexto/supabase/tables.md confirma que job_status_audit, machine_event_audit e production_losses existem no banco real, mas nenhuma está na allowlist do bridge hoje.
  - Fontes: achado antigo A0282
  - Verificação: revalidado: ainda vale
- **A1265** — parcial
  - Falta: Continua existindo só criar (save-mapping), listar (list-mappings) e excluir (delete-mapping) mapeamento Bitrix24; não há action de editar no edge function nem fluxo de edição na página — para mudar prioridade/destino ainda é preciso excluir e recriar.
  - Evidência: src/pages/Bitrix24ConfigPage.tsx:83 (save-mapping), :91 (delete-mapping), nenhuma chamada de update/edit; supabase/functions/bitrix24-sync/index.ts:1088 case 'save-mapping', :1121 case 'delete-mapping', :1270 availableActions sem 'edit-mapping'/'update-mapping'
  - Fontes: achado antigo A1265
  - Verificação: revalidado: ainda vale
- **A1126** — parcial
  - Falta: Refresh on-demand via bitrix24_oauth_tokens continua (bitrix24-sync/index.ts:38,59-60); ainda não há cron de refresh (grep 'bitrix' no cron.md real de hoje → 0 linhas) e os secrets BITRIX24_* continuam ausentes na lista real de secrets de produção.
  - Evidência: supabase/functions/bitrix24-sync/index.ts:7-22,38,59-62; origin/contexto:docs/contexto/supabase/cron.md → grep -i bitrix = vazio; origin/contexto:docs/contexto/supabase/edge-functions.md (seção Secrets) → 12 secrets listados, nenhum BITRIX24_*
  - Fontes: achado antigo A1126
  - Verificação: revalidado: ainda vale
  - Depende do dono: sim
- **A0360** — parcial
  - Falta: A parte de UI do achado original está resolvida (PR #297, commit d0cab10e): existe botão/diálogo de cancelamento com motivo obrigatório em JobDetailsModal.tsx (useState cancelReason:104, validação de 1-2000 chars:201-212, exibição do motivo salvo:330-333) e JobQuickActions usa canTransition para habilitar a ação. O que ainda falta: supabase/functions/bitrix24-sync/index.ts continua escrevendo status 'cancelled' em jobs SEM cancel_reason em dois pontos — syncDealsToJobs (update na linha 641-645, insert jobData sem cancel_reason na 625-649) e pushToBitrix/handler de webhook (update 746-753, insert 764-778). O trigger trg_validate_job_cancel_reason (BEFORE INSERT OR UPDATE OF status, cancel_reason, enabled) lança RAISE EXCEPTION 'cancel_reason é obrigatório...' nesse caso; o erro é capturado pelo try/catch (index.ts:653-655) e só aparece no array `errors` da sincronização — o job de Bitrix fica sem o status atualizado, silenciosamente. Falta mapear um cancel_reason (ex.: texto fixo citando o stage/motivo do Bitrix) nos 2 updates/inserts que gravam status='cancelled'. Documentação secundária: docs/contexto/regras/manual/regras-implementadas-2026-11.md:13-23 ainda diz 'aguardando dono (DDL)' para R1.2/R1.4, embora cancel_reason e o trigger trg_job_cancelled_hold_packaging já estejam em produção (triggers.md:29,31) — texto do doc desatualizado, mas não bloqueia nada.
  - Evidência: src/components/jobs/JobDetailsModal.tsx:104,197-212,330-333,574-600 (UI de cancelamento com motivo, implementada); src/components/jobs/JobQuickActions.tsx:72 (canTransition); supabase/functions/bitrix24-sync/index.ts:446-447 (LOSE/APOLOGY→'cancelled'), 625-649 e 740-780 (update/insert sem cancel_reason), 653-655 (catch→errors[]); git show origin/contexto:docs/contexto/supabase/triggers.md → linha 31 'trg_validate_job_cancel_reason BEFORE INSERT OR UPDATE OF status, cancel_reason ... enabled'; docs/contexto/regras/manual/regras-implementadas-2026-11.md:13-23 (doc desatualizado, confirmado idêntico ao de antes).
  - Fontes: achado antigo A0360
  - Verificação: revalidado: parcialmente corrigido
- **A0419** — ausente
  - Falta: O código do pull Bitrix24→jobs existe e hoje está mais completo (refresh de OAuth token, etc.), mas o snapshot de hoje confirma que nenhum secret BITRIX24_* (WEBHOOK_URL, CLIENT_ID, CLIENT_SECRET, ACCESS_TOKEN, REFRESH_TOKEN, DOMAIN, WEBHOOK_SECRET) está configurado em produção — a lista completa de secrets do projeto não contém nenhum deles. Também não há cron registrado para bitrix24-sync. Diferente do achado original ('não verificável'), hoje há evidência direta de que a integração está inoperante em produção por falta de configuração, não apenas incerteza sobre runtime.
  - Evidência: supabase/functions/bitrix24-sync/index.ts:7-22 (lê BITRIX24_WEBHOOK_URL/CLIENT_ID/CLIENT_SECRET/ACCESS_TOKEN/REFRESH_TOKEN/DOMAIN/WEBHOOK_SECRET de Deno.env); git show origin/contexto:docs/contexto/supabase/edge-functions.md seção 'Secrets (apenas nomes)' linhas 42-57 → 11 secrets listados, nenhum BITRIX24_*; git show origin/contexto:docs/contexto/supabase/cron.md → sem entrada para bitrix24-sync
  - Fontes: achado antigo A0419
  - Verificação: revalidado: ainda vale
  - Depende do dono: sim
- **A1362** — parcial
  - Falta: Bitrix24ConfigPage só tem saveMapping (cria, action=save-mapping) e handleDeleteMapping (action=delete-mapping); não existe handler/action de edição de mapeamento existente
  - Evidência: src/pages/Bitrix24ConfigPage.tsx:80 (saveMapping), :88 (handleDeleteMapping); nenhuma função updateMapping/editMapping no arquivo
  - Fontes: achado antigo A1362
  - Verificação: revalidado: ainda vale
- **A0036** — parcial
  - Falta: Refresh de token ainda sem single-flight/lock. Validação continua por segredo compartilhado (sem assinatura/application_token do Bitrix). Anti-loop na escrita do webhook e rate limit continuam ausentes (sub 7-8).
  - Evidência: supabase/functions/bitrix24-sync/index.ts:15-17 `BITRIX24_WEBHOOK_SECRET` via `?token=` ou header `x-bitrix-webhook-secret` (checagem em :871-876, fail-closed se env ausente — isso é novo/melhor que antes, mas ainda é segredo compartilhado, não assinatura). Refresh sem lock em :60 e :563 (era :58-62/:560-568 no commit antigo, só linha mudou). `grep -n 'checkRateLimit|rate' supabase/functions/bitrix24-sync/index.ts` → só comentário de HMAC do OAuth state (:172), nada de rate limit no webhook.
  - Fontes: achado antigo A0036
  - Verificação: revalidado: ainda vale
- **A1000** — ausente
  - Falta: Secrets BITRIX24_DOMAIN/BITRIX24_CLIENT_ID/BITRIX24_CLIENT_SECRET/BITRIX24_WEBHOOK_URL/BITRIX24_WEBHOOK_SECRET continuam inexistentes em produção; a function loga erro e as rotas OAuth falham sem eles.
  - Evidência: supabase/functions/bitrix24-sync/index.ts:7-20 (lê os 6 envs; linha 20-21 loga erro se BITRIX24_DOMAIN ausente); `git show origin/contexto:docs/contexto/supabase/edge-functions.md` (lista de Secrets de hoje, linhas 42-54) não contém nenhum `BITRIX24_*`
  - Fontes: achado antigo A1000
  - Verificação: revalidado: ainda vale
  - Depende do dono: sim
- **A1312** — parcial
  - Falta: webhook-handler ainda grava 'logged_only: endpoint legado' para bitrix24 (index.ts:175,188,199). bitrix24-sync lê BITRIX24_DOMAIN/WEBHOOK_URL/CLIENT_ID/CLIENT_SECRET/ACCESS_TOKEN/REFRESH_TOKEN/WEBHOOK_SECRET/WEBHOOK_TOKEN (linhas 7-22,993) e nenhuma dessas chaves está nos secrets de produção hoje. IntegrationHub.tsx continua com array hardcoded: bitrix24 com status:'disconnected' fixo (linhas 28-33); o item 'erp' no mesmo array também é fabricado (status:'connected', lastSync:new Date()), achado novo fora do escopo original.
  - Evidência: supabase/functions/webhook-handler/index.ts:175,188,199; supabase/functions/bitrix24-sync/index.ts:7-22,993-995; git show origin/contexto:docs/contexto/supabase/edge-functions.md (secrets sem BITRIX24_*); src/components/integrations/IntegrationHub.tsx:28-33,53
  - Fontes: achado antigo A1312
  - Verificação: revalidado: ainda vale
  - Depende do dono: sim
- **A1361** — parcial
  - Falta: Secrets BITRIX24_DOMAIN/CLIENT_ID/CLIENT_SECRET/WEBHOOK_URL/WEBHOOK_SECRET continuam ausentes em produção (lista de secrets de edge functions não as inclui); função falha fail-closed e bitrix24_oauth_tokens continua com 0 linhas
  - Evidência: supabase/functions/bitrix24-sync/index.ts:7-22 (lê secrets, loga erro se BITRIX24_DOMAIN ausente), :581 ('No valid Bitrix24 authentication configured'), :872 (webhook fail-closed sem BITRIX24_WEBHOOK_SECRET); git show origin/contexto:docs/contexto/supabase/edge-functions.md → seção Secrets sem nenhum BITRIX24_*; git show origin/contexto:docs/contexto/supabase/stats.md → public.bitrix24_oauth_tokens = 0 linhas
  - Fontes: achado antigo A1361
  - Verificação: revalidado: ainda vale
  - Depende do dono: sim
- **A0192** — ausente
  - Falta: Trocar as três comparações em supabase/functions/bitrix24-sync/index.ts (linhas 208, 876 e 1001) por timingSafeEqual/verifyWebhook de _shared/auth.ts; a function continua importando só ../_shared/cors.ts.
  - Evidência: supabase/functions/bitrix24-sync/index.ts:4 só 'import { getCorsHeaders } from "../_shared/cors.ts"'; :208 'if (sig !== expectedHex) return false;' (HMAC do state OAuth); :876 'if (provided !== BITRIX24_WEBHOOK_SECRET)'; :1001 'if (providedToken !== webhookToken)' — mesmas linhas da auditoria antiga, nenhuma usa comparação timing-safe.
  - Fontes: achado antigo A0192
  - Verificação: revalidado: ainda vale
- **A0327** — parcial
  - Falta: needsReauthorization, reauthorizationReason e mappingCache continuam como estado mutável de módulo (variáveis `let` no top-level do arquivo), agora com mais pontos de atribuição do que antes (inclusive na rota admin de limpar tokens, linhas 1259-1260). Continua arriscado para concorrência: duas invocações simultâneas da function podem se sobrescrever. Falta mover para escopo de request ou persistir em tabela.
  - Evidência: supabase/functions/bitrix24-sync/index.ts:94-95 (declaração), 104-105,124-125,135-136,159-160,166-167,281-282,1198-1199,1259-1260 (atribuições a needsReauthorization/reauthorizationReason); linha 332 (mappingCache), 338-339,386,402,463 (leitura/escrita de mappingCache)
  - Fontes: achado antigo A0327
  - Verificação: revalidado: ainda vale
- **A1202** — parcial
  - Falta: Nenhum secret BITRIX24_* (DOMAIN, WEBHOOK_URL, CLIENT_ID/SECRET, WEBHOOK_SECRET, WEBHOOK_TOKEN) existe em produção hoje (snapshot edge-functions.md, seção Secrets). O webhook de entrada continua checado por dois secrets com nomes e headers diferentes (BITRIX24_WEBHOOK_SECRET / x-bitrix-webhook-secret em index.ts:871-876, e BITRIX24_WEBHOOK_TOKEN / x-webhook-secret em index.ts:993-1000). O push automático de status de OS (agora em jobsService.ts:226, não mais :111) continua chamando bitrix24-sync e falhando silenciosamente ('non-critical').
  - Evidência: supabase/functions/bitrix24-sync/index.ts:17 (BITRIX24_WEBHOOK_SECRET), :227 (oauth/authorize), :581 (throw No valid Bitrix24 authentication), :871-876, :992-1000 (dois checks de webhook). git show origin/contexto:docs/contexto/supabase/edge-functions.md (sem nenhum BITRIX24_*). src/features/jobs/services/jobsService.ts:226 (syncToBitrix24, chamado por updateStatus).
  - Fontes: achado antigo A1202
  - Verificação: revalidado: ainda vale
  - Depende do dono: sim
- **Integração Bitrix24 (bitrix24-sync) — verify_jwt=false implementado, mas sem segredos BITRIX24_* configurados e sem rate limit na function** — parcial
  - Falta: Igual ao relatado: decisão do dono (reativar com credenciais Bitrix24 reais + adicionar rate limit via `_shared/rateLimit.ts`, que já existe e é usado em outras 6 functions, só falta importar em bitrix24-sync; ou desativar a function e a tela `/integrations/bitrix24`). Nenhuma decisão registrada.
  - Evidência: supabase/config.toml:34-39 (`[functions.bitrix24-sync] verify_jwt = false`, confirmado em produção `edge-functions.md` linha correspondente a bitrix24-sync = 'não'); `grep checkRateLimit\|rateLimit supabase/functions/bitrix24-sync/index.ts` não retorna nada; docs/qa/04-PLANO.md:353-357 registra ausência de todas as 8 variáveis BITRIX24_* no projeto. | supabase/config.toml:30-45; grep -rln checkRateLimit supabase/functions/*/index.ts (6 arquivos, bitrix24-sync ausente); git show origin/contexto:docs/contexto/supabase/edge-functions.md linhas 10 e 42-54.
  - Fontes: analise-prs/RELATORIO_PRS.md:94; analise-prs/decisoes.md:71; analise-prs/regras-de-negocio.md:62,106
  - Verificação: 2/2 confirmaram
  - Depende do dono: sim
- **A0165** — parcial
  - Falta: Nenhuma mudança: as duas comparações de segredo ainda usam !== puro em vez de verifyWebhook/timingSafeEqual de _shared/auth.ts; bitrix24-sync/index.ts continua importando só _shared/cors (não _shared/auth); idempotência explícita de reentrega, fila de retry/observabilidade de falhas e teste com payload real continuam ausentes.
  - Evidência: supabase/functions/bitrix24-sync/index.ts:876 `if (provided !== BITRIX24_WEBHOOK_SECRET)`, :1001 `if (providedToken !== webhookToken)`, :4 (único import _shared = cors), :1101 (upsert do mapeamento, sem idempotência adicional); `grep -rln verifyWebhook supabase/functions/*/index.ts` → 0; supabase/functions/_shared/auth.ts:270 (verifyWebhook), :280/:293 (timingSafeEqual) seguem sem uso; HMAC em :182-206 é só do state OAuth, não do webhook.
  - Fontes: achado antigo A0165
  - Verificação: revalidado: ainda vale
- **A0030** — parcial
  - Falta: Aplicar .strict() nos demais schemas de entrada de _shared/contracts.ts (só 1 de todos usa); gerar JSON Schema a partir do Zod; criar check no CI que compare docs/operacoes/openapi-edge-functions.yaml com os contratos.
  - Evidência: supabase/functions/_shared/contracts.ts:65 — único `.strict()` do arquivo (98 linhas no total). Importadores continuam: supabase/functions/erp-api/index.ts, supabase/functions/webhook-handler/index.ts, src/test/erpApiContracts.test.ts, webhookSimulation.test.ts, webhookFuzz.test.ts. `grep -rli openapi scripts .github package.json` → vazio. `grep -rli 'toJSONSchema|zod-to-json' scripts .github package.json src supabase` → vazio.
  - Fontes: achado antigo A0030
  - Verificação: revalidado: ainda vale
- **A0377** — nao_verificavel
  - Falta: Mesma lacuna: ainda não dá para confirmar pelo repo se o ERP/Promo Design de fato chama erp-api em produção — só existe o contrato de teste (src/test/erpApiContracts.test.ts) e, agora, uma migration que recria public.erp_api_keys para sustentar a autenticação por x-api-key, citando explicitamente a integração 'Promo Design -> Fast Gravacoes' como motivo, o que reforça a hipótese mas não é prova de chamada real (precisa dos logs de invocação do Supabase).
  - Evidência: supabase/functions/REGISTRY.md:41 'erp-api | externo (ERP/Bitrix24, x-api-key) | contrato em src/test/erpApiContracts.test.ts'; supabase/migrations/20261125170000_restore_erp_api_keys.sql:1-9 (comentário cita 'integracao Promo Design -> Fast Gravacoes' e recria erp_api_keys); git show origin/contexto:docs/contexto/supabase/edge-functions.md linha 20 → erp-api ACTIVE 321.
  - Fontes: achado antigo A0377
  - Verificação: revalidado: ainda vale
  - Depende do dono: sim
- **A0420** — nao_verificavel
  - Falta: Sem chamador interno (grep 'erp-api' em src/ vazio fora de testes/migrations/config). A tabela erp_api_keys existe com RLS mas tem 0 linhas em produção (nenhuma chave de API jamais emitida/usada) — consumo externo real (ERP/Bitrix24) continua não verificável a partir do código ou do banco.
  - Evidência: supabase/functions/erp-api/index.ts:20-68 (aceita Bearer JWT de coordinator/manager/admin OU header x-api-key validado contra erp_api_keys); contexto:supabase/edge-functions.md (erp-api ACTIVE, versão 321, verify_jwt=sim — não v92 como no achado antigo); contexto:supabase/stats.md (public.erp_api_keys = 0 linhas); supabase/functions/REGISTRY.md:41 (contrato documentado, 'externo ERP/Bitrix24, x-api-key'); src/test/erpApiContracts.test.ts (testa só o contrato, não uso real); supabase/migrations/20261125170000_restore_erp_api_keys.sql (restaura tabela que estava faltando em prod, mostra manutenção ativa da feature mas não prova tráfego externo).
  - Fontes: achado antigo A0420
  - Verificação: revalidado: ainda vale
  - Depende do dono: sim
- **A0280** — ausente
  - Falta: Continua sem hook useDataBridge e sem qualquer chamador de supabase.functions.invoke('external-db-bridge') em src/. A edge function segue deployada e ativa (ACTIVE, snapshot de hoje) sem nenhum caller no repo. Resolver: implementar o fluxo descrito em docs/ARCHITECTURE.md:7-35 (hook + chamador) ou remover o diagrama do documento.
  - Evidência: grep -rn 'useDataBridge|external-db-bridge' src/ → 0 resultados; grep -rn 'external-db-bridge|DataBridge' scripts/ .github/ tests/ supabase/config.toml → scripts/audit/baseline.json:64 'edge-sem-chamador|supabase/functions/external-db-bridge|9a0e4242' e supabase/config.toml:71 '[functions.external-db-bridge]'; git show origin/contexto:docs/contexto/supabase/edge-functions.md:22 → 'external-db-bridge | ACTIVE | 320 | sim'. HEAD 70e63261 (inclui origin/main c966d78).
  - Fontes: achado antigo A0280
  - Verificação: revalidado: ainda vale
- **A0868** — morto
  - Falta: `external-db-bridge` continua deployada (edge-functions.md: status ACTIVE) e com 0 referências em `src/`; o próprio `supabase/functions/REGISTRY.md:43` já documenta como 'órfã — ponte SQL genérica, sem chamador em src/; provável uso por ERP/script externo. Confirmar antes de remover.' Decisão de manter/remover depende do dono (uso externo não verificável pelo código).
  - Evidência: grep "external-db-bridge" em src/ → 0 ocorrências; supabase/functions/REGISTRY.md:43,99; git show origin/contexto:docs/contexto/supabase/edge-functions.md (status ACTIVE)
  - Fontes: achado antigo A0868
  - Verificação: revalidado: ainda vale
  - Depende do dono: sim
- **A1220** — parcial
  - Falta: Continuam com auth.getUser() inline (sem _shared/auth.ts): bitrix24-sync:829, calculate-inventory-intelligence:34, check-login-lockout:332, erp-api:30, security-alert:33, send-push-notification:201. A função rate-limit-check citada no achado antigo foi removida do repo (commit 6d6591cc, 'remove função orfã'). calculate-rankings agora importa _shared/auth (antes não importava) — gap reduziu de 9 para 6 funções. A divergência de papéis em send-push-notification persiste, só mudou de linha: coordinator/admin na linha 239, admin/manager na linha 254 (257 retorna 403).
  - Evidência: grep -L _shared/auth em functions com auth.getUser (HEAD 70e63261): bitrix24-sync/index.ts:829, calculate-inventory-intelligence/index.ts:34, check-login-lockout/index.ts:332, erp-api/index.ts:30, security-alert/index.ts:33, send-push-notification/index.ts:201 | send-push-notification/index.ts:239,254,257 | git log --oneline --follow -- supabase/functions/rate-limit-check → 6d6591cc remove função órfã
  - Fontes: achado antigo A1220
  - Verificação: revalidado: ainda vale
- **A0322** — parcial
  - Falta: 3 das 14 funções do inventário antigo (sem_chamador_no_repo, gerado em 2026-11-14) ganharam agendamento real em produção desde então: cron-alert-email, health-monitor e metrics-collector agora têm jobs pg_cron (ids 39/40/41 em cron.md, ativo=sim) criados pela migration 20261126120000, cada um com net.http_post + x-cron-secret. cron-cleanup foi substituída por uma rota direta (public.archive_finished_jobs via job 22, ver A0324) e permanece sem uso ela mesma. Ainda sem chamador nem agendamento: backup-scheduler, cleanup-security-logs, security-alert, tpm-notifications (só grava/lê fila tpm_notification_queue, nenhum cron ou invoke() dispara a função) e as demais do inventário original (erp-api, excel-export, external-db-bridge, image-optimizer, rate-limit-check, send-email-report, validate-login-ip). Falta decidir, para cada uma das ~9-10 restantes, agendar ou remover.
  - Evidência: inventario/estado/edges.json (gerado_em 2026-11-14, sem_chamador_no_repo: 14 slugs, arquivo não foi regenerado após as migrations de cron de 11-26/11-28/11-29); origin/contexto:docs/contexto/supabase/cron.md hoje → jobs 39 cron-alert-email-every-30min, 40 health-monitor-every-5min, 41 metrics-collector-every-5min, todos ativo=sim; supabase/migrations/20261126120000_restore_internal_cron_calls.sql:107-128 (cron.schedule dos 3 com x-cron-secret); grep -rln 'tpm-notifications' supabase/ → só config.toml, README.md, REGISTRY.md e a migration 20261129234500 (sem cron.schedule); grep -rln 'security-alert|backup-scheduler|cleanup-security-logs' supabase/migrations src .github → security-alert só aparece como queryKey em SecurityAlertsPanel.tsx:39 (não é invoke da function), backup-scheduler só em comentário de 20261029001000, cleanup-security-logs sem nenhuma ocorrência fora da própria pasta
  - Fontes: achado antigo A0322
  - Verificação: revalidado: parcialmente corrigido
  - Depende do dono: sim
- **A0129** — parcial
  - Falta: Dos 34 diretórios de Edge Function, só 2 têm teste próprio (external-db-bridge, webhook-handler) e o CI continua rodando deno test apenas sobre supabase/functions/_shared/*.test.ts — os 2 testes por function não entram no gate. 'Monitoradas' continua dependendo apenas do cron health-monitor (agora id 40, ativo), sem verificação por function.
  - Evidência: ls -d supabase/functions/*/ | wc -l → 34; find supabase/functions -name '*.test.ts' | grep -v _shared → external-db-bridge/index.test.ts, webhook-handler/index.test.ts (só 2); .github/workflows/ci.yml:220 'deno test --frozen ... supabase/functions/_shared/*.test.ts' (não inclui os testes das functions individuais); contexto cron.md (hoje): id 40 health-monitor-every-5min, ativo.
  - Fontes: achado antigo A0129
  - Verificação: revalidado: ainda vale
- **A1204** — morto
  - Falta: image-optimizer continua sendo um stub que só responde 501 (index.ts:13-21), ainda sem nenhum chamador em src/ (grep 'image-optimizer' em src/ → 0 resultados), ainda declarado em supabase/config.toml:80 e ainda ACTIVE em produção (agora versão 308, não mais 85/87). Decisão de manter como stub explícito ou remover do config/deploy continua pendente.
  - Evidência: supabase/functions/image-optimizer/index.ts:1-21 (comentário STUB + sempre 501). grep -rn image-optimizer src/ → 0 resultados. supabase/config.toml:80 ([functions.image-optimizer]). git show origin/contexto:docs/contexto/supabase/edge-functions.md → image-optimizer ACTIVE 308.
  - Fontes: achado antigo A1204
  - Verificação: revalidado: ainda vale
- **Etapa 296 — Fechar a decisão sobre a API do ERP com o dono** — parcial
  - Falta: A Etapa 296 é especificamente 'registrar por escrito a decisão do dono' em docs/qa/05-PROGRESSO.md e marcar a 062 com a decisão. Isso não foi feito: falta perguntar ao dono e registrar a resposta; a etapa 062 (autenticação do ERP) continua aberta.
  - Evidência: docs/qa/05-PROGRESSO.md:136 mostra a etapa com checkbox aberto: '- [ ] 296 — Fechar a decisão sobre a API do ERP com o dono — onda 2 — Alta' (sem evidência registrada abaixo, só a entrada em '- **Etapa 296** — decisão do dono sobre a API do ERP.' na linha 450, sem resposta). docs/qa/05-PROGRESSO.md:113 mostra a etapa dependente 062 também aberta: '- [ ] 062 — Resolver a autenticação da API do ERP, que aponta para uma tabela inexistente — onda 2 — Alta · **aprovação do dono**'. O texto da própria etapa em docs/qa/04-PLANO.md:5815-5824 define a tarefa como 'só a decisão, registrada por escrito ... Pergunte ao dono, registre a resposta em 05-PROGRESSO.md' — isso não existe no arquivo. A evidência fornecida na alegação da etapa confirma isso explicitamente ('ainda que docs/qa/05-PROGRESSO.md não tenha o registro por escrito pedido na etapa'). A tabela erp_api_keys existir em produção (restaurada pela migration 20261125170000) resolve o sintoma técnico (tabela inexistente), mas não substitui a decisão de negócio pedida pela etapa — que é justamente evitar que o executor decida por conta própria.
  - Fontes: supabase/migrations/20261125170000_restore_erp_api_keys.sql + supabase/functions/erp-api/index.ts:47,58 (✅ derrubado)
  - Verificação: derrubador (1 agente)
  - Depende do dono: sim
- **A0035** — parcial
  - Falta: Corrigido: a tabela erp_api_keys agora existe em produção, com RLS habilitado e 1 policy (migration 20261125170000_restore_erp_api_keys.sql). Ainda falta: verify_jwt ainda é true para erp-api (x-api-key sozinho não passa do gateway sem JWT válido também); versionamento /v1; idempotência; rotação/escopos de chave; sandbox.
  - Evidência: git show origin/contexto:docs/contexto/supabase/tables.md:34 — `public.erp_api_keys | table | sim (RLS) | 1 policy`. tables/public/erp_api_keys.md confirma colunas (id, name, key_hash, is_active, created_by, created_at, last_used_at) e policy `Managers can manage API keys` (ALL, has_role manager). supabase/functions/erp-api/index.ts:20-67 valida x-api-key via hash contra erp_api_keys e dá audit de last_used_at. supabase/config.toml:65-66 `[functions.erp-api] verify_jwt = true`. `grep -n 'idempot|/v1|scope|sandbox|rotat' supabase/functions/erp-api/index.ts` → vazio.
  - Fontes: achado antigo A0035
  - Verificação: revalidado: parcialmente corrigido
  - Depende do dono: sim
- **A0076** — parcial
  - Falta: Criar uma tela (ex.: em Configurações/Integrações, já existe src/components/integrations/IntegrationHub.tsx como candidato) com hook + mutation Supabase para INSERT (gerar e mostrar a chave em texto puro uma única vez, salvando apenas o hash) e UPDATE is_active=false (revogar) em public.erp_api_keys, restrita a role manager/admin, com estados de erro/loading/vazio — hoje a gestão de chaves só existe via SQL manual.
  - Evidência: supabase/migrations/20261125170000_restore_erp_api_keys.sql:12-39 (CREATE TABLE + policy 'Managers can manage API keys'); git show origin/contexto:docs/contexto/supabase/tables.md:34 'public.erp_api_keys ... sim' e policies.md:69 ALL PERMISSIVE app_private.has_role(...,'manager'); supabase/functions/erp-api/index.ts:44-67 (.from('erp_api_keys').select('id, is_active').eq('key_hash', await hashKey(apiKey))... update last_used_at); grep -rln erp_api_keys src/ → apenas src/integrations/supabase/types.ts; grep -rln -i 'erp.api|chave.*api|gerar.*chave|revogar' src/pages src/features → nenhum resultado relacionado a erp_api_keys (só MasterAPIPage.tsx, que usa VITE_MASTER_API_DISPLAY_KEY, outra chave); find src -iname '*apikey*' -o -iname '*erp*' → nenhum arquivo de UI para erp_api_keys.
  - Fontes: achado antigo A0076
  - Verificação: contraprova derrubou o "corrigido"
- **A1365** — parcial
  - Falta: A tabela erp_api_keys AGORA EXISTE no banco real (restaurada pela migration 20261125170000_restore_erp_api_keys.sql, com RLS habilitado e policy 'Managers can manage API keys'), então a causa original ('tabela inexistente') foi corrigida. Mas a função erp-api continua sem nenhum chamador no código (confirmado também em scripts/audit/baseline.json:62 'edge-sem-chamador|...erp-api') e não há UI para gerar/gerenciar essas chaves
  - Evidência: git show origin/contexto:docs/contexto/supabase/tables/public/erp_api_keys.md (tabela existe, RLS sim, 1 policy); supabase/functions/erp-api/index.ts:23,47 (x-api-key / from('erp_api_keys')); grep 'erp-api' src → 0 resultados; scripts/audit/baseline.json:62
  - Fontes: achado antigo A1365
  - Verificação: revalidado: parcialmente corrigido
- **A1141** — nao_verificavel
  - Falta: Inalterado: `erp-api` é uma Edge Function ACTIVE (versão 321, verify_jwt=sim) destinada a consumo por sistema ERP externo. Não há nenhuma chamada a ela dentro de `src/`, o que é esperado (não é consumida pelo próprio app) — mas se há tráfego real do ERP não é verificável a partir deste repositório/snapshot.
  - Evidência: grep -rn "erp-api" src/ → 0 ocorrências; git show origin/contexto:docs/contexto/supabase/edge-functions.md → linha erp-api | ACTIVE | 321 | sim. HEAD 70e63261.
  - Fontes: achado antigo A1141
  - Verificação: revalidado: ainda vale
- **Etapa 49 — Implementar v1/v2 em erp-api e webhook-handler** — ausente
  - Falta: Nenhuma mudança: implementar roteamento por versão (header ou path) em erp-api/index.ts e webhook-handler/index.ts.
  - Evidência: grep -n 'x-api-version|/v1/|/v2/' supabase/functions/erp-api/index.ts = nenhum resultado | grep -n 'version|v1|v2' supabase/functions/erp-api/index.ts → só linha 82 (campo estático); grep -n 'version|v1|v2|Deprecation|Sunset' supabase/functions/webhook-handler/index.ts → nenhum resultado.
  - Fontes: docs/plano-190-etapas-261122.md:374-378
  - Verificação: 2/2 confirmaram
- **A1142** — morto
  - Falta: Continua documentada (README), deployada (ACTIVE v323, verify_jwt=sim) e com zero chamadores em `src/`. Roda com service_role (sem RLS) e permite insert/update/upsert/delete sobre tabelas sensíveis (`user_roles`, `audit_log`, etc., conforme `docs/qa/04-PLANO.md:1104`). Decisão de arquitetura/segurança (remover do ar, restringir ALLOWED_TABLES ou documentar quem a chama de fora) cabe ao dono.
  - Evidência: grep -rn "external-db-bridge" src/ → 0 ocorrências; README.md:14,24,26 cita a função; git show origin/contexto:docs/contexto/supabase/edge-functions.md → external-db-bridge | ACTIVE | 323 | sim; src/lib/circuitBreaker.ts:185 define `externalApiCircuit` genérico mas nada em src/ o associa a external-db-bridge (grep confirma uso só na própria definição). HEAD 70e63261.
  - Fontes: achado antigo A1142
  - Verificação: revalidado: ainda vale
  - Depende do dono: sim
- **A1076** — ausente
  - Falta: Zero ocorrências de 'Idempotency-Key' em src/ e supabase/functions/; chamadas externas (erp-api, bitrix24-sync, webhooks) continuam sem proteção contra reenvio duplicado.
  - Evidência: `grep -rn "Idempotency-Key" src/ supabase/functions/` → 0 resultados
  - Fontes: achado antigo A1076
  - Verificação: revalidado: ainda vale
- **A1246** — fabricado
  - Falta: Continua igual: a lista `integrations` é fixa no código (ERP API aparece status="connected", enabled=true, lastSync=new Date()); o Switch não tem onCheckedChange (não grava nada); Webhooks e Sincronização Automática continuam com badge fixo 'Em breve'.
  - Evidência: src/components/integrations/IntegrationHub.tsx:28-42 (const integrations, erp com status/enabled/lastSync hardcoded); :101 `<Switch checked={integration.enabled} />` sem onCheckedChange; :155 e :169 `<Badge variant="secondary">Em breve</Badge>`
  - Fontes: achado antigo A1246
  - Verificação: revalidado: ainda vale
- **A1300** — parcial
  - Falta: A aba Configurações > Integrações continua mostrando lista estática: Bitrix24 sempre 'disconnected' e ERP sempre 'connected' com lastSync=new Date() (não vem do banco nem de health check real). Badges 'Em breve' continuam em Webhooks e Sincronização Automática.
  - Evidência: src/components/integrations/IntegrationHub.tsx:28-46 (array estático integrations[]); :155,:169 (<Badge>Em breve</Badge>); src/pages/SettingsPage.tsx:117,127 (TabsTrigger/TabsContent 'integrations')
  - Fontes: achado antigo A1300
  - Verificação: revalidado: ainda vale
- **A0626** — morto
  - Falta: Serviço continua sem consumidor e nem é reexportado pelo barrel do admin (não aparece em src/features/admin/index.ts).
  - Evidência: src/features/admin/services/integrationsService.ts (definição); grep por 'IntegrationsService' em src/ só retorna o próprio arquivo de definição.
  - Fontes: achado antigo A0626
  - Verificação: revalidado: ainda vale
- **A1363** — morto
  - Falta: IntegrationsService continua só exportada (re-export) sem consumidor real, e triggerBitrix24Sync continua enviando {sync_type} via body sem ?action= na URL, que a função exige para rotear
  - Evidência: src/features/admin/services/integrationsService.ts:3 (objeto), :21-27 (triggerBitrix24Sync faz supabase.functions.invoke('bitrix24-sync', {body:{sync_type}}) sem action); grep 'IntegrationsService' src → só export em src/features/admin/index.ts:19 e a própria definição; supabase/functions/bitrix24-sync/index.ts:893 (const action = url.searchParams.get('action')) mostra que a função só roteia por query param action, não por sync_type no body
  - Fontes: achado antigo A1363
  - Verificação: revalidado: ainda vale
- **A1302** — fabricado
  - Falta: Master API Hub (/master-api) continua exibindo números fixos ('12,482' requisições, '42ms') e documentando endpoints que não existem na erp-api real: GET /api/v1/inventory e PATCH /api/v1/machines/:id. A erp-api real só atende jobs/machines/operators/lots/production/kpis (sem inventory, sem PATCH). Já existe DemoDataBadge na página, mas os endpoints documentados continuam incorretos/inexistentes e vercel.json continua reescrevendo tudo para index.html (não há API real nessas rotas).
  - Evidência: src/pages/MasterAPIPage.tsx:38 (/api/v1/inventory),39 (PATCH /machines/:id),58 ('Sistemas Operantes'),90 ('12,482'),94 ('42ms'); vercel.json:4-8 (rewrite catch-all); supabase/functions/erp-api/index.ts:139-150 (case 'jobs'|'machines'|'operators'|'lots'|'production'|'kpis', sem inventory/PATCH); src/routes/AppRoutes.tsx:264
  - Fontes: achado antigo A1302
  - Verificação: revalidado: ainda vale
- **A0629** — fabricado
  - Falta: MasterAPIPage continua documentando endpoints /api/v1/jobs, /api/v1/inventory e /api/v1/machines/:id (PATCH) que não existem com esse caminho; a única API real de ERP é a edge function supabase/functions/erp-api, cujas rotas reais são /erp-api/jobs, /erp-api/jobs/:id, /erp-api/machines (só GET), /erp-api/operators, /erp-api/lots, /erp-api/kpis, /erp-api/production/summary — sem rota de inventory e sem PATCH em machines. A chave exibida vem de VITE_MASTER_API_DISPLAY_KEY (variável pública de build), não de uma credencial de API real gerada por usuário.
  - Evidência: src/pages/MasterAPIPage.tsx:27 (apiKey = import.meta.env.VITE_MASTER_API_DISPLAY_KEY), :35-40 (array ENDPOINTS com /api/v1/*); supabase/functions/erp-api/index.ts:87-96 (lista real de rotas, prefixo /erp-api, sem /inventory, sem PATCH /machines/:id).
  - Fontes: achado antigo A0629
  - Verificação: revalidado: ainda vale
  - Depende do dono: sim
- **A1151** — fabricado
  - Falta: Página praticamente inalterada desde o achado antigo. Métricas fixas 'Requisições 12.482' (:90), latência '42ms' (:94) e badge 'ONLINE' (:98) continuam no código. Lista de endpoints (ENDPOINTS, :35-39) ainda inclui GET /inventory e PATCH /machines/:id, que não existem na erp-api real, e ainda falta GET /jobs/:id, PATCH /jobs/:id, GET /operators, GET /production/summary, GET/POST /lots e GET /kpis (supabase/functions/erp-api/index.ts:87-96, grep inventory → 0). O exemplo de código ainda usa o domínio fictício api.fastgravacoes.com (:201). O botão 'Abrir no OpenAPI' continua sem onClick (:157-159). A chave ainda vem de VITE_MASTER_API_DISPLAY_KEY, pública no bundle (:27). A única mudança é a aba de logs, que trocou a lista fixa de eventos por uma mensagem fixa única ('Nenhuma atividade suspeita detectada nos últimos 7 dias.', :223-227) — ainda não lê nenhum log real.
  - Evidência: src/pages/MasterAPIPage.tsx:27 (apiKey de VITE_MASTER_API_DISPLAY_KEY); :35-39 (ENDPOINTS com /inventory e PATCH /machines/:id); :55 (DemoDataBadge); :90 ('12,482'); :94 ('42ms'); :98 ('ONLINE'); :157-159 (botão sem onClick); :201 (api.fastgravacoes.com); :223-227 (aba de logs fixa). supabase/functions/erp-api/index.ts:87-96 (endpoints reais, sem /inventory); `grep -c inventory supabase/functions/erp-api/index.ts` → 0. Rota: AppRoutes.tsx:264; menu: sidebarNavConfig.ts:102.
  - Fontes: achado antigo A1151
  - Verificação: revalidado: ainda vale
  - Depende do dono: sim
- **A0973** — parcial
  - Falta: A tabela `erp_api_keys` (RLS habilitada, policy 'Managers can manage API keys') agora existe e é usada pela edge function `erp-api`, corrigindo a parte 'não existe no banco' do achado antigo. Mas `MasterAPIPage.tsx` continua sem nenhuma chamada a `supabase` (zero ocorrências), mostra chave de `import.meta.env.VITE_MASTER_API_DISPLAY_KEY` (L27) e exemplo fixo com `Bearer sk_live_fast_XXXX`/`api.fastgravacoes.com` (L201-204), além de métricas inventadas ('Requisições (24h): 12,482' L90, 'Tempo Médio Resposta: 42ms' L94). Não há UI de emissão/rotação de chave ligada a `erp_api_keys`.
  - Evidência: docs/contexto/supabase/tables.md (linha `public.erp_api_keys`); supabase/functions/erp-api/index.ts (usa erp_api_keys); src/pages/MasterAPIPage.tsx:27,90,94,201-204; `grep supabase src/pages/MasterAPIPage.tsx` → 0 ocorrências
  - Fontes: achado antigo A0973
  - Verificação: revalidado: parcialmente corrigido
- **A1278** — fabricado
  - Falta: Parcialmente melhorado (agora exibe <DemoDataBadge/> ao lado do badge 'Sistemas Operantes'), mas o defeito de fundo continua: 'Requisições (24h): 12,482', 'Tempo Médio Resposta: 42ms' e badge 'ONLINE' continuam números/estado fixos no código, não lidos de métrica real. A lista ENDPOINTS ainda documenta 'GET /api/v1/inventory' e 'PATCH /api/v1/machines/:id', que não existem na edge function erp-api real (ela só expõe GET /machines, sem rota 'inventory' e sem PATCH em machines).
  - Evidência: src/pages/MasterAPIPage.tsx:35-40 ENDPOINTS array com 'GET /api/v1/inventory' e 'PATCH /api/v1/machines/:id'; :55 <DemoDataBadge/> adicionado; :90 '12,482'; :94 '42ms'; :98 badge 'ONLINE' fixo. Confronto real: supabase/functions/erp-api/index.ts:87-96 lista apenas jobs (GET/POST/PATCH), machines (GET), operators (GET), production/summary (GET), lots (GET/POST), kpis (GET) — sem 'inventory' e sem PATCH em machines; switch de rotas em :139-150 confirma (case 'machines' só trata GET). Rota /master-api em src/routes/AppRoutes.tsx:264. HEAD 70e63261c.
  - Fontes: achado antigo A1278
  - Verificação: revalidado: ainda vale
- **MasterAPIPage sem integração real com Supabase / endpoints inventados** — morto
  - Falta: Decisão de negócio pendente: ligar a página de fato ao erp-api real (consumindo supabase/functions/erp-api) e corrigir a documentação de endpoints, ou remover a página MasterAPIPage.
  - Evidência: src/pages/MasterAPIPage.tsx:36-39 (endpoints anunciados); supabase/functions/erp-api/index.ts:122-136 (rotas reais, diferentes). | src/pages/MasterAPIPage.tsx:1-40 (sem import supabase); supabase/functions/erp-api/index.ts:100-140 (roteamento real).
  - Fontes: auditorias-anteriores.md §3.5 l.373-374; §7 item 9
  - Verificação: 2/2 confirmaram
  - Depende do dono: sim
- **A0347** — parcial
  - Falta: Os summaries GET e POST de /functions/v1/bitrix24-sync em openapi-edge-functions.yaml ainda afirmam 'verify_jwt=true no gateway' (GET linha 197, POST linha 213-214: 'TODA chamada precisa de Bearer JWT válido'), mas o gateway real tem verify_jwt=false para essa function; a autenticação é feita pelo handler por action (webhook por segredo, push por JWT de usuário, demais ações por papel). O POST ainda declara security:[{bearerAuth:[]}] (linha 218) como obrigatório no nível da operação, o que também está incorreto para as actions webhook/oauth-*.
  - Evidência: docs/operacoes/openapi-edge-functions.yaml:192-220; supabase/config.toml:34-39 (verify_jwt=false, comentário explicando motivo); git show origin/contexto:docs/contexto/supabase/edge-functions.md linha 10 (bitrix24-sync verify_jwt='não')
  - Fontes: achado antigo A0347
  - Verificação: revalidado: ainda vale
- **A0348** — parcial
  - Falta: external-db-bridge em openapi-edge-functions.yaml:241-244 ainda só documenta summary+200, sem security, sem 400/403, embora o código continue com requireRole(admin,manager) (index.ts:210) e validação de match não-vazio (index.ts:239-246) e allowlist (index.ts:106,167). Mudança relevante desde o achado antigo: a própria doc agora rotula a function como 'órfã — ver REGISTRY.md' (confirmado por grep 'external-db-bridge' em src/ → vazio e por supabase/functions/REGISTRY.md e docs/estado/BALANCO-DOCS-2026-11-29.md:2120,3845, que já registram 'nenhum consumidor real'). Como função ainda ACTIVE e exposta, documentar 403/400 continua recomendável, mas o risco caiu por não ter chamador real no frontend hoje.
  - Evidência: docs/operacoes/openapi-edge-functions.yaml:241-244; supabase/functions/external-db-bridge/index.ts:106 (ALLOWED_TABLES), :167 (checagem allowlist), :210 (requireRole admin/manager), :239-246 (match não-vazio); grep -rl external-db-bridge src → vazio; docs/estado/BALANCO-DOCS-2026-11-29.md:2120,3845 ('órfã')
  - Fontes: achado antigo A0348
  - Verificação: revalidado: parcialmente corrigido
- **A0350** — parcial
  - Falta: OpenAPI (docs/operacoes/openapi-edge-functions.yaml:277-284 no HEAD atual) não declara security para send-email-report nem security-alert. security-alert: cronSecret obrigatório (failClosed), Bearer é só opcional para vincular identidade — Bearer que não resolve usuário não é rejeitado. send-email-report: cronSecret OU bearerAuth com papel coordinator/admin.
  - Evidência: docs/operacoes/openapi-edge-functions.yaml:277-284 (sem bloco `security:` nos dois endpoints, só 'responses'). security-alert/index.ts:15-16 (requireCronSecret failClosed=true) e :28-40 (Bearer opcional, authError/!user não bloqueia). send-email-report/index.ts:39 (isCron = !requireCronSecret failClosed) e :43-55 (authenticate + requireRole coordinator/admin quando não é cron).
  - Fontes: achado antigo A0350
  - Verificação: revalidado: ainda vale
- **A0346** — parcial
  - Falta: openapi-edge-functions.yaml:22 ainda descreve 'verify_jwt=true em todas, exceto csp-report', omitindo bitrix24-sync, que também tem verify_jwt=false (justificado em supabase/config.toml:35-37 pelo callback OAuth do Bitrix).
  - Evidência: docs/operacoes/openapi-edge-functions.yaml:22 (texto inalterado); supabase/config.toml:34-37 (bitrix24-sync verify_jwt=false); git show origin/contexto:docs/contexto/supabase/edge-functions.md linhas 10 e 18 → verify_jwt='não' só para bitrix24-sync e csp-report
  - Fontes: achado antigo A0346
  - Verificação: revalidado: ainda vale
- **Tirar o segredo do Bitrix da query string (?token=)** — ausente
  - Falta: Igual ao relatado: remover `url.searchParams.get('token')` dos dois pontos (linha 875 e 1000), manter só o header, e coordenar com o dono a reconfiguração do webhook no painel Bitrix antes do deploy.
  - Evidência: supabase/functions/bitrix24-sync/index.ts:875 `url.searchParams.get('token')` e :1000 `url.searchParams.get('token') || req.headers.get('x-webhook-secret')` | Linhas confirmadas via leitura direta do arquivo: 875 (`req.headers.get('x-bitrix-webhook-secret') || url.searchParams.get('token')`) e 1000 (`url.searchParams.get('token') || req.headers.get('x-webhook-secret')`) — note que são DOIS mecanismos de auth distintos e redundantes para a mesma action 'webhook' (um no gate geral linha 900-907, outro dentro do case 'webhook' linha 990-1006), o que é um indício de código morto/duplicado além do problema original.
  - Fontes: etapa 15 (A.2) — marcada [DONO] no plano
  - Verificação: 2/2 confirmaram
  - Depende do dono: sim
- **webhook-handler: unificar schema e remover duplicatas órfãs de validation.ts** — ausente
  - Falta: Igual ao relatado: schemas órfãos sem uso real, sem limite de tamanho em event/data.
  - Evidência: supabase/functions/_shared/validation.ts:3-19 ainda define os três schemas órfãos | grep -rn 'webhookPayloadSchema\|bitrix24DataSchema\|stripeDataSchema' supabase/functions/ --include='*.ts' | grep -v _shared/validation.ts → vazio.
  - Fontes: etapa 17 (A.3)
  - Verificação: 2/2 confirmaram
- **bitrix24-sync: parar de responder 200 em erro** — ausente
  - Falta: Igual ao relatado: nenhum dos caminhos de erro no switch seta status HTTP != 200; o Response final genérico não aceita status por branch.
  - Evidência: supabase/functions/bitrix24-sync/index.ts:1094 (save-mapping), :1113/:1144 (save/list erro), :1136 (delete-mapping campo faltante), :1163 (list erro), :1249 (token exchange falhou), :1268 (ação inválida) — nenhum passa status; linha 1274 confirma ausência de status no Response final | Trecho lido (sed -n '1090,1145p;1245,1280p') confirma literalmente: `result = { error: 'Missing required fields...' }; break;`, `result = { error: 'Erro ao salvar mapeamento' };`, `result = { error: 'Erro ao remover mapeamento' };`, `result = { error: 'Token exchange failed', ... };`, `result = { error: 'Invalid action', ...}` — nenhum tem status; o `return new Response(JSON.stringify(result), { headers: ... })` final não tem campo status.
  - Fontes: etapa 18 (A.3)
  - Verificação: 2/2 confirmaram
- **bitrix24-sync: schema Zod discriminatedUnion por ação** — ausente
  - Falta: Igual ao relatado.
  - Evidência: supabase/functions/bitrix24-sync/index.ts:1091-1096 e :1124-1138 | Mesmo trecho lido confirma: `const { mapping_type, source_key, target_key, priority: mappingPriority = 0 } = saveBody;` sem schema; `const { id: mappingId, ... } = deleteBody;` e uso direto em `.eq('id', mappingId)` sem validação de tipo.
  - Fontes: etapa 19 (A.3)
  - Verificação: 2/2 confirmaram
- **bitrix24-sync: schema Zod do payload de webhook do Bitrix** — ausente
  - Falta: Igual ao relatado: falta schema Zod para o payload do webhook Bitrix e checagem de tipo em FIELDS.ID.
  - Evidência: supabase/functions/bitrix24-sync/index.ts:1007-1008, :724-730 | Linhas lidas diretamente: 718-734 (handleBitrixWebhook) confirmam `const data = payload.data;` e `const dealId = data?.FIELDS?.ID;` sem any validação de tipo; linha 1008 confirmada em leitura anterior do bloco 990-1022.
  - Fontes: etapa 20 (A.3)
  - Verificação: 2/2 confirmaram
- **erp-api: JSON inválido deixa de ser 500** — ausente
  - Falta: Igual ao relatado.
  - Evidência: supabase/functions/erp-api/index.ts: POST handler em handleJobs (linha ~222) chama `await req.json()` direto; catch genérico do handler principal está em :154-169 | Leitura direta de supabase/functions/erp-api/index.ts linhas 140-230: catch genérico nas linhas 154-169, handleJobs POST com `await req.json()` na linha 225 sem catch dedicado.
  - Fontes: etapa 21 (A.3)
  - Verificação: 2/2 confirmaram
- **erp-api: limites de tamanho nos schemas de job/lote** — ausente
  - Falta: Igual ao relatado.
  - Evidência: supabase/functions/_shared/contracts.ts:30-44 e :65-71 | Trecho lido diretamente confirma ausência total de `.max()` nos dois schemas citados; apenas `external_ref` (linha 44) tem `.max(200)`, os demais campos de texto (order_number, client, product, notes, lot_number) não.
  - Fontes: etapa 22 (A.3)
  - Verificação: 2/2 confirmaram
- **erp-api: validar query params (status/date) e path (UUID)** — ausente
  - Falta: Igual ao relatado: validar status contra enum conhecido, date com regex/parse de data, e jobId/resourceId com regex UUID antes de qualquer .eq('id', ...).
  - Evidência: supabase/functions/erp-api/index.ts:187-195 (status/date sem validação) e :176-181 (jobId sem checagem) | index.ts:190 `const status = url.searchParams.get('status');` ... :204 `if (status) query = query.eq('status', status);`; :205 `if (date) query = query.eq('scheduled_date', date);`; :180-187 GET por id sem checagem de formato.
  - Fontes: etapa 23 (A.3)
  - Verificação: 2/2 confirmaram
- **erp-api: GET /jobs/:id inexistente deve ser 404, não 500** — ausente
  - Falta: Trocar .single() por .maybeSingle() e responder 404 quando data for null, como pedido originalmente.
  - Evidência: supabase/functions/erp-api/index.ts:175-180: `.select(...).eq('id', jobId).single(); if (error) throw error;` | index.ts:184-187: `.eq('id', jobId).single(); if (error) throw error; return jsonResponse(req, data);`
  - Fontes: etapa 24 (A.3)
  - Verificação: 2/2 confirmaram
- **erp-api: remover import não usado de ERPListResponseSchema** — ausente
  - Falta: Remover o import morto (linha 6) de contracts.ts.
  - Evidência: supabase/functions/erp-api/index.ts:1-9 (import) — `grep -n ERPListResponseSchema index.ts` só retorna a linha do import | `grep -n ERPListResponseSchema supabase/functions/erp-api/index.ts` → só linha 6.
  - Fontes: etapa 25 (A.3)
  - Verificação: 2/2 confirmaram
- **external-db-bridge: Zod no lugar da validação manual** — ausente
  - Falta: Substituir a validação manual por schema Zod, como nas etapas já feitas em contracts.ts/validation.ts para outras functions.
  - Evidência: supabase/functions/external-db-bridge/index.ts:132-174 (validateBridgeRequest) | grep -rln zod em supabase/functions/ não inclui external-db-bridge/index.ts.
  - Fontes: etapa 26 (A.3)
  - Verificação: 2/2 confirmaram
- **external-db-bridge: allowlist de colunas em match()** — ausente
  - Falta: Validar que as chaves de params.match pertencem a um allowlist de colunas da tabela antes de usar em .match().
  - Evidência: supabase/functions/external-db-bridge/index.ts:292 `.update(params?.data as any).match(params?.match as any)` e :299 `.delete().match(params?.match as any)` | index.ts:291-303 (update/delete).
  - Fontes: etapa 27 (A.3)
  - Verificação: 2/2 confirmaram
- **external-db-bridge: range em limit/offset e teto em data[]** — ausente
  - Falta: Clamp de limit/offset (min/max e Number.isFinite, como já feito em erp-api) e limite de itens em insert/upsert.data.
  - Evidência: supabase/functions/external-db-bridge/index.ts:275-277 (select) e trecho de insert/upsert sem teto visível | index.ts:275-277 (select) e :284-311 (insert/upsert sem teto).
  - Fontes: etapa 28 (A.3)
  - Verificação: 2/2 confirmaram
- **A0231** — parcial
  - Falta: supabase/functions/README.md ainda não corrigido: linhas 3-6 continuam dizendo que só `csp-report` roda com verify_jwt=false, sem citar `bitrix24-sync` (que também é false). A linha 37 continua descrevendo bitrix24-sync como 'user + hmac', mas o único HMAC real no arquivo (linhas 181-207) protege o state do OAuth CSRF, não o webhook do Bitrix — a verificação do webhook (linha 876) é comparação estática de string, não assinatura HMAC do payload.
  - Evidência: supabase/functions/README.md:3-6 (texto idêntico ao original, só exceção csp-report). README.md:37 `| bitrix24-sync | user + hmac | ...`. supabase/config.toml:34-39 `[functions.bitrix24-sync]` ... `verify_jwt = false`. supabase/functions/bitrix24-sync/index.ts:172-207 (HMAC só no state OAuth) e :876 (`provided !== BITRIX24_WEBHOOK_SECRET`, comparação estática). Snapshot `git show origin/contexto:docs/contexto/supabase/edge-functions.md` confirma bitrix24-sync com verify_jwt não ativo.
  - Fontes: achado antigo A0231
  - Verificação: revalidado: ainda vale
- **README.md (edge functions, linhas 3-5): afirma que todas as functions rodam com verify_jwt=true exceto csp-report — mas bitrix24-sync também tem verify_jwt=false em produção** — fabricado
  - Falta: Igual ao proposto pelo auditor: reescrever a frase de abertura (linhas 3-5) para citar as duas exceções (csp-report e bitrix24-sync) e adicionar a justificativa de bitrix24-sync (callback OAuth sem Bearer), coerente com o comentário já existente em config.toml:35-38.
  - Evidência: supabase/config.toml:34-39 declara explicitamente `[functions.bitrix24-sync]` com `verify_jwt = false` e comentário justificando (callback OAuth sem Bearer); README.md não menciona essa exceção em nenhum lugar do arquivo. | supabase/functions/README.md:37 (`| bitrix24-sync | user + hmac | ... |`) reforça a inconsistência: a tabela de camada-2 não avisa que a function nem passa pelo verify_jwt=true do gateway.
  - Fontes: supabase/functions/README.md:3-5
  - Verificação: 2/2 confirmaram
- **A0046** — parcial
  - Falta: CircuitBreaker/retryWithBackoff continuam definidos em src/lib mas sem nenhum consumidor real fora de lib/test; src/lib/edgeFunctionFetch.ts continua sem enviar x-request-id, embora _shared/logger.ts, cors.ts e validate.ts já tratem esse header; cliente ainda não respeita o Retry-After enviado por _shared/rateLimit.ts.
  - Evidência: grep -rl 'circuitBreaker|retryWithBackoff' src --include=*.ts --include=*.tsx | grep -v 'test|lib/' → vazio; src/lib/index.ts:13-14 (reexporta CircuitBreaker e retryWithBackoff); src/lib/edgeFunctionFetch.ts:12-24 (headers sem x-request-id); supabase/functions/_shared/rateLimit.ts:93 ('Retry-After': windowSeconds); supabase/functions/_shared/{logger.ts,cors.ts,validate.ts} tratam x-request-id
  - Fontes: achado antigo A0046
  - Verificação: revalidado: ainda vale
- **A1008** — parcial
  - Falta: 1) Substituir os valores hardcoded (requisições 24h, tempo de resposta, status do gateway) por dados reais vindos de uma fonte (ex.: tabela/edge function de métricas de API), com estados de loading/erro; 2) remover ou implementar de fato os endpoints listados em ENDPOINTS (hoje só texto estático, sem gateway real por trás); 3) decidir produto: se a página é só documentação/mock proposital, remover o badge 'Sistemas Operantes' (que contradiz o DemoDataBadge) para não insinuar que há um gateway real funcionando — arquivo src/pages/MasterAPIPage.tsx.
  - Evidência: src/routes/AppRoutes.tsx:264 (rota); src/components/layout/sidebar/sidebarNavConfig.ts:102 (menu); src/pages/MasterAPIPage.tsx:22,55 (DemoDataBadge importado/renderizado) e :35-40,90,94,98,201,204 (dados hardcoded/mock); src/components/ui/demo-data-badge.tsx:4 (comentário 'dados simulados, não de produção')
  - Fontes: achado antigo A1008
  - Verificação: contraprova derrubou o "corrigido"
- **A1295** — parcial
  - Falta: VAPID_PUBLIC_KEY/VAPID_PRIVATE_KEY/VAPID_SUBJECT agora existem em produção (snapshot de hoje lista 12 secrets, vs. 9 na auditoria antiga), então push agora pode funcionar. Mas RESEND_API_KEY (ainda lida em 6 funções), LOVABLE_API_KEY (technical-assistant, ml-predictions), BITRIX24_* (bitrix24-sync), WEBHOOK_API_KEY, CRON_API_KEY, BACKUP_API_KEY, WEBHOOK_SECRET_<SOURCE>, SENTRY_DSN, APP_URL/PUBLIC_URL/APP_VERSION, EXTRA_ALLOWED_ORIGINS continuam fora da lista de secrets de produção. Efeito segue o mesmo para essas integrações: email não sai, assistente técnico/ML falham, backup-scheduler devolve 401, webhook-handler devolve 401.
  - Evidência: `git show origin/contexto:docs/contexto/supabase/edge-functions.md` seção Secrets: 12 nomes, incluindo agora VAPID_PUBLIC_KEY/VAPID_PRIVATE_KEY/VAPID_SUBJECT, mas sem RESEND_API_KEY/LOVABLE_API_KEY/BITRIX24_*/BACKUP_API_KEY/WEBHOOK_*; supabase/functions/technical-assistant/index.ts:472 'LOVABLE_API_KEY is not configured'; supabase/functions/ml-predictions/index.ts:17,22; supabase/functions/send-email-report/index.ts:30,392,399; supabase/functions/backup-scheduler/index.ts:42,45,52 (401 sem BACKUP_API_KEY); supabase/functions/webhook-handler/index.ts:69 (WEBHOOK_SECRET_<SOURCE>); supabase/functions/bitrix24-sync/index.ts (BITRIX24_*)
  - Fontes: achado antigo A1295
  - Verificação: revalidado: parcialmente corrigido
  - Depende do dono: sim
- **A1033** — parcial
  - Falta: VAPID_* (VAPID_PRIVATE_KEY, VAPID_PUBLIC_KEY, VAPID_SUBJECT) já existem como secrets na produção hoje (corrigido desde o commit antigo, ver commit 2a1a4337 'fix: ativa notificações push reais (par VAPID configurado)', 2026-11-22, posterior ao a3d0c08 de 2026-11-19). Mas BITRIX24_WEBHOOK_URL/CLIENT_ID/CLIENT_SECRET/ACCESS_TOKEN/REFRESH_TOKEN/WEBHOOK_SECRET/DOMAIN/WEBHOOK_TOKEN, RESEND_API_KEY e LOVABLE_API_KEY continuam usados no código e ausentes na lista de secrets de produção — não há o que rotacionar, há o que cadastrar.
  - Evidência: git show origin/contexto:docs/contexto/supabase/edge-functions.md:42-57 (lista completa de 13 secrets: CRON_SECRET, CSP_REPORT_ALLOWED_HOSTS, SUPABASE_* padrão, VAPID_PRIVATE_KEY, VAPID_PUBLIC_KEY, VAPID_SUBJECT — nenhum BITRIX24_*, RESEND_API_KEY, LOVABLE_API_KEY); uso: supabase/functions/bitrix24-sync/index.ts:7-20,993; supabase/functions/tpm-notifications/index.ts:66; supabase/functions/ml-predictions/index.ts:17; supabase/functions/technical-assistant/index.ts:469
  - Fontes: achado antigo A1033
  - Verificação: revalidado: parcialmente corrigido
  - Depende do dono: sim
- **A1177** — morto
  - Falta: IntegrationsService, ReportsService, MaintenanceService, OperatorsService e TraceabilityService continuam só reexportados pelos barrels de feature, sem chamador de método em código de produção.
  - Evidência: grep -rn '\bIntegrationsService\b|\bReportsService\b|\bMaintenanceService\b|\bOperatorsService\b|\bTraceabilityService\b' src tests supabase (excl. *.test.*) só retorna as linhas de definição: integrationsService.ts:3, reportsService.ts:3, traceabilityService.ts:3, operatorsService.ts:3, maintenanceService.ts:3.
  - Fontes: achado antigo A1177
  - Verificação: revalidado: ainda vale
- **A1156** — parcial
  - Falta: O bug do gráfico zerado foi corrigido: aggregateScenarioResults agora agrupa por scenarioBaseId (não mais por scenarioId com Date.now(), src/lib/simulation.ts:184-189), então os resultados batem com os cenários base. Ainda restam: (1) a rota /simulation continua inalcançável pela UI — só existe o rótulo de breadcrumb (Breadcrumbs.tsx:99) e a Route (AppRoutes.tsx:269), sem item de menu, sidebar, paleta ou link; (2) cada execução ainda dispara até 1000 chamadas reais a supabase.functions.invoke('webhook-handler') (simulation.ts:117) contra a função ACTIVE em produção (snapshot edge-functions.md: 'webhook-handler | ACTIVE | 326 | sim') com verify_jwt=true (supabase/config.toml:122-123), usando assinaturas falsas 'sim-'+uuid e payloads de fuzz de até 50KB; (3) stats.p95Latency ainda chama results.sort() mutando o array de state no lugar (src/pages/SimulationDashboard.tsx:39).
  - Evidência: src/lib/simulation.ts:184-189 (aggregateScenarioResults por scenarioBaseId — CORRIGIDO); :77,:85 (ids com Date.now() continuam, mas não mais usados para agregação); :117 (supabase.functions.invoke('webhook-handler')); src/pages/SimulationDashboard.tsx:39 (results.sort() mutando state). `grep -n simulation src/components/layout/sidebar/sidebarNavConfig.ts` → 0 ocorrências (sem item de menu). git show origin/contexto:docs/contexto/supabase/edge-functions.md → 'webhook-handler | ACTIVE | 326 | sim'. supabase/config.toml:122-123 → [functions.webhook-handler] verify_jwt = true.
  - Fontes: achado antigo A1156
  - Verificação: revalidado: parcialmente corrigido
  - Depende do dono: sim
- **A1364** — fabricado
  - Falta: IntegrationHub ainda mostra ERP API como status:'connected' com lastSync:new Date() fixo (hardcoded, não reflete integração real); SettingsBackupTab ainda mostra Bitrix24 e Resend como 'Configurar' e Lovable Cloud como 'Conectado', todos hardcoded no array do componente
  - Evidência: src/components/integrations/IntegrationHub.tsx:38,42,44 (id:'erp', status:'connected', lastSync:new Date()); src/components/settings/SettingsBackupTab.tsx:31-33 (array fixo com status 'Conectado'/'Configurar')
  - Fontes: achado antigo A1364
  - Verificação: revalidado: ainda vale
- **A0386** — parcial
  - Falta: Mesma correção de A0385: mover undo (KanbanBoard.tsx:186) e bulk rework (KanbanBoard.tsx:231) para jobsService.updateStatus, único ponto que dispara edgeFunctionFetch('bitrix24-sync?action=push') (jobsService.ts:220,226-230).
  - Evidência: src/features/jobs/services/jobsService.ts:177-230 (updateStatus chama this.syncToBitrix24 na linha 220; update() em :152-175 não chama); src/pages/KanbanBoard.tsx:186,231 (ainda usam update() direto)
  - Fontes: achado antigo A0386
  - Verificação: contraprova derrubou o "corrigido"
- **A1297** — parcial
  - Falta: processStripeWebhook continua um stub: só loga o evento e devolve processed:false/status 'logged_only' com detail 'Stripe checkout handler not yet implemented'. Não há cliente Stripe nem secret WEBHOOK_SECRET_STRIPE em produção (ausente da lista de 12 secrets). O simulador de webhooks na UI continua oferecendo o cenário 'Stripe: Checkout Concluído' como se fosse real.
  - Evidência: supabase/functions/webhook-handler/index.ts:193-204 (processStripeWebhook, detail 'Stripe checkout handler not yet implemented'); src/lib/simulation.ts:34 'Stripe: Checkout Concluído'; `git show origin/contexto:docs/contexto/supabase/edge-functions.md` sem WEBHOOK_SECRET_STRIPE
  - Fontes: achado antigo A1297
  - Verificação: revalidado: ainda vale
  - Depende do dono: sim
- **A1298** — ausente
  - Falta: Nenhuma função ou componente usa Twilio (0 ocorrências em src/ e supabase/functions/), mas .env.example e vercel-deploy.md continuam citando TWILIO_* como secret de edge function esperado. Documentação e código continuam divergentes.
  - Evidência: `grep -rniE twilio src supabase/functions` → 0 ocorrências; .env.example:18 'Edge Functions: RESEND_API_KEY, TWILIO_*'; docs/agentes/vercel-deploy.md:61 'Server/edge (nunca VITE_*): BITRIX24_*, RESEND_API_KEY, TWILIO_*'
  - Fontes: achado antigo A1298
  - Verificação: revalidado: ainda vale
  - Depende do dono: sim
- **A0230** — ausente
  - Falta: No HEAD atual (70e63261) o bug persiste nas mesmas linhas: bitrix24-sync/index.ts:876 e :1001 comparam segredo/token com `!==` (não é tempo constante). A função timingSafeEqual() já existe em supabase/functions/_shared/auth.ts:293-302 (usada em outro fluxo de assinatura, linha ~272 do mesmo arquivo), mas bitrix24-sync/index.ts não a importa nem a usa — falta só trocar as 3 comparações por ela.
  - Evidência: grep -n "!==" supabase/functions/bitrix24-sync/index.ts → linha 208 `if (sig !== expectedHex) return false;` (compara assinatura HMAC do state OAuth, não do webhook), linha 876 `if (provided !== BITRIX24_WEBHOOK_SECRET)`, linha 1001 `if (providedToken !== webhookToken)`. grep timingSafeEqual supabase/functions/bitrix24-sync/index.ts → 0 ocorrências. supabase/functions/_shared/auth.ts:293 define `export function timingSafeEqual(a,b)`.
  - Fontes: achado antigo A0230
  - Verificação: revalidado: ainda vale
- **A1367** — parcial
  - Falta: webhook-handler continua retornando processed:false/status:'logged_only' para todas as sources (o próprio código diz 'o mapeamento Bitrix24 → jobs roda em bitrix24-sync?action=webhook'); exige WEBHOOK_SECRET_<SOURCE> que não existe nos secrets de produção; único chamador no repo continua sendo a simulação em src/lib/simulation.ts com assinatura falsa
  - Evidência: supabase/functions/webhook-handler/index.ts:69 (WEBHOOK_SECRET_ + source.toUpperCase()), :175,186-187,198-199 (logged_only/processed:false); src/lib/simulation.ts:117-120 (invoke com 'x-webhook-signature':'sim-'+crypto.randomUUID()); git show origin/contexto:docs/contexto/supabase/edge-functions.md seção Secrets sem WEBHOOK_SECRET_*; grep 'webhook-handler' src → só simulation.ts e o teste
  - Fontes: achado antigo A1367
  - Verificação: revalidado: ainda vale
  - Depende do dono: sim
- **A1203** — parcial
  - Falta: Nenhum WEBHOOK_SECRET_BITRIX24/STRIPE/EXTERNAL_SYSTEM existe nos secrets reais de hoje, então qualquer chamada ainda recebe 401 'Webhook source not configured' (index.ts:72) antes da lógica de negócio. Stripe continua stub ('Stripe checkout handler not yet implemented', index.ts:201), Bitrix24 continua só 'logged_only' (index.ts:175-199) e redireciona para bitrix24-sync, e o default ainda devolve processed:true (index.ts:117) mesmo sem processar nada. Não foi trocado o HMAC manual pelo helper _shared/auth.verifyWebhook.
  - Evidência: supabase/functions/webhook-handler/index.ts:72 (401 Webhook source not configured), :117 (processed: true default), :175,187,199 (logged_only), :201 (Stripe checkout handler not yet implemented). git show origin/contexto:docs/contexto/supabase/edge-functions.md (secrets sem WEBHOOK_SECRET_*; webhook-handler ACTIVE v326).
  - Fontes: achado antigo A1203
  - Verificação: revalidado: ainda vale
  - Depende do dono: sim
- **A0638** — parcial
  - Falta: A caracterização '2 linhas' do achado antigo está obsoleta: supabase/functions/webhook-handler/index.ts tem hoje 205 linhas, com validação de assinatura (`x-webhook-signature`), rate limit real via `checkRateLimit` (120/min por IP, supabase/functions/webhook-handler/index.ts:23-34) e contratos Zod (_shared/contracts.ts). Porém o único chamador ainda localizado no código é o simulador: src/lib/simulation.ts:117 (`supabase.functions.invoke('webhook-handler', ...)`), acionado pela página src/pages/SimulationDashboard.tsx. Não há evidência no repo de um provedor externo real (bitrix24/stripe/iot) efetivamente configurado para postar nesse endpoint fora do simulador.
  - Evidência: supabase/functions/webhook-handler/index.ts (205 linhas; assinatura em torno da função handler, rate limit linhas 23-34); src/lib/simulation.ts:117; src/pages/SimulationDashboard.tsx
  - Fontes: achado antigo A0638
  - Verificação: revalidado: parcialmente corrigido

<a id="a14-relatorios-exportacao"></a>
## A.14. Relatórios e exportação (33 pendências)

- **Eficiência fixa de 95% no BI e no CSV exportado** — fabricado
  - Falta: Remover `efficiency: '95%'` de periodJobsList, além de avgEfficiency '95%' e lossImpact (×15) fixos. O CSV exporta todas as chaves escalares de periodJobsList, então a coluna efficiency=95% vai para a planilha. Se o dono quiser o custo por perda, o valor deve vir de business_config.
  - Evidência: src/pages/BIDashboard.tsx:168 `avgEfficiency: '95%',`; :169 `lossImpact: periodLostPieces * 15,`; :175 `periodJobsList: filteredJobs.map(j => ({ ...j, efficiency: '95%' } as BIJob))`; src/features/admin/hooks/useBIExport.ts:45 `const listAll = (biMetrics.periodJobsList || [])` e :65-75 exporta todas
  - Fontes: docs/qa/04-PLANO.md:1425 Etapa 071 (UI-13)
- **Relatório por e-mail agregado no banco** — ausente
  - Falta: Criar uma migration com uma função SECURITY DEFINER que agregue os totais por período e filtros e chamá-la em send-email-report. Avaliar metrics-collector e excel-export. É DDL em produção, então exige aprovação do dono.
  - Evidência: supabase/functions/send-email-report/index.ts:134-151 faz select de jobs sem limit/range e soma em memória. Não há .rpc() no arquivo (grep). project-config max_rows 1000; stats.md:25 mostra jobs com ~550 linhas.
  - Fontes: docs/qa/04-PLANO.md:2591 (Etapa 134, EDG-11)
- **Gravação idempotente em daily_summaries no send-email-report** — ausente
  - Falta: Trocar o insert por upsert com onConflict (date, summary_type), como em daily-maintenance-summary, e registrar o erro.
  - Evidência: send-email-report/index.ts:368-379 faz 'await supabase.from('daily_summaries').insert({...})' sem onConflict e sem checar o erro.
  - Fontes: docs/qa/04-PLANO.md:2629 (Etapa 136, EDG-13)
- **Exportação do painel de KPIs com dados reais** — ausente
  - Falta: Expor a lista de OS do período em useKPIs e passá-la para useBIExport no lugar de [].
  - Evidência: src/pages/KPIDashboard.tsx:57 ainda tem `useBIExport({ periodJobsList: [] })`. src/features/admin/hooks/useBIExport.ts:45 e :96 usam `biMetrics.periodJobsList || []`.
  - Fontes: docs/qa/04-PLANO.md:3788 (Etapa 193, FUN-03)
- **Templates de relatório e presets com gestão** — ausente
  - Falta: Falta excluir e renomear report_templates (o Trash2 continua importado e sem uso). Falta atualizar preset existente, seja com update ou com upsert por nome, no useDashboardPresets.
  - Evidência: src/pages/ReportBuilderPage.tsx:25 importa Trash2 e é a única ocorrência no arquivo; :100 faz select e :115-116 insert em report_templates; não há update nem delete em src. src/features/admin/hooks/useDashboardPresets.ts:40 faz insert e :63-67 deletePreset; não tem update nem upsert.
  - Fontes: docs/plano-190-etapas-261122.md:1140 (etapa 169)
- **Painel de navegação no docs/ atualizado por rotina** — ausente
  - Falta: Falta criar docs/relatorios/navegacao-<AAMM>.md, manual ou por workflow_dispatch, com voltas por sessão, top 5 de fallback, de retrocesso e de 404, e abandono por etapa. Depende dos KPIs 146-153, que não existem.
  - Evidência: ls docs/relatorios → No such file or directory; nenhum workflow em .github/workflows gera relatório de navegação (lista: automation-local, branch-hygiene-audit, ci, contexto, db-admin, dependency-review, deploy, graphify, inventario-estado-semanal, migration-repair, settings-guard, visual-baselines)
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1359 (etapa 154)
- **Relatório com link de volta ao recorte** — ausente
  - Falta: Guardar o search de origem no relatório e oferecer 'Ver dados na tela'. Falta o e2e.
  - Evidência: Grep por 'search|location|origin|Ver dados|navigate' em src/pages/ReportBuilderPage.tsx: nenhum resultado. Rota em AppRoutes.tsx:219.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1691 (etapa 195)
- **Impressão sem chrome de navegação** — ausente
  - Falta: Criar um @media print global que esconda sidebar, barras fixas, FAB e toasts e imprima o título da página. Hoje 'no-export' só é usado por DashboardExport via JS. Falta page.pdf() no Playwright.
  - Evidência: Grep por '@media print' em src/*.css: só src/components/calendar/calendar-print.css:2. 'print:hidden' aparece só em calendar/MobileFAB.tsx:26 e DailyCalendar.tsx:241. A classe 'no-export' é consumida só por src/components/dashboard/DashboardExport.tsx:24 e 56 (querySelectorAll).
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1699 (etapa 196)

### Achados da rodada de continuação (15 trechos novos + revalidação dos 1.384 achados herdados)

- **send-email-report calcula estatísticas sobre jobs truncados, sem limit/paginação** — ausente
  - Falta: Igual ao achado: falta paginação/limite explícito e aviso de truncamento pelo teto padrão do PostgREST.
  - Evidência: supabase/functions/send-email-report/index.ts:133-167 — código idêntico ao citado no achado original. | supabase/functions/send-email-report/index.ts:133-166 lido nesta sessão, idêntico ao descrito no achado.
  - Fontes: 03-ACHADOS.md:391-399 (EDG-11)
  - Verificação: 2/2 confirmaram
- **A0209** — nao_verificavel
  - Falta: Medir a cobertura dos 5 módulos de exportação (calendarExports, excelExport, oeeExport, pdfExport, spcExport) e confirmar ≥70%. Os testes existem; sem suíte executável nesta sessão não há como medir o percentual real.
  - Evidência: ls src/lib | grep -i export (HEAD 70e63261): calendarExports.ts/.test.ts, excelExport.ts/.test.ts, oeeExport.ts/.test.ts, pdfExport.ts/.test.ts, spcExport.ts/.test.ts — os 5 pares arquivo+teste continuam presentes. Sem relatório de cobertura por arquivo em docs/estado/ para esses módulos.
  - Fontes: achado antigo A0209
  - Verificação: revalidado: ainda vale
- **/code-quality com métricas hardcoded (desatualizadas)** — ausente
  - Falta: Nenhuma correção identificada; valores continuam hardcoded nas mesmas linhas.
  - Evidência: src/features/admin/hooks/useCodeQualityMetrics.ts:159-160 `totalPages: 30, edgeFunctions: 18`; `find src/pages -maxdepth 1 -name '*.tsx' | wc -l` = 63; `find supabase/functions -maxdepth 1 -type d | wc -l` = 34 (descontando a pasta raiz). | src/features/admin/hooks/useCodeQualityMetrics.ts:159-160.
  - Fontes: auditorias-anteriores.md §3.4 l.343; §7 item 10; §3.5 (D10 item 1)
  - Verificação: 2/2 confirmaram
- **A0372** — morto
  - Falta: Mesma lacuna: excel-export segue deployada e órfã; o front continua gerando Excel no client via src/lib/excelExport.ts (usado em src/pages/ExecutiveDashboard.tsx), sem nenhuma chamada a supabase.functions.invoke('excel-export'). Falta a mesma decisão de manter (REGISTRY.md:98 já documenta 'manter por ora') ou remover.
  - Evidência: supabase/functions/REGISTRY.md:42 e :98; src/lib/excelExport.ts (sem 'invoke' nem string 'excel-export' no arquivo); grep -rln 'excelExport' src → src/lib/excelExport.test.ts e src/pages/ExecutiveDashboard.tsx; grep -rln 'excel-export' src supabase/migrations scripts .github → só scripts/audit/baseline.json; git show origin/contexto:docs/contexto/supabase/edge-functions.md linha 21 → ACTIVE 324.
  - Fontes: achado antigo A0372
  - Verificação: revalidado: ainda vale
  - Depende do dono: sim
- **A1214** — morto
  - Falta: excel-export continua sem chamador em src/ e continua devolvendo text/csv (não xlsx) apesar do nome. REGISTRY.md mantém a mesma ressalva ('Manter por ora — pode ser chamada por script/ERP externo').
  - Evidência: grep -rn "excel-export" src/ → 0; supabase/functions/excel-export/index.ts:116 e :143 ('Content-Type': 'text/csv'), :144 (filename ...csv); supabase/functions/REGISTRY.md:98.
  - Fontes: achado antigo A1214
  - Verificação: revalidado: ainda vale
- **A0752** — morto
  - Falta: Edge Function `excel-export` continua ACTIVE em produção sem nenhum chamador no frontend.
  - Evidência: supabase/functions/excel-export/index.ts existe; grep 'excel-export' em src/ → 0; snapshot `docs/contexto/supabase/edge-functions.md:21` lista `excel-export | ACTIVE`.
  - Fontes: achado antigo A0752
  - Verificação: revalidado: ainda vale
  - Depende do dono: sim
- **A0654** — morto
  - Falta: Zero chamadores em src/ e nenhum cron real no snapshot de hoje (mesmo tendo auth/requireRole implementados, nada no frontend invoca a função).
  - Evidência: grep "send-email-report" em src/ → 0 resultados; supabase/functions/send-email-report/index.ts:4-5,39,55 (authenticate/requireRole prontos mas sem caller); origin/contexto:docs/contexto/supabase/cron.md (sem entrada para send-email-report)
  - Fontes: achado antigo A0654
  - Verificação: revalidado: ainda vale
  - Depende do dono: sim
- **A0648** — morto
  - Falta: `excel-export` continua ACTIVE no snapshot, implementada (whitelist de tabelas, auth, etc.) mas sem nenhum caller em `src/`.
  - Evidência: `supabase/functions/excel-export/index.ts:1-20`; `grep -rn "excel-export" src/` → vazio; `docs/contexto/supabase/edge-functions.md` lista `excel-export | ... | ACTIVE`
  - Fontes: achado antigo A0648
  - Verificação: revalidado: ainda vale
- **A1359** — morto
  - Falta: excel-export continua sem nenhuma chamada no front (grep 'excel-export' em src → vazio; exportações Excel continuam client-side). pdf-generator continua só sendo chamado com type 'maintenance-report' (ExecutionDetailsModal.tsx:147-157); 'job-report' e 'quality-report' continuam definidos em ALLOWED_TYPES e no switch (pdf-generator/index.ts:71-86) mas sem nenhum caller que os use — dead code idêntico ao achado original.
  - Evidência: grep -rln 'excel-export' src → vazio; grep -rn 'pdf-generator' src → só src/features/maintenance/components/ExecutionDetailsModal.tsx:147; sed ExecutionDetailsModal.tsx:143-159 (type:'maintenance-report' fixo); supabase/functions/pdf-generator/index.ts:71 (ALLOWED_TYPES=[job-report,quality-report,maintenance-report]), :83,86 (cases job-report/quality-report sem chamador)
  - Fontes: achado antigo A1359
  - Verificação: revalidado: ainda vale
  - Depende do dono: sim
- **Etapa 35 — excel-export: allowlist de colunas por tabela** — parcial
  - Falta: Igual ao reportado: falta allowlist de colunas por tabela, limite de tamanho no array columns, e validação de tipo do valor de filtro.
  - Evidência: supabase/functions/excel-export/index.ts:8-18,72-99 (allowlist de tabela existe, allowlist de coluna por tabela não) | supabase/functions/excel-export/index.ts:9-19 (ALLOWED_TABLES), :71-80 (COLUMN_RE para columns), :86 (EXPORT_ROW_LIMIT), :96-101 (filtro sem checagem de tipo do value)
  - Fontes: docs/plano-190-etapas-261122.md:286-290
  - Verificação: 2/2 confirmaram
- **Etapa 36 — pdf-generator: Zod e parar de ecoar o payload** — parcial
  - Falta: Falta Zod/schema por tipo (confirmado); o eco do payload bruto ocorre em generateJobReport e generateQualityReport (confirmado), mas NÃO em generateMaintenanceReport, que sanitiza campo a campo — corrigir a evidência para não incluir essa terceira função como exemplo de eco.
  - Evidência: supabase/functions/pdf-generator/index.ts:69-74 (allowlist sem Zod), :117 e análogos em generateQualityReport/generateMaintenanceReport (eco do payload) | supabase/functions/pdf-generator/index.ts:69-71 (ALLOWED_TYPES sem Zod), :114 e :119 (JSON.stringify(data) em generateJobReport/generateQualityReport), :122-186 (generateMaintenanceReport usa sanitizeText por campo, sem JSON.stringify(data) — grep 'JSON.stringify(data' no arquivo = só linhas 114 e 119)
  - Fontes: docs/plano-190-etapas-261122.md:292-296
  - Verificação: 1/2 confirmaram
- **A0467** — morto
  - Falta: Continua sem chamador em `src/`; o front usa geração client-side (`src/lib/excelExport.ts`). O próprio REGISTRY.md do repo confirma: "órfã — frontend usa src/lib/excelExport.ts (geração client-side); esta function não tem chamador".
  - Evidência: grep -rn "excel-export" src/ sem resultado de chamada; supabase/functions/REGISTRY.md:42 "excel-export | **órfã** — frontend usa `src/lib/excelExport.ts` ... esta function não tem chamador"
  - Fontes: achado antigo A0467
  - Verificação: revalidado: ainda vale
- **A0044** — parcial
  - Falta: excel-export (ACTIVE v319) continua sem chamador no frontend, que usa src/lib/excelExport.ts no cliente; image-optimizer (ACTIVE v303) continua stub retornando 501; export de PDF via supabase.functions.invoke('pdf-generator') e signed URL de 30 dias continuam como estavam.
  - Evidência: grep -rlnE 'excel-export|image-optimizer' src scripts .github tests → só scripts/audit/baseline.json; supabase/functions/image-optimizer/index.ts:1-22 (comentário 'STUB' e Response status 501); src/pages/ExecutiveDashboard.tsx usa src/lib/excelExport.ts (client-side); src/features/maintenance/components/ExecutionDetailsModal.tsx:147 invoke('pdf-generator'); src/features/packaging/services/packagingService.ts:208 createSignedUrl(path, 60*60*24*30); git show origin/contexto:docs/contexto/supabase/edge-functions.md → excel-export ACTIVE v319, image-optimizer ACTIVE v303
  - Fontes: achado antigo A0044
  - Verificação: revalidado: ainda vale
- **A0427** — ausente
  - Falta: downloadReport('excel') continua stub (apenas logger.debug, nenhum arquivo é gerado) e a UI dispara toast.success de sucesso de forma incondicional mesmo assim.
  - Evidência: src/features/production/hooks/useOEE.ts:532-536 (downloadReport = async (format) => { logger.debug(...) }, comentário '// Basic implementation'); src/pages/OEEDashboard.tsx:213-215 (chama downloadReport(reportFormat) e em seguida toast.success(t('common.reportExported', ...)) sem checar resultado).
  - Fontes: achado antigo A0427
  - Verificação: revalidado: ainda vale
- **A1124** — parcial
  - Falta: visualizer e mermaid lazy continuam ok (vite.config.ts:5,33,103,145), mas os exports PDF/Excel/ZIP seguem no cliente — src/lib/excel.ts, pdfExport.ts, oeeExport.ts, spcExport.ts, calendarExports.ts e outros 14 arquivos usam exceljs/jspdf/html2canvas direto no browser. A função excel-export (supabase/functions/excel-export/index.ts) continua sem nenhum chamador: `grep -rn "'excel-export'" src supabase` só acha o próprio arquivo da function.
  - Evidência: vite.config.ts:5,33,103,145; grep -rln "exceljs\|jspdf\|html2canvas" src --include="*.ts*" → 19 arquivos; grep -rn "excel-export" src supabase --include="*.ts*" → só supabase/functions/excel-export/index.ts:26 (log interno, sem invoke)
  - Fontes: achado antigo A1124
  - Verificação: revalidado: ainda vale
- **A0751** — morto
  - Falta: src/lib/oeeExport.ts continua sem chamador fora dos testes (src/test/exportRegression.test.ts, exportSimulation.test.ts, src/lib/oeeExport.test.ts) e segue usando o padrão `doc.autoTable(...)` via import de efeito colateral (`import 'jspdf-autotable'`), mesmo com o pacote já em jspdf@^4.2.1 / jspdf-autotable@^5.0.9 (package.json:116-117), cuja API recomendada é a função `autoTable(doc, opts)`. Não foi possível confirmar em runtime se o plugin ainda se anexa ao prototype nessas versões (sem node_modules instalado) — o código-fonte não muda isso.
  - Evidência: src/lib/oeeExport.ts:1-2,46 (`import 'jspdf-autotable'` + `doc.autoTable({...})`); grep 'oeeExport' em src/ fora de *.test.* → 0 chamadores; package.json:116-117.
  - Fontes: achado antigo A0751
  - Verificação: revalidado: ainda vale
- **A0763** — parcial
  - Falta: `pdf-generator` está integrado (chamado em `ExecutionDetailsModal.tsx:147` com dados reais de execução/máquina/ficha). `excel-export` e `image-optimizer` continuam órfãs — o próprio `supabase/functions/REGISTRY.md` confirma: excel-export sem chamador (frontend usa `src/lib/excelExport.ts` client-side) e image-optimizer é stub que sempre responde 501 por design. Decisão de manter/remover as duas é de negócio (REGISTRY.md linha 98: "pode ser chamada por script/ERP externo").
  - Evidência: src/features/maintenance/components/ExecutionDetailsModal.tsx:147-157 (pdf-generator OK); supabase/functions/REGISTRY.md:42,46,98,102; supabase/functions/image-optimizer/index.ts:15 (501 fixo); grep 'excel-export|image-optimizer' em src/ → 0 chamadas
  - Fontes: achado antigo A0763
  - Verificação: revalidado: parcialmente corrigido
  - Depende do dono: sim
- **A0313** — parcial
  - Falta: Mesmo descompasso: a edge pdf-generator continua respondendo texto plano (não PDF binário) e o PDF real só existe porque o modal converte client-side com jsPDF. Falta corrigir a documentação para refletir isso (ou implementar PDF server-side).
  - Evidência: supabase/functions/pdf-generator/index.ts:14-16 comentário 'NÃO gera PDFs binários hoje'; :98,100 `Content-Type: text/plain; charset=utf-8` e `filename="...txt"`; src/features/maintenance/components/ExecutionDetailsModal.tsx:147 `supabase.functions.invoke('pdf-generator'`, :163-166 comentário + `import jsPDF`, :179 `doc.save(...)`; supabase/config.toml:92 `[functions.pdf-generator]`; origin/contexto:docs/contexto/supabase/edge-functions.md:29 `pdf-generator | ACTIVE | 319`.
  - Fontes: achado antigo A0313
  - Verificação: revalidado: ainda vale
- **A0468** — parcial
  - Falta: A função continua devolvendo `Content-Type: text/plain`, não PDF binário; o próprio código documenta a limitação ("esta função NÃO gera PDFs binários hoje") e recomenda implementar com `pdf-lib`.
  - Evidência: supabase/functions/pdf-generator/index.ts:15-16 (comentário "esta função NÃO gera PDFs binários hoje... respondemos honestamente como text/plain"); linha 98 `"Content-Type": "text/plain; charset=utf-8"`
  - Fontes: achado antigo A0468
  - Verificação: revalidado: ainda vale
- **A1081** — parcial
  - Falta: pdf-generator continua devolvendo texto plano (Content-Type text/plain), não PDF binário; o próprio código agora documenta isso explicitamente como limitação conhecida ('esta função NÃO gera PDFs binários hoje'). PDF real continua montado no cliente via jsPDF em ~15 arquivos de src/ (ex.: src/lib/pdfExport.ts, src/lib/oeeExport.ts).
  - Evidência: supabase/functions/pdf-generator/index.ts:14-18 (comentário) e :98 ('Content-Type': 'text/plain; charset=utf-8'); grep 'jsPDF' em src/lib/pdfExport.ts, src/lib/oeeExport.ts, src/lib/spcExport.ts, src/lib/shiftReportPdf.ts, src/lib/calendarExports.ts, src/lib/productivityReport.ts, src/pages/ReportBuilderPage.tsx, entre outros
  - Fontes: achado antigo A1081
  - Verificação: revalidado: ainda vale
- **pdf-generator retorna text/plain em vez de PDF real** — parcial
  - Falta: Nada novo a corrigir na descrição; o item permanece exatamente como descrito — a edge function ainda não gera PDF binário real.
  - Evidência: supabase/functions/pdf-generator/index.ts:7-10 (content-type text/plain). | supabase/functions/pdf-generator/index.ts:14-17,98; src/features/maintenance/components/ExecutionDetailsModal.tsx:147,163-166.
  - Fontes: auditorias-anteriores.md §3.3 l.337; §6 B19
  - Verificação: 2/2 confirmaram
- **A0454** — ausente
  - Falta: `ReportBuilderPage.tsx` continua sem qualquer UI ou chamada de agendamento por e-mail; a edge function `send-email-report` existe e tem secret/config (`supabase/config.toml:98`) mas não é invocada por nenhum componente/hook do frontend, nem há cron que a chame (só existe `cron-alert-email-every-30min`, que é outra função).
  - Evidência: `grep -n "send-email-report\|Agend" src/pages/ReportBuilderPage.tsx` → vazio; `grep -rn "send-email-report" src/ supabase/` só retorna o próprio arquivo da function e `config.toml`; `docs/contexto/supabase/cron.md` só lista `cron-alert-email-every-30min` (sem relação com report builder)
  - Fontes: achado antigo A0454
  - Verificação: revalidado: ainda vale
  - Depende do dono: sim
- **A1256** — parcial
  - Falta: Select e botão 'Ativar Automação' continuam desabilitados de forma permanente (disabled fixo, não depende de estado), sem lógica nem tabela de agendamento de SLA. report_templates continua só com select (ReportBuilderPage.tsx:100) e insert (:112-115): não dá para excluir nem renomear template.
  - Evidência: src/components/reports/ReportSourcePanel.tsx:231 <Select disabled>, :241 <Button ... disabled>Ativar Automação</Button>; src/pages/ReportBuilderPage.tsx:99-105 (select), :107-121 (insert) — nenhum update/delete em report_templates
  - Fontes: achado antigo A1256
  - Verificação: revalidado: ainda vale
- **A1231** — ausente
  - Falta: TABLE_COLUMNS/TABLE_FILTER_FIELDS do Report Builder ainda citam colunas inexistentes: profiles.display_name (profiles só tem id, full_name, avatar_url, phone, created_at, updated_at) e maintenance_records.start_time/end_time (as colunas reais são started_at/completed_at). O relatório 'Operadores e Equipe' e o de 'Manutenção e TPM' (select e filtro de data) continuam falhando.
  - Evidência: src/lib/reportBuilder.ts:17 (display_name), :19 (start_time,end_time), :27 (filtro 'start_time'); snapshot docs/contexto/supabase/tables/public/profiles.md (sem display_name) e tables/public/maintenance_records.md (colunas started_at/completed_at, sem start_time/end_time); rota em src/routes/AppRoutes.tsx:219 '/report-builder'.
  - Fontes: achado antigo A1231
  - Verificação: revalidado: ainda vale
- **A0625** — morto
  - Falta: Serviço continua sem consumidor e nem é reexportado pelo barrel do admin (não aparece em src/features/admin/index.ts) — mais isolado ainda que na auditoria antiga.
  - Evidência: src/features/admin/services/reportsService.ts (definição); grep por 'ReportsService' em src/ só retorna o próprio arquivo de definição.
  - Fontes: achado antigo A0625
  - Verificação: revalidado: ainda vale

<a id="a15-auth-mfa-sessao"></a>

---

# d06 — A.15 (Login/2FA/sessão), A.16 (Segurança), A.17 (Admin) + dossiês F-001..F-016

Base: origin/main a9594c30; snapshot origin/contexto f300dd5e (2026-12-04). BALANCO linhas 4629–5752: 217 itens brutos (57/98/62).

## Contagem (problemas únicos, após deduplicar; entre parênteses = itens brutos do BALANCO)

| Domínio | CORRIGIDO | NAO_INICIADO | PARCIAL_ABANDONADO | PARALISADO_DONO | IMPLEMENTADO_ERRADO | FALSO_POSITIVO | Total |
|---|---|---|---|---|---|---|---|
| A.15 | 2 (2) | 6 (10) | 12 (20) | 11 (19) | 1 (4) | 2 (2) | 34 (57) |
| A.16 | 1 (1) | 10 (17) | 19 (32) | 8 (47) | 1 (1) | 0 (0) | 39 (98) |
| A.17 | 6 (24) | 2 (2) | 9 (21) | 2 (4) | 5 (11) | 0 (0) | 24 (62) |
| **Total** | 9 (27) | 18 (29) | 40 (73) | 21 (70) | 7 (16) | 2 (2) | 97 (217) |

Obs.: domínio do grupo = domínio do 1º item. Duplicatas agrupadas na mesma linha (ex.: #1,#10,#14,#15). '#N' = ordem do item na faixa do BALANCO.


## CORRIGIDO

- #3 (Não expulsar o usuário quando a leitura ) — src/features/auth/components/AuthProvider.tsx:85 roleLoadFailed; src/components/auth/ProtectedRoute.tsx:176 (60a7e691)
- #24,#159,#182,#183,#200,#204,#207,#210 (NAV-04 — Mapa de permissões por rota e c/Remover ROUTE_PERMISSIONS, canAccessRout) — ROUTE_PERMISSIONS/canAccessRoute/PermissionsContext removidos (538af1a0); src/contexts sem PermissionsContext.tsx
- #100 (A0595) — rate-limit-check fora do repo e do snapshot edge-functions.md
- #156,#171,#172,#173,#174,#175,#176,#177,#178 (Painel de Qualidade de Código com valore/A1022) — Painel Qualidade de Código removido (aecfd078); src/test/codeQualityPanel.test.ts
- #157,#167 (Configurações 'Atualização Automática' e/UI-22 — Chaves de Configurações salvas e) — src/lib/queryConfig.ts:192 isAutoRefreshEnabled; src/features/notifications/components/VisualToasters.tsx (0e35fe5c)
- #211,#216 (A0624/A0955) — useSavedFilters/useDashboardSettings apagados
- #170,#180 (A0956/A0971) — src/pages/AuditTrailPage.tsx:13,:194 usa AuditTrailDrawer (f78d2b92)
- #199 (/master-api chave hardcoded) — src/pages/MasterAPIPage.tsx:16,:91 ErpApiKeysPanel real (31f4d998)
- #202 (update-operator: Zod com UUID) — supabase/functions/update-operator/index.ts:73 updateOperatorSchema + alvo operador (ab73646b)

## NAO_INICIADO

- #2,#25 — record_failure permite bloquear conta alheia sem prova — check-login-lockout/index.ts (inalterado desde 0292a5e)
- #26,#27,#53 — requireElevatedAal2 ausente em 6 edge functions elevadas — approve-password-reset, excel-export, pdf-generator etc. (inalterados)
- #67 — login_lockouts com policy PERMISSIVE false, não RESTRICTIVE — policies.md login_lockouts 'Service role only' PERMISSIVE
- #23,#59,#74,#75,#114 — SEG-02 — anon insere password_reset_requests sem limite — policies.md 'Anyone can request password reset' anon
- #61 — Sem rate limit no webhook público do Bitrix — bitrix24-sync/index.ts e _shared/bitrixWebhookAuth.ts sem checkRateLimit
- #85,#86,#111 — CORS libera domínio legado lovableproject.com — supabase/functions/_shared/cors.ts:23
- #120 — csp-report fora do envelope padrão — supabase/functions/csp-report/index.ts
- #126,#154 — Inventário de credenciais de integração e política de rotação — docs/estado/credenciais-integracao.md inexistente
- #80 — Cadeia de hash do audit_log sem lock (corrida) — functions.md audit_trigger_func
- #29,#49 — Runbook de recuperação de admin com MFA e teste aal1/aal2 de user_roles — docs/operacoes/RUNBOOK.md sem mfa/aal2
- #37 — Etapa 297 — teste do fluxo de recuperação de senha — sem e2e
- #7 — MfaEnrollmentPage sem h1/Stepper e com <main> aninhado — src/pages/MfaEnrollmentPage.tsx:14
- #112 — rel=noopener nos window.open — 15 window.open sem noopener em src
- #113 — Sanitizar SVG do mermaid — grep DOMPurify/sanitize em technical-assistant vazio
- #115 — Funções com service-role sem checar papel (Etapa 103) — health-check etc. (só pin de versão)
- #131 — IP confiável e contagem atômica de lockout (A0037) — check-login-lockout/index.ts
- #188 — Etapa 109 — papéis exigidos nas rotas que aceitam qualquer autenticado — src/routes/AppRoutes.tsx
- #201 — create-operator sem Zod — supabase/functions/create-operator/index.ts (checagens manuais)

## PARCIAL_ABANDONADO

- #12,#31 — AuthService.resetPassword/getUser sem chamador — src/features/auth/services/authService.ts:30-35; grep sem caller
- #5,#21,#28 — Reauth ausente em remover/desativar operador (useOperators) e AAL2 — src/features/production/hooks/useOperators.ts:82,:131; requireReauth só UserManagement/MFASettings
- #36,#50,#51,#52 — useMFA não grava user_mfa_settings (tabela desatualizada) — grep user_mfa_settings → só TwoFactorSetup.tsx:116,:166
- #55,#56 — useSessionManager vazio ainda reexportado — src/features/auth/hooks/useSessionManager.tsx; src/features/auth/index.ts
- #62,#77,#138,#141 — Rate limiter do cliente: searchLimiter/authLimiter sem uso; apiLimiter perdeu o único chamador (GlobalSearch removido em cb2429be) — src/lib/rateLimiter.ts:67-76; GlobalSearch.tsx apagado
- #76 — SEG-03 — tracking público só com limite no navegador — src/pages/PublicTrackingPage.tsx:64 trackingLimiter; RPC sem limite
- #136,#137 — rate_limit_settings da tela não é lida por nenhum enforcement — _shared/rateLimit.ts com valores fixos
- #104 — cron-cleanup ativa sem chamador (duplica pg_cron) — edge-functions.md:17; cron.md
- #89,#90,#91,#92,#93,#94,#95 — CSP ainda com 'unsafe-eval' e 'unsafe-inline' — vercel.json (1x) e index.html (2x) unsafe-eval
- #155 — report-uri do CSP hardcoded em vercel.json — vercel.json
- #78 — csp-report: filtro de hosts ok, falta resto do achado — supabase/functions/csp-report/index.ts (só pin)
- #135,#151 — Comparação de segredo em tempo constante: só token Bitrix; cronAuth e HMAC Bitrix seguem com === — _shared/cronAuth.ts:49; bitrix24-sync/index.ts:206; _shared/bitrixWebhookAuth.ts:36
- #81 — Triggers de auditoria faltando (DELETE user_roles, INSERT/DELETE machines…) — triggers snapshot
- #33,#34 — Edge functions sem _shared/auth authenticate() (maioria) — supabase/functions/*
- #107,#116 — Rate limit ausente em funções sensíveis — só ~7 funções importam _shared/rateLimit.ts
- #108 — Validação Zod ausente na maioria das funções — _shared/validation.ts usado por poucas
- #35 — error_logs exige auth.uid(): erro na tela de login não grava — policies.md error_logs INSERT
- #38 — check-login-lockout com validação dupla e código inalcançável — check-login-lockout/index.ts
- #40 — Geo ligado ao login; resta parte do A0012 — check-login-lockout/index.ts:238-304
- #43 — ResetPasswordPage sem indicador de força de senha — src/pages/ResetPasswordPage.tsx; indicador só em CreateOperatorModal.tsx:175
- #30 — Teste de refresh concorrente e isolamento de cache entre usuários — src/features/auth/**/*.test.*
- #8 — Rascunhos/command_recent globais vazam entre usuários no tablet — src/components/navigation/CommandPaletteAdvanced.tsx (command_recent sem userId)
- #9 — Logout entre abas sem tabSync/BroadcastChannel nem teste — grep BroadcastChannel src vazio
- #68 — Trilha de auditoria travada em 100 eventos, sem paginação — src/features/admin/hooks/useAuditTrail.ts:25
- #71 — F-006 — gate geo lê 'mode' mas ignora blocklist/allowlist — check-login-lockout/index.ts:248 (único uso de mode)
- #117 — Log de dados sensíveis nas edge functions — supabase/functions/*
- #118 — new-device-alert sem Zod em deviceInfo — new-device-alert/index.ts
- #119 — security-alert aceita identidade do payload — security-alert/index.ts
- #124 — useToggleCountryRule sem chamador — src/features/admin/hooks/useGeoBlocking.ts
- #127 — Chamada a api.ipify no cliente com valor descartado — src/hooks/useDeviceDetection.ts
- #132,#153 — logSecurityEvent exportado sem chamador; ReauthContext duplica — src/features/admin/hooks/useSecurityEvents.ts
- #160,#186,#217 — Hooks nunca integrados: useDataImport, useVersionHistory (spc_capability_history já ligado) — src/features/admin/index.ts:9,:14
- #161 — Deep link sem permissão: só toast+redirect, sem tela 'Sem acesso' — src/components/auth/ProtectedRoute.tsx:184,:190
- #168,#169 — ActivityLog: addEntry nunca chamado — src/features/admin/hooks/useActivityLog.ts:37
- #179,#212 — src/schemas (barrel + settingsSchema) sem importador — src/schemas/index.ts
- #181,#190,#191,#192,#193,#194,#195 — Dois sistemas de feature flags sem consumidor — src/contexts/FeatureFlagsContext.tsx; src/features/admin/hooks/useFeatureFlags.ts
- #196 — Export de dados por titular (LGPD) ausente — src/features/admin/hooks/useDataExport.ts
- #198,#203 — Preferências e limiares só em localStorage — src/pages/SettingsPage.tsx
- #205 — UserPreferencesProvider montado sem leitor — src/providers/AppProviders.tsx; useUserPreferences sem uso
- #208,#209 — RoleGate exportado sem uso — src/features/auth/hooks/useRBAC.tsx:183

## PARALISADO_DONO

- #11,#16 — AUT-02 — sem SMTP próprio: 2 e-mails/hora, só equipe recebe — auth.md:285 smtp_host null, :239 rate_limit_email_sent 2
- #4,#20,#69,#70,#72 — F-004/005/006 — lockout/IP/geo só no fluxo do app; /auth/v1/token direto passa — auth.md:138 hook_password_verification_attempt_enabled false
- #17,#18,#22,#58 — Cadastro público aberto no backend (disable_signup false) — auth.md:29
- #6 — Senha mínima 6 e sem captcha — auth.md:236,:249
- #41,#42,#45 — Login Google fora do pipeline de lockout/IP/geo/dispositivo — src/pages/AuthPage.tsx (signInWithOAuth direto)
- #39 — external-db-bridge órfã e sem AAL2 — decidir ligar/remover — supabase/functions/external-db-bridge (só pin de versão)
- #48,#54,#142 — AAL2 em RLS só em user_roles; tabelas de segurança/negócio sem MFA — policies.md (role_permissions, ip_allowlist, blocked_ips só PERMISSIVE)
- #32,#57,#79,#99,#105,#106,#109,#123,#128,#129,#130 — validate-login-ip órfã (sem chamador, 401 sem chave); login_audit sem produtor — edge-functions.md:38 ACTIVE; grep src sem invoke
- #60,#63,#64,#65,#66,#73 — BD-12 — trilhas de segurança graváveis pelo cliente (security_events, login_audit, geo/rate logs) — policies.md 'Users can insert own log entries' em 4 tabelas
- #82,#83,#84,#87,#96,#103 — cleanup-security-logs ativa sem cron/chamador; desbloqueio de IP manual — cron.md só job 7 purge-old-logs-daily; sem CRON_API_KEY
- #88,#97,#98,#101,#102 — security-alert ativa sem chamador nem cron — edge-functions.md:30; cron.md sem job
- #110,#133,#143,#144,#145,#146,#147,#148,#149,#152 — Rotação da service_role key e senha do banco pós-backdoor migrate-helper — supabase/ENVIRONMENTS.md checkbox aberto; sem registro
- #150 — Rotação de tokens Bitrix/Resend/Twilio — sem registro
- #134,#139,#140,#213 — Alerta de novo dispositivo por e-mail não sai: RESEND_API_KEY ausente — edge-functions.md secrets (sem RESEND)
- #44 — checkLockout fail-open em erro da edge function — src/features/auth/services/authService.ts (return {locked:false} no catch)
- #13 — Etapa 255 — verificar acesso em produção pós-onda de segurança — docs/qa/05-PROGRESSO.md:135 [ ]
- #19,#166 — Papel admin curinga no front sem policy correspondente no banco — policies.md (has_role coordinator/manager)
- #121 — Autoria nula em tabelas de configuração sensível (DDL) — Etapa 84
- #122 — log_security_violation() sem trigger anexado — triggers snapshot
- #197 — Procedimento completo de eliminação de usuário (LGPD) — sem edge function/RPC
- #206 — query_telemetry vazia: external-db-bridge sem chamador — edge-functions.md:22

## IMPLEMENTADO_ERRADO

- #1,#10,#14,#15 — F-002/AUT-01 — link do e-mail de reset cai na raiz; site_url antigo, sem APP_URL; dossiê diz 'resolvida' — auth.md:261 site_url juca1; edge-functions.md secrets sem APP_URL; approve-password-reset/index.ts:9; F-002.md status resolvida
- #125 — AuditAIAdvisor mostra insights forenses inventados como reais — src/features/admin/components/audit/AuditAIAdvisor.tsx ('Coordenador_01','21 CFR','100% Secure')
- #158,#162,#163 — F-007 — tela de permissões quase não muda autorização; dossiê diz 'resolvida' — src/routes/AppRoutes.tsx:239 único requiredPermission; docs/pendencias/F-007 status resolvida
- #164 — F-016 — editar perfil de outro usuário falha (RLS só self); dossiê diz 'resolvida' — policies.md profiles UPDATE auth.uid()=id; UserManagement.tsx:109
- #165 — Excluir usuário mostra sucesso sem apagar nada — src/components/settings/UserManagement.tsx:183-194; sem policy DELETE em profiles
- #184,#185,#187 — Convite de usuário usa admin API no navegador e mostra sucesso falso — src/components/settings/UserManagement.tsx:217-223
- #189,#214,#215 — Status de infraestrutura com texto fixo ('Conectado','Ativa e segura') — src/components/settings/SettingsGeneralTab.tsx:136,:144; SettingsBackupTab.tsx:31-33

## FALSO_POSITIVO

- #46 — Pacote @lovable.dev/cloud-auth-js não auditável — não é pendência acionável — src/integrations/lovable/index.ts
- #47 — Integração Lovable OAuth está ligada; item só constata dependência externa — src/pages/AuthPage.tsx

## Dossiês docs/pendencias F-001..F-016 confrontados com o código/snapshot atual

| ID | Status no dossiê | Classificação | Evidência atual |
|---|---|---|---|
| F-001 tracking /track | resolvida | CORRIGIDO | src/pages/PublicTrackingPage.tsx:89 rpc get_public_tracking; functions.md tem a RPC. Resta só limite no servidor (SEG-03, #76) |
| F-002 reset de senha | resolvida | IMPLEMENTADO_ERRADO | INSERT anon ok, mas link do e-mail cai na raiz (auth.md:261 site_url antigo; sem APP_URL; approve-password-reset/index.ts:9) e SMTP padrão (auth.md:285) |
| F-003 inventory_movements | resolvida | CORRIGIDO | policies.md: INSERT/DELETE 'Active roles … inventory movements' |
| F-004 bloqueio de IP | parcial | PARALISADO_DONO | auth.md:138 hook_password_verification_attempt_enabled false — falta ligar o gancho (aprovação do dono) |
| F-005 allowlist de IP | parcial | PARALISADO_DONO | idem F-004 |
| F-006 geo-blocking | parcial | PARALISADO_DONO + PARCIAL | idem F-004; e check-login-lockout/index.ts:248 lê `mode` mas não usa (blocklist/allowlist ignorado) — dossiê não cita |
| F-007 PermissionManager | resolvida | IMPLEMENTADO_ERRADO | useRBAC.tsx:67 lê role_permissions, mas AppRoutes.tsx:239 é o único requiredPermission; RLS usa has_role; sem prova em produção |
| F-008 Web Push | resolvida | CORRIGIDO (código) | send-push-notification/index.ts:3,155,159 encryptPushPayload/aes128gcm; envio real não provado (0 assinaturas) |
| F-009 auto-promoção por técnica | parcial | PARALISADO_DONO | filtro techniqueId no código (auto-promote-jobs/index.ts:84-87); falta exercício real em produção |
| F-010 corrida rejected_quantity | resolvida | CORRIGIDO | packagingService.ts:181 rpc record_packaging_defect; functions.md contém a RPC |
| F-011 canais TPM falsos | parcial | PARALISADO_DONO | e-mail/WhatsApp gravam failure; falta RESEND_API_KEY/provedor (edge-functions.md secrets) |
| F-012 assinatura eletrônica | resolvida | CORRIGIDO | ElectronicSignatureDialog.tsx:68 valida senha em /auth/v1/token |
| F-013 upload de evidência | resolvida | CORRIGIDO | src/lib/storage.ts:34 ownedPath = user.id/… |
| F-014 QR gerador/leitor | resolvida | CORRIGIDO | QRScanner.tsx:92-100 lê URL e JSON |
| F-015 Kanban escreve jobs | resolvida | CORRIGIDO | KanbanBoard.tsx sem from('jobs') |
| F-016 troca de papel | resolvida | IMPLEMENTADO_ERRADO | 42P10 resolvido (delete+insert), mas editar perfil de outro usuário falha antes da troca: policies.md profiles UPDATE só auth.uid()=id; UserManagement.tsx:109 |

Dossiês: 8 CORRIGIDO, 3 IMPLEMENTADO_ERRADO (F-002, F-007, F-016), 5 PARALISADO_DONO (F-004/005/006/009/011; F-006 com sub-item parcial).

## Observação de regressão
- apiLimiter (busca global) foi ligado em 8e4436f1 (etapa 148) e o único consumidor, GlobalSearch.tsx, foi apagado em cb2429be (#472). O limitador voltou a ser código morto; docs ainda contam como ligado.

## TOP 10 críticos (para o dono)
1. Bloqueio por IP/país/tentativas só vale para quem entra pelo app: um programa que chame o login do Supabase direto ignora tudo (F-004/005/006). Precisa do dono aprovar ligar o "gancho de senha".
2. Qualquer pessoa na internet pode travar a conta de qualquer funcionário só mandando o e-mail dele para o registro de falhas (#2/#25).
3. Cadastro público continua aberto no servidor: alguém pode criar conta sozinho, mesmo com a tela escondida (auth.md:29).
4. Esqueci minha senha não funciona de ponta a ponta: o e-mail não chega para operadores (limite de 2/h, só equipe) e o link leva à tela inicial, não à troca de senha. Dossiê F-002 diz "resolvida" e não está.
5. Usuário logado pode escrever registros falsos nas trilhas de segurança (eventos, auditoria de login, logs de geo e de limite) — a auditoria perde valor de prova (BD-12).
6. Qualquer visitante pode encher sem limite a fila de pedidos de redefinição de senha com e-mails arbitrários (SEG-02).
7. Chave mestra do banco (service_role) e senha do banco não têm rotação registrada desde o backdoor migrate-helper.
8. Gestão de usuários mente: "Excluir usuário" e "Convidar" mostram sucesso sem fazer nada; editar perfil de outro usuário falha (F-016 dito resolvido).
9. Tela de Permissões quase não muda o que cada papel pode fazer (só a rota /energy usa) — dossiê F-007 diz "resolvida".
10. Remover/desativar operador e as funções de exportação/aprovação de senha não pedem senha de novo nem 2FA forte (AAL2), e o login Google pula todas as checagens de bloqueio.

---

# d07 — A.18 (Navegação/acessibilidade/idioma) e A.19 (Offline/PWA/desempenho)

Base: origin/main a9594c30; inventário BALANCO linhas 5753–7434 (367 itens: 308 A.18 + 59 A.19). Itens marcados 'dup. N' repetem outro item e estão contados à parte.

## Contagem

| Categoria | A.18 | A.19 | Total | Total sem duplicatas |
|---|---|---|---|---|
| CORRIGIDO | 49 | 9 | 58 | 34 |
| NAO_INICIADO | 127 | 23 | 150 | 130 |
| PARCIAL_ABANDONADO | 131 | 24 | 155 | 105 |
| PARALISADO_DONO | 0 | 1 | 1 | 1 |
| IMPLEMENTADO_ERRADO | 1 | 2 | 3 | 2 |
| FALSO_POSITIVO | 0 | 0 | 0 | 0 |
| **Total** | 308 | 59 | 367 | 272 |

## CORRIGIDO (58)

- #1 (A.18) — QueryCache onError global — src/lib/queryConfig.ts:249
- #2 (A.18) — Erro+retry nas 6 telas de operação — DailyCalendar.tsx:195, WeeklyCalendar.tsx:306, MonthlyCalendar.tsx:106, OperatorView.tsx:101, KanbanBoard.tsx:332
- #3 (A.18) — Erro nos 6 painéis de gestão — AlertsDashboard.tsx:88, KPIDashboard.tsx:113, OEEDashboard.tsx:238, ExecutiveDashboard.tsx:163
- #6 (A.18) — /jobs/new e /seguranca — grep vazio em src
- #7 (A.18) — links /job/:id no BI — grep '/job/${' vazio
- #8 (A.18) — Ctrl+K por papel — CommandPaletteCommands.tsx:46-50; CommandPaletteAdvanced.tsx:89
- #9 (A.18) — /logistics,/simulation,/status no menu — sidebarNavConfig.ts:68,96,112
- #10 (A.18) — erro de favoritos — useQuickFavorites.ts:75,85
- #11 (A.18) — botão dentro de link — NavButton.tsx:42; MainLayout.tsx:175; QuickActions.tsx:27
- #12 (A.18) — títulos 10/10 nas 4 páginas citadas — EnergyDashboard.tsx:62; OperatorProductivityPage.tsx:91; MasterAPIPage.tsx:68; DigitalTwin.tsx:76
- #13 (A.18) — URLs og/canonical — index.html:53-68
- #15 (A.18) — Erro em Efficiency/ML/Packaging — EfficiencyDashboard/MLPredictionsDashboard/PackagingDashboard com 'Tentar novamente'
- #18 (A.18) — Histórico/Otimizar — EfficiencyDashboard.tsx:86
- #19 (A.18) — botões DigitalTwin — DigitalTwin.tsx:80-84
- #20 (A.18) — filtro Logistics removido; OpenAPI com href — MasterAPIPage.tsx:156-158
- #29 (A.18) — Voltar no KioskPage com ArrowLeft — KioskPage.tsx:134
- #31 (A.18) — Voltar mobile sem '#' — MobileNavigation.tsx:379 href '/'
- #53 (A.18) — onError global (duplicata do 1) — queryConfig.ts:249
- #55 (A.18) — stepper duplicado: ui/stepper removido — ls src/components/ui/stepper.tsx → ausente
- #77 (A.18) — seta-texto removida exceto defaultValue i18n — SystemOnboarding.tsx:203 (só fallback)
- #81 (A.18) — estado vazio/erro no PackagingKiosk — PackagingKioskPage.tsx:73-90
- #94 (A.18) — GlobalSearch órfão removido — grep GlobalSearch vazio
- #156 (A.18) — erro no Kanban (dup. 2) — KanbanBoard.tsx:332
- #157 (A.18) — erro no OperatorView (dup. 2) — OperatorView.tsx:101
- #158 (A.18) — erro DailyCalendar (dup. 2) — DailyCalendar.tsx:195
- #159 (A.18) — erro WeeklyCalendar (dup. 2) — WeeklyCalendar.tsx:306
- #160 (A.18) — erro MonthlyCalendar (dup. 2) — MonthlyCalendar.tsx:106
- #161 (A.18) — erro AlertsDashboard (dup. 3) — AlertsDashboard.tsx:88
- #162 (A.18) — NAV-03 (dup. 9) — sidebarNavConfig.ts:68,96,112
- #163 (A.18) — 4 telas sem entrada (dup. 9) — idem
- #164 (A.18) — tabelas sem estado vazio — EnergyDashboard/BIComparisonView/KPIMachinesTab/TechnicalArtifacts com guarda
- #165 (A.18) — UI-24 (dup. 11) — NavButton.tsx:42
- #166 (A.18) — UI-25 (dup. 12) — —
- #167 (A.18) — títulos marketing (dup. 12) — TraceabilityPage.tsx:307
- #175 (A.18) — useClickOutside removido — ls → ausente
- #179 (A.18) — GlobalSearch removido (dup. 94) — —
- #182 (A.18) — accessibility/hooks.ts removido — ls src/components/accessibility
- #204 (A.18) — onError global (dup. 1) — queryConfig.ts:249
- #205 (A.18) — erro nas páginas mais usadas (KPIDashboard) — KPIDashboard.tsx:113
- #240 (A.18) — botão em link NavButton (dup. 11) — NavButton.tsx:42
- #241 (A.18) — 4 pontos de botão em link (dup. 11) — MainLayout.tsx:175,204; QuickActions.tsx:27
- #247 (A.18) — GlobalSearch/CompactSearch (dup. 94) — —
- #248 (A.18) — usePrefersReducedMotion de accessibility/hooks.ts removido — ls accessibility
- #249 (A.18) — useKeyboardNavigation/useAnnounce removidos — idem
- #271 (A.18) — /jobs/new → /new-job (dup. 6) — —
- #274 (A.18) — /status no menu (dup. 9) — sidebarNavConfig.ts:112
- #292 (A.18) — 3 rotas no menu (dup. 9) — —
- #298 (A.18) — resizable removido — ls → ausente
- #301 (A.18) — useHapticButton/Interaction removidos — use-haptic-feedback.tsx:56
- #309 (A.19) — shouldRetry respeita AppError.retryable — queryConfig.ts:82-85
- #311 (A.19) — html2canvas/jspdf fora da rota inicial — DashboardExport.tsx:21 (import dinâmico); Index.tsx:43 (lazy)
- #321 (A.19) — GlobalSearch removido (dup. 94) — —
- #326 (A.19) — limit(2000) trocado por paginação keyset de 1000 — useCronHealthHistory.ts:71-95
- #328 (A.19) — DashboardExport lazy (dup. 311) — —
- #333 (A.19) — jspdf/html2canvas na home (dup. 311) — —
- #336 (A.19) — aba de performance com 'Bom' fixo removida — CodeQualityPerformanceTab.tsx não existe mais
- #343 (A.19) — jspdf fora da home (dup. 311) — —
- #356 (A.19) — dup. 311 — —

## NAO_INICIADO (150)

- #22 (A.18) — 15 componentes órfãos de apoio/acessibilidade — arquivos não mudaram
- #23 (A.18) — Voltar ainda com ChevronLeft — BackButton.tsx:7,92; PackagingKioskPage.tsx:59
- #24 (A.18) — routeHierarchy.ts inexistente — ls → não existe
- #25 (A.18) — useBackNavigation inexistente — grep vazio
- #26 (A.18) — migrar saídas para useBackNavigation — grep vazio
- #27 (A.18) — BackButton sem rota-pai — BackButton.tsx:33 fallbackTo='/'
- #28 (A.18) — Voltar em /operator ainda excluído — BackButton.tsx:43
- #30 (A.18) — Voltar em /track e /install — grep ArrowLeft/navigate vazio nas 2 páginas
- #33 (A.18) — routeLabels.ts único — ls → não existe
- #35 (A.18) — PageHeader analytics — grep PageHeader → só NewJobPage
- #36 (A.18) — PageHeader operação — idem
- #37 (A.18) — PageHeader onda 3 — idem
- #39 (A.18) — aria-current na sidebar — grep vazio em sidebar/
- #40 (A.18) — TopProgressBar com timer fixo — TopProgressBar.tsx:16
- #41 (A.18) — window.confirm restante — KanbanBoard.tsx:465; TechniqueManagement.tsx:244; PackagingSlaOverridesManager.tsx:120
- #42 (A.18) — texto dirty-guard — DirtyFormContext.tsx não mudou
- #43 (A.18) — useDirtyForm só em NewJobPage — grep
- #44 (A.18) — useTabParam — não existe
- #45 (A.18) — ?tab= onda 1 — useSearchParams=0 em Settings/BI/OEE/JobDetailsModal
- #46 (A.18) — ?tab= onda 2 — idem
- #47 (A.18) — useFilterParams — não existe
- #48 (A.18) — filtros na URL Kanban/Pending — KanbanBoard.tsx:65-69
- #49 (A.18) — filtros na URL demais listas — useSearchParams=0 nas 6 páginas
- #50 (A.18) — paginação na URL — ScanHistory.tsx useSearchParams=0
- #51 (A.18) — ErrorBoundary por rota — AppRoutes.tsx:124-128 sem boundary; grep RouteErrorBoundary vazio
- #54 (A.18) — dois toasters montados — VisualToasters.tsx:39-40; use-toast em 10 arquivos
- #56 (A.18) — MotionConfig reducedMotion — grep vazio
- #58 (A.18) — View Transitions — grep startViewTransition vazio
- #59 (A.18) — decisão swipe à esquerda — MainLayout.tsx:112 só onSwipeRight
- #60 (A.18) — zona de borda swipe-back — MainLayout.tsx:112; grep edgeOnly vazio
- #61 (A.18) — SwipeIndicator sem rótulo — arquivo sem mudança
- #63 (A.18) — contraste --muted-foreground — src/index.css:60
- #64 (A.18) — branco sobre --primary 2.74:1 — src/index.css:50-51
- #65 (A.18) — fontes 8/9px — sem mudança
- #66 (A.18) — size=icon 40px — button.tsx:121
- #68 (A.18) — botões-ícone do kiosk sem aria-label — KioskMode.tsx:164
- #69 (A.18) — cartões clicáveis sem teclado — OperatorView.tsx; OperatorReadyJobCard.tsx sem tabIndex
- #70 (A.18) — hierarquia h1/h2/h3 — PageHeader só em 1 página
- #71 (A.18) — ação primária padronizada — idem
- #76 (A.18) — posição/duração única de toasts — sonner.tsx sem position/duration
- #78 (A.18) — animação da sidebar a cada rota — AppSidebar.tsx:225 StaggeredList sem initial={false}
- #80 (A.18) — spinner no kiosk — KioskPage.tsx:124; PackagingKioskPage.tsx:70
- #82 (A.18) — 'Atualizado às' — grep dataUpdatedAt vazio
- #83 (A.18) — badge do NavButton sem rótulo acessível — NavButton.tsx:71-75
- #85 (A.18) — 4 ErrorBoundaries — sem mudança
- #88 (A.18) — ordem DOM do cabeçalho — MainLayout.tsx:155,194 antes de :227
- #89 (A.18) — lang dinâmico — grep vazio
- #90 (A.18) — skip link aponta #main-content, main é #main-content-scroll — accessibility/index.tsx:11; MainLayout.tsx:89
- #91 (A.18) — Escape sem ação — KeyboardShortcuts.tsx sem mudança
- #93 (A.18) — rótulos divergentes ('Produção 10/10', 'KPIs e Ocupação') — sidebarNavConfig.ts:45,47
- #95 (A.18) — preferência de fonte — grep vazio
- #96 (A.18) — zoom 200% — sem e2e 640px
- #97 (A.18) — aria-expanded no recolher sidebar — AppSidebar.tsx grep vazio
- #98 (A.18) — foco em modais empilhados — sem mudança
- #99 (A.18) — anúncio de troca de rota — sem mudança
- #101 (A.18) — inputs de busca sem label — NotFound.tsx; CommandPaletteAdvanced.tsx:144
- #103 (A.18) — size kiosk 56px — button.tsx sem 'kiosk'
- #106 (A.18) — tabelas sem scope/aria-sort — sem mudança
- #109 (A.18) — atalhos desativáveis — sem mudança
- #113 (A.18) — scroll-padding para cabeçalho fixo — grep vazio
- #114 (A.18) — textos de navegação sem i18n — BackButton.tsx sem useTranslation; MobileNavigation.tsx:379
- #115 (A.18) — leitura falada — sem mudança
- #116 (A.18) — barra inferior no tablet — MobileNavigation.tsx:343
- #119 (A.18) — foco inicial no modal de job — grep vazio
- #121 (A.18) — 'Etapa X de N' no stepper — NewJobPage.tsx sem texto
- #122 (A.18) — useFormDraft genérico — grep vazio
- #124 (A.18) — ?modal= nos modais longos — useModalParam só em InventoryPage
- #125 (A.18) — deep link ?modal=job — JobDetailsModal sem searchParams
- #128 (A.18) — pós-criação navega para '/' sem replace — NewJobPage.tsx:221
- #129 (A.18) — 'Salvar e sair' no dirty-guard — DirtyFormContext.tsx sem mudança
- #130 (A.18) — card 'continuar onde parou' — grep vazio
- #133 (A.18) — etapa Revisar — NewJobPage.tsx sem revisão
- #134 (A.18) — timeout de fluxo no kiosk — grep idle vazio
- #135 (A.18) — PIN para sair do kiosk — KioskPage.tsx:134
- #136 (A.18) — guard de leitura scanner/kiosk — useDirtyForm só NewJobPage
- #137 (A.18) — Anterior/Próximo no modal de job — grep vazio
- #139 (A.18) — onboarding global sem userId — SystemOnboarding.tsx:8
- #140 (A.18) — etapa no breadcrumb (dup. 34) — —
- #143 (A.18) — rota-pai nos resultados — sem routeHierarchy
- #145 (A.18) — recentes/favoritos da paleta sem userId (vaza entre usuários do mesmo PC) — CommandPaletteAdvanced.tsx:49-50,78,83
- #149 (A.18) — filtro de notificações na URL — NotificationsPage.tsx sem mudança
- #151 (A.18) — 'Copiar link desta visão' — grep vazio
- #152 (A.18) — link 'Ver status' nos erros — grep vazio
- #153 (A.18) — zona de borda swipe (dup. 60) — —
- #154 (A.18) — base Voltar/títulos/URL (dup. 24/33/44/47) — —
- #155 (A.18) — Voltar com routeHierarchy (dup. 24/27) — —
- #168 (A.18) — varredura axe em só 4 rotas, e2e advisory — tests/e2e/accessibility.spec.ts:9; ci.yml:604
- #170 (A.18) — Escape sem ação (dup. 91) — —
- #173 (A.18) — rotas sem mapa central (57 <Route) — AppRoutes.tsx; grep ROUTE_PATHS vazio
- #203 (A.18) — ErrorBoundary sem código de suporte/eventId — grep = 0
- #206 (A.18) — ErrorBoundary por rota (dup. 51) — —
- #207 (A.18) — 4 ErrorBoundaries (dup. 85) — —
- #208 (A.18) — recuperação sem reload — sem mudança
- #209 (A.18) — mensagens PGRST/23505/42501 — sem mudança
- #212 (A.18) — 3 formas de confirmar exclusão — sem mudança
- #213 (A.18) — 2 bibliotecas de toast (dup. 54) — —
- #214 (A.18) — Escape sem ação; feed sem histórico — KeyboardShortcuts.tsx:72
- #215 (A.18) — contraste tokens (dup. 63/64) — —
- #216 (A.18) — texto 8-10px (dup. 65) — —
- #217 (A.18) — botões-ícone sem nome (AuthPage tema, MasterAPI) — AuthPage.tsx:262
- #218 (A.18) — Card clicável sem role/tabIndex — ShiftHandoverPage.tsx:319
- #219 (A.18) — Label sem htmlFor — sem mudança
- #220 (A.18) — ring-0 removendo foco — PublicTrackingPage.tsx:175; CommandPaletteAdvanced.tsx:144
- #221 (A.18) — infra a11y não ligada (dup. 87) — —
- #222 (A.18) — SkipLinks só no MainLayout — grep → 2 arquivos
- #223 (A.18) — lang dinâmico (dup. 89) — —
- #224 (A.18) — MotionConfig (dup. 56) — —
- #225 (A.18) — alvos de toque tablet (dup. 66/103) — —
- #226 (A.18) — TabsList grid-cols-9/11 sem quebra — SettingsPage.tsx:114; SecurityDashboard.tsx:160
- #227 (A.18) — larguras fixas min-w — CalendarTimeline.tsx:306; RecentJobsTable.tsx:136; FactoryHeatmap.tsx:73
- #228 (A.18) — tabelas cruas sem rolagem horizontal — SystemMonitoringPage.tsx:304; AdminTelemetriaPage.tsx:392
- #229 (A.18) — data do quiosque congelada — PackagingKioskPage.tsx:50
- #230 (A.18) — 3 mecanismos de título — document.title em 4 arquivos
- #232 (A.18) — errorMap do Zod em PT — sem mudança
- #233 (A.18) — i18n: es-ES sem 62 chaves, en-US sem 1 — contagem locales atual
- #234 (A.18) — ThemeContextProvider + next-themes duplicados — AppProviders.tsx:74,98
- #235 (A.18) — 44 TooltipProvider redundantes — grep → 44
- #237 (A.18) — fábrica de queryKeys — sem mudança
- #238 (A.18) — ciclos de import — sem mudança
- #251 (A.18) — lang do <html> fixo (dup. 89) — —
- #252 (A.18) — chaves jobs.statusUpdated/viewDetailsAndManage ausentes: tela mostra chave crua — RecentJobsTable.tsx:101; JobDetailsModal.tsx:257
- #256 (A.18) — stubs de idioma (dup. 233) — —
- #266 (A.18) — sem regra de fronteira de features no ESLint — sem mudança
- #270 (A.18) — link /docs/HOOKS_API.md quebrado — HooksExamplesSection.tsx:31
- #286 (A.18) — árvore de providers (dup. 234) — —
- #295 (A.18) — <SelectItem value=""> que quebra Radix em runtime (6 ocorrências) — grep → 6
- #305 (A.18) — 9 de 11 botões de voz sem ação — <VoiceButton> em 11 páginas; onCommand só Executive/OperatorView
- #314 (A.19) — predictive back PWA — manifest.json:6,9
- #315 (A.19) — atalho PWA /jobs abre 404 — public/manifest.json:71
- #317 (A.19) — orientação fixa retrato no PWA (tablet deitado) — manifest.json:9
- #319 (A.19) — teste em tablet real — sem artefato
- #320 (A.19) — aviso de nova versão do app — grep updatefound/controllerchange vazio
- #322 (A.19) — atalho /jobs (dup. 315) — —
- #323 (A.19) — error_logs gravado sem user_id: política de leitura nunca casa — logger.ts:115 sem user_id; policies.md:71
- #325 (A.19) — 4 hooks em polling na tela de monitoramento sem pausa — useCronHealth.ts:31; useMonitoringData.ts:31
- #329 (A.19) — gate de bundle ignora grafo de imports — scripts/bundle-report.mjs sem mudança
- #334 (A.19) — cobertura de offlineStorage não publicada — sem relatório
- #340 (A.19) — manifest: cor divergente, purpose 'maskable any', /jobs, apple-touch-icon 192 como 180 — manifest.json:8-9,17,71; index.html:38,50
- #341 (A.19) — robots.txt libera indexação de sistema interno — public/robots.txt; sem noindex
- #344 (A.19) — framer-motion/PushNotificationPrompt no shell — AppRoutes.tsx:4; App.tsx:2
- #345 (A.19) — fontes Google bloqueando pintura, sem self-host — index.html:74-76
- #346 (A.19) — recharts direto no SystemMonitoringPage — SystemMonitoringPage.tsx:36
- #347 (A.19) — joyride/confetti/exceljs estáticos — SystemOnboarding.tsx:2; OnboardingTour.tsx:8; lib/excel.ts:1
- #348 (A.19) — budget com chunks inexistentes (vendor-forms/i18n) — bundle-budget.json:16-17
- #349 (A.19) — virtualizar listas grandes — sem mudança
- #350 (A.19) — dois sistemas de offline — AppProviders.tsx:86-87
- #351 (A.19) — preferência 'atualização automática' não tem efeito — SettingsGeneralTab.tsx:53; nenhum consumidor
- #355 (A.19) — fontes (dup. 345) — —
- #358 (A.19) — OfflineSync + NetworkStatus coexistem (dup. 350) — —
- #365 (A.19) — sem Lighthouse/budget de vitals no CI; onFID — grep lighthouse vazio em .github

## PARCIAL_ABANDONADO (155)

- #4 (A.18) — Erro nas páginas restantes: 32 de 55 páginas ainda sem bloco de erro — grep -L 'Tentar novamente|isError' src/pages/*.tsx → 32
- #5 (A.18) — Botões com toast fictício seguem (IA inventário, drill-down OEE) — InventoryPage.tsx:262; ExecutiveNorthStar.tsx:15
- #14 (A.18) — BIDashboard e DocumentsPage ainda sem bloco de erro (ABC ok) — grep 'Tentar novamente' BIDashboard.tsx=0; DocumentsList.tsx ok
- #16 (A.18) — OperatorProductivityPage ainda sem erro (Logistics/Operators ok) — OperatorProductivityPage.tsx grep=0
- #17 (A.18) — QRScannerPage sem bloco de erro na página; Monitoring/DigitalTwin ok — SystemMonitoringPage.tsx, ScanHistory.tsx ok; QRScannerPage.tsx grep=0
- #21 (A.18) — 8 de 9 componentes ui órfãos removidos; responsive-table.tsx ainda existe — ls src/components/ui/responsive-table.tsx
- #32 (A.18) — só 3 das 14 rotas ganharam título (logistics/simulation/status) — usePageTitle.ts:31-33; faltam /inventory,/digital-twin,/master-api etc.
- #34 (A.18) — useBreadcrumbLabel definido e sem uso — grep → só BreadcrumbContext/Breadcrumbs
- #38 (A.18) — 9 páginas sem h1/PageHeader — grep -L '<h1' src/pages → 9
- #52 (A.18) — estado de erro por página: ver item 4 (duplicata) — —
- #57 (A.18) — skeleton genérico ainda em 15 rotas (DashboardPageSkeleton) — AppRoutes.tsx
- #62 (A.18) — design system sem padrão de navegação — NavigationSection.tsx sem mudança
- #67 (A.18) — foco: ring-0 no input da paleta e focus: (não focus-visible) no gatilho — CommandPaletteAdvanced.tsx:144,220
- #72 (A.18) — active:scale divergente — button.tsx:10; BackButton.tsx:85; NavButton.tsx:52
- #73 (A.18) — useNavFeedback inexistente — grep só em teste
- #74 (A.18) — aria-busy ausente — grep aria-busy = 0
- #75 (A.18) — Desfazer do Kanban só reverte status — KanbanBoard.tsx:185-190
- #79 (A.18) — animação de modal bounce-in — sem mudança
- #84 (A.18) — compactMode morto — sem mudança
- #86 (A.18) — texto de erro técnico/sem i18n — GlobalErrorBoundary.tsx sem mudança
- #87 (A.18) — useLiveAnnounce sem consumidor — sem mudança
- #92 (A.18) — Alt+R ainda recarrega a página — use-navigation-hotkeys.ts:68
- #100 (A.18) — <nav> da sidebar sem aria-label — AppSidebar.tsx:224
- #102 (A.18) — NewJobPage sem foco no campo com erro — grep setFocus/aria-invalid vazio
- #104 (A.18) — alto contraste só por media query — sem mudança
- #105 (A.18) — estado só por cor no card — sem mudança
- #107 (A.18) — BackButton some no mobile — BackButton.tsx:70
- #108 (A.18) — toasts sem duração por tipo — sonner.tsx
- #110 (A.18) — FAB sem Escape/foco — sem mudança
- #111 (A.18) — háptico ignora preferência — use-haptic-feedback.tsx:33-41
- #112 (A.18) — sidebar tablet depende de tooltip — AppSidebar.tsx sem isTablet
- #117 (A.18) — AccessibilityProvider sem consumidor (dup. 87) — —
- #118 (A.18) — Wifi do kiosk sem rótulo — KioskMode.tsx:152-154
- #120 (A.18) — nomes acessíveis repetidos — sem mudança
- #123 (A.18) — toast de rascunho sem Descartar — NewJobPage.tsx:132
- #126 (A.18) — useConfirm existe e é usado no JobDetailsModal, Kanban segue window.confirm (dup. 41) — KanbanBoard.tsx:465
- #127 (A.18) — detecção de loop de voltar — grep navLoop vazio
- #131 (A.18) — foco no 1º erro por etapa (dup. 102) — —
- #132 (A.18) — indicadores de etapa não clicáveis — NewJobPage.tsx
- #138 (A.18) — devolver foco/destaque ao fechar modal — sem mudança relevante
- #141 (A.18) — paleta sem onCloseAutoFocus — grep vazio
- #142 (A.18) — paleta não preserva origem — sem state.from
- #144 (A.18) — busca abre lista, não o registro — useCommandEntities.tsx sem mudança
- #146 (A.18) — CommandPaletteTriggerAdvanced definido e sem uso — grep → só definição
- #147 (A.18) — QuickFavoritesBar 501 linhas — wc -l
- #148 (A.18) — favorito sem filtro e em localStorage — FavoritesManager.tsx sem mudança
- #150 (A.18) — preferências não propagam entre abas — sem mudança
- #169 (A.18) — useLiveAnnounce morto (dup. 87) — —
- #171 (A.18) — barrels @/constants pouco usados — 6 arquivos
- #172 (A.18) — ciclo de imports sidebar/prefetch — NÃO VERIFICADO no grafo atual
- #174 (A.18) — imports cruzando features — sem mudança relevante
- #176 (A.18) — useMediaQuery ainda existe sem consumidor — src/hooks/useMediaQuery.ts
- #177 (A.18) — useInfiniteScroll sem consumidor — src/hooks/useInfiniteScroll.ts
- #178 (A.18) — useThrottle sem consumidor — src/hooks/useThrottle.ts
- #180 (A.18) — use-dirty-state-guard morto — sem mudança
- #181 (A.18) — só 1 provider morto removido; ~20 providers e stub image-optimizer seguem — commit 538af1a0; supabase/functions/image-optimizer/index.ts
- #183 (A.18) — LoadingSpinner exports mortos — sem mudança
- #184 (A.18) — ResponsiveContainer morto — sem mudança
- #185 (A.18) — rota /documents sem allowedRoles (menu e paleta restringem, URL direta não) — AppRoutes.tsx:249 vs sidebarNavConfig.ts:93
- #186 (A.18) — QuickActions do dashboard editado mas segue sem importador — grep 'dashboard/QuickActions' vazio
- #187 (A.18) — useSearchContext sem consumidor (provider montado) — SearchContext.tsx
- #188 (A.18) — useSidebarContext sem consumidor — SidebarContext.tsx
- #189 (A.18) — useThemeContext sem consumidor — ThemeContext.tsx
- #190 (A.18) — useUserPreferences sem consumidor — UserPreferencesContext.tsx
- #191 (A.18) — useFeedback sem consumidor — FeedbackProvider.tsx
- #192 (A.18) — ThemeContext morto (dup. 189) — —
- #193 (A.18) — UserPreferences morto (dup. 190) — —
- #194 (A.18) — FeedbackProvider morto (dup. 191) — —
- #195 (A.18) — useLiveAnnounce (dup. 87) — —
- #196 (A.18) — LiveRegion morto — accessibility/index.tsx:81
- #197 (A.18) — exports mortos de components/loading — LoadingSpinner.tsx segue
- #198 (A.18) — FadeTransition/ScaleFade mortos — ContentTransition.tsx
- #199 (A.18) — layout/ResponsiveContainer morto (dup. 184) — —
- #200 (A.18) — barrel sections/animations morto — sem mudança
- #201 (A.18) — 164 candidatos a código morto sem triagem — graphify-out/dead-code-candidates.json
- #202 (A.18) — /documents sem allowedRoles (dup. 185) — AppRoutes.tsx:249
- #210 (A.18) — Weekly: exportar PDF/iCal com handler vazio — WeeklyCalendar.tsx:363-364
- #211 (A.18) — 3 confirm nativos seguem (dup. 41) — —
- #231 (A.18) — 15 formulários sem RHF+Zod — sem mudança
- #236 (A.18) — fetch manual em useEffect (useRBAC removido; useDashboardLayout/useQuickFavorites seguem) — useDashboardLayout.ts:49
- #239 (A.18) — god components cresceram (OEE 664, Kanban 579) — wc -l
- #242 (A.18) — format.ts pt-BR inexistente — sem mudança
- #243 (A.18) — SwipeActionPresets morto — sem mudança
- #244 (A.18) — exports ContentTransition mortos (dup. 198) — —
- #245 (A.18) — LiveRegion (dup. 196) — —
- #246 (A.18) — useLiveAnnounce (dup. 87) — —
- #250 (A.18) — hooks/utils removido, mas useInfiniteScroll/useMediaQuery seguem órfãos — src/hooks/useMediaQuery.ts
- #253 (A.18) — i18n em só 39 de ~680 .tsx — grep useTranslation
- #254 (A.18) — i18n configurado, cobertura baixa (dup. 253) — —
- #255 (A.18) — es-ES -62 chaves (dup. 233) — —
- #257 (A.18) — es-ES faltando chaves (dup. 233) — —
- #258 (A.18) — dup. 233 — —
- #259 (A.18) — dup. 253 — —
- #260 (A.18) — páginas sem i18n (11 de 75) — grep src/pages
- #261 (A.18) — en-US sem logistics.freightCost (dup. 233) — —
- #262 (A.18) — es-ES sem gamification (dup. 233) — —
- #263 (A.18) — dup. 233 — —
- #264 (A.18) — TranslationKey morto — sem mudança
- #265 (A.18) — dup. 253 — —
- #267 (A.18) — useRegisterShortcut morto — sem mudança
- #268 (A.18) — KioskModeButton morto — KioskMode.tsx
- #269 (A.18) — lib/validation só em teste — sem mudança
- #272 (A.18) — PullToRefresh morto — sem mudança
- #273 (A.18) — SwipeActionPresets (dup. 243) — —
- #275 (A.18) — erro nas páginas restantes (dup. 4) — —
- #276 (A.18) — prefetchRoutes/getPrefetchHandler/usePrefetchRoute sem consumidor — prefetch.ts:45,52; useRoutePrefetch.ts:99
- #277 (A.18) — dup. 276 — —
- #278 (A.18) — dup. 276 — —
- #279 (A.18) — dup. 276 — —
- #280 (A.18) — dup. 191 — —
- #281 (A.18) — zustand no package.json sem uso; árvore de providers — package.json
- #282 (A.18) — useKeyboardShortcuts/useRegisterShortcut mortos (dup. 267) — —
- #283 (A.18) — dup. 187 — —
- #284 (A.18) — dup. 188 — —
- #285 (A.18) — dup. 189 — —
- #287 (A.18) — providers mortos (dup. 181) — —
- #288 (A.18) — providers sem comentário (dup. 181) — —
- #289 (A.18) — dup. 181 — —
- #290 (A.18) — FeatureFlagsContext sem consumidor — grep useFeatureFlag → só definição
- #291 (A.18) — dup. 181 — —
- #293 (A.18) — sanitize função só em teste — sem mudança
- #294 (A.18) — dup. 187 — —
- #296 (A.18) — dup. 188 — —
- #297 (A.18) — ToastWithUndo/showToast morto — sem mudança
- #299 (A.18) — responsive-table morto (dup. 21) — —
- #300 (A.18) — useIsTablet/useIsDesktop/useIsTouch/useOrientation sem uso — use-device.tsx:178-193
- #302 (A.18) — variantes de useDebounce mortas — sem mudança
- #303 (A.18) — helpers de useFuseSearch mortos — sem mudança
- #304 (A.18) — PullToRefresh (dup. 272) — —
- #306 (A.18) — VoiceFeedbackButton morto — VoiceCommands.tsx
- #308 (A.18) — onFID (métrica descontinuada) em web-vitals — src/main.tsx (não mudou)
- #310 (A.19) — cache versionado por BUILD_ID feito; segue cache-first, sem aviso de nova versão — public/sw.js:5-6,73
- #312 (A.19) — prefetch no toque (mobile) ausente — grep onTouchStart vazio em NavButton/MobileNavigation
- #313 (A.19) — chunk que falha sem aviso por rota — lazyWithRetry.ts sem mudança
- #316 (A.19) — PullToRefresh órfão (dup. 272) — —
- #318 (A.19) — falhas da fila offline não aparecem na tela — useOfflineSync.ts sem mudança
- #327 (A.19) — join de techniques removido, mas getAll segue sem limite/paginação — jobsService.ts:138-148
- #330 (A.19) — fotos sem compressão/upload serial (limite de bucket feito) — sem mudança no front
- #331 (A.19) — watchers/celebration estáticos no shell — AppProviders.tsx:26-28
- #332 (A.19) — orçamento de bundle divergente — bundle-budget.json
- #335 (A.19) — dup. 272 — —
- #337 (A.19) — OfflineOverlay/NetworkStatusIcon mortos — useNetworkStatus.tsx:278,340
- #339 (A.19) — tipos create_lot/record_maintenance da fila offline sem implementação — offlineStorage.ts:12
- #342 (A.19) — SW versionado, sem aviso de atualização (dup. 310/320) — —
- #352 (A.19) — dup. 337 — —
- #353 (A.19) — getAll sem fetchAllRows (dup. 327) — —
- #354 (A.19) — quarentena offline por dono — sem mudança
- #357 (A.19) — offline: navigator.onLine e fila sem criptografia — sem mudança
- #359 (A.19) — registerProductionOffline sem consumidor — useOfflineSync.ts:653
- #360 (A.19) — dup. 337 — —
- #362 (A.19) — paginação: 14 .range, 1 useInfiniteQuery — sem mudança
- #363 (A.19) — providers de realtime no shell (dup. 181) — —
- #364 (A.19) — requestPersistentStorage sem uso — offlineStorage.ts:283
- #366 (A.19) — SW com BUILD_ID mas skipWaiting + cache-first (dup. 310) — public/sw.js:24,73
- #367 (A.19) — SW manual, skipWaiting/claim sem aviso (dup. 310) — public/sw.js:24,38

## PARALISADO_DONO (1)

- #324 (A.19) — custo de consulta do painel de erros sem acesso ao banco real — não verificável sem MCP de produção

## IMPLEMENTADO_ERRADO (3)

- #307 (A.18) — assistente de voz responde número fixo '8 jobs em produção' — VoiceCommands.tsx:201
- #338 (A.19) — doc diz 'PWA via vite-plugin-pwa' e 'OfflineProvider'; nenhum existe — docs/agentes/arquitetura.md:75 vs package.json sem vite-plugin-pwa
- #361 (A.19) — docs citam OfflineProvider inexistente (dup. 338) — —

## FALSO_POSITIVO (0)

- (nenhum)

## TOP 10 críticos (linguagem de negócio)

1. **Tela de documentos aberta para qualquer login (#185/#202)** — o menu esconde "Documentos" de operador, mas quem digita o endereço /documents entra. A rota não tem trava de papel (AppRoutes.tsx:249).
2. **Registro de erros que ninguém consegue ler (#323)** — o sistema grava erros sem identificar o usuário, e a regra do banco só mostra ao usuário os erros "dele". Resultado: a tabela cresce (milhões de linhas) e é inútil para suporte (logger.ts:115; policies.md:71).
3. **Seletores que podem quebrar a tela (#295)** — 6 listas de opção usam um valor vazio que a biblioteca atual rejeita; ao abrir, o formulário pode cair com erro (rastreabilidade, passagem de turno etc.).
4. **Assistente de voz inventa número (#307)** — responde sempre "8 jobs em produção", independente da realidade; 9 de 11 botões de voz não fazem nada (#305).
5. **32 de 55 telas sem aviso de falha (#4/#14/#16/#17)** — se a consulta falha, a tela mostra vazio ou zero como se fosse dado real (ex.: BI, Documentos, Produtividade). Risco de decisão em cima de número falso.
6. **Atalho do app instalado leva a página de erro (#315/#340)** — o atalho "Jobs" do ícone no celular/tablet abre "página não encontrada"; manifest também fixa tela em retrato (#317), ruim para tablet na fábrica.
7. **Usuário não sabe quando há versão nova (#310/#320/#366)** — o app instalado serve a versão guardada primeiro e não avisa atualização; operador pode ficar dias numa versão antiga.
8. **Lista de jobs inteira sem limite (#327)** — a busca principal de jobs traz tudo de uma vez; quando passar de 1.000 linhas o servidor corta e itens somem sem aviso.
9. **Textos aparecendo como código na tela (#252)** — duas mensagens (toast de status e título do detalhe do job) mostram a chave técnica crua porque falta a tradução.
10. **Contraste e tamanho de toque abaixo do mínimo (#63/#64/#66/#103)** — texto cinza e botão laranja com texto branco ilegíveis sob luz de fábrica; botões de 40px no kiosk, difíceis para dedo com luva.

Observações:
- Documento de arquitetura (docs/agentes/arquitetura.md:75) afirma PWA via vite-plugin-pwa e OfflineProvider — nenhum dos dois existe (#338/#361).
- Busca Ctrl+K guarda recentes/favoritos sem separar usuário no mesmo computador (#145).
- #324 não verificável sem acesso ao banco de produção nesta sessão.

---

## A.18. Navegação, acessibilidade e idioma (308 pendências)

- **Tratamento global de erro de leitura (QueryCache onError)** — ausente
  - Falta: Adicionar `queryCache: new QueryCache({ onError })` em createQueryClient, reaproveitando createMutationErrorHandler com deduplicação. O commit 69c58cde (#343) mexeu só em client.ts/logger, para registrar a falha no log, e não mostra nada ao usuário.
  - Evidência: src/lib/queryConfig.ts:147-160 `new QueryClient({ defaultOptions: { queries: {...}, mutations: {...} } })` sem queryCache; `grep -rn 'new QueryCache|queryCache' src/` (fora de testes) → nada; src/providers/AppProviders.tsx:46 usa createQueryClient()
  - Fontes: docs/qa/04-PLANO.md:1567 Etapa 077 (UI-19)
- **Estado de erro com 'tentar de novo' nas 6 telas de operação** — parcial
  - Falta: Só PendingQueue tem bloco de erro (etapa 260, PR #301). Faltam KanbanBoard, OperatorView, DailyCalendar, WeeklyCalendar e MonthlyCalendar: nenhuma lê error/isError do useSchedulingData, e só há toast de mutação e SectionErrorBoundary, que pega exceção de render, não falha de consulta.
  - Evidência: src/pages/PendingQueue.tsx:110 `error: schedulingError,` e :330 `if (schedulingError) {`; src/pages/DailyCalendar.tsx:65 e WeeklyCalendar.tsx:148 desestruturam useSchedulingData sem error; MonthlyCalendar/OperatorView/KanbanBoard: grep 'isError|schedulingError' → nada
  - Fontes: docs/qa/04-PLANO.md:1590 Etapa 078 (UI-19)
- **Estado de erro nos 6 painéis de gestão** — ausente
  - Falta: AlertsDashboard, MachineComparisonPage, OperatorHistoryPage e KPIDashboard não têm nenhuma ocorrência de 'error'. OEEDashboard só tem SectionErrorBoundary. ExecutiveDashboard tem bloco de erro, mas sem botão de tentar novamente ('Tente novamente mais tarde').
  - Evidência: `grep -cE 'isError|error'`: AlertsDashboard 0, MachineComparisonPage 0, OperatorHistoryPage 0, KPIDashboard 0, OEEDashboard 1 (import do SectionErrorBoundary); src/pages/ExecutiveDashboard.tsx:127-135 `if (error || !kpis)` com 'Tente novamente mais tarde' sem refetch
  - Fontes: docs/qa/04-PLANO.md:1613 Etapa 079 (UI-19)
- **Estado de erro nas páginas restantes** — ausente
  - Falta: Nenhuma rodada foi registrada. Aplicar o bloco de erro em lotes nas páginas restantes (inventário, logística, rastreabilidade, documentos, TPM, gamificação, SPC, energia, ABC, simulação, status, monitoramento) e registrar a contagem antes e depois no progresso.
  - Evidência: `ls src/pages/*.tsx | wc -l` → 63; `grep -L 'isError' src/pages/*.tsx | wc -l` → 63 (nenhuma página usa isError)
  - Fontes: docs/qa/04-PLANO.md:1636 Etapa 080 (UI-19)
- **Varredura dos demais botões sem ação** — ausente
  - Falta: Não houve rodada registrada. Listar os botões habilitados sem ação real (inclusive os que só disparam um toast fictício) e ligar ou remover em lotes, anotando no progresso o que o dono perde com cada remoção.
  - Evidência: src/pages/InventoryPage.tsx:242 `onClick={() => toast.success("AI analisando padrões de consumo...")}` ao lado de uma sugestão fixa ('Tinta Azul ... mover de B4 para A1', :239); src/features/analytics/components/executive/ExecutiveNorthStar.tsx:15 `onClick={() => toast.info('Drill-down: OEE Global')
  - Fontes: docs/qa/04-PLANO.md:1728 Etapa 084 (UI-21)
- **Links /jobs/new e /seguranca levam a 404** — ausente
  - Falta: Trocar '/jobs/new' por '/new-job' em KanbanFiltersBar.tsx e '/seguranca' por '/security' em useWebPushNotifications.ts.
  - Evidência: src/components/kanban/KanbanFiltersBar.tsx:151 `navigate('/jobs/new')`; src/features/notifications/hooks/useWebPushNotifications.ts:197 `url: '/seguranca'`; as rotas reais estão em src/routes/AppRoutes.tsx:208 (/new-job) e :262 (/security).
  - Fontes: docs/qa/04-PLANO.md:1889 (Etapa 096, NAV-01); 05-PROGRESSO.md:120
- **Três links para /job/:id (rota inexistente) no BI** — ausente
  - Falta: Fazer DrillDownDialog, DelaysAnalysis e o fallback do LossesTable abrirem o diálogo de detalhe da OS, sem navegar para `/job/${id}`.
  - Evidência: src/features/analytics/components/bi/drilldown/DrillDownDialog.tsx:130, src/features/analytics/components/bi/delays/DelaysAnalysis.tsx:67 e src/features/analytics/components/bi/losses/LossesTable.tsx:100 fazem `navigate(`/job/${job.id}`)`. Em AppRoutes.tsx não existe rota /job. FuturisticBI.tsx:347 
  - Fontes: docs/qa/04-PLANO.md:1911 (Etapa 097, NAV-01); 05-PROGRESSO.md:185
- **Busca rápida (Ctrl+K) filtrada por papel** — ausente
  - Falta: Acrescentar `allowedRoles` em CommandItemType/BuildCommandsArgs, reaproveitando os conjuntos de sidebarNavConfig.ts, e filtrar por papel em CommandPaletteAdvanced antes de montar os grupos.
  - Evidência: src/components/navigation/CommandPaletteCommands.tsx:10-32: a interface CommandItemType e BuildCommandsArgs não têm role/allowedRoles; :57 oferece 'nav-security' (/security) sem restrição; `grep role|allowedRoles` em CommandPaletteAdvanced.tsx não retorna nada.
  - Fontes: docs/qa/04-PLANO.md:1933 (Etapa 098, NAV-02); 05-PROGRESSO.md:146
- **Entrada na UI (ou remoção) de /logistics, /simulation, /status, /admin/monitoring** — parcial
  - Falta: Só /admin/monitoring ganhou entrada no menu. Para /logistics, /simulation e /status falta a decisão do dono (publicar com allowedRoles ou remover a rota e a página) e a implementação. A decisão por tela não foi registrada no progresso.
  - Evidência: src/components/layout/sidebar/sidebarNavConfig.ts:109 `{ icon: Gauge, label: 'Monitoramento', href: '/admin/monitoring', allowedRoles: STAFF_ONLY }` (blame f4d13d807, PR #321). As rotas seguem em AppRoutes.tsx:245 (/logistics), :268 (/status) e :269 (/simulation), sem nenhuma referência em src/ fora
  - Fontes: docs/qa/04-PLANO.md:1955 (Etapa 099, NAV-03); 05-PROGRESSO.md:186
- **Erro de leitura de favoritos vira 'favoritos padrão'** — ausente
  - Falta: Em useQuickFavorites, o erro precisa ser lançado (`throw createAppError(...)`), e não descartado com retorno de DEFAULT_FAVORITES. A lista exibida deve sair de `dbFavorites ?? DEFAULT_FAVORITES` só quando a consulta tiver sucesso.
  - Evidência: src/hooks/useQuickFavorites.ts:69-72 `if (error) { const appError = createAppError(...); return DEFAULT_FAVORITES; }` e :80-82 `catch (error) { const appError = ...; return DEFAULT_FAVORITES; }`.
  - Fontes: docs/qa/04-PLANO.md:2023 (Etapa 102, EST-06); 05-PROGRESSO.md:217
- **Botão dentro de link na navegação** — ausente
  - Falta: Trocar `<Link><Button>` por `<Button asChild><Link>`, com um único aria-label, em NavButton.tsx e depois em MainLayout.tsx, AppSidebar.tsx e QuickActions.tsx.
  - Evidência: src/components/layout/sidebar/NavButton.tsx:39-42 `<Link to={item.href} ...><Button variant="ghost" aria-label={item.label}`; src/components/layout/MainLayout.tsx:174-175 e :202-203 `<Link to="/notifications" aria-label=...><Button ... aria-label="Abrir notificações">`; src/components/dashboard/Quic
  - Fontes: docs/qa/04-PLANO.md:2173 (Etapa 111, UI-24); 05-PROGRESSO.md:268
- **Títulos de página em português iguais ao menu, sem '10/10'/'12/10'** — ausente
  - Falta: Usar o label do menu como título em EnergyDashboard, OperatorProductivityPage, MasterAPIPage e TraceabilityPage, e tirar os sufixos '10/10' e '12/10' (DigitalTwin).
  - Evidência: src/pages/EnergyDashboard.tsx:62 'Sustainable Intelligence 10/10'; src/pages/OperatorProductivityPage.tsx:92 'Workforce Performance 10/10'; src/pages/MasterAPIPage.tsx:50 'Master API Master Hub'; src/pages/DigitalTwin.tsx:53 'Gêmeo Digital 12/10 (IA Quântica)'.
  - Fontes: docs/qa/04-PLANO.md:2196 (Etapa 112, UI-25); 05-PROGRESSO.md:269
- **URLs de compartilhamento no index.html** — ausente
  - Falta: Trocar canonical, og:url, og:image, twitter:url e twitter:image para o endereço de produção (etapa 005) e para /logo.png.
  - Evidência: index.html:53, :57 e :65 apontam para https://id-preview--2818fcf7-...lovable.app/ e :60 e :68 para uma imagem r2.dev de preview do lovable.
  - Fontes: docs/qa/04-PLANO.md:2804 (Etapa 145, INF-08)
- **Estado de erro em ABCCostingDashboard, BIDashboard, DocumentsPage** — ausente
  - Falta: Falta ler isError/error dos hooks de consulta e mostrar EmptyState de erro com ação 'tentar novamente' nas três telas: useABCCosts; useKPIs/useOEE/useSchedulingData; DocumentsList, que é o componente que de fato consulta.
  - Evidência: grep -n -E 'isError|error\b|EmptyState|refetch' em src/pages/ABCCostingDashboard.tsx, src/pages/BIDashboard.tsx e src/pages/DocumentsPage.tsx: nenhuma ocorrência. src/components/documents/DocumentsList.tsx também não tem isError/error. Os hooks são desestruturados sem o erro: BIDashboard.tsx:51-53 e
  - Fontes: docs/qa/04-PLANO.md:3231 Etapa 166
- **Estado de erro em EfficiencyDashboard, MLPredictionsDashboard, PackagingDashboard** — ausente
  - Falta: Falta ler o erro dos hooks e mostrar o bloco de erro com retry nas três telas: useEfficiencyAlertHistory/useOEE, useMLPredictions e usePackagingQueue.
  - Evidência: grep de isError/error/EmptyState nos três arquivos: nenhuma ocorrência. EfficiencyDashboard.tsx:29-33, MLPredictionsDashboard.tsx:20-26 e PackagingDashboard.tsx:37 desestruturam só data/isLoading.
  - Fontes: docs/qa/04-PLANO.md:3250 Etapa 167
- **Estado de erro em LogisticsPage, OperatorsPage, OperatorProductivityPage** — ausente
  - Falta: Falta ler o erro de useLogistics, useOperators e useOperatorProductivity/useOperatorEvolution e mostrar o bloco de erro com retry nas três telas.
  - Evidência: grep de isError/error/EmptyState nos três arquivos: nenhuma ocorrência. LogisticsPage.tsx:58 só pega '{ shipments, updateShipment }'. OperatorsPage.tsx:40 e OperatorProductivityPage.tsx:31,43 não pegam o erro.
  - Fontes: docs/qa/04-PLANO.md:3269 Etapa 168
- **Estado de erro em QRScannerPage, SystemMonitoringPage, DigitalTwin** — ausente
  - Falta: Falta o bloco de erro com retry nas três telas. SystemMonitoringPage precisa ler o erro de useMonitoringData. DigitalTwin precisa tratar a falha de useKPIs; hoje só a energia degrada. QRScannerPage precisa expor na UI o erro de ScanHistory/ScanStatsChart.
  - Evidência: src/pages/SystemMonitoringPage.tsx:85 '{ data, isLoading, refetch, isFetching } = useMonitoringData(windowKey)', sem error. src/pages/DigitalTwin.tsx:26 '{ data: kpiData } = useKPIs('day')', sem erro; só energyError existe (linhas 33 e 38). src/components/qrcode/ScanHistory.tsx:59 e ScanStatsChart.t
  - Fontes: docs/qa/04-PLANO.md:3288 Etapa 169
- **Botões 'Histórico' e 'Otimizar' do painel de eficiência** — ausente
  - Falta: Os dois botões seguem sem onClick. Falta ligar cada um a uma ação existente (applySequencing já está disponível em EfficiencyDashboard.tsx:29) ou removê-lo e registrar em 05-PROGRESSO 'Achados novos'.
  - Evidência: src/pages/EfficiencyDashboard.tsx:65 '<Button variant="outline" size="sm" ...><History .../>Histórico</Button>' e :67 '<Button size="sm" className="gap-1.5 ... gradient-primary ..."><TrendingUp .../>Otimizar</Button>', ambos sem onClick.
  - Fontes: docs/qa/04-PLANO.md:3315 Etapa 170
- **Botões 'Resetar Simulação', 'Iniciar What-If' e o de detalhes do Gêmeo Digital** — ausente
  - Falta: Os três botões seguem sem onClick. Falta ligar ou remover cada um e registrar em Achados novos. A página também mostra conteúdo fabricado: o badge 'SECURE HASH: 100% OK', a sugestão de layout com texto fixo e alertas gerados por [1,2].map.
  - Evidência: src/pages/DigitalTwin.tsx:61 '<Button variant="outline" ...>Resetar Simulação' e :65 '<Button className="gap-2 shadow-glow-primary">Iniciar "What-If"', sem onClick. :148 '<Button ...>Ver Detalhes do Estudo', sem onClick. :161 '{[1, 2].map(i => ...' gera alertas fixos.
  - Fontes: docs/qa/04-PLANO.md:3335 Etapa 171
- **Botão de filtro de LogisticsPage e 'Abrir no OpenAPI' de MasterAPIPage** — ausente
  - Falta: Os dois botões seguem sem onClick. Falta ligar o filtro (Filter) a um painel de filtros real ou removê-lo, e fazer o link OpenAPI abrir um documento existente ou removê-lo. Nos dois casos, registrar em Achados novos. A linha do plano (222) desatualizou: o botão agora está na 229.
  - Evidência: src/pages/LogisticsPage.tsx:229 '<Button variant="outline" size="icon"><Filter .../></Button>', sem onClick. src/pages/MasterAPIPage.tsx:157 '<Button variant="link" ...>Abrir no OpenAPI <ExternalLink/>', sem onClick nem href.
  - Fontes: docs/qa/04-PLANO.md:3435 Etapa 176
- **Remover componentes de biblioteca de UI sem uso** — ausente
  - Falta: Remover accordion, carousel, drawer, input-otp, resizable (e resizable.test.tsx), responsive-table, sidebar, stepper e toggle-group de src/components/ui/. Anotar cada remoção em 05-PROGRESSO.md.
  - Evidência: Os 9 arquivos existem e um grep por `components/ui/<nome>` em src acha 0 importadores para cada um. O baseline.json da branch contexto (commit 0292a5e6) continua listando os 9 em alertas.componentes_orfaos, num total de 30 órfãos.
  - Fontes: docs/qa/04-PLANO.md:4216 (Etapa 215, CI-05); 05-PROGRESSO.md:303 [ ]
- **Destino dos componentes órfãos de apoio e acessibilidade** — ausente
  - Falta: O plano divide em três grupos. (a) Aproveitar AccessibleIconButton e FocusTrap (etapa 111). (b) Remover BiometricSecurity, que depende de tabelas de biometria inexistentes. (c) Perguntar ao dono sobre os outros 13: AlertCard, AlertSummaryStats, CalendarSkeleton, CelebrationMoment, ResponsiveContainer, PullToRefresh, QuickActions, GlobalSearch, AuditTrailDrawer, AIInsights, DelaysAnalysis, NotificationCard (e AuthSignupForm, que também está na lista de órfãos). Nada foi feito.
  - Evidência: Os 15 arquivos existem com 0 importadores. A ocorrência de AlertCard em src/components/dashboard/BottleneckWidget.tsx:45 é um componente local de mesmo nome. As ocorrências de ResponsiveContainer são do recharts. O baseline.json no contexto ainda lista todos.
  - Fontes: docs/qa/04-PLANO.md:4254 (Etapa 217, CI-05); 05-PROGRESSO.md:305 [ ]
- **Ícone do Voltar unificado em ArrowLeft** — ausente
  - Falta: Trocar ChevronLeft por ArrowLeft no BackButton (import e uso). O mesmo vale para a saída do PackagingKioskPage, que também usa ChevronLeft. Atualizar o baseline visual.
  - Evidência: src/components/navigation/BackButton.tsx:7 `import { ChevronLeft } from "lucide-react"` e :92 `<ChevronLeft ...>`; src/pages/PackagingKioskPage.tsx:57 `<ChevronLeft className="h-5 w-5 mr-2" />`
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:73-79 (etapa 1)
- **Mapa de hierarquia de rotas src/lib/routeHierarchy.ts (parentOf/ROUTE_PARENT)** — ausente
  - Falta: Criar src/lib/routeHierarchy.ts com ROUTE_PARENT e parentOf derivados do sidebarNavConfig, mais o teste routeHierarchy.test.ts que confere se toda rota tem pai.
  - Evidência: `ls src/lib/routeHierarchy.ts` → No such file or directory; `grep -rn "parentOf\|ROUTE_PARENT" src` → nenhum resultado; src/hooks/use-smart-back.ts:16 `useSmartBack(fallbackTo = '/')`
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:81-102 (etapa 2)
- **Hook único useBackNavigation** — ausente
  - Falta: Criar src/hooks/use-back-navigation.ts, que junta telemetria, sentinela de dialog, dirty-guard e goBack, com fallback em parentOf. Incluir o teste use-back-navigation.test.tsx.
  - Evidência: `ls src/hooks/use-back-navigation.ts` → No such file or directory; `grep -rn useBackNavigation src` → nenhum resultado
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:104-125 (etapa 3)
- **Migrar os 5 pontos de saída para useBackNavigation** — ausente
  - Falta: Depende da etapa 3. A sequência trackNavBack → sentinela → confirmIfDirty(goBack) continua duplicada no swipe, nos atalhos, no header mobile, no breadcrumb e no BackButton.
  - Evidência: src/components/layout/MainLayout.tsx:116-119 (swipe); src/hooks/use-navigation-hotkeys.ts:34-35 e :76-77; src/components/navigation/MobileNavigation.tsx:380-382; Breadcrumbs.tsx:7-11 importa useSmartBack/useDirtyGuard/hasActiveDialogSentinel/trackNavBack
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:127-133 (etapa 4)
- **BackButton com destino de rota-pai** — ausente
  - Falta: Tirar o default fallbackTo='/' e resolver o destino por parentOf(pathname). Sem isso, um deep-link em /machines/compare ainda volta para o Dashboard. Falta também o e2e correspondente.
  - Evidência: src/components/navigation/BackButton.tsx:33 `export function BackButton({ className, fallbackTo = '/' }`; :37 `useSmartBack(fallbackTo)`; tests/e2e/navigation.spec.ts:24 espera fallback para a home
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:135-141 (etapa 5)
- **Mostrar o Voltar em /operator** — parcial
  - Falta: O cabeçalho global já aparece em /operator, porque /operator saiu da lista de exclusão do MainLayout. Mas o BackButton ainda exclui /operator, então o cabeçalho aparece sem o Voltar. Falta remover /operator da lista do BackButton.tsx:43, esconder o botão só na raiz real (!canGoBack && parentOf(pathname)===pathname) e criar o e2e /operator → /kiosk → Voltar.
  - Evidência: src/components/layout/MainLayout.tsx:224 `!['/', '/auth', '/reset-password', '/install', '/track'].includes(...)` (sem /operator); src/components/navigation/BackButton.tsx:43 `["/", "/operator", "/auth", ...].includes(location.pathname)`
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:143-149 (etapa 6)
- **Voltar padronizado no KioskPage** — ausente
  - Falta: Trocar o botão ghost/sm com opacity-50 e navigate direto por um BackButton fallbackTo="/operator" com variante kiosk de 56px. Assim a saída passa pelo dirty-guard e pela telemetria. Criar o e2e de boundingBox ≥ 44px.
  - Evidência: src/pages/KioskPage.tsx:133 `<Button variant="ghost" size="sm" onClick={() => navigate("/operator")} className="opacity-50 hover:opacity-100 ...">`
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:151-157 (etapa 7)
- **Voltar nas rotas públicas /track e /install** — ausente
  - Falta: Em /track, um Voltar que limpa os searchParams (q/j) e volta ao formulário. Em /install, um link "Ir para o sistema" para /. Criar o e2e sem login.
  - Evidência: src/pages/PublicTrackingPage.tsx:45 `const [searchParams] = useSearchParams();` (sem setSearchParams) e nenhum Voltar/ArrowLeft/navigate na página (grep vazio); src/pages/InstallAppPage.tsx: `grep -n "Link\|navigate\|href"` → nenhum resultado
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:167-173 (etapa 9)
- **Item Voltar do menu mobile sem href '#'** — parcial
  - Falta: O MobileNavButton já renderiza motion.button, então na prática não é um link. O item 'back' ainda é declarado com href '#' e href é obrigatório no tipo. Por isso o alerta menu_sem_destino continua no índice de contexto. Falta tornar href opcional e remover o '#'.
  - Evidência: src/components/navigation/MobileNavigation.tsx:43 `href: string;` e :377 `item={{ id: 'back', icon: ArrowLeft, label: 'Voltar', href: '#' }}`; :119 `<motion.button`; git show origin/contexto:docs/contexto/codigo/INDEX.md:235 `- menu_sem_destino: 1 — ex.: Voltar -> #`
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:175-181 (etapa 10)
- **usePageTitle com as 14 rotas sem título** — ausente
  - Falta: Adicionar ao ROUTE_TITLES as 14 rotas: /calendar/monthly, /packaging, /packaging/kiosk, /report-builder, /digital-twin, /inventory, /logistics, /mfa-enrollment, /master-api, /admin/monitoring, /status, /simulation, /audit e /track. Tirar o document.title manual do NotFound. Criar o e2e de título.
  - Evidência: loop `grep -c "'<rota>'" src/hooks/usePageTitle.ts` → 0 para as 14 rotas; src/pages/NotFound.tsx:58 `document.title = 'Página não encontrada | FAST GRAVAÇÕES ...'`
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:183-189 (etapa 11)
- **Módulo único src/lib/routeLabels.ts** — ausente
  - Falta: Criar src/lib/routeLabels.ts com SEGMENT_LABELS e PATH_TITLES, importar nos dois consumidores e criar o teste que falha quando uma rota do AppRoutes.tsx fica sem rótulo.
  - Evidência: `ls src/lib/routeLabels.ts` → No such file; dicionários ainda separados: src/components/navigation/Breadcrumbs.tsx:37 `const routeLabels: Record<string, string> = {` e src/hooks/usePageTitle.ts:10 `const ROUTE_TITLES: Record<string, string> = {`
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:191-197 (etapa 12)
- **Alimentar o BreadcrumbContext nas páginas de detalhe** — morto
  - Falta: O hook useBreadcrumbLabel existe e o Breadcrumbs lê o contexto, mas nenhuma página ou modal chama o hook. O breadcrumb de registro (job, máquina, operador) nunca aparece. Falta chamá-lo em KanbanBoard/JobDetailsModal, MachinesPage e OperatorHistoryPage, e criar o e2e com o código do job na trilha.
  - Evidência: src/contexts/BreadcrumbContext.tsx:53-59 `export function useBreadcrumbLabel(label)` → setItems; `grep -rn useBreadcrumbLabel src` → só a definição e o comentário em src/components/navigation/Breadcrumbs.tsx:146
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:199-212 (etapa 13)
- **PageHeader nas páginas de analytics (onda 1)** — ausente
  - Falta: Adotar o PageHeader em BIDashboard, OEEDashboard, KPIsPage, EfficiencyPage, SPCPage, ABCCostingPage, ReportBuilderPage e MLPredictionsPage, removendo os títulos montados à mão. Criar o e2e de h1 único.
  - Evidência: `grep -rln PageHeader src/pages src/features` → apenas src/pages/NewJobPage.tsx
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:214-220 (etapa 14)
- **PageHeader nas páginas de operação (onda 2)** — ausente
  - Falta: Adotar o PageHeader em KanbanBoard (ações em massa em actions), PendingQueue, AlertsDashboard, PackagingDashboard, InventoryPage, LogisticsPage, TraceabilityPage e ShiftHandoverPage.
  - Evidência: `grep -rln PageHeader src/pages src/features` → apenas src/pages/NewJobPage.tsx
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:222-228 (etapa 15)
- **PageHeader nas páginas de time, inteligência e sistema (onda 3)** — ausente
  - Falta: Adotar o PageHeader nas 14 páginas listadas (OperatorsPage … SimulationPage) e criar o teste que proíbe <h1 fora do PageHeader, com lista de exceções. Obs.: a página citada como SecurityPage não existe; o arquivo real é src/pages/SecurityDashboard.tsx.
  - Evidência: `grep -rln PageHeader src/pages src/features` → apenas NewJobPage.tsx; `ls src/pages | grep -i secur` → SecurityDashboard.tsx
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:230-236 (etapa 16)
- **h1 nas páginas sem título visível** — parcial
  - Falta: A lista do plano está desatualizada ou errada. DailyCalendar, WeeklyCalendar e MonthlyCalendar têm h1 via CalendarHeader, BIDashboard via BIHeader e KioskPage via KioskMode. Continuam sem h1: MfaEnrollmentPage e ResetPasswordPage (só CardTitle, que é h3) e TechnicalAssistantPage (nenhum h1 na página nem em components/technical-assistant). AuthPage só tem o h1 de marca 'FAST GRAVAÇÕES' do BrandLogo, renderizado duas vezes (lg e md), e não um título da tela. Falta também ligar a regra page-has-heading-one no accessibility.spec.ts.
  - Evidência: src/components/calendar/CalendarHeader.tsx:51 `<h1`; src/features/analytics/components/bi/BIHeader.tsx:20 `<h1`; src/components/kiosk/KioskMode.tsx:136 `<h1 ...>{machineName}</h1>`; src/components/ui/card.tsx:107 CardTitle = `<h3`; src/components/ui/BrandLogo.tsx:45 `<h1 ...>FAST GRAVAÇÕES`; src/pag
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:238-244 (etapa 17)
- **aria-current="page" na sidebar** — ausente
  - Falta: Adicionar `aria-current={isActive ? 'page' : undefined}` no Link do NavButton e `aria-current="true"` no grupo ativo do NavGroupComponent. Criar o e2e em /alerts.
  - Evidência: `grep -n aria-current src/components/layout/sidebar/*.tsx` → vazio; src/components/layout/sidebar/NavButton.tsx:39 `<Link to={item.href} ...>` e :42 só `aria-label={item.label}`
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:246-252 (etapa 18)
- **TopProgressBar ligado ao carregamento real** — ausente
  - Falta: Ligar a barra ao Suspense das rotas (NavigationProgressProvider) ou, no mínimo, aplicar o atraso de 150ms e segurar a barra até o h1 aparecer. Hoje é um timer fixo de 500ms.
  - Evidência: src/components/navigation/TopProgressBar.tsx:14-18 `useEffect(() => { ... setTimeout(() => setLoading(false), 500) ... }, [location.pathname])`
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:254-260 (etapa 19)
- **Remover window.confirm (usar useConfirm)** — parcial
  - Falta: O PendingQueue já usa AlertDialog na exclusão em massa. Restam 3 confirmações nativas: KanbanBoard:461, TechniqueManagement:244 (confirm global) e PackagingSlaOverridesManager:120 (confirm global). Falta trocá-las por useConfirm com texto que nomeia o objeto e a quantidade, e criar o e2e de Escape.
  - Evidência: src/pages/KanbanBoard.tsx:461 `if (window.confirm('Excluir permanentemente estes jobs?'))`; src/components/settings/TechniqueManagement.tsx:244 `if (confirm(msg)) {`; src/features/packaging/components/PackagingSlaOverridesManager.tsx:120 `if (!confirm('Remover este override de SLA?')) return;`; src/
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:262-268 (etapa 20)
- **Texto padronizado do diálogo do dirty-guard** — parcial
  - Falta: As ações 'Continuar editando' e 'Sair sem salvar' já existem. O título ainda é 'Descartar alterações não salvas?' e não o padrão 'Sair sem salvar?'. O corpo é genérico ('nesta página') e não nomeia o formulário, porque useDirtyForm não recebe nome. O botão de descarte não usa estilo destrutivo. Não há teste de foco inicial no botão seguro.
  - Evidência: src/contexts/DirtyFormContext.tsx:131 `<AlertDialogTitle>Descartar alterações não salvas?</AlertDialogTitle>`; :133 'Você tem alterações não salvas nesta página...'; :137-138 Cancel 'Continuar editando' / Action 'Sair sem salvar'; :155 `export function useDirtyForm(isDirty: boolean, onDiscard?: () =
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:270-276 (etapa 21)
- **useDirtyForm em todos os formulários de criação/edição** — ausente
  - Falta: Só o NewJobPage registra o guard. Falta registrar nos formulários de máquina, operador, técnica, override de SLA de embalagem, checklist pré-produção e execução de TPM (nos modais, só enquanto abertos). Criar um e2e por formulário.
  - Evidência: `grep -rln "useDirtyForm(" src --include=*.tsx` → apenas src/contexts/DirtyFormContext.tsx e src/pages/NewJobPage.tsx
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:278-284 (etapa 22)
- **Hook useTabParam (?tab=)** — ausente
  - Falta: Criar src/hooks/use-tab-param.ts (REPLACE, default fora da URL) e o teste use-tab-param.test.tsx.
  - Evidência: `ls src/hooks/use-tab-param.ts` → No such file or directory; 50 arquivos com `<Tabs` (`grep -rln "<Tabs" src | wc -l` → 50)
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:286-301 (etapa 23)
- **?tab= nas páginas de maior tráfego (onda 1)** — ausente
  - Falta: Ligar a aba à URL em SettingsPage, SecurityDashboard, BIDashboard, OEEDashboard e JobDetailsModal (compondo com ?modal=). Depende da etapa 23.
  - Evidência: `grep -c "useSearchParams\|searchParams"` → 0 em src/pages/SettingsPage.tsx, BIDashboard.tsx, OEEDashboard.tsx; `grep -c "useSearchParams\|useModalParam" src/components/jobs/JobDetailsModal.tsx` → 0
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:303-309 (etapa 24)
- **?tab= nas páginas restantes (onda 2)** — ausente
  - Falta: Migrar as demais telas com <Tabs> e documentar as exceções decorativas. Criar o teste/lint que barra <Tabs com useState em arquivo novo.
  - Evidência: useSearchParams só em 5 arquivos (`grep -rln useSearchParams src` → use-modal-param.ts, InventoryPage, TechnicalKnowledgeBase, PublicTrackingPage, DailyCalendar) contra 50 arquivos com <Tabs
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:311-317 (etapa 25)
- **Hook useFilterParams (filtros na URL)** — ausente
  - Falta: Criar src/hooks/use-filter-params.ts com serialização em searchParams, REPLACE, debounce de 300ms em campos de texto e validação Zod. Criar o teste de round-trip e de URL inválida.
  - Evidência: `ls src/hooks/use-filter-params.ts` → No such file or directory
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:319-325 (etapa 26)
- **Filtros na URL em KanbanBoard e PendingQueue** — ausente
  - Falta: Migrar técnica, máquina, prioridade, busca, status e ordenação para useFilterParams. No Kanban os filtros só persistem em localStorage, e a busca nem isso. No PendingQueue tudo é useState puro. Criar o e2e filtrar → abrir job → Voltar.
  - Evidência: src/pages/KanbanBoard.tsx:65 `useState('')` (busca), :69-71 `useState(() => safeGetItem('kanban-filter-...'))`; src/pages/PendingQueue.tsx:54-59 `useState` para searchTerm/selectedTechnique/selectedPriority/sortField/sortDirection/selectedStatus
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:327-333 (etapa 27)
- **Filtros na URL nas demais listas** — parcial
  - Falta: Só o InventoryPage tem filtro na URL (?categoria=, além de ?items= e ?modal=). Faltam AlertsDashboard, OperatorsPage, DocumentsPage, TraceabilityPage, LogisticsPage e AuditTrailPage, mais um e2e por lista.
  - Evidência: src/pages/InventoryPage.tsx:60 `next.set('categoria', value)` e :65 `searchParams.get('items')`; `grep -c useSearchParams` → 0 em OperatorsPage, DocumentsPage, TraceabilityPage, LogisticsPage, AuditTrailPage e AlertsDashboard
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:335-341 (etapa 28)
- **Paginação de tabela na URL (?page=/?per=)** — ausente
  - Falta: Passar currentPage/itemsPerPage do ScanHistory para searchParams com REPLACE e criar o e2e de voltar à página 3.
  - Evidência: src/components/qrcode/ScanHistory.tsx:49 `const [currentPage, setCurrentPage] = useState(1);` e :50 `const [itemsPerPage, setItemsPerPage] = useState(15);`
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:343-349 (etapa 29)
- **ErrorBoundary por rota com Voltar e 'Tentar de novo'** — ausente
  - Falta: Envolver o Suspense de ProtectedPage/PublicPage com uma RouteErrorBoundary (ou SectionErrorBoundary) renderizada dentro do layout, com 'Tentar de novo' (remount por key) e 'Voltar'. Falta também o teste: componente que lança erro mantém a sidebar e o Voltar funciona.
  - Evidência: src/routes/AppRoutes.tsx:126-129: ProtectedPage = ProtectedRoute > PageTransition > Suspense. Em :148-150 PublicPage = PageTransition > Suspense, sem boundary. src/App.tsx:11 tem só GlobalErrorBoundary no topo. grep 'RouteErrorBoundary' em src não retorna nada. As SectionErrorBoundary de MainLayout.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:351 (etapa 30)
- **Estado de erro de query nas páginas (QueryState / isError)** — parcial
  - Falta: Criar o componente QueryState (pending/erro com refetch/vazio) e adotá-lo em PackagingKioskPage (que ainda mostra 'Fila zerada' quando a leitura falha), KanbanBoard e AlertsDashboard. Falta também o e2e com page.route() abortando a chamada. Só a PendingQueue foi coberta, pela etapa 260 do plano de QA.
  - Evidência: grep 'QueryState' em src: nada. Fora de teste, 'isError' só aparece em src/lib/errorHandling.ts:274 (isErrorCode). src/pages/PackagingKioskPage.tsx:18 desestrutura só {data, isLoading, refetch}, e em :70-73 'sorted.length === 0' mostra 'Fila zerada'. src/pages/KanbanBoard.tsx:93-97 não lê error de u
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:359 (etapa 31)
- **onError global no QueryClient** — ausente
  - Falta: Adicionar ao createQueryClient um QueryCache({ onError }) que dispare um toast sonner, deduplicado por queryKey, e registre em navTelemetry/Sentry. Falta também o teste de deduplicação.
  - Evidência: src/lib/queryConfig.ts:147-161: new QueryClient({ defaultOptions }) sem queryCache nem mutationCache. grep 'QueryCache|MutationCache' em src (fora de teste) só acha queryConfig.ts:148, sem cache configurado. O cliente é usado em src/providers/AppProviders.tsx:46.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:367 (etapa 32)
- **Unificar os dois toasters em um** — ausente
  - Falta: Migrar os 9 consumidores de use-toast para sonner, remover <Toaster /> de App.tsx e deixar use-toast só como re-export. Falta também o e2e de região única.
  - Evidência: src/App.tsx:13-14 monta <Toaster /> e <Sonner /> ao mesmo tempo. use-toast é importado em 10 arquivos fora de teste: ui/toaster.tsx, FavoritesManager.tsx, VoiceCommands.tsx, useTechnicalSheetMutations.ts, useQuickFavorites.ts, useDocuments.ts, useBitrix24Sync.ts, usePushNotifications.ts, BIDashboard
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:375 (etapa 33)
- **Stepper único: adotar src/components/ui/stepper.tsx** — ausente
  - Falta: Trocar o stepper escrito à mão em NewJobPage pelo componente Stepper (mantendo nav aria-label) e usá-lo nos fluxos MFA/TPM/checklist. Falta também o teste com aria-current na etapa certa.
  - Evidência: src/components/ui/stepper.tsx existe, mas grep 'ui/stepper' em src não retorna nenhum importador. src/pages/NewJobPage.tsx:245-256 continua com o stepper manual (nav aria-label='Etapas do cadastro', aria-current='step').
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:383 (etapa 34)
- **MotionConfig global com reducedMotion='user'** — ausente
  - Falta: Envolver a árvore em src/providers/AppProviders.tsx com <MotionConfig reducedMotion='user'>. Falta também o e2e com emulateMedia({reducedMotion:'reduce'}) medindo a transição em menos de 50ms.
  - Evidência: grep 'MotionConfig' em src: nenhuma ocorrência. useReducedMotion continua só em ui/micro-interactions.tsx, ui/celebration.tsx e calendar/AgendaView.tsx. grep 'reducedMotion|emulateMedia' em tests/: nada.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:391 (etapa 35)
- **Skeleton com a forma da tela em todas as rotas** — parcial
  - Falta: Criar skeletons com a forma certa para formulário (/new-job, /settings, /mfa-enrollment), chat (/assistant), scanner (/scanner), kiosk (/kiosk) e as demais rotas que hoje caem no DashboardPageSkeleton genérico. Falta também a visual regression / comparação de altura.
  - Evidência: Em src/routes/AppRoutes.tsx os fallbacks são: 14 DashboardPageSkeleton, 20 KPIPageSkeleton, 13 ListPageSkeleton, 3 Calendar, 3 Auth, 1 Kanban, 1 Efficiency, 1 Table. As 14 rotas com DashboardPageSkeleton são: /design-system /install /track / /alerts /new-job /assistant /scanner /shift-handover /noti
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:407 (etapa 37)
- **Transição com View Transitions API, atrás de flag** — ausente
  - Falta: Decisão de arquitetura visual do dono (etapa marcada [DONO]). Se aprovada: experimento com feature flag em AnimatedRoutes usando document.startViewTransition, view-transition-name no card do job e no h1, e medição de FPS.
  - Evidência: grep 'startViewTransition' em src: nenhuma ocorrência. PageTransition continua com framer-motion (src/components/layout/PageTransition.tsx:46-56).
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:431 (etapa 40, [DONO])
- **Gesto de avançar (swipe à esquerda): avaliar e decidir** — ausente
  - Falta: A avaliação não foi feita. Ela depende da telemetria da etapa 146 (uso real do swipe-back acima de 15%) para decidir. Se implementar: gesto só a partir da borda (<24px) e desligado em /kanban e /pending.
  - Evidência: src/components/layout/MainLayout.tsx:112-123 passa só onSwipeRight para useSwipeGesture, sem onSwipeLeft. Não há registro de decisão no repo.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:447 (etapa 42)
- **Zona de borda para o swipe-back (conflito com drag do Kanban)** — ausente
  - Falta: Criar a opção edgeOnly (ex.: 24px) em useSwipeGesture e o registro useDragSurface() declarado pelo Kanban durante o arraste, para desligar o swipe. Falta também o e2e mobile: arrastar card no /kanban sem mudar a URL.
  - Evidência: src/components/layout/MainLayout.tsx:112-122 aplica useSwipeGesture no <main> inteiro com threshold: 80. grep 'edgeOnly|useDragSurface' em src: nada. src/hooks/use-swipe-gesture.ts:4-33 não tem opção de borda.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:455 (etapa 43)
- **Indicador de swipe coerente com a decisão de borda e com rótulo do destino** — ausente
  - Falta: Fazer o SwipeIndicator ler a mesma decisão do gesto (hook compartilhado) e mostrar o rótulo do destino ('Voltar para Máquinas') via parentOf. Falta também o e2e em /machines/compare.
  - Evidência: src/components/navigation/SwipeIndicator.tsx:13-28 usa uma instância própria de useSwipeGesture e decide só por isRoot ('/', '/operator', '/auth'). Mostra apenas o ícone ArrowLeft, sem rótulo de destino.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:463 (etapa 44)
- **Documentar o padrão de navegação no design system** — parcial
  - Falta: A NavigationSection existe, mas só mostra os componentes genéricos do shadcn (Breadcrumb, NavigationMenu, Tabs). Faltam exemplos de BackButton (desktop/kiosk), PageHeader, Breadcrumbs reais do app, Stepper, estados de erro de rota e a regra 'history primeiro, rota-pai depois' com links ao código. Falta também o axe na rota.
  - Evidência: src/components/design-system/sections/NavigationSection.tsx:1-8 importa BreadcrumbExamples e os outros exemplos genéricos. Só existem navigation/BreadcrumbExamples.tsx, NavigationMenuExamples.tsx e TabsExamples.tsx. grep 'BackButton|PageHeader|Stepper|useSmartBack' nessas seções: nada.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:483 (etapa 46)
- **Contraste de --muted-foreground** — ausente
  - Falta: Escurecer --muted-foreground no tema claro (~20 12% 40%), conferir o par no escuro e registrar o cálculo de contraste. Falta também o axe color-contrast no sweep.
  - Evidência: src/index.css:60 continua '--muted-foreground: 20 10% 50%' sobre :37 '--background: 30 20% 97%'. Só o bloco @media (prefers-contrast: high) (index.css:367-378) usa 0 0% 30%.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:491 (etapa 47)
- **Contraste de texto branco sobre --primary** — ausente
  - Falta: O plano pede levar duas amostras ao dono (escurecer --primary para ~24 95% 42% ou trocar --primary-foreground) e aplicar a escolhida. Sem decisão visual registrada. Falta também o axe color-contrast nas rotas com botão primário.
  - Evidência: src/index.css:50-51 continua '--primary: 24 95% 53%' / '--primary-foreground: 0 0% 100%'. O próprio tests/e2e/accessibility.spec.ts:5-9 reconhece a dívida ('botao Novo Lote, branco sobre --primary = 2.74:1') e por isso tira /traceability do sweep.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:499 (etapa 48)
- **Piso de fonte: eliminar text-[8px]/text-[9px]** — ausente
  - Falta: Criar as classes text-nav/text-meta/text-badge (mínimo de 11-12px) em src/index.css e substituir primeiro em NavButton, AppSidebar, MobileNavigation e Breadcrumbs. Falta também a visual regression da sidebar.
  - Evidência: grep -ro 'text-\[8px\]\|text-\[9px\]' src/components/navigation src/components/layout | wc -l = 4 (MobileNavigation.tsx, AppSidebar.tsx x2, sidebar/NavButton.tsx). Em src inteiro são 236 de 8/9px e 977 de 8/9/10px. grep 'text-nav|text-meta|text-badge' em src/index.css: nada.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:507 (etapa 49)
- **Alvo de toque de 44px no size='icon' do Button** — ausente
  - Falta: Mudar buttonVariants para size icon com min-h-11 min-w-11 e sm com min-h-9, revisando as telas densas. Falta também o teste de boundingBox >= 44 nas rotas do sweep.
  - Evidência: src/components/ui/button.tsx:121 'icon: "h-10 w-10"' (40px), :118 'sm: "h-9 ..."', :122-123 icon-xs h-6 e icon-sm h-8. Há 170 usos de size="icon" em src.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:515 (etapa 50)
- **Foco visível padronizado nos controles de navegação** — ausente
  - Falta: Criar a utilitária focus-nav (focus-visible:ring-2 ring-primary ring-offset-1), remover o focus:ring-0 da paleta e trocar focus: por focus-visible: no AppSidebar. Falta também o e2e de Tab pela sidebar.
  - Evidência: src/components/navigation/CommandPaletteAdvanced.tsx:133 'className="border-0 focus:ring-0"'. src/components/layout/AppSidebar.tsx:190, :211 e :316 usam 'focus:ring-2', enquanto sidebar/NavButton.tsx:45 usa focus-visible. grep 'focus-nav' em src/index.css: nada.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:523 (etapa 51)
- **Rotular botões-ícone sem nome acessível (começando pelo kiosk)** — ausente
  - Falta: Adicionar aria-label aos botões-ícone do KioskMode ('Atualizar fila', 'Entrar em tela cheia', e no botão de foco, que tem só title) e varrer os outros por área. Falta também o axe button-name incluindo /kiosk e /packaging/kiosk.
  - Evidência: src/components/kiosk/KioskMode.tsx:164 '<Button variant="outline" size="icon" onClick={onRefresh}>' e :167 '...onClick={toggleFullscreen}>' sem aria-label. Em :156-160 o botão de foco tem só title. Há 148 linhas com size="icon" sem aria-label na mesma linha. tests/e2e/accessibility.spec.ts:9 ROUTES 
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:531 (etapa 52)
- **Cartões clicáveis acessíveis por teclado** — ausente
  - Falta: Converter os Card/div com onClick em <Link>/<button> ou botão-overlay com aria-label. Falta também o e2e: Tab até o card da fila + Enter abre o job.
  - Evidência: Seguem sem tabIndex/onKeyDown/role: src/pages/OperatorView.tsx:149 (Card cursor-pointer onClick), src/components/operator/OperatorReadyJobCard.tsx:23, src/components/operator/OperatorProductionCard.tsx:27 e src/features/analytics/components/executive/ExecutiveNorthStar.tsx:15 (Card onClick que dispa
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:539 (etapa 53)
- **Hierarquia de títulos consistente (h1/h2/h3)** — ausente
  - Falta: Definir a regra no design system (h1 só no PageHeader, h2 por card de seção, h3 em subitem) e migrar área por área, começando pelo analytics. Falta também o axe heading-order no sweep. Depende das etapas 14-16 (PageHeader).
  - Evidência: PageHeader é usado em 1 arquivo de src/pages (grep -rln 'PageHeader' src/pages | wc -l = 1). Não há regra de títulos em src/components/design-system/sections. O sweep axe (tests/e2e/accessibility.spec.ts:22-25) usa tags WCAG genéricas, sem verificação dedicada de heading-order, e cobre só 4 rotas.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:547 (etapa 54)
- **Posição padronizada da ação primária (PageHeader actions)** — ausente
  - Falta: Adotar PageHeader.actions nas páginas, documentar a regra (ação de página em actions, ação de item no item, ação em massa em barra contextual) na seção do design system e adicionar o checklist no template de PR.
  - Evidência: PageHeader segue em 1 página (grep -rln 'PageHeader' src/pages | wc -l = 1). NavigationSection.tsx não documenta ações.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:555 (etapa 55)
- **Estados padronizados do botão (hover/active/disabled/loading)** — parcial
  - Falta: Unificar a escala de 'pressionado' (a base usa 0.97, BackButton 95 e NavButton 0.98) e remover as classes duplicadas nos chamadores. Falta pôr o estado loading no próprio buttonVariants/Button com aria-busy (o LoadingButton separado não tem aria-busy e é usado só em JobDetailsModal). Faltam também os testes de aria-busy/disabled.
  - Evidência: src/components/ui/button.tsx:10 base 'active:scale-[0.97]'. src/components/navigation/BackButton.tsx:85 'active:scale-95'. src/components/layout/sidebar/NavButton.tsx:45 'active:scale-[0.98]'. button.tsx:307-344 LoadingButton com disabled + spinner, sem aria-busy. grep 'aria-busy' em src (fora de te
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:563 (etapa 56)
- **Feedback em menos de 100ms em todo controle que navega (useNavFeedback)** — parcial
  - Falta: Criar useNavFeedback() com trigger('light') em onPointerDown e aplicá-lo a cards, breadcrumb e paleta. Hoje só NavButton e BackButton dão háptico/som, e no click, não no pointer-down. Falta também o e2e medindo pointerdown até a primeira mudança visual.
  - Evidência: src/components/layout/sidebar/NavButton.tsx:28-31 handleClick com trigger('light') e SoundFeedback.navForward() no onClick (:38). grep 'useNavFeedback|onPointerDown' em src (fora de teste): nada.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:571 (etapa 57)
- **Indicador de 'carregando' nos botões de submit (isPending + aria-busy)** — parcial
  - Falta: Padronizar todo submit no estado loading da etapa 56, ligado ao isPending da mutation, com rótulo 'Salvando…' e aria-busy='true'. Hoje cada tela faz à mão (48 'disabled={...isPending}' espalhados, NewJobPage com useState isSubmitting) e nenhum usa aria-busy. Falta também o e2e com mutation atrasada (contagem de requests = 1).
  - Evidência: src/pages/NewJobPage.tsx:107 'const [isSubmitting, setIsSubmitting] = useState(false)', e :500-502 disabled={isSubmitting} com 'Criando...'. grep 'disabled={[^}]*isPending' em src = 48 linhas. grep 'aria-busy' em src (fora de teste) = 0.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:579 (etapa 58)
- **Toast com Desfazer nas ações reversíveis** — parcial
  - Falta: Só o Kanban tem Desfazer. Esse Desfazer devolve apenas o status: não desfaz actual_start_time/actual_end_time gravados na transição, não trata erro e usa a duração padrão do sonner, não a janela de 8s. Faltam os outros 4 fluxos mais usados (arquivar alerta, marcar lido etc.). O ToastWithUndo (onUndo) está montado, mas nenhum código chama onUndo. Falta o e2e mover card -> Desfazer -> card volta.
  - Evidência: src/pages/KanbanBoard.tsx:177-182 grava actual_*_time; 190-200 action 'Desfazer' só faz jobsService.update({status}); grep 'onUndo' fora de ToastWithUndo.tsx -> vazio; ToastContainer montado em src/components/design-system/ProductDesignProvider.tsx:52; grep 'Desfazer|undo' tests/e2e -> vazio
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:587 (etapa 59)
- **Posição e duração únicas para toasts** — ausente
  - Falta: Ainda há 3 a 4 sistemas de toast: Toaster do Radix, Sonner, NetworkStatusToaster e o ToastContainer do ToastWithUndo (bottom-right próprio). O Sonner não define position, duration nem closeButton, e não há variante para kiosk (top-center, 8s) via useDevice. Falta o teste visual.
  - Evidência: src/App.tsx:13-15 (<Toaster/>, <Sonner/>, <NetworkStatusToaster/>); src/components/ui/sonner.tsx:10-22 sem position/duration; src/features/notifications/components/ToastWithUndo.tsx:301 position='bottom-right'
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:595 (etapa 60)
- **Diferenciar link interno de ação (remover seta-texto)** — ausente
  - Falta: Trocar os textos com seta manual por BackButton ou Link com ArrowLeft. Definir a regra visual: Link sublinhado no hover, ação = Button.
  - Evidência: grep -rn '← ' src --include=*.tsx -> src/components/integrations/IntegrationHub.tsx:61 '← Voltar para Integrações', src/pages/TechnicalKnowledgeBase.tsx:206 '← Voltar para lista', src/components/onboarding/SystemOnboarding.tsx:203 '← Voltar'
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:603 (etapa 61)
- **Animação de entrada só no conteúdo, não na sidebar** — ausente
  - Falta: A sidebar ainda refaz o stagger dos grupos a cada montagem. Falta initial={false} ou desligar o stagger após a primeira montagem, e falta a medição de FPS.
  - Evidência: src/components/layout/AppSidebar.tsx:221 <StaggeredList staggerDelay={0.03}> sem initial={false}. As páginas envolvem o próprio <MainLayout> (ex.: src/pages/PendingQueue.tsx:358), então a sidebar remonta a cada rota
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:611 (etapa 62)
- **Animação de modal padronizada** — parcial
  - Falta: A animação já está centralizada nos primitivos ui/*, mas é animate-bounce-in de 0.5s com spring. O padrão pedido é fade + scale 0.98->1 em 180ms. No Sheet, a abertura dura 500ms. Não há MotionConfig global. Falta o visual regression de Dialog, Sheet e AlertDialog. Ponto a favor: o reduced-motion global zera as animações CSS.
  - Evidência: src/components/ui/dialog.tsx:39-40, alert-dialog.tsx:37, sheet.tsx:32 'data-[state=open]:animate-bounce-in'; src/index.css:855-856 'bounce-in 0.5s var(--easing-spring)'; src/index.css:464-472 reduced-motion; grep MotionConfig src -> vazio
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:619 (etapa 63)
- **Skeleton no lugar de spinner (kiosk)** — ausente
  - Falta: Trocar os spinners de página inteira do /kiosk e do /packaging/kiosk por skeleton com a forma da fila, e varrer os demais spinners. Falta o teste visual do loading.
  - Evidência: src/pages/KioskPage.tsx:120-126 div animate-spin de página inteira; src/pages/PackagingKioskPage.tsx:66-69 Loader2 animate-spin 'Carregando fila…'
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:627 (etapa 64)
- **Estado vazio com próxima ação** — parcial
  - Falta: O EmptyState existe (src/components/ui/empty-state.tsx, usado em 15 arquivos), e o PendingQueue já separa erro de vazio. O PackagingKioskPage segue com 'Fila zerada': sem isError, sem botão Atualizar e sem horário. Falta adotar o padrão em todas as listas e o e2e com fila vazia.
  - Evidência: src/pages/PackagingKioskPage.tsx:18 não lê isError; 70-75 'Fila zerada' sem action; src/pages/PendingQueue.tsx:330-340 EmptyState variant='error' com 'Tentar novamente'
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:635 (etapa 65)
- **Carimbo 'Atualizado às HH:MM' nas telas de operação** — ausente
  - Falta: Exibir dataUpdatedAt das queries, com cor de atenção após 5 min, em /kiosk, /packaging/kiosk, /operator e /pending. Falta o e2e com clock do Playwright. Hoje o PackagingKiosk mostra a hora do render, que não se atualiza e não é a hora do dado.
  - Evidência: grep -rn 'dataUpdatedAt' src -> vazio; grep 'Atualizado às' src -> vazio; src/pages/PackagingKioskPage.tsx:48 format(new Date(), ...HH:mm)
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:643 (etapa 66)
- **Badge de contagem com rótulo acessível no NavButton** — ausente
  - Falta: Compor o aria-label com a contagem ('X (N pendentes)') e marcar o badge visual com aria-hidden. Falta o e2e getByRole com o nome que inclui a contagem.
  - Evidência: src/components/layout/sidebar/NavButton.tsx:42 aria-label={item.label} sem badge; 57-62 spans do badge sem aria-hidden
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:651 (etapa 67)
- **Densidade via compactMode** — morto
  - Falta: compactMode existe no contexto e no schema, mas nenhum componente o lê. useUserPreferences também não tem nenhum consumidor. Falta o controle na UI, a classe no body, os tokens CSS e o teste nos dois modos.
  - Evidência: grep compactMode src -> só src/contexts/UserPreferencesContext.tsx:10,20 e src/schemas/settingsSchema.ts:9; grep useUserPreferences em .tsx -> só a definição (UserPreferencesContext.tsx:66)
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:659 (etapa 68)
- **Unificar as 4 classes de ErrorBoundary** — ausente
  - Falta: As 4 classes continuam separadas, e 3 forçam window.location.reload() no retry. Falta RouteErrorBoundary (não existe), falta tornar ui/error-boundary.tsx um re-export, falta remount por key e faltam os testes por boundary.
  - Evidência: classes em src/components/ui/error-boundary.tsx:18, src/components/error/GlobalErrorBoundary.tsx:17, src/components/ui/section-error-boundary.tsx:26, src/components/auth/AuthErrorBoundary.tsx:16; reload em error-boundary.tsx:80, GlobalErrorBoundary.tsx:40, AuthErrorBoundary.tsx:54; grep RouteErrorBo
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:667 (etapa 69)
- **Texto de erro orientado a ação, via i18n, com código de suporte** — parcial
  - Falta: O texto está em PT-BR, mas é literal: os boundaries não usam useTranslation. Não mostra o id do evento do Sentry. Mostra o stack trace cru ao usuário, e as ações são 'Início' e 'Recarregar', não 'Voltar para <área>'. Falta o teste das 3 partes.
  - Evidência: src/components/error/GlobalErrorBoundary.tsx:69 'Ops! Algo deu errado' literal; 82-88 'Stack Trace / Debug Info' com error.stack; 91-106 'Início'/'Recarregar'; grep useTranslation|eventId|Sentry nos 4 boundaries -> vazio
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:675 (etapa 70)
- **aria-live para mudanças assíncronas (useLiveAnnounce)** — parcial
  - Falta: O AccessibilityProvider está montado e tem as regiões polite e assertive, mas useLiveAnnounce não tem nenhum consumidor. Ligar o anúncio a filtro aplicado, item movido, sync offline e fila do kiosk atualizada. Falta o e2e lendo a região.
  - Evidência: src/main.tsx:80 <AccessibilityProvider>; src/components/accessibility/AccessibilityProvider.tsx:9 useLiveAnnounce e 49-52 regiões; grep 'useLiveAnnounce|useAnnounce' fora do módulo -> vazio
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:683 (etapa 71)
- **Ordem de DOM/tab coerente no cabeçalho global** — ausente
  - Falta: As toolbars fixed de ações globais aparecem no DOM antes do header da página (Voltar, breadcrumb, título). Reordenar para: skip links, Voltar, breadcrumb, título, ações da página, ações globais. Falta o e2e com a sequência de 10 Tab.
  - Evidência: src/components/layout/MainLayout.tsx:155 e 193 role='toolbar' (fixed) antes de 225 <header>, 228 BackButton e 233 Breadcrumbs
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:691 (etapa 72)
- **lang dinâmico no <html>** — ausente
  - Falta: Atualizar document.documentElement.lang ao trocar o idioma (handler do LanguageSwitcher ou evento languageChanged do i18n). Falta o e2e.
  - Evidência: grep 'documentElement.lang|languageChanged' src -> vazio; index.html:2 <html lang='pt-BR'> fixo
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:699 (etapa 73)
- **Skip links fora do MainLayout** — ausente
  - Falta: Os SkipLinks só existem no MainLayout. Faltam em /auth, /reset-password, /kiosk, /packaging/kiosk, /track, /install e /design-system, cada rota com alvo #main-content. Falta o axe 'bypass' nessas rotas.
  - Evidência: grep '<SkipLinks' src -> só src/components/layout/MainLayout.tsx:132; o alvo padrão é '#main-content' (src/components/accessibility/index.tsx:11), mas o <main> do layout tem id='main-content-scroll' (MainLayout.tsx:146): NÃO VERIFICADO se MainContent fornece #main-content
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:707 (etapa 74)
- **Escape registrado sem ação** — ausente
  - Falta: Remover o atalho Escape inerte ou dar a ele a ação de fechar a sobreposição do topo. Falta o e2e com dois Escape em sequência.
  - Evidência: src/components/shortcuts/KeyboardShortcuts.tsx:72 { keys: ['Escape'], description: 'Fechar Modal/Dialog', action: () => {} }
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:715 (etapa 75)
- **Lista de atalhos verdadeira, de um único mapa; Alt+R sem reload** — parcial
  - Falta: A ajuda já lista Alt+←/B/H/N/S/R, mas como array manual separado do hook, então os dois podem divergir. Gerar ajuda e hook de um mapa único. Trocar o reload do Alt+R e do comando 'Atualizar Dados' da paleta por refetch das queries. Falta o vitest que compara o mapa com o hook.
  - Evidência: src/components/shortcuts/KeyboardShortcuts.tsx:31-38 GLOBAL_NAV_SHORTCUTS (manual), renderizado em 224; src/hooks/use-navigation-hotkeys.ts:64-68 confirmIfDirty(() => window.location.reload()); src/components/navigation/CommandPaletteCommands.tsx:60 reload
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:723 (etapa 76)
- **Rótulo único entre sidebar, breadcrumb e título (routeLabels.ts)** — ausente
  - Falta: routeLabels.ts não existe (etapa 12), e os três rótulos continuam divergindo. Falta o teste de divergência por rota.
  - Evidência: ls src/lib/routeLabels.ts -> não existe; src/components/layout/sidebar/sidebarNavConfig.ts:47 'KPIs e Ocupação' vs src/hooks/usePageTitle.ts:20 'KPIs' vs src/components/navigation/Breadcrumbs.tsx:54 'KPIs'; sidebarNavConfig.ts:45 'Produção 10/10' vs Breadcrumbs.tsx:71 'Fábrica Autônoma'
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:731 (etapa 77)
- **GlobalSearch órfão** — morto
  - Falta: Remover src/components/navigation/GlobalSearch.tsx, que não tem importadores. O plano prevê fazer isso junto da etapa 171.
  - Evidência: grep -rn 'GlobalSearch\b' src fora do próprio arquivo -> vazio; o arquivo existe
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:739 (etapa 78)
- **Preferência de tamanho de fonte** — ausente
  - Falta: Adicionar fontSize ('normal'|'grande'|'extra') a UserPreferences, aplicar font-size no :root e criar o controle em /settings. Falta o e2e de getComputedStyle.
  - Evidência: grep fontSize src/contexts/UserPreferencesContext.tsx src/schemas/settingsSchema.ts -> vazio; grep 'fontScale|textSize|tamanho da fonte' src -> vazio
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:767 (etapa 81)
- **Layout usável em zoom 200%** — ausente
  - Falta: Corrigir os pontos de corte: trocar px por rem (1053 linhas com text-[Npx] em .tsx), permitir quebra de linha em rótulos e rever o h-dvh overflow-hidden do layout. Falta o e2e em 640x512 sem overflow horizontal.
  - Evidência: grep -c 'text-\[[0-9]*px\]' em src/**/*.tsx somado = 1053; src/components/layout/MainLayout.tsx:130 'flex h-dvh w-full ... overflow-hidden'; nenhum e2e com 640x512 (grep setViewportSize -> só 390/375)
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:775 (etapa 82)
- **Sidebar colapsada operável por teclado** — parcial
  - Falta: O botão de recolher tem aria-label, mas não tem aria-expanded, e a mudança de estado não é anunciada. Falta o e2e (colapsar por teclado, ir ao 3º item, Enter) com axe.
  - Evidência: src/components/layout/AppSidebar.tsx:190 Button onClick=setCollapsed aria-label={collapsed?'Expandir menu':'Recolher menu'} sem aria-expanded; aria-expanded só em src/components/layout/sidebar/NavGroupComponent.tsx:66
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:783 (etapa 83)
- **Foco correto em modais empilhados** — ausente
  - Falta: Testar e garantir que o foco volta ao modal de baixo (onCloseAutoFocus) sem interferência da sentinela. Falta o e2e: abrir job, confirmar exclusão, Escape, foco dentro do modal do job.
  - Evidência: grep onCloseAutoFocus src -> vazio; não há e2e de modal empilhado (o activeElement em tests/e2e/accessibility.spec.ts:182 é da paleta Cmd+K)
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:791 (etapa 84)
- **Anunciar troca de rota em região aria-live** — ausente
  - Falta: Criar a região polite com 'Entrou em <título>' a cada troca de pathname, suprimida quando o foco já foi ao h1. Depende de PATH_TITLES/routeLabels (etapa 12). Falta o e2e via paleta.
  - Evidência: grep 'aria-live|Entrou em' em src/components/layout src/components/navigation src/routes -> vazio; useLiveAnnounce sem consumidor (AccessibilityProvider.tsx:9)
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:799 (etapa 85)
- **Landmarks completos e únicos em cada rota** — parcial
  - Falta: Há <main> no MainLayout, no PackagingKioskPage e no MfaEnrollmentPage. Faltam em KioskPage, AuthPage, ResetPasswordPage, PublicTrackingPage e InstallAppPage. Na sidebar há dois landmarks de navegação aninhados: o aside com role='navigation' e o <nav> interno sem aria-label. O sweep axe desliga a regra 'region' e não roda landmark-one-main nas rotas fora do layout.
  - Evidência: grep -l '<main' src/pages/*.tsx src/components/kiosk/*.tsx -> só MfaEnrollmentPage.tsx e PackagingKioskPage.tsx; src/components/layout/AppSidebar.tsx:138 role='navigation' + 220 <nav> sem aria-label; tests/e2e/accessibility.spec.ts:9 ROUTES=['/','/operator','/kpis','/oee'] e 24 .disableRules(['regio
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:807 (etapa 86)
- **Rótulos associados nos campos de busca/filtro** — ausente
  - Falta: A busca do NotFound usa só placeholder, com type='text', sem <Label>/aria-label e sem type='search'. O input da paleta também só tem placeholder (o nome acessível do cmdk NÃO VERIFICADO). Falta a auditoria dos filtros e o axe 'label' nas rotas com filtro.
  - Evidência: src/pages/NotFound.tsx:123-129 <Input type='text' placeholder='Buscar páginas...'> sem label; src/components/navigation/CommandPaletteAdvanced.tsx:131-134 <CommandInput placeholder=...> sem aria-label
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:815 (etapa 87)
- **Mensagem de erro de campo ligada ao campo (NewJobPage)** — parcial
  - Falta: O form.tsx (shadcn) já liga aria-invalid e aria-describedby, mas o NewJobPage não usa FormControl/FormMessage: usa Controller + Input + <p> solto, sem aria-invalid, sem aria-describedby e sem id na mensagem. Ao avançar etapa, chama trigger(fields) sem {shouldFocus:true} e sem mover o foco para o primeiro campo inválido. Também não há e2e que confira o foco e o aria-invalid.
  - Evidência: src/components/ui/form.tsx:93-94 (aria-describedby/aria-invalid); src/pages/NewJobPage.tsx:186-189 handleNextStep com `await trigger(fields)` sem foco; NewJobPage.tsx:290-293 `<Input ... className={errors.order_number ? 'border-destructive' : ''} />` + `<p className="text-xs text-destructive">` sem 
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:823 etapa 88
- **Alvos de 56px no kiosk (size="kiosk")** — ausente
  - Falta: Criar size "kiosk" (56px) no buttonVariants e aplicá-lo nos controles de /kiosk (KioskPage, KioskMode), com espaçamento ≥12px. Falta também o e2e que mede boundingBox no viewport de tablet.
  - Evidência: src/components/ui/button.tsx:116-124: os tamanhos vão até xl h-12 e icon-lg h-12, sem 'kiosk'; src/pages/KioskPage.tsx:133 Voltar com size="sm" e opacity-50; src/components/kiosk/KioskMode.tsx:158,164,167 com size="icon" (h-10); nenhum spec e2e mede alvos do kiosk
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:831 etapa 89
- **Modo de alto contraste** — parcial
  - Falta: Hoje só existe o @media (prefers-contrast: high) automático. Falta o tema 'high-contrast' selecionável no ThemeContext/ThemeToggle (next-themes), com bordas de 2px e sem opacity em texto. Falta também a verificação axe color-contrast-enhanced.
  - Evidência: src/index.css:366-380 bloco `@media (prefers-contrast: high)` com --muted-foreground 0 0% 30%; src/contexts/ThemeContext.tsx:2 usa só next-themes (claro/escuro); grep 'high-contrast|highContrast' em src sem resultado
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:847 etapa 91
- **Não depender só de cor para estado de job** — parcial
  - Falta: No card expandido a prioridade tem ícone + texto, mas o texto some no mobile (hidden sm:inline). Na vista compacta a prioridade é só ícone, sem aria-label, e o 'aging' é só um ponto colorido com title. É preciso texto ou rótulo acessível redundante em todos os modos, e o e2e/revisão de deuteranopia.
  - Evidência: src/components/kanban/DraggableJobCard.tsx:130-133 Badge compacto só com <PriorityIcon/>; :130 `<div className="w-1.5 h-1.5 rounded-full ... ${aging.dot}" title=...>`; :209 `<span className="hidden sm:inline">{priority.label}</span>`; prazo tem texto ('Nd atrasado') em :46
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:855 etapa 92
- **Tabelas com scope/caption/aria-sort** — ausente
  - Falta: Não há scope="col"/"row" em nenhum th, só 2 usos de TableCaption e nenhum aria-sort. Falta tornar caption e scope padrão no table.tsx e ligar o aria-sort ao estado de ordenação.
  - Evidência: grep -c 'scope="col"|scope="row"' em src = 0; grep '<TableCaption' = 2 usos; grep 'aria-sort' em src sem resultado; src/components/ui/table.tsx:78 caption só como componente opcional
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:871 etapa 94
- **Swipe-back com alternativa por botão no mobile** — parcial
  - Falta: O BackButton continua retornando null no mobile. O Voltar existe na barra inferior (MobileNavigation), mas a barra some ao rolar para baixo (y:100, opacity:0), então o botão não fica sempre visível. Falta garantir a visibilidade permanente do Voltar (ou exibir o BackButton no header mobile) e o e2e mobile em 5 rotas.
  - Evidência: src/components/navigation/BackButton.tsx:70-71 `if (isMobile) { return null; }`; src/components/navigation/MobileNavigation.tsx:344-347 `animate={{ y: isVisible || sheetOpen ... ? 0 : 100, opacity: ... ? 1 : 0 }}`; :377 item Voltar; grep "name: /Voltar/" em tests/ sem resultado
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:879 etapa 95
- **Tempo suficiente em avisos e sessões** — parcial
  - Falta: O aviso de sessão com opção de estender já existe. Falta: toast de erro persistente (o sonner usa a duração padrão e só o NetworkStatusToaster usa Infinity); avisos críticos do kiosk sem auto-dismiss (o kiosk fica fora do MainLayout e, portanto, do SessionProvider); e2e com clock.
  - Evidência: src/features/auth/hooks/useSessionTimeout.tsx:55-56 (warningTimeout=25, logoutTimeout=5), :172 extendSession; src/components/layout/MainLayout.tsx:129 <SessionProvider>; src/components/ui/sonner.tsx:12-21 sem duration por tipo; grep 'duration: Infinity' = só src/components/offline/NetworkStatusToast
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:895 etapa 97
- **Atalhos de teclado desativáveis (shortcutsEnabled)** — ausente
  - Falta: Adicionar shortcutsEnabled em UserPreferences e respeitá-lo em useNavigationHotkeys (e nos demais hotkeys), com UI de preferência e teste vitest.
  - Evidência: grep 'shortcutsEnabled|keyboardShortcuts' em src sem resultado; src/hooks/use-navigation-hotkeys.ts:17-35 registra Alt+← sem checar preferência; src/contexts/UserPreferencesContext.tsx:3-19 só tem soundEnabled etc.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:903 etapa 98
- **Rótulo e foco no MobileQuickActions (FAB)** — parcial
  - Falta: O gatilho já tem aria-label/aria-expanded e as ações têm texto visível. Falta prender o foco enquanto o FAB está aberto, fechar com Escape, devolver o foco ao gatilho e o e2e/axe por teclado.
  - Evidência: src/components/navigation/MobileQuickActions.tsx:148-149 aria-label/aria-expanded; :116-118 label em <span>; :82-84 backdrop só com onClick; grep 'Escape|FocusTrap|focus' no arquivo sem resultado
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:911 etapa 99
- **Som e háptico respeitando preferência** — parcial
  - Falta: O som já respeita soundEnabled. O háptico (useHapticFeedback) chama navigator.vibrate sem checar preferência nem prefers-reduced-motion. Falta o teste vitest do hook.
  - Evidência: src/lib/soundFeedback.ts:49-61 lê soundEnabled; src/hooks/use-haptic-feedback.tsx:33-41 `'vibrate' in navigator` → navigator.vibrate(...) sem condição de preferência
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:919 etapa 100
- **Sidebar sem depender de tooltip no tablet** — parcial
  - Falta: O aria-label já existe. Falta impedir o colapso da sidebar no tablet (isTablet), ou mostrar o rótulo abaixo do ícone, e o e2e no viewport de tablet.
  - Evidência: src/components/layout/sidebar/NavButton.tsx:42 aria-label, :56 rótulo só se !collapsed||isMobile, :67-69 Tooltip quando collapsed; src/components/layout/AppSidebar.tsx:41,47 collapsed livre, sem uso de isTablet
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:927 etapa 101
- **Foco não obscurecido pelo cabeçalho fixo** — ausente
  - Falta: Adicionar scroll-padding-top em #main-content-scroll (ou scroll-margin-top nos focáveis) com a altura das barras fixas z-40, e o e2e de boundingBox.
  - Evidência: grep 'scroll-padding|scroll-margin|scroll-pt-|scroll-mt-' em src (*.css, *.tsx) sem resultado; src/components/layout/MainLayout.tsx:155,193 barras `fixed ... z-40`
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:935 etapa 102
- **Textos de navegação via i18next** — ausente
  - Falta: Migrar os literais do BackButton e do item Voltar do MobileNavigation para t() no namespace navigation (que já existe nos locales), incluindo o aria-label, e criar o teste de modo estrito.
  - Evidência: src/components/navigation/BackButton.tsx:88 aria-label="Voltar para a página anterior", :94 e :98 'Voltar' literal, sem useTranslation; src/components/navigation/MobileNavigation.tsx:377 label: 'Voltar' literal (embora :283 tenha t); src/i18n/locales/pt-BR.json:449 "navigation"
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:943 etapa 103
- **Leitura falada de números e horários** — ausente
  - Falta: Não há forma falada para códigos de job e horários nos cards de fila nem no breadcrumb. Os aria-labels repetem o texto visual. Falta também a revisão com leitor de tela documentada.
  - Evidência: src/components/kanban/DraggableJobCard.tsx:89,155 aria-label={`Abrir job ${job.order_number} - ${job.client}`} (sem forma falada); grep 'spokenTime|toSpoken' em src sem resultado
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:951 etapa 104
- **Modo de uma mão no tablet (barra inferior)** — ausente
  - Falta: A barra inferior só renderiza com isMobile. No tablet não há barra inferior com Voltar/atualizar/buscar nas rotas de operação, nem o e2e correspondente.
  - Evidência: src/components/navigation/MobileNavigation.tsx:340 `if (!isMobile) return null;`; src/hooks/use-device.tsx:76-77 isMobile < MOBILE_BREAKPOINT, isTablet separado
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:959 etapa 105
- **AccessibilityProvider sem consumidor** — morto
  - Falta: O provider está montado, mas useLiveAnnounce não tem nenhum consumidor, e o useAnnounce de hooks.ts também não é importado em lugar nenhum. É preciso ligar a anúncios reais (troca de rota, mudanças assíncronas) ou remover. Falta também o teste do anúncio.
  - Evidência: src/main.tsx:14,80-82 monta <AccessibilityProvider>; grep 'useLiveAnnounce|useAnnounce' fora de src/components/accessibility só acha a definição em AccessibilityProvider.tsx:9 e hooks.ts:50
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:967 etapa 106
- **Rótulo acessível no indicador de rede/offline** — parcial
  - Falta: O OfflineReadyIndicator já tem aria-label. Faltam: role="status"/aria-live no banner do NetworkStatusIndicator; aria-label ou texto no ícone Wifi/WifiOff do KioskMode; role="status" no badge offline do KioskPage; e2e com setOffline.
  - Evidência: src/components/offline/OfflineReadyIndicator.tsx:99-107 aria-label por estado; src/hooks/useNetworkStatus.tsx:218-236 motion.div sem role/aria-live; src/components/kiosk/KioskMode.tsx:151-155 <Wifi/>/<WifiOff/> sem rótulo; src/pages/KioskPage.tsx:139-142 Badge 'MODO RESILIÊNCIA ATIVO (OFFLINE)' sem 
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1007 etapa 111
- **Foco inicial padronizado em modal de job** — ausente
  - Falta: Padronizar o foco no título (tabindex=-1, via onOpenAutoFocus) no dialog.tsx e usar autoFocus explícito só onde houver campo principal. Falta o e2e de activeElement.
  - Evidência: grep 'onOpenAutoFocus|tabIndex|autoFocus' em src/components/ui/dialog.tsx e src/components/jobs/JobDetailsModal.tsx sem resultado
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1015 etapa 112
- **Nome acessível distinto para controles repetidos** — parcial
  - Falta: Os cards do Kanban e da Agenda já incluem o número da OS no nome. Outras listas repetem nomes genéricos (ex.: 'Editar template'/'Excluir template' em cada TemplateCard). Faltam as linhas de tabela (auditoria, inventário) e o e2e de nomes únicos.
  - Evidência: src/components/kanban/DraggableJobCard.tsx:89,155 `Abrir job ${job.order_number} - ${job.client}`; src/components/calendar/AgendaView.tsx:67; src/components/shift/checklist-templates/TemplateCard.tsx:50,58 aria-label="Editar template"/"Excluir template" fixos
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1023 etapa 113
- **Progresso 'Etapa X de N' no stepper** — ausente
  - Falta: Falta o rótulo visível e o aria-label 'Etapa N de M' no stepper do NewJobPage (e no Stepper compartilhado), a estimativa do que falta e o e2e/axe.
  - Evidência: src/pages/NewJobPage.tsx:246-271: o nav aria-label='Etapas do cadastro' só traz número, círculo e título. Não há texto 'Etapa ... de' em lugar nenhum: grep 'Etapa' no arquivo só acha essa linha 246.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1075 etapa 119
- **useFormDraft para todos os formulários longos** — ausente
  - Falta: Faltam o hook useFormDraft(key, values) com debounce e versão de esquema, a aplicação nos formulários de máquina, operador, técnica, override de SLA e relatório customizado, e o teste src/hooks/use-form-draft.test.ts. Hoje só o NewJobPage tem rascunho, gravado sem debounce a cada watch e sem versão.
  - Evidência: grep 'useFormDraft|use-form-draft|fg-draft:' em src e tests não acha nada. O rascunho é exclusivo de src/pages/NewJobPage.tsx:51 (DRAFT_KEY_BASE) e :143-166 (persistDraft em cada watch).
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1083 etapa 120
- **Aviso de rascunho restaurado com Descartar** — parcial
  - Falta: Hoje só aparece um toast efêmero. Faltam a faixa persistente no topo do formulário com o horário do rascunho (saved_at já é gravado) e a ação 'Descartar' que limpa o localStorage e reseta o form, mais o e2e.
  - Evidência: src/pages/NewJobPage.tsx:139 mostra toast.info('Rascunho restaurado — continue de onde parou.') sem ação. saved_at é gravado na :151 e nunca é exibido. O clearDraft (:127-130) só roda pelo dirty-guard ou ao apagar todo o conteúdo.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1091 etapa 121
- **Modais longos com ?modal=** — ausente
  - Falta: Falta adotar useModalParam em JobDetailsModal, MaintenanceExecutionModal, ProductionRegistrationModal e PreProductionChecklistModal, com o dirty-guard no back, mais o e2e por modal.
  - Evidência: grep 'useModalParam' fora de testes acha só src/hooks/use-modal-param.ts, src/components/navigation/DialogHistoryGuard.tsx (comentário) e src/pages/InventoryPage.tsx:88-89. Os quatro modais são controlados por useState: KioskPage.tsx:131 (open={isProductionModalOpen}) e OperatorView.tsx:43-44,100.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1107 etapa 123
- **Deep link ?modal=job&id=** — ausente
  - Falta: Falta padronizar ?modal=job&id=<jobId>: o modal deve carregar o registro pelo id e, se o id for inválido, mostrar erro dentro do modal com 'Voltar para a fila'. Falta também o e2e em /kanban.
  - Evidência: grep "modal=job|searchParams.get('id')|'modal'" em src/*.tsx acha só src/pages/InventoryPage.tsx:78. JobDetailsModal não lê searchParams.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1115 etapa 124
- **Confirmação de ação irreversível nomeando objeto e quantidade** — ausente
  - Falta: Não existe hook useConfirm, e a pré-condição (etapa 20) não foi feita. A exclusão em massa do Kanban ainda usa window.confirm com texto genérico, sem quantidade e sem consequência. Faltam o diálogo com título 'Excluir N jobs?', o corpo com o que não volta, a exigência de digitar a quantidade acima de 10 itens e o e2e.
  - Evidência: src/pages/KanbanBoard.tsx:461 tem 'if (window.confirm('Excluir permanentemente estes jobs?')) handleBulkAction('delete')'. grep 'useConfirm' em src não retorna nada.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1123 etapa 125
- **Detectar e cortar loops de voltar** — parcial
  - Falta: Os redirects já usam replace. Falta instrumentar navHistory/navTelemetry para emitir 'nav.loop' quando a mesma rota aparecer 3 vezes em 5 entradas, e o e2e de /abc → Voltar.
  - Evidência: src/routes/AppRoutes.tsx:223 e :235 já usam <Navigate ... replace />. grep 'nav.loop|navLoop' em src não retorna nada.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1139 etapa 127
- **Pós-criação ir ao registro criado com replace** — ausente
  - Falta: Depois do insert, o código navega para '/' sem replace e sem o id. O insert não faz .select('id'), então não há id para abrir o job. Faltam navigate('/kanban?modal=job&id=<id>', {replace:true}), que depende da etapa 124, e o e2e.
  - Evidência: src/pages/NewJobPage.tsx:209-228: supabase.from('jobs').insert({...}) sem .select(), e depois navigate('/') na :228 sem { replace: true }.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1147 etapa 128
- **Dirty-guard com 'Salvar e sair'** — ausente
  - Falta: O diálogo só tem 'Continuar editando' e 'Sair sem salvar'. Faltam registrar no useDirtyForm um callback de save + isValid, a terceira ação 'Salvar e sair' e o motivo quando o form está inválido, mais o e2e.
  - Evidência: src/contexts/DirtyFormContext.tsx:133-138: AlertDialogCancel 'Continuar editando' e AlertDialogAction 'Sair sem salvar'. Não há opção de salvar.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1155 etapa 129
- **Card 'Continuar onde parou' no Dashboard** — ausente
  - Falta: Faltam o card no Dashboard listando rascunhos e checklists parciais com link para a etapa certa, que depende das etapas 118 e 120, e o e2e.
  - Evidência: grep -i 'continuar onde parou|ResumeCard|rascunho' em src/pages/Index.tsx e src/components/dashboard não retorna nada.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1163 etapa 130
- **Validação por etapa com foco no primeiro erro** — parcial
  - Falta: A validação por etapa e a mensagem inline existem. Faltam o foco no primeiro campo inválido (trigger(fields, { shouldFocus: true }) ou setFocus), a rolagem até ele, o anúncio aria-live de quantos campos faltam e o e2e com activeElement.
  - Evidência: src/pages/NewJobPage.tsx:186-190: 'await trigger(fields)' sem shouldFocus (no RHF o padrão é false). grep 'aria-live|setFocus|shouldFocus' no arquivo não acha nada. As mensagens inline estão nas linhas :293, :304 e seguintes.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1171 etapa 131
- **Voltar etapas sem perder o preenchido** — parcial
  - Falta: Os dados são preservados porque há um único useForm e o botão 'Anterior' existe. Faltam tornar as etapas concluídas clicáveis no stepper (hoje são divs) e o e2e de voltar à 1 e conferir 2 e 3. O fluxo tem só 2 etapas.
  - Evidência: src/pages/NewJobPage.tsx:116 tem um único useForm. :483-488 tem o botão 'Anterior' com setStep(s-1). :248-258: os indicadores são <div> sem onClick, com aria-current='step' na atual.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1179 etapa 132
- **Etapa 'Revisar e confirmar'** — ausente
  - Falta: O NewJobPage não tem etapa de revisão: são só 'Identificação' e 'Agendamento e detalhes', e o submit fica na 2ª. Faltam a etapa de resumo em leitura com 'Editar' por bloco e o e2e.
  - Evidência: src/pages/NewJobPage.tsx:76-87 define STEPS com 2 itens (identificacao, agendamento). :494-502 mostra 'Criar Job' já na última etapa de edição.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1187 etapa 133
- **Timeout de fluxo no kiosk com retomada** — ausente
  - Falta: Não há detecção de inatividade no kiosk nem no ProductionRegistrationModal. Faltam o aviso de 30s depois de 3 min, salvar parcial sem descartar, voltar à fila e o e2e com clock.
  - Evidência: grep -i 'idle|inativ|timeout|setTimeout' em src/pages/KioskPage.tsx, src/components/kiosk/KioskMode.tsx e src/components/operator/ProductionRegistrationModal.tsx acha só KioskMode.tsx:94 (setInterval do relógio).
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1211 etapa 136
- **PIN para sair do kiosk** — ausente
  - Falta: O dono precisa decidir se exige PIN, por máquina ou global, e quem gerencia o PIN. Também falta a PR de proposta com o fluxo desenhado. A saída segue com um clique, sem reautenticação.
  - Evidência: src/pages/KioskPage.tsx:132-134 tem Button ghost opacity-50 onClick={() => navigate('/operator')} 'Sair do Kiosk'. grep 'useReauth|ReauthContext|pin' em KioskPage.tsx e src/components/kiosk não acha nada.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1219 etapa 137 [DONO]
- **Guard de leitura em andamento (scanner/kiosk)** — ausente
  - Falta: O dirty-guard só está registrado no NewJobPage. Faltam o registro para leitura e registro em andamento no /scanner e no kiosk, o texto próprio ('Há N itens lidos e não registrados') e o e2e.
  - Evidência: grep 'useDirtyForm(' fora de testes acha só src/contexts/DirtyFormContext.tsx e src/pages/NewJobPage.tsx. grep 'useDirtyForm|useBlocker|beforeunload' em QRScannerPage.tsx, components/qrcode, KioskPage.tsx, ProductionRegistrationModal.tsx e KioskMode.tsx não retorna nada (exit=1).
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1227 etapa 138
- **Anterior/Próximo dentro do JobDetailsModal** — ausente
  - Falta: Faltam as setas Anterior/Próximo e os atalhos ←/→ trocando o ?id= na ordem filtrada da lista. Isso depende das etapas 124 e 26-28.
  - Evidência: grep -i 'anterior|próximo|onNext|onPrev|ChevronLeft|ChevronRight|ArrowRight' em src/components/jobs/JobDetailsModal.tsx não acha nada.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1235 etapa 139
- **Destacar item e devolver foco ao fechar modal** — parcial
  - Falta: A rolagem é preservada pelo ScrollRestoration e o Radix devolve o foco por padrão (não verificado em runtime). Falta aplicar 'deeplink-focus-highlight' no item ao fechar o modal: hoje esse destaque só roda via ?focus= no MainLayout. Falta também o e2e com o 8º item.
  - Evidência: src/hooks/use-deeplink-focus.ts:30 adiciona a classe e é chamado só em src/components/layout/MainLayout.tsx:69 (useDeepLinkFocus()). Nenhum modal o aciona ao fechar: grep 'deeplink-focus-highlight' não acha mais nada.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1243 etapa 140
- **Onboarding contextual por fluxo** — ausente
  - Falta: Continuam dois tours globais (SystemOnboarding no MainLayout e OnboardingTour no ProductDesignProvider), com chave localStorage global e não por usuário. Faltam as dicas por fluxo (primeiro job, primeiro checklist, primeira TPM) com 'não mostrar de novo' marcada por usuário e o e2e.
  - Evidência: src/components/layout/MainLayout.tsx:289 monta <SystemOnboarding />. src/components/design-system/ProductDesignProvider.tsx:41 monta <OnboardingTour>. SystemOnboarding.tsx:8 usa STORAGE_KEY='onboarding_completed_v1', sem userId. grep 'ContextualTip|firstVisit|não mostrar de novo' em src não acha nad
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1267 etapa 143
- **Etapa do fluxo no breadcrumb** — ausente
  - Falta: Nenhuma página alimenta o BreadcrumbContext: useBreadcrumbLabel existe e não tem nenhum consumidor. Faltam incluir a etapa atual do NewJobPage no breadcrumb, deixar os anteriores clicáveis com aria-current no atual e o e2e.
  - Evidência: grep 'useBreadcrumbLabel(' em src/*.tsx acha só a definição em src/contexts/BreadcrumbContext.tsx:53. grep 'useBreadcrumb' em NewJobPage.tsx não acha nada. Breadcrumbs.tsx:109 lê os contextItems, que ficam sempre vazios.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1283 etapa 145
- **Busca devolve o foco ao ponto anterior ao fechar** — parcial
  - Falta: Não há tratamento explícito do foco: nada guarda document.activeElement e não há onCloseAutoFocus. Só resta o retorno padrão do Radix, não comprovado aqui. focus:ring-0 continua no input. Falta o e2e que foca um card, abre com Cmd+K, aperta Escape e confere activeElement no card. O teste atual só confirma que o diálogo fecha.
  - Evidência: src/components/navigation/CommandPaletteAdvanced.tsx:128 <CommandDialog open onOpenChange> sem onCloseAutoFocus; :133 className="border-0 focus:ring-0"; src/components/ui/command.tsx:26-39 sem onCloseAutoFocus; tests/e2e/accessibility.spec.ts:186-188 só afirma toBeHidden
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1499 (etapa 171)
- **Busca navega preservando o contexto de origem** — parcial
  - Falta: A navegação já é PUSH (navigate(path) sem replace), mas não passa state: { from: pathname }. O useBackNavigation que usaria esse state não existe. Falta o e2e: de /kanban, buscar 'OEE', abrir, Voltar e voltar a /kanban.
  - Evidência: src/components/navigation/CommandPaletteAdvanced.tsx:70-73 navigateTo → navigate(path); src/components/navigation/useCommandEntities.tsx:15 navigate(path); grep 'useBackNavigation|state.from' em src: 0
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1507 (etapa 172)
- **Resultados de busca com a rota-pai visível** — ausente
  - Falta: O item mostra só nome, descrição e atalho, sem o caminho (ex.: 'Equipe › Produtividade'). Falta derivar o caminho de routeHierarchy + routeLabels, que não estão disponíveis como módulo. Falta também o e2e com um termo ambíguo.
  - Evidência: src/components/navigation/CommandPaletteAdvanced.tsx:166-185 (render: name, description, badge, shortcut; sem caminho); grep 'routeHierarchy' em src: 0
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1515 (etapa 173)
- **Busca encontra registros, não só telas** — parcial
  - Falta: Hoje a busca acha job (order_number/cliente), máquina (nome/código) e material de estoque. Não acha operador por nome. Todo resultado só abre a lista (/kanban, /machines, /inventory) em vez do deep-link ?modal=job&id=. Os jobs vêm só do que useOperatorDashboardData carrega (não verificado se cobre todos). Falta o e2e: buscar o código de um job e o modal abrir direto.
  - Evidência: src/components/navigation/useCommandEntities.tsx:42-55 inventário → navigateTo('/inventory'); :58-71 máquinas → '/machines'; :74-87 jobs → '/kanban'; nenhuma busca de operador no arquivo (93 linhas)
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1523 (etapa 174)
- **Histórico/favoritos da paleta por usuário** — ausente
  - Falta: Prefixar com userId as chaves command_recent e command_favorites e limpá-las no logout (SIGNED_OUT). Falta também o teste A busca → logout → B com histórico vazio.
  - Evidência: src/components/navigation/CommandPaletteAdvanced.tsx:49-50 lê localStorage 'command_recent'/'command_favorites' sem userId, e as linhas 78 e 83 gravam sem prefixo. Um grep por 'command_recent' em src só encontra esse arquivo, então nenhuma limpeza acontece no logout.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1531 (etapa 175)
- **Botão de busca visível (tablet sem teclado)** — ausente
  - Falta: Montar um botão 'Buscar' no cabeçalho do MainLayout (desktop) e no MobileNavigation/FAB (tablet). O componente CommandPaletteTriggerAdvanced já existe, mas nenhum lugar o renderiza. Falta o e2e getByRole('button',{name:/Buscar/}).
  - Evidência: CommandPaletteTriggerAdvanced é definido em src/components/navigation/CommandPaletteAdvanced.tsx:204-215, e um grep por 'CommandPaletteTriggerAdvanced' em src só encontra essa definição. Grep por 'Buscar' em src/components/layout, MobileNavigation.tsx e MobileQuickActions.tsx: nenhum resultado. A pa
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1539 (etapa 176)
- **QuickFavoritesBar: revisar 500 linhas e custo** — parcial
  - Falta: Medir o bundle e o tempo de montagem, reduzir para no máximo 5 favoritos com menu de overflow e enxugar o componente. Faltam axe e visual regression do topo. O aria-label por atalho já existe.
  - Evidência: `wc -l` dá 500 linhas em src/components/layout/QuickFavoritesBar.tsx e 260 em src/hooks/useQuickFavorites.ts. MAX_FAVORITES = 6 (useQuickFavorites.ts:48). aria-label={fav.label} em QuickFavoritesBar.tsx:117. A barra é carregada em MainLayout.tsx:22 e 158.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1547 (etapa 177)
- **Favoritar tela atual com filtro (pathname+search) e nome do usuário** — parcial
  - Falta: O favorito precisa guardar pathname+search, aceitar o rótulo dado pelo usuário e ter estrela genérica no PageHeader (actions). Hoje o path é fixo no código, a lista fica em localStorage sem userId e há dois sistemas paralelos (user_favorites no banco e localStorage 'user_favorites'). Falta o e2e.
  - Evidência: Em src/components/navigation/FavoritesManager.tsx:25 STORAGE_KEY='user_favorites' (localStorage) e o item guarda só {path,name} (linhas 20-21, 48). O path vem fixo: KanbanBoard.tsx:376 <FavoriteButton path="/kanban" name="Kanban" /> e Index.tsx:221 path="/". O PageHeader.tsx:8,38 tem actions, mas se
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1555 (etapa 178)
- **Central de notificações com filtro na URL** — ausente
  - Falta: Levar activeTab, severityFilter e searchQuery para a URL (?tipo=, ?lidas=) e usar useDeepLinkFocus para destacar o item de origem. O useFilterParams (etapa 26) não existe. Falta o e2e.
  - Evidência: src/pages/NotificationsPage.tsx:58-60 guarda os filtros em useState('all'/''). Grep por 'useFilterParams|useTabParam' em src: nenhum resultado.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1587 (etapa 182)
- **Propagar preferências entre abas** — parcial
  - Falta: Tratar o evento 'storage' em useLocalStorage e em UserPreferencesContext (compactMode, fontSize etc.). O tema usa next-themes, que sincroniza via storage, mas isso é comportamento da biblioteca e está NÃO VERIFICADO. Falta o teste.
  - Evidência: src/hooks/useLocalStorage.ts:1-30 não tem addEventListener('storage'). src/contexts/UserPreferencesContext.tsx:34 e 44 usam localStorage 'user-preferences' sem listener. O único listener de storage em src é useThemeSound.ts:44. ThemeProvider do next-themes em AppProviders.tsx:100.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1635 (etapa 188)
- **Botão 'Copiar link desta visão'** — ausente
  - Falta: Botão no PageHeader (actions) que copia location.href e mostra toast, oculto no kiosk. Depende de os filtros estarem na URL (etapas 23-28, cujos hooks não existem). Falta o e2e.
  - Evidência: Grep por 'Copiar link|Link copiado|location.href)' em src/*.tsx: nenhum resultado. useFilterParams/useTabParam não existem em src.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1643 (etapa 189)
- **Link 'Ver status do sistema' nos estados de erro** — ausente
  - Falta: Incluir link para /status nos estados de erro e, no /status, mostrar o que está degradado em linguagem de negócio. Falta o e2e.
  - Evidência: Grep por '"/status"|'/status'|to="/status|status do sistema' em src (fora de AppRoutes): só um texto sem relação em Bitrix24ConfigPage.tsx:184. Rota em AppRoutes.tsx:268.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1707 (etapa 197)
- **Pré-requisito: zona de borda no swipe-back** — ausente
  - Falta: Implementar a zona de borda de 24px e desligar o swipe em superfícies de arraste (/kanban, /pending) antes de qualquer etapa de gesto. Hoje o swipe vale para o <main> inteiro, a partir de qualquer x.
  - Evidência: src/components/layout/MainLayout.tsx:112-123 usa useSwipeGesture({ onSwipeRight..., threshold: 80 }). src/hooks/use-swipe-gesture.tsx:61-67: o handleTouchStart grava touch.clientX sem checar a borda.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1742 (Riscos: drag-and-drop × swipe-back / etapa 44)
- **Base do Voltar (2→5), títulos, estado em URL** — ausente
  - Falta: A ordem recomendada começa pelas etapas 2-5 (routeHierarchy) e 23/26 (useTabParam/useFilterParams), e nenhuma existe. Isso bloqueia 178, 182, 189, 192 e 195 deste trecho.
  - Evidência: `ls` responde No such file para src/lib/routeHierarchy.ts e src/lib/routeLabels.ts. Grep por 'useFilterParams|useTabParam|useBackNavigation' em src: nenhum resultado.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1753 (Riscos: ordem recomendada)
- **Voltar com destino certo (routeHierarchy)** — ausente
  - Falta: Criar src/lib/routeHierarchy.ts e fazer use-smart-back e BackButton subirem um nível em vez de cair em '/'.
  - Evidência: src/lib/routeHierarchy.ts não existe. src/hooks/use-smart-back.ts:16 tem useSmartBack(fallbackTo = '/') e a linha 41 faz navigate(fallbackTo, { replace: true }). Grep por 'parent|hierarch' em BackButton.tsx: nenhum resultado relevante.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1757 (Próximos passos 1)

### Achados da rodada de continuação (15 trechos novos + revalidação dos 1.384 achados herdados)

- **Etapa 259 — Estado de erro em o quadro de produção (KanbanBoard)** — ausente
  - Falta: Igual ao reportado: destructurar 'error' de useSchedulingData e renderizar bloco de erro com retry (refetchJobs/refetchAll já existem no hook) em vez de deixar a falha indistinguível de 'sem jobs'.
  - Evidência: grep -n isError src/pages/KanbanBoard.tsx → 0; linhas 92-95 do arquivo. | Lido src/pages/KanbanBoard.tsx linhas 1-120 e src/features/jobs/hooks/useSchedulingData.ts linhas 281-321 (retorno do hook, incl. refetchAll).
  - Fontes: docs/qa/04-PLANO.md:5104-5121
  - Verificação: 2/2 confirmaram
- **Etapa 261 — Estado de erro em a tela do operador (OperatorView)** — ausente
  - Falta: Igual ao reportado.
  - Evidência: grep -n isError src/pages/OperatorView.tsx → 0. | grep -n isError|error src/pages/OperatorView.tsx confirmado via Bash nesta sessão.
  - Fontes: docs/qa/04-PLANO.md:5142-5159
  - Verificação: 2/2 confirmaram
- **Etapa 262 — Estado de erro em o calendário diário (DailyCalendar)** — ausente
  - Falta: Igual ao reportado; SectionErrorBoundary presente não substitui o requisito pois trata apenas crash de render de chart lazy, não erro de fetch da própria página.
  - Evidência: grep -n isError src/pages/DailyCalendar.tsx → 0. | Lido src/components/ui/section-error-boundary.tsx (96 linhas) e grep -n SectionErrorBoundary src/pages/DailyCalendar.tsx.
  - Fontes: docs/qa/04-PLANO.md:5161-5178
  - Verificação: 2/2 confirmaram
- **Etapa 263 — Estado de erro em o calendário semanal (WeeklyCalendar)** — ausente
  - Falta: Igual ao reportado.
  - Evidência: grep -n isError src/pages/WeeklyCalendar.tsx → 0; grep por 'error' no arquivo não encontrou nenhuma ocorrência. | grep -n SectionErrorBoundary src/pages/WeeklyCalendar.tsx confirmado.
  - Fontes: docs/qa/04-PLANO.md:5180-5197
  - Verificação: 2/2 confirmaram
- **Etapa 264 — Estado de erro em o calendário mensal (MonthlyCalendar)** — ausente
  - Falta: Igual ao reportado.
  - Evidência: grep -n isError src/pages/MonthlyCalendar.tsx → 0. | grep -n SectionErrorBoundary src/pages/MonthlyCalendar.tsx confirmado.
  - Fontes: docs/qa/04-PLANO.md:5199-5216
  - Verificação: 2/2 confirmaram
- **Etapa 265 — Estado de erro em o painel de alertas (AlertsDashboard)** — ausente
  - Falta: Igual ao reportado.
  - Evidência: grep -n isError src/pages/AlertsDashboard.tsx → 0. | sed -n '30,45p' src/pages/AlertsDashboard.tsx confirmado nesta sessão.
  - Fontes: docs/qa/04-PLANO.md:5218-5235
  - Verificação: 2/2 confirmaram
- **NAV-03 — Quatro rotas sem entrada na UI (parcialmente corrigido)** — parcial
  - Falta: Igual ao reportado: publicar /logistics, /simulation e /status no menu (sidebarNavConfig.ts) ou na paleta de comandos (CommandPaletteCommands.tsx), ou remover as rotas se não forem para uso via UI direta.
  - Evidência: grep "/logistics"|"/simulation"|"/status" em src/ (exceto AppRoutes.tsx) não retorna nada; "/admin/monitoring" aparece em sidebarNavConfig.ts:109. | sidebarNavConfig.ts:109 só tem '/admin/monitoring'; nenhuma linha com '/logistics', '/simulation' ou '/status' em sidebarNavConfig.ts ou CommandPaletteCommands.tsx.
  - Fontes: src/components/layout/sidebar/sidebarNavConfig.ts; src/routes/AppRoutes.tsx:243,266,267
  - Verificação: 2/2 confirmaram
- **Quatro telas sem ponto de entrada na interface (/logistics, /admin/monitoring, /status, /simulation)** — parcial
  - Falta: Igual ao achado: adicionar entradas de navegação reais (sidebar ou outro componente) para /logistics, /status e /simulation.
  - Evidência: JA CORRIGIDO: src/components/layout/sidebar/sidebarNavConfig.ts:109 agora tem `{ icon: Gauge, label: 'Monitoramento', href: '/admin/monitoring', ... }`. AINDA PENDENTE: grep por '/logistics', '/status', '/simulation' em sidebarNavConfig.ts e em src/components/navigation/ -> 0 ocorrencias (so em Breadcrumbs.tsx:91,99, que mapeia o slug para rotulo, nao cria link). | grep -rn "navigate(['\"]\/logistics|to=['\"]\/logistics|href=['\"]\/logistics|.../status|.../simulation" src/ -> 0 resultados; src/routes/AppRoutes.tsx:245 (/logistics), :268 (/status), :269 (/simulation) existem como rotas protegidas mas sem ponto de entrada na UI.
  - Fontes: docs/qa/03-ACHADOS.md:1355 (NAV-03, confirmacoes 2a rodada)
  - Verificação: 2/2 confirmaram
- **UI-23 — Tabelas sem estado vazio (parcialmente corrigido)** — parcial
  - Falta: Igual ao auditor: adicionar guarda de estado vazio (mensagem/EmptyState) antes do <tbody> nos 4 arquivos — EnergyDashboard.tsx, BIComparisonView.tsx, KPIMachinesTab.tsx e TechnicalArtifacts.tsx.
  - Evidência: grep EmptyState|length === 0|Nenhum nesses 4 arquivos não retorna nada; os `<tbody>` mapeiam direto sobre o array sem checagem. | Nenhuma adicional — os 4 trechos lidos batem exatamente com as linhas citadas pelo auditor.
  - Fontes: src/pages/EnergyDashboard.tsx:148-167; src/features/analytics/components/bi/BIComparisonView.tsx:136; src/features/analytics/components/bi/executive/KPIMachinesTab.tsx:85-126; src/components/technical-assistant/TechnicalArtifacts.tsx:120-133
  - Verificação: 2/2 confirmaram
- **UI-24 — <Button> aninhado em <Link> sem asChild (HTML inválido, label duplicado)** — ausente
  - Falta: Igual ao auditor: trocar por <Button asChild><Link to={...}>...</Link></Button> com um único aria-label, começando por NavButton.tsx (usado em todo o menu lateral) e replicando em MainLayout.tsx.
  - Evidência: NavButton.tsx:38 ainda tem `<Link to={item.href} ...><Button variant="ghost" aria-label={item.label} ...>` sem asChild; MainLayout.tsx:174-176/202-204 repete o padrão para o sino de notificações com dois aria-label. | Nenhuma adicional — confirmado byte a byte com o achado.
  - Fontes: src/components/layout/sidebar/NavButton.tsx:38-41; src/components/layout/MainLayout.tsx:174-176,202-204
  - Verificação: 2/2 confirmaram
- **UI-25 — Títulos de página em inglês divergindo do menu em PT-BR** — ausente
  - Falta: Igual ao auditor: traduzir os 4 títulos para PT-BR, aproximando do rótulo do menu lateral correspondente.
  - Evidência: Os 4 textos continuam idênticos ao achado original nas mesmas páginas. | Nenhuma adicional — grep exato reproduz o achado.
  - Fontes: src/pages/EnergyDashboard.tsx:62; src/pages/TraceabilityPage.tsx:315; src/pages/OperatorProductivityPage.tsx:92; src/pages/MasterAPIPage.tsx:50
  - Verificação: 2/2 confirmaram
- **Titulos de pagina em ingles/marketing (Sustainable Intelligence 10/10, Hyper-Traceability Ultra, SECURE HASH: 100% OK) nao batem com o rotulo do menu** — ausente
  - Falta: Igual ao item original: alinhar cada H1/selo ao label do menu em sidebarNavConfig.ts e remover os sufixos de marketing fixo nas 9 páginas citadas.
  - Evidência: grep confirma todos ainda presentes: src/pages/EnergyDashboard.tsx:62 'Sustainable Intelligence 10/10'; src/pages/TraceabilityPage.tsx:315 'Hyper-Traceability Ultra'; src/pages/DigitalTwin.tsx:58 '12/10 (IA Quantica)' e :64 'SECURE HASH: 100% OK'; mais 7 paginas com '10/10' (LogisticsPage, MachineComparisonPage, OEEDashboard x2, OperatorProductivityPage, OperatorsPage, SecurityDashboard). sidebarNavConfig.ts:62,65 confirma labels 'Energia'/'Rastreabilidade' sem relacao com esses titulos. | grep -n "10/10" em LogisticsPage.tsx, MachineComparisonPage.tsx, OEEDashboard.tsx (2x), OperatorProductivityPage.tsx, OperatorsPage.tsx, SecurityDashboard.tsx — todos retornaram a string de marketing intacta no HEAD a3bb0b0a.
  - Fontes: docs/qa/03-ACHADOS.md:1000-1002 (item sem rotulo, continuacao)
  - Verificação: 2/2 confirmaram
- **A0094** — parcial
  - Falta: As mesmas 4 rotas continuam cobertas pelo axe ('/', '/operator', '/kpis', '/oee'); /auth, /kiosk e /track ainda não entraram. O job e2e no CI continua tratado como advisory na Quality Gate (não bloqueia merge), mesmo que o passo de teste em si já não tenha mais `continue-on-error` isolado. Seguem faltando testes de reduced-motion, contraste fora do axe, navegação por teclado/leitor de tela e a11y em unit.
  - Evidência: tests/e2e/accessibility.spec.ts:9 `const ROUTES = ['/', '/operator', '/kpis', '/oee'];`; .github/workflows/ci.yml:638 `echo "⚠️ $gate: $status (advisory — suíte em quarentena)"`; .github/workflows/ci.yml:429 (job e2e só roda em main/PR); grep -rl 'jest-axe\|vitest-axe\|axe-core' src tests → só tests/e2e/accessibility.spec.ts.
  - Fontes: achado antigo A0094
  - Verificação: revalidado: ainda vale
  - Depende do dono: sim
- **A0852** — morto
  - Falta: `useLiveAnnounce()`/`announce()` do `AccessibilityProvider` continua sem nenhum chamador em todo o `src` — as duas `<div role="status"/alert" aria-live>` nunca recebem mensagem; provider está montado em src/main.tsx mas permanece mudo.
  - Evidência: src/components/accessibility/AccessibilityProvider.tsx:9-15 (hook) e :49-54 (live regions); `grep -rln "useLiveAnnounce" src --include=*.tsx --include=*.ts` só retorna o próprio arquivo.
  - Fontes: achado antigo A0852
  - Verificação: revalidado: ainda vale
- **A0930** — parcial
  - Falta: Atalho Escape ainda registrado como no-op: `action: () => {}`; não fecha modal/dialog algum.
  - Evidência: src/components/shortcuts/KeyboardShortcuts.tsx:72
  - Fontes: achado antigo A0930
  - Verificação: revalidado: ainda vale
- **A0853** — parcial
  - Falta: O barrel `@/constants` deixou de ser morto: hoje tem 6 importadores reais (ex.: `MACHINE_BLOCKING_STATUSES`, `MACHINE_ACTIVE_SCHEDULE_STATUSES`). Mas `@/schemas` (src/schemas/index.ts, 7 linhas) e `@/hooks/utils` (src/hooks/utils/index.ts, 6 linhas) continuam com zero importadores — ainda mortos.
  - Evidência: `grep -rln "from [\"']@/constants[\"']" src` → 6 arquivos, ex. src/components/dashboard/AlertScheduleModal.tsx:14, src/features/jobs/hooks/useSchedulingConflicts.ts:5; `grep -rln "from [\"']@/schemas[\"']" src` e `... "@/hooks/utils" ...` → 0 resultados.
  - Fontes: achado antigo A0853
  - Verificação: revalidado: parcialmente corrigido
- **A0080** — parcial
  - Falta: O ciclo de import páginas ↔ layout/sidebar ↔ prefetch continua e cresceu (27 arquivos, era 26), agora incluindo também o novo src/lib/prefetchRoutes.ts (criado para tentar isolar o mapa de rotas, mas que entrou no mesmo SCC). Continua sem registro único de rotas: AppRoutes.tsx tem 58 `<Route>` literais, prefetchRoutes.ts tem seu próprio mapa de paths e src/hooks/useRoutePrefetch.ts mantém uma terceira lista independente (CRITICAL_ROUTES/RELATED_ROUTES, linhas 6-34). Route IDs continuam não tipados; permissões/skeletons seguem inline em AppRoutes.tsx.
  - Evidência: `git show origin/contexto:docs/contexto/codigo/grafo.json` → ciclos.total=4, maior SCC tamanho 27 incluindo AppSidebar.tsx, MainLayout.tsx, NavButton.tsx, NavGroupComponent.tsx, sidebarNavConfig.ts, src/lib/prefetch.ts, src/lib/prefetchRoutes.ts, AlertsDashboard.tsx, Bitrix24ConfigPage.tsx, DailyCalendar.tsx, DesignSystemPage.tsx, EfficiencyDashboard.tsx (+15 outros). src/lib/prefetch.ts:2 comenta explicitamente 'O mapa de rotas vive em ./prefetchRoutes para nao criar ciclo com as paginas' — mas o ciclo persiste. src/hooks/useRoutePrefetch.ts:6-34 (CRITICAL_ROUTES/RELATED_ROUTES, lista separada). `grep -c '<Route ' src/routes/AppRoutes.tsx` → 58. `grep -rn "export const .*ROUTE\|routeConfig\|routeMeta\|ROUTE_PATHS" src` → 0 resultados.
  - Fontes: achado antigo A0080
  - Verificação: revalidado: ainda vale
- **A0086** — ausente
  - Falta: Continua sem registro único de paths com metadados de roles/prefetch. AppRoutes.tsx ainda tem 58 `<Route>` literais e o path '/new-job' está hardcoded em pelo menos 11 arquivos diferentes (AppSidebar, QuickActions, CommandPaletteCommands, KeyboardShortcuts, MobileQuickActions ×2, KanbanFiltersBar, empty-state, CalendarEmptyState, MobileFAB, useQuickFavorites, usePageTitle, useCalendarHotkeys), sem nenhum teste gerado a partir de uma fonte única.
  - Evidência: `grep -c "<Route " src/routes/AppRoutes.tsx` → 58. `grep -rn "export const .*ROUTE\|routeConfig\|routeMeta\|ROUTE_PATHS" src` → 0 resultados. `grep -rn "'/new-job'" src` → 14 ocorrências em 13 arquivos, incluindo src/components/layout/AppSidebar.tsx:97,198, src/components/navigation/CommandPaletteCommands.tsx:90, src/components/kanban/KanbanFiltersBar.tsx:151, src/hooks/usePageTitle.ts:19.
  - Fontes: achado antigo A0086
  - Verificação: revalidado: ainda vale
- **A0079** — parcial
  - Falta: O checkpoint (1) do item foi corrigido: nenhuma feature em src/features importa mais seu próprio barrel ('../index' ou '@/features/<própria>'); useAuth.ts agora importa de '../types/auth.types' e QRLabelModal.tsx importa direto de '@/features/inventory/hooks/useInventory' em vez do barrel. Mas o checkpoint (2) (ciclos de domínio = 0) continua falhando e até cresceu: graphify-out/cycle-report.json (construído no HEAD atual a3bb0b0a) reporta 4 SCCs com 8+3+24+27=62 nós (era 3 SCCs com 34+6+3=43), incluindo um ciclo de 24 arquivos cruzando admin/analytics/jobs/notifications/production e um de 27 cruzando layout/pages. O CI em .github/workflows/graphify.yml roda graph:ratchet em '--mode report' (não bloqueante) — ainda não há gate que trave ciclo novo.
  - Evidência: grep -rlE "from ['\"]\.\./index['\"]|from ['\"]\.\.['\"]" em cada src/features/<f> → vazio para todas as features; src/features/auth/hooks/useAuth.ts:2 import { AuthContext } from '../types/auth.types'; src/components/inventory/QRLabelModal.tsx:6 import type { InventoryItem } from '@/features/inventory/hooks/useInventory'; graphify-out/graph.json built_at_commit=a3bb0b0a934dfc59a1489a65106deea9e0fbb9de (HEAD atual); graphify-out/cycle-report.json strongly_connected_components=4, tamanhos [8,3,24,27]; .github/workflows/graphify.yml step 'Run reviewed benchmark and non-blocking ratchet' → npm run graph:ratchet -- --mode report.
  - Fontes: achado antigo A0079
  - Verificação: revalidado: parcialmente corrigido
- **A0814** — morto
  - Falta: src/hooks/useClickOutside.ts (29 linhas) só é referenciado pelo barrel morto src/hooks/utils/index.ts:4; esse barrel, por sua vez, não é importado por ninguém (ver A0818), então a cadeia completa é código morto.
  - Evidência: grep -rln 'useClickOutside' src --include='*.ts*' → src/hooks/useClickOutside.ts e src/hooks/utils/index.ts (apenas o re-export); nenhum consumidor real
  - Fontes: achado antigo A0814
  - Verificação: revalidado: ainda vale
- **A0815** — morto
  - Falta: src/hooks/useMediaQuery.ts (27 linhas) só é referenciado pelo barrel morto src/hooks/utils/index.ts:5; mesma cadeia de código morto de A0814/A0818.
  - Evidência: grep -rln 'useMediaQuery' src --include='*.ts*' → src/hooks/useMediaQuery.ts e src/hooks/utils/index.ts (apenas o re-export); nenhum consumidor real
  - Fontes: achado antigo A0815
  - Verificação: revalidado: ainda vale
- **A0816** — morto
  - Falta: src/hooks/useInfiniteScroll.ts (106 linhas) só é referenciado pelo barrel morto src/hooks/utils/index.ts:6; mesma cadeia de código morto de A0814/A0818.
  - Evidência: grep -rln 'useInfiniteScroll' src --include='*.ts*' → src/hooks/useInfiniteScroll.ts e src/hooks/utils/index.ts (apenas o re-export); nenhum consumidor real
  - Fontes: achado antigo A0816
  - Verificação: revalidado: ainda vale
- **A0817** — morto
  - Falta: src/hooks/useThrottle.ts (39 linhas, exporta useThrottle e useThrottleCallback) só é citado em comentário (src/hooks/useDebounce.ts:125-126, 'Note: ... Use the canonical import') e no barrel morto src/hooks/utils/index.ts:2; nenhum uso real em componente/hook consumidor.
  - Evidência: grep -n 'useThrottle' src/hooks/useDebounce.ts → linhas 125-126 são apenas comentário; grep -rln 'useThrottle' src → useDebounce.ts (comentário), utils/index.ts (re-export) e o próprio arquivo
  - Fontes: achado antigo A0817
  - Verificação: revalidado: ainda vale
- **A0819** — morto
  - Falta: src/components/navigation/GlobalSearch.tsx (323 linhas) sem nenhum importador em src/; não está registrado em nenhuma rota, sidebar ou header.
  - Evidência: grep -rln 'GlobalSearch' src --include='*.ts*' | grep -v src/components/navigation/GlobalSearch.tsx → vazio
  - Fontes: achado antigo A0819
  - Verificação: revalidado: ainda vale
- **A0813** — morto
  - Falta: src/hooks/use-dirty-state-guard.ts (22 linhas) sem consumidores; busca por 'use-dirty-state-guard' e 'useDirtyStateGuard' só acha o próprio arquivo.
  - Evidência: grep -rln 'use-dirty-state-guard\|useDirtyStateGuard' src --include='*.ts*' → apenas src/hooks/use-dirty-state-guard.ts
  - Fontes: achado antigo A0813
  - Verificação: revalidado: ainda vale
- **~50 itens de código morto (providers sem consumidor, etc.)** — morto
  - Falta: Remover os 4 providers sem consumidor (ou implementar os hooks que os usariam), remover useSessionManager.tsx vazio e seu re-export, e decidir entre implementar image-optimizer de verdade ou remover a function/stub do deploy.
  - Evidência: src/providers/AppProviders.tsx:74-95 (21 providers, incluindo os 4 citados); src/features/auth/hooks/useSessionManager.tsx + src/features/auth/index.ts:6; supabase/functions/image-optimizer/index.ts (stub). | wc -c confirma 87 bytes exatos em useSessionManager.tsx; grep vazio para useWebSocket()/useSearch() fora dos contexts; image-optimizer/index.ts lido por completo, é stub 501 sem chamadores.
  - Fontes: auditorias-anteriores.md §3.5 l.375
  - Verificação: 2/2 confirmaram
- **A0823** — morto
  - Falta: Excluir src/components/accessibility/hooks.ts (exporta usePrefersReducedMotion e outros) — o barrel real da pasta é src/components/accessibility/index.tsx (usado por MainLayout.tsx:8 para SkipLinks/MainContent) e NÃO reexporta hooks.ts; usePrefersReducedMotion não é importado de lá em lugar nenhum (há uma versão duplicada e essa sim usada em src/hooks/use-device.tsx:198).
  - Evidência: src/components/accessibility/hooks.ts existe; grep -rn "accessibility/hooks" src → nenhum import; cat src/components/accessibility/index.tsx não contém export de hooks.ts; grep -rn usePrefersReducedMotion → só a própria definição e a duplicata em src/hooks/use-device.tsx:198.
  - Fontes: achado antigo A0823
  - Verificação: revalidado: ainda vale
- **A0826** — morto
  - Falta: Excluir src/components/loading/LoadingSpinner.tsx (Spinner, DotsLoader, PulseLoader, ProgressLoader, PageLoader, InlineLoader, ButtonLoader, ShimmerSkeleton, AvatarSkeleton, TextSkeleton) — o barrel src/components/loading/index.ts:27-37 reexporta esses nomes, mas nenhum arquivo do app importa qualquer um deles do barrel '@/components/loading'; os 5 consumidores do barrel (Index.tsx, AppRoutes.tsx, OEEDashboard.tsx, OEEStudiosTab.tsx, OEEOverviewTab.tsx) só usam itens de SkeletonLibrary/ContentTransition.
  - Evidência: grep -rn "from '@/components/loading'" src → 5 arquivos, nenhum desestrutura nomes de LoadingSpinner.tsx; grep -rln de cada nome exportado (DotsLoader, PulseLoader, ProgressLoader, PageLoader, InlineLoader, ButtonLoader, ShimmerSkeleton, AvatarSkeleton, TextSkeleton) fora do próprio arquivo/index.ts → sem resultado.
  - Fontes: achado antigo A0826
  - Verificação: revalidado: ainda vale
- **A0824** — morto
  - Falta: Excluir src/components/layout/ResponsiveContainer.tsx — nenhum import de 'components/layout/ResponsiveContainer' no repo; os 42 hits de "ResponsiveContainer" nos dashboards são todos do componente ResponsiveContainer do recharts (via src/lib/recharts.ts:30), não deste arquivo.
  - Evidência: grep -rn "components/layout/ResponsiveContainer" src → nenhum resultado fora do próprio arquivo.
  - Fontes: achado antigo A0824
  - Verificação: revalidado: ainda vale
- **A1160** — parcial
  - Falta: O filtro de papel na paleta de comandos foi implementado (fixed): CommandPaletteCommands.tsx agora tem `allowedRoles` em cada comando de navegação (ex.: linha 73 '/calendar/daily', linha 90 '/documents') e a função `filterCommandsByRole` (linha 44), consumida em CommandPaletteAdvanced.tsx:89-97 via `role` de `useAuth()`. Isso resolve o item 1 do achado antigo. Porém o item 2 (comandos vazios) continua: 'Exportar Dados' (action-export, linha 23), 'Abrir Filtros' (action-filter, linha 24) e 'Ver Atalhos de Teclado' (settings-shortcuts, linha 27) só chamam `setOpen(false)`. Os comandos contextuais também continuam vazios: 'Personalizar Dashboard' (ctx-customize-dashboard, linha 104), 'Adicionar Coluna' (ctx-add-column, linha 108), 'Recolher Todas Colunas' (ctx-collapse-all, linha 109) e 'Adicionar Operador' (ctx-add-operator, linha 113), todos só `() => setOpen(false)` em buildContextualCommands (linha 101-116).
  - Evidência: src/components/navigation/CommandPaletteCommands.tsx:28-37 (ROUTE_ROLES/getRouteRoles), :44-51 (filterCommandsByRole), :73 (allowedRoles em /calendar/daily), :90 (allowedRoles em /documents); src/components/navigation/CommandPaletteAdvanced.tsx:21,44,89-97 (import e uso de filterCommandsByRole com `role` de useAuth). Comandos ainda vazios: CommandPaletteCommands.tsx:23 'action-export' → setOpen(false); :24 'action-filter' → setOpen(false); :27 'settings-shortcuts' → setOpen(false); :104,108-109,113 (buildContextualCommands) → todos setOpen(false).
  - Fontes: achado antigo A1160
  - Verificação: revalidado: parcialmente corrigido
- **A0460** — morto
  - Falta: Componente `QuickActions` (dashboard) continua sem nenhum importador em `src/`. Array `actions` estático, nenhum consumidor; grep por `dashboard/QuickActions` fora do próprio arquivo não retorna nada (só `JobQuickActions` e `MobileQuickActions`, componentes distintos).
  - Evidência: src/components/dashboard/QuickActions.tsx:14 (export); grep -rn "dashboard/QuickActions" src/ sem resultado além do próprio arquivo
  - Fontes: achado antigo A0460
  - Verificação: revalidado: ainda vale
- **A1013** — morto
  - Falta: useSearchContext continua sem consumidor fora do próprio arquivo; só o Provider é montado em AppProviders.tsx.
  - Evidência: grep -rn "useSearchContext" src --include=*.tsx --include=*.ts | grep -v /contexts/ → 0 resultados; src/contexts/SearchContext.tsx:34 (hook), Provider só em src/providers/AppProviders.tsx
  - Fontes: achado antigo A1013
  - Verificação: revalidado: ainda vale
- **A1014** — morto
  - Falta: useSidebarContext continua sem consumidor fora do próprio arquivo; só o Provider é montado em AppProviders.tsx. A sidebar real (AppSidebar.tsx) usa outro mecanismo de estado, não este context.
  - Evidência: grep -rn "useSidebarContext" src --include=*.tsx --include=*.ts | grep -v /contexts/ → 0 resultados; src/contexts/SidebarContext.tsx:37 (hook), Provider só em src/providers/AppProviders.tsx
  - Fontes: achado antigo A1014
  - Verificação: revalidado: ainda vale
- **A1015** — morto
  - Falta: useThemeContext continua sem consumidor fora do próprio arquivo; só o Provider é montado em AppProviders.tsx. Sons/preferência de tema no app usam outro caminho (ex.: src/hooks/useThemeSound.ts via localStorage, não este context).
  - Evidência: grep -rn "useThemeContext" src --include=*.tsx --include=*.ts | grep -v /contexts/ → 0 resultados; src/contexts/ThemeContext.tsx:32 (hook), Provider só em src/providers/AppProviders.tsx
  - Fontes: achado antigo A1015
  - Verificação: revalidado: ainda vale
- **A1016** — morto
  - Falta: useUserPreferences continua sem consumidor fora do próprio arquivo; só o Provider é montado em AppProviders.tsx. src/lib/soundFeedback.ts:50,56 só comenta a chave de localStorage que o Provider grava, mas lê o localStorage direto — não importa nem chama o hook.
  - Evidência: grep -rn "useUserPreferences" src --include=*.tsx --include=*.ts | grep -v /contexts/ → 0 resultados; src/contexts/UserPreferencesContext.tsx:66 (hook), Provider só em src/providers/AppProviders.tsx; src/lib/soundFeedback.ts:50-56 (comentário, sem import do context)
  - Fontes: achado antigo A1016
  - Verificação: revalidado: ainda vale
- **A1018** — morto
  - Falta: useFeedback (src/components/feedback/FeedbackProvider.tsx) continua sem nenhum consumidor em todo o src/ fora do próprio arquivo.
  - Evidência: grep -rln "useFeedback" src --include=*.tsx --include=*.ts | grep -v FeedbackProvider.tsx → 0 resultados; hook definido em src/components/feedback/FeedbackProvider.tsx:108
  - Fontes: achado antigo A1018
  - Verificação: revalidado: ainda vale
- **A0800** — morto
  - Falta: ThemeContext continua montado em AppProviders sem nenhum consumidor. `useThemeContext()` (definido em src/contexts/ThemeContext.tsx:32) não é chamado em nenhum outro arquivo do repo.
  - Evidência: src/contexts/ThemeContext.tsx:32 (export); src/providers/AppProviders.tsx (Provider montado); grep -rn "useThemeContext(" src → só a própria definição, 0 chamadas externas
  - Fontes: achado antigo A0800
  - Verificação: revalidado: ainda vale
- **A0801** — morto
  - Falta: UserPreferencesContext continua sem consumidor real. `useUserPreferences()` (src/contexts/UserPreferencesContext.tsx:66) não tem chamador fora do próprio arquivo; src/lib/soundFeedback.ts só cita o nome em comentário (linhas 50 e 56), não importa nem chama o hook.
  - Evidência: src/contexts/UserPreferencesContext.tsx:66 (export); src/lib/soundFeedback.ts:50,56 (apenas comentário, sem import); grep -rn "useUserPreferences(" src → 0 chamadas reais
  - Fontes: achado antigo A0801
  - Verificação: revalidado: ainda vale
- **A0780** — morto
  - Falta: FeedbackProvider continua montado na árvore global, mas useFeedback() não tem nenhum chamador fora do próprio arquivo — toasts de feedback (showSuccess/showError/showCelebration etc.) nunca são disparados pela UI real.
  - Evidência: src/providers/AppProviders.tsx:14 (import) e :95 (lista de providers); src/components/feedback/FeedbackProvider.tsx:108-114 (useFeedback); `grep -rn "useFeedback\b" src` só retorna a própria definição.
  - Fontes: achado antigo A0780
  - Verificação: revalidado: ainda vale
- **A0786** — parcial
  - Falta: AccessibilityProvider continua montado em src/main.tsx:80, mas useLiveAnnounce() (src/components/accessibility/AccessibilityProvider.tsx:9) continua sem nenhum chamador — as live regions para leitores de tela permanecem mudas.
  - Evidência: src/main.tsx:14,80 (import e montagem); src/components/accessibility/AccessibilityProvider.tsx:9; `grep -rn "useLiveAnnounce" src` só acerta a própria definição.
  - Fontes: achado antigo A0786
  - Verificação: revalidado: ainda vale
- **A0787** — morto
  - Falta: LiveRegion (src/components/accessibility/index.tsx:81) continua sem nenhum consumidor.
  - Evidência: src/components/accessibility/index.tsx:81; `grep -rn "\bLiveRegion\b" src` só acerta a própria definição.
  - Fontes: achado antigo A0787
  - Verificação: revalidado: ainda vale
- **A0784** — morto
  - Falta: src/components/loading/LoadingSpinner.tsx (Spinner, DotsLoader, PulseLoader, ProgressLoader, PageLoader, InlineLoader, ButtonLoader, ShimmerSkeleton, AvatarSkeleton, TextSkeleton) continua só re-exportado pelo barrel index.ts; nenhum desses 10 exports é importado por código de aplicação. Os únicos consumidores reais do barrel '@/components/loading' hoje são skeletons de página/gráfico (ChartSkeleton, KPIPageSkeleton, TableSkeleton, StatsCardSkeleton, *PageSkeleton em AppRoutes.tsx) e ContentTransition.
  - Evidência: `grep -rn "from ['\"]@/components/loading['\"]" src` → só StatsCardSkeleton/ContentTransition (Index.tsx), ChartSkeleton (OEEStudiosTab/OEEOverviewTab/OEEDashboard), KPIPageSkeleton/TableSkeleton (OEEDashboard), e os *PageSkeleton em src/routes/AppRoutes.tsx:11-20; nenhum importa Spinner/DotsLoader/etc.
  - Fontes: achado antigo A0784
  - Verificação: revalidado: ainda vale
- **A0783** — morto
  - Falta: De src/components/loading/ContentTransition.tsx, ContentTransition e StaggeredList (do loading, não confundir com o StaggeredList homônimo de micro-interactions.tsx) passaram a ter uso real: ContentTransition é usado em src/pages/Index.tsx. Mas FadeTransition, ScaleFade, SlideTransition e LoadingOverlay continuam só no barrel (src/components/loading/index.ts), sem nenhum importador real.
  - Evidência: src/pages/Index.tsx:15,279,323 (uso real de ContentTransition); `grep -rln "FadeTransition\|ScaleFade\|SlideTransition\|LoadingOverlay" src` só acerta src/components/loading/ContentTransition.tsx e o barrel src/components/loading/index.ts.
  - Fontes: achado antigo A0783
  - Verificação: revalidado: parcialmente corrigido
- **A0782** — morto
  - Falta: src/components/layout/ResponsiveContainer.tsx (ResponsiveContainer, ResponsiveGrid, ResponsiveStack, HideOn, ShowOn, MobileOnly, DesktopOnly, TabletUp) continua sem nenhum importador. Os 42 hits de "ResponsiveContainer" no repo são todos do componente homônimo da lib recharts.
  - Evidência: `grep -rn "from .*layout/ResponsiveContainer\|@/components/layout/ResponsiveContainer" src` → 0 resultados; `grep -rln "ResponsiveContainer" src` → 42 arquivos, nenhum importando o arquivo de layout.
  - Fontes: achado antigo A0782
  - Verificação: revalidado: ainda vale
- **A0925** — morto
  - Falta: src/components/design-system/sections/animations/index.ts (6 reexports) continua sem importador; a seção que consome as animações (AnimationsSection.tsx) importa cada arquivo diretamente (./animations/EntryAnimations etc.), não pelo barrel. Remover o index.ts ou passar a usá-lo.
  - Evidência: grep -rn "sections/animations['\"]" src tests → 0; src/components/design-system/sections/AnimationsSection.tsx:4-9 importa direto de ./animations/<Arquivo>, nunca de ./animations (barrel)
  - Fontes: achado antigo A0925
  - Verificação: revalidado: ainda vale
- **14 botões sem handler e 30 componentes órfãos no disco** — nao_verificavel
  - Falta: Permanece não verificável sem triagem manual: seria preciso abrir os 157 candidatos e separar por categoria, e separadamente buscar `onClick`/`onPress` ausentes em componentes `<Button>` para confirmar a contagem de 14.
  - Evidência: graphify-out/dead-code-candidates.json: {"candidates": [...164 itens...], "limitation": "Candidatos não são autorização para remover: rotas lazy, convenções, Deno e imports dinâmicos podem ser legítimos."} | python3 -c "import json; d=json.load(open('graphify-out/dead-code-candidates.json')); print(len(d['candidates']))" → 157; primeira entrada é `scripts/ai-context/cenarios.mjs` (script, não componente React), confirmando que a lista mistura categorias.
  - Fontes: Diagnóstico item 5 (14 botões sem handler / 30 componentes órfãos)
  - Verificação: 2/2 confirmaram
- **A1161** — parcial
  - Falta: A paleta de comandos já foi corrigida para restringir '/documents' a coordinator/manager/admin (CommandPaletteCommands.tsx:90, allowedRoles presente e aplicado via filterCommandsByRole). Mas a rota em si continua sem allowedRoles: AppRoutes.tsx:250 `<Route path="/documents" element={<ProtectedPage ... ><DocumentsPage /></ProtectedPage>} />` sem a prop `allowedRoles` (compare com rotas vizinhas como /traceability:244 e /logistics:245, que têm `allowedRoles={['coordinator','manager']}`). NotFound.tsx:20 também continua linkando '/documents' para qualquer papel, sem filtro. Ou seja: operator ainda acessa /documents diretamente pela URL ou pelo link do NotFound, mesmo que a sidebar (STAFF_ONLY) e agora a paleta já restrinjam. A decisão de regra (quem pode acessar Documentos) continua pendente do dono, e falta aplicar `allowedRoles` na rota e tirar/filtrar o link do NotFound caso a regra seja 'só staff'.
  - Evidência: src/routes/AppRoutes.tsx:250 (rota /documents sem allowedRoles, confirmado por leitura direta hoje); src/components/layout/sidebar/sidebarNavConfig.ts:14 (STAFF_ONLY) e :90 (href '/documents', allowedRoles: STAFF_ONLY); src/pages/NotFound.tsx:20 (link '/documents' sem papel); src/components/navigation/CommandPaletteCommands.tsx:90 (allowedRoles agora presente na paleta, item corrigido).
  - Fontes: achado antigo A1161
  - Verificação: revalidado: parcialmente corrigido
  - Depende do dono: sim
- **A0095** — parcial
  - Falta: Nenhum requestId/eventId/correlation id foi adicionado aos error boundaries. tests/e2e/error-states.spec.ts continua com 3 testes apenas; dashboard.spec.ts e maintenance.spec.ts continuam usando `locator.or(emptyState)`, que passa tanto com dado real quanto com estado vazio e não prova qual dos dois ocorreu.
  - Evidência: grep -c 'requestId\|eventId\|lastEventId\|correlation' src/components/ui/error-boundary.tsx src/components/error/GlobalErrorBoundary.tsx → 0 e 0; tests/e2e/error-states.spec.ts: 3 `test(`; tests/e2e/dashboard.spec.ts:22 `statsCard.or(emptyState)`; tests/e2e/maintenance.spec.ts:22 `content.or(emptyState)`.
  - Fontes: achado antigo A0095
  - Verificação: revalidado: ainda vale
- **Etapa 111 — onError global no QueryClient** — ausente
  - Falta: Instanciar QueryClient com QueryCache/MutationCache + onError (toast + logger), ignorando erros já tratados via meta.
  - Evidência: createQueryClient() só passa defaultOptions; não há QueryCache/MutationCache; isError só aparece em SystemStatusPage.tsx, AuditTrailPage.tsx e ExecutiveDashboard.tsx, sem handler global. | grep -rn 'QueryCache\|MutationCache' src/ -> sem resultados.
  - Fontes: src/lib/queryConfig.ts:163-178
  - Verificação: 2/2 confirmaram
- **Etapa 113 — estado de erro nas páginas mais usadas** — ausente
  - Falta: Componente QueryState (loading|error|empty|success) aplicado nas páginas listadas no plano, incluindo KPIDashboard.
  - Evidência: KPIDashboard.tsx combina isLoadingKPIs/isLoadingOperators/isLoadingJobs (:74) e só trata isLoading (:103); nenhuma menção a isError no arquivo. | grep -rln 'QueryState' src/ -> nenhum arquivo encontrado no repo.
  - Fontes: src/pages/KPIDashboard.tsx:52-74,103
  - Verificação: 2/2 confirmaram
- **Etapa 114 — ErrorBoundary por rota** — ausente
  - Falta: Envolver o conteúdo de cada rota num boundary com fallback que preserve layout e ofereça retry/voltar.
  - Evidência: ProtectedPage (:108-132) e PublicPage (:134-152) continuam envolvendo as páginas só em <Suspense>, sem nenhum ErrorBoundary. | grep -n ErrorBoundary src/components/auth/ProtectedRoute.tsx -> sem resultado.
  - Fontes: src/routes/AppRoutes.tsx:108-152
  - Verificação: 2/2 confirmaram
- **Etapa 115 — consolidar as 4 classes de ErrorBoundary** — ausente
  - Falta: Uma implementação parametrizada por escopo (app|route|section|auth), um só caminho de telemetria.
  - Evidência: Os 4 arquivos continuam existindo; GlobalErrorBoundary envolve App.tsx (:11-20) e ui/error-boundary.tsx é aninhado dentro de AppProviders.tsx (:136) — mesma duplicação do plano. | grep -rln 'ErrorBoundary' src --include='*.tsx' | grep -i boundary -> 4 arquivos distintos; AppProviders.tsx linha 136 confirma o aninhamento citado.
  - Fontes: src/App.tsx:11-20; src/providers/AppProviders.tsx:136
  - Verificação: 2/2 confirmaram
- **Etapa 116 — recuperação sem recarregar a página** — ausente
  - Falta: Igual ao plano original: priorizar reset de estado React + invalidação/reset de queries do TanStack Query, com reload de página (window.location.reload/href) apenas como último recurso e com aviso explícito ao usuário.
  - Evidência: handleReload chama window.location.reload() (:80) e location.href='/' (:84); GlobalErrorBoundary.tsx repete em :40,45. | grep -rn resetQueries src/ → vazio. grep -n handleReload/handleGoHome/window.location error-boundary.tsx → L79-80 e L83-84 confirmados. grep -n handleReset/handleGoHome/window.location GlobalErrorBoundary.tsx → L38-40 e L43-45 confirmados (handleReset também reloada).
  - Fontes: src/components/ui/error-boundary.tsx:79-84; src/components/error/GlobalErrorBoundary.tsx:40,45
  - Verificação: 2/2 confirmaram
- **Etapa 117 — mensagens de erro com causa** — ausente
  - Falta: Mesmo do plano: centralizar em errorHandling.ts um mapa código Postgres/PostgREST → mensagem de negócio (cobrindo ao menos os códigos já tratados ad hoc: PGRST116, 23505, 42501, 42501/28000 de queryConfig.ts), com fallback genérico atual e detalhe técnico restrito ao logger.
  - Evidência: errorHandling.ts existe mas o mapa ErrorCodes/ErrorMessages não cobre nenhum código PostgREST; grep pelos 3 códigos citados no plano retornou vazio. | grep -n 'PGRST\|23505\|42501' src/lib/errorHandling.ts → nenhum resultado. grep -rn 'PGRST116\|23505\|42501' src/ → 8 ocorrências em 6 arquivos fora de errorHandling.ts.
  - Fontes: src/lib/errorHandling.ts:22-44
  - Verificação: 2/2 confirmaram
- **Etapa 118 — ligar ou remover os 14 botões sem handler** — ausente
  - Falta: Replicar handleExportPdf/handleExportICal do DailyCalendar.tsx para o WeeklyCalendar.tsx e decidir (implementar ou remover) o botão de filtro sem handler em LogisticsPage.tsx, junto dos demais botões sem handler citados no plano original.
  - Evidência: Botão de filtro em LogisticsPage.tsx continua sem onClick (linhas 228-230); WeeklyCalendar.tsx:347-348 ainda passa onExportPdf={() => {}} e onExportICal={() => {}} vazios, enquanto DailyCalendar.tsx:249-250 já usa handlers reais (handleExportPdf/handleExportICal). | grep -n onExportPdf/onExportICal em ambos arquivos confirma L347-348 (vazio) e L249-250 (handlers reais); grep -n handleExportPdf/handleExportICal DailyCalendar.tsx confirma definição em L150/164.
  - Fontes: src/pages/LogisticsPage.tsx:228-230; src/pages/WeeklyCalendar.tsx:347-348; src/pages/DailyCalendar.tsx:249-250
  - Verificação: 2/2 confirmaram
- **Etapa 119 — substituir os 4 window.confirm por diálogo da aplicação** — parcial
  - Falta: Substituir os 3 confirm()/window.confirm restantes (KanbanBoard.tsx:447, TechniqueManagement.tsx:244, PackagingSlaOverridesManager.tsx:120) pelo useConfirm já usado em JobDetailsModal.tsx.
  - Evidência: KanbanBoard.tsx:447 ainda usa window.confirm(...); TechniqueManagement.tsx:244 e PackagingSlaOverridesManager.tsx:120 usam confirm(...) nativo; PendingQueue.tsx já foi corrigido — não há mais confirm() no arquivo, exclusão em massa usa diálogo próprio ('Excluir N OS permanentemente?'). | grep -n 'window.confirm\|confirm(' nos 4 arquivos → 3 ocorrências nativas nos 3 primeiros, nenhuma em PendingQueue.tsx; grep -n confirm/AlertDialog em PendingQueue.tsx confirma uso de AlertDialog (L361-417, import L16).
  - Fontes: src/pages/KanbanBoard.tsx:447; src/components/settings/TechniqueManagement.tsx:244; src/features/packaging/components/PackagingSlaOverridesManager.tsx:120; src/pages/PendingQueue.tsx
  - Verificação: 2/2 confirmaram
- **Etapa 120 — padronizar as 3 formas de confirmar exclusão** — ausente
  - Falta: Igual ao plano: adotar useConfirm como caminho único com variantes destructive/warning, migrando os 20 usos diretos de AlertDialog e os 3 confirm() nativos.
  - Evidência: Continuam convivendo: confirm()/window.confirm nativo (3 locais), AlertDialog direto (20 arquivos fora de components/ui/alert-dialog.tsx) e ConfirmationContext/useConfirm (JobDetailsModal.tsx, PendingQueueStats.tsx). | grep -rl AlertDialog src --include=*.tsx (excluindo ui/alert-dialog.tsx) → 20 arquivos; grep -rl 'useConfirm\|ConfirmationContext' src --include=*.tsx → JobDetailsModal.tsx, AppProviders.tsx, ConfirmationContext.tsx (+ teste).
  - Fontes: grep AlertDialog src (20 arquivos); itens etapa-119
  - Verificação: 2/2 confirmaram
- **Etapa 121 — unificar as duas bibliotecas de toast** — ausente
  - Falta: Padronizar em sonner, migrar os 11 arquivos que ainda usam use-toast, remover <Toaster /> do shadcn e o hook use-toast.
  - Evidência: App.tsx monta <Toaster /> (shadcn, :14) e <Sonner /> (:15) simultaneamente; sonner importado em 146 arquivos e use-toast em 11. | sed -n '1,20p' App.tsx confirma import e montagem de Toaster (shadcn) e Sonner nas linhas 13-14; grep -rl "from 'sonner'" src | wc -l → 146; grep -rl use-toast src | wc -l → 11.
  - Fontes: src/App.tsx:13-16
  - Verificação: 2/2 confirmaram
- **Etapa 122 — atalho de teclado sem ação e feed sem histórico** — ausente
  - Falta: Igual ao plano: fazer Escape fechar o modal/palette ativo (ou remover o atalho) e adicionar um fetch inicial (ex.: últimos 50 registros de uma tabela de auditoria/eventos) antes de assinar o realtime em ActivityFeedWidget.
  - Evidência: Registro do Escape continua com action: () => {} vazio (:72); ActivityFeedWidget.tsx só assina postgres_changes (UPDATE/INSERT, :48-108) sem nenhum fetch inicial de histórico antes do subscribe (:108). | grep -n Escape/action KeyboardShortcuts.tsx → L72 com action vazia confirmada. Leitura de ActivityFeedWidget.tsx L1-116 confirma ausência de qualquer chamada .select()/.from() antes do .subscribe() em L108.
  - Fontes: src/components/shortcuts/KeyboardShortcuts.tsx:72; src/components/dashboard/ActivityFeedWidget.tsx:48-114
  - Verificação: 2/2 confirmaram
- **Etapa 123 — corrigir o contraste dos tokens de tema** — ausente
  - Falta: Igual ao plano: escurecer --muted-foreground para atingir ≥4.5:1 sobre --background/--card e ajustar --primary-foreground/--primary para ≥3:1, replicando no tema dark.
  - Evidência: --primary ainda é 24 95% 53% (:50) e --muted-foreground ainda 20 10% 50% (:60) — exatamente os valores citados no plano como abaixo de 4,5:1 / 3:1. | sed -n '1,65p' src/index.css confirma literalmente as linhas 50 (--primary: 24 95% 53%) e 60 (--muted-foreground: 20 10% 50%).
  - Fontes: src/index.css:50,60
  - Verificação: 2/2 confirmaram
- **Etapa 124 — eliminar os textos de 8-10px** — ausente
  - Falta: Mesmo do lote: piso de 12px (14px em quiosque) nos componentes que usam essas classes + regra de lint/CI proibindo text-[Npx] com N<12.
  - Evidência: 970 ocorrências confirmadas hoje (plano citava 969 — mesma escala do problema). | `grep -roE 'text-\[(8|9|10)px\]' src | wc -l` → 970.
  - Fontes: grep -roE 'text-\[(8|9|10)px\]' src
  - Verificação: 2/2 confirmaram
- **Etapa 125 — nome acessível nos 113 botões de ícone** — ausente
  - Falta: Mesmo do lote: criar/usar AccessibleIconButton com aria-label obrigatório por tipagem, ou adicionar aria-label direto nos três pontos confirmados (AuthPage.tsx:262, MasterAPIPage.tsx:79 e :82).
  - Evidência: AuthPage.tsx:262 (alternar tema), MasterAPIPage.tsx:79 (mostrar chave) e :82 (copiar chave) continuam sem aria-label/title; o componente AccessibleIconButton citado no plano não existe no código atual — src/components/accessibility/ só tem AccessibilityProvider.tsx, hooks.ts e index.tsx. | grep -n 'aria-label|title=' src/pages/AuthPage.tsx e src/pages/MasterAPIPage.tsx → 0 ocorrências nos dois arquivos; find src -iname '*AccessibleIconButton*' → vazio.
  - Fontes: src/pages/AuthPage.tsx:262; src/pages/MasterAPIPage.tsx:79,82; src/components/accessibility/
  - Verificação: 2/2 confirmaram
- **Etapa 126 — elementos clicáveis que não são botões** — ausente
  - Falta: Mesmo do lote: trocar por <button> ou adicionar role="button" + tabIndex={0} + onKeyDown (Enter/Espaço) nos pontos clicáveis, incluindo este Card.
  - Evidência: <Card onClick={() => setSelectedHandover(handover)}> (linhas 317-320) continua sem role nem tabIndex, só className com cursor-pointer. | src/components/ui/card.tsx:1-40 (cva cardVariants) não define role/tabIndex em nenhuma variante; ShiftHandoverPage.tsx linhas 316-320 lidas integralmente.
  - Fontes: src/pages/ShiftHandoverPage.tsx:317-320
  - Verificação: 2/2 confirmaram
- **Etapa 127 — rótulos associados aos campos de formulário** — ausente
  - Falta: Mesmo do lote: adotar o componente Form do shadcn nos formulários novos e corrigir os existentes por feature; useId() onde não houver RHF.
  - Evidência: 414 ocorrências de <Label> em todo src contra 192 de htmlFor — gap na mesma ordem de grandeza do plano (236 de 406 sem htmlFor). | grep -ro '<Label' src | wc -l → 414; grep -rn 'htmlFor' src | wc -l → 192.
  - Fontes: grep -ro '<Label' src; grep -rn htmlFor src
  - Verificação: 2/2 confirmaram
- **Etapa 128 — restaurar o anel de foco onde foi removido** — ausente
  - Falta: Mesmo do lote: remover os ring-0 (ou usar estilo alternativo visível) nos três pontos.
  - Evidência: Os três pontos continuam com ring-0: PublicTrackingPage.tsx:175 (focus-visible:ring-0), CommandPaletteAdvanced.tsx:144 (focus:ring-0), TechnicalSheetMaterialCalculator.tsx:44 (focus:ring-0). | src/index.css:443 (*:focus-visible { outline:2px...}) e :528 (:focus-visible { @apply outline-none ring-2 ring-ring ring-offset-2 ring-offset-background; }); as 3 ocorrências de ring-0 confirmadas nos arquivos citados.
  - Fontes: src/pages/PublicTrackingPage.tsx:175; src/components/navigation/CommandPaletteAdvanced.tsx:144; src/components/knowledge/TechnicalSheetMaterialCalculator.tsx:44
  - Verificação: 2/2 confirmaram
- **Etapa 129 — Ligar a infraestrutura de acessibilidade já existente** — ausente
  - Falta: Chamar useLiveAnnounce em pelo menos um fluxo real (toast/alerta), usar AccessibleIconButton/VisuallyHidden em algum componente de produto, ou remover o código morto; unificar FocusTrap.tsx com use-focus-trap.tsx.
  - Evidência: grep -rn useLiveAnnounce src/ → só a definição em src/components/accessibility/AccessibilityProvider.tsx:9; grep -rln AccessibleIconButton src/ e VisuallyHidden src/ → vazio. | grep -rn useLiveAnnounce src/ → só linha 9 (definição); grep -rln AccessibleIconButton/VisuallyHidden src/ → vazio.
  - Fontes: docs/plano-190-etapas-261122.md:886-890
  - Verificação: 1/2 confirmaram
- **Etapa 130 — Skip-link nas telas fora do MainLayout** — ausente
  - Falta: Adicionar <SkipLinks/> + <main id> (ou landmark equivalente) nas 4 páginas que não passam por MainLayout.
  - Evidência: grep -rln SkipLinks src/ → src/components/accessibility/index.tsx e src/components/layout/MainLayout.tsx apenas; grep de 'Skip|MainContent' nas 4 páginas citadas não retornou nada. | grep -rln SkipLinks src/ → só index.tsx e MainLayout.tsx; grep nas 4 páginas → 0 linhas.
  - Fontes: docs/plano-190-etapas-261122.md:892-896
  - Verificação: 2/2 confirmaram
- **Etapa 131 — lang do documento acompanhando o idioma escolhido** — ausente
  - Falta: Adicionar listener em i18next (evento languageChanged) que atualize document.documentElement.lang/dir em runtime.
  - Evidência: grep -rn 'documentElement.lang|documentElement.dir' src/ → 0 ocorrências; index.html:2 ainda fixa lang="pt-BR". | grep -rn 'documentElement.lang|documentElement.dir' src/ → 0; index.html:2 <html lang="pt-BR">.
  - Fontes: docs/plano-190-etapas-261122.md:898-902
  - Verificação: 2/2 confirmaram
- **Etapa 132 — Respeitar prefers-reduced-motion no framer-motion** — ausente
  - Falta: Envolver a árvore (ex.: em App.tsx ou AppRoutes.tsx) com <MotionConfig reducedMotion="user"> para respeitar prefers-reduced-motion.
  - Evidência: grep -rn MotionConfig src/ → 0 ocorrências. | grep -rn MotionConfig src/ → vazio; AppRoutes.tsx:4 import AnimatePresence, linha 187 uso.
  - Fontes: docs/plano-190-etapas-261122.md:904-908
  - Verificação: 1/2 confirmaram
- **Etapa 133 — Alvos de toque adequados em tablet** — ausente
  - Falta: Aumentar icon-xs/icon-sm para alvo mínimo 44px em contexto touch, remover orientation fixa do manifest ou condicioná-la, e trocar size/opacity do botão 'Sair do Kiosk' por algo com alvo de toque adequado e visibilidade padrão.
  - Evidência: src/components/ui/button.tsx:122-123 ('icon-xs': 'h-6 w-6', 'icon-sm': 'h-8 w-8'); public/manifest.json:9 'orientation':'portrait-primary'; src/pages/KioskPage.tsx:133 `size="sm" ... className="opacity-50..."`. | button.tsx:122-123; public/manifest.json:9; KioskPage.tsx linha do botão com size="sm" e opacity-50 confirmada.
  - Fontes: docs/plano-190-etapas-261122.md:910-914
  - Verificação: 2/2 confirmaram
- **Etapa 134 — Grids que não quebram em telas pequenas** — ausente
  - Falta: Adicionar classes responsivas (grid-cols-2 sm:grid-cols-5 lg:grid-cols-9, por exemplo) nos TabsList citados para não quebrar em telas pequenas.
  - Evidência: grep -n grid-cols src/pages/SettingsPage.tsx:108 → `grid w-full grid-cols-9`; find ... SecurityDashboard.tsx → `grid grid-cols-11 w-full` (linha 160) sem prefixo sm:/lg:. | SettingsPage.tsx:108; SecurityDashboard.tsx:160 (verificado diretamente).
  - Fontes: docs/plano-190-etapas-261122.md:916-922
  - Verificação: 2/2 confirmaram
- **Etapa 135 — Larguras fixas que forçam rolagem horizontal** — ausente
  - Falta: Substituir min-w fixo por overflow-x-auto consistente (e trocar overflow-hidden por overflow-auto em FactoryHeatmap, já que hoje corta conteúdo em vez de permitir rolagem).
  - Evidência: src/components/calendar/CalendarTimeline.tsx:306,342 (min-w-[1200px]); src/components/dashboard/RecentJobsTable.tsx:136 (min-w-[700px]); src/components/machines/FactoryHeatmap.tsx:73 (min-w-[800px] ... overflow-hidden); src/pages/WeeklyCalendar.tsx:385 (min-w-[1000px]). | Confirmado via grep -n min-w-\[ nos 4 arquivos, linhas exatamente como citadas.
  - Fontes: docs/plano-190-etapas-261122.md:924-928
  - Verificação: 2/2 confirmaram
- **Etapa 136 — Tabelas cruas sem contêiner de rolagem** — ausente
  - Falta: Substituir as tags <table> cruas por <Table> do shadcn (ou envolver manualmente em <div className="overflow-auto">) nos dois arquivos.
  - Evidência: src/pages/SystemMonitoringPage.tsx:286,324,362,400 `<table className=...>`; src/pages/AdminTelemetriaPage.tsx:351 `<table className=...>`. | grep -n '<table' confirma as 5 ocorrências exatas nas linhas citadas.
  - Fontes: docs/plano-190-etapas-261122.md:930-934
  - Verificação: 1/2 confirmaram
- **Etapa 137 — Data do quiosque que nunca atualiza** — ausente
  - Falta: Igual ao reportado: adicionar useEffect+setInterval (ou useNow custom hook) para atualizar o cabeçalho periodicamente.
  - Evidência: src/pages/PackagingKioskPage.tsx:48 — `format(new Date(), ...)` dentro do JSX, sem useEffect/setInterval no arquivo. | grep -n 'setInterval|useEffect' src/pages/PackagingKioskPage.tsx → 0 ocorrências; usePackagingQueue.ts:10 e usePackagingSettings.ts:39 só têm staleTime, sem refetchInterval.
  - Fontes: docs/plano-190-etapas-261122.md:936-940
  - Verificação: 2/2 confirmaram
- **Etapa 138 — Unificar os três mecanismos de título de página** — ausente
  - Falta: Igual ao reportado: unificar em usePageTitle, removendo react-helmet-async e os document.title manuais de AuditTrailPage.tsx e NotFound.tsx.
  - Evidência: grep -rln document.title src/ → src/pages/AuditTrailPage.tsx, src/pages/NotFound.tsx, src/components/documents/DocumentViewer.tsx, src/hooks/usePageTitle.ts; grep -c react-helmet-async -r src → 17 arquivos com import. | src/components/layout/MainLayout.tsx:12,63 (usePageTitle); grep -c react-helmet-async -r src → 17 arquivos; document.title manual só em AuditTrailPage.tsx:22 e NotFound.tsx:58 (DocumentViewer.tsx:27,30,55,62 é `document` prop local, não window.document).
  - Fontes: docs/plano-190-etapas-261122.md:944-948
  - Verificação: 2/2 confirmaram
- **Etapa 142 — Levar react-hook-form + Zod aos 15 formulários manuais** — parcial
  - Falta: Igual ao reportado: migrar os 15 formulários manuais para react-hook-form+Zod.
  - Evidência: Varredura de todos os arquivos com '<form' (22) contra 'useForm': 15 sem useForm — src/components/auth/AuthLoginForm.tsx, src/components/auth/MFALoginVerification.tsx, src/components/operators/CreateOperatorModal.tsx, src/components/operators/EditOperatorModal.tsx, src/components/operators/CreateGoalModal.tsx, src/components/logistics/CreateShipmentModal.tsx, src/components/logistics/EditShipmentModal.tsx, src/pages/ResetPasswordPage.tsx, src/pages/AuthPage.tsx, entre outros. | grep -rLn useForm $(grep -rln '<form' src --include=*.tsx) → exatamente 15 arquivos, lista coincide com a citada no item mais 6 adicionais não mencionados (o escopo real é igual ou maior que o relatado).
  - Fontes: docs/plano-190-etapas-261122.md:970-974
  - Verificação: 2/2 confirmaram
- **Etapa 143 — Mensagens de validação em português** — ausente
  - Falta: Igual ao reportado.
  - Evidência: grep -rn 'setErrorMap|errorMap' src/ (excluindo testes) → 0 ocorrências. | grep -rn 'setErrorMap\|errorMap' src/ → sem resultados.
  - Fontes: docs/plano-190-etapas-261122.md:976-980
  - Verificação: 2/2 confirmaram
- **Etapa 144 — Fechar as lacunas de chave do i18n** — parcial
  - Falta: Igual ao reportado: fechar as 62 chaves faltantes em es-ES; a contagem de chaves usadas via t() ausentes em pt-BR permanece não verificável sem ferramenta de extração/execução.
  - Evidência: Contagem via script Python sobre src/i18n/locales/{pt-BR,en-US,es-ES}.json: pt=393, en=392 (1 chave de pt ausente em en), es=331 (62 chaves de pt ausentes em es). | python3 -I sobre src/i18n/locales/{pt-BR,en-US,es-ES}.json reproduz exatamente pt=393, en=392 (missing 1), es=331 (missing 62).
  - Fontes: docs/plano-190-etapas-261122.md:982-986
  - Verificação: 2/2 confirmaram
- **Etapa 149 — Enxugar a árvore de providers** — ausente
  - Falta: Remover um dos dois providers de tema (unificar em next-themes ou no ThemeContext) — nenhuma consolidação foi feita.
  - Evidência: src/providers/AppProviders.tsx:75 (`ThemeContextProvider,` dentro de APP_PROVIDERS) e :100 (`<ThemeProvider attribute="class" ...>` do next-themes envolvendo o ProviderComposer). | nenhuma
  - Fontes: docs/plano-190-etapas-261122.md:1016-1020
  - Verificação: 2/2 confirmaram
- **Etapa 150 — Remover os 43 TooltipProvider redundantes** — ausente
  - Falta: Remover as montagens locais redundantes de TooltipProvider, mantendo apenas o global em AppProviders.tsx.
  - Evidência: grep -rn '<TooltipProvider' src --include=*.tsx | grep -v components/ui/ | wc -l → 44; src/providers/AppProviders.tsx:7,77 mantém o global. | nenhuma
  - Fontes: docs/plano-190-etapas-261122.md:1022-1026
  - Verificação: 2/2 confirmaram
- **Etapa 155 — Trocar fetch manual em useEffect por TanStack Query** — ausente
  - Falta: Nada a corrigir: item e evidência batem com o código atual.
  - Evidência: src/hooks/useDashboardLayout.ts:49 `useEffect(() => {`; src/hooks/useQuickFavorites.ts:90,143 `useEffect(() => {`; useRBAC.tsx:65 `useEffect(() => {` buscando dados via supabase.from. | sed -n '45,60p' src/hooks/useDashboardLayout.ts mostra o useEffect com supabase.from dentro; sed -n '45,75p' src/features/auth/hooks/useRBAC.tsx mostra useEffect(:65) fazendo fetch assíncrono de permissões.
  - Fontes: docs/plano-190-etapas-261122.md:1052-1056
  - Verificação: 2/2 confirmaram
- **Etapa 156 — Fábrica de chaves de query** — ausente
  - Falta: Nada a corrigir: item e evidência batem com o código atual.
  - Evidência: find src -iname queryKeys.ts → nada; grep -rc 'queryKey:' -r src --include=*.ts --include=*.tsx somado → 400. | find src -iname queryKeys.ts → vazio; grep -rc 'queryKey:' src --include=*.ts --include=*.tsx | soma = 400.
  - Fontes: docs/plano-190-etapas-261122.md:1058-1062
  - Verificação: 2/2 confirmaram
- **Etapa 157 — Quebrar os ciclos de import** — ausente
  - Falta: Corrigir a evidência: usar 'strongly_connected_components: 4' (não 9) e remover ou substituir a citação ao ciclo de features/auth/index.ts, que não é encontrado no cycle-report.json gerado sobre o HEAD atual (pode já ter sido resolvido ou ter mudado de forma desde a geração do plano). O par supabase/client.ts ↔ lib/logger.ts continua confirmado.
  - Evidência: graphify-out/cycle-report.json: "strongly_connected_components": 9, com componentes incluindo src_integrations_supabase_client ↔ src_lib_logger e src_features_auth_hooks_* ↔ src_features_auth_index. | cat graphify-out/cycle-report.json → "strongly_connected_components": 4; componente 1 lista src_integrations_supabase_client, src_lib_logger (confirma esse par); grep -in 'features_auth' graphify-out/cycle-report.json → nenhum resultado.
  - Fontes: docs/plano-190-etapas-261122.md:1064-1068
  - Verificação: 1/2 confirmaram
- **Etapa 158 — Quebrar os god components** — parcial
  - Falta: Nada a corrigir: item e evidência batem com o código atual.
  - Evidência: find src -iname sidebar.tsx → nenhum resultado (arquivo removido); wc -l: src/hooks/useOfflineSync.ts 804, src/pages/OEEDashboard.tsx 647, src/pages/KanbanBoard.tsx 561, src/pages/Index.tsx 541, src/features/production/hooks/useOEE.ts 539, src/pages/AdminTelemetriaPage.tsx 563. | find src -iname sidebar.tsx → vazio; wc -l confirma os 6 arquivos com as linhas citadas (ou maiores).
  - Fontes: docs/plano-190-etapas-261122.md:1070-1074
  - Verificação: 2/2 confirmaram
- **Etapa 273 — Corrigir o botão dentro de link no componente de item de menu** — ausente
  - Falta: Mesmo do audit original.
  - Evidência: src/components/layout/sidebar/NavButton.tsx:39-41 lido diretamente: `<Link to={item.href} ...><Button variant="ghost" aria-label={item.label} ...>`. | src/components/layout/sidebar/NavButton.tsx:37-45.
  - Fontes: src/components/layout/sidebar/NavButton.tsx:39-41
  - Verificação: 2/2 confirmaram
- **Etapa 274 — Corrigir os quatro pontos restantes de botão dentro de link** — ausente
  - Falta: Mesmo do audit original.
  - Evidência: MainLayout.tsx:174-183 e 202-204 (`<Link to="/notifications">...<Button variant="ghost" size="icon">`); AppSidebar.tsx:197-199 (`<Link to="/new-job">...<Button ...>`); QuickActions.tsx:24-25 (`<Link key={action.href} to={action.href}><Button variant="outline" ...>`). | Leitura direta dos quatro trechos confirma Link envolvendo Button sem asChild em todos.
  - Fontes: src/components/layout/MainLayout.tsx:174-176,202-204; src/components/layout/AppSidebar.tsx:197-199; src/components/dashboard/QuickActions.tsx:24-25
  - Verificação: 2/2 confirmaram
- **Etapa 66 — datas e moeda sem locale pt-BR** — parcial
  - Falta: Criar src/lib/format.ts (formatDate/formatCurrency com Intl pt-BR/BRL), regra de ESLint proibindo toLocaleDateString/toLocaleString sem argumento, e migrar os pontos de moeda listados.
  - Evidência: src/lib/format.ts não existe (ls falhou). Datas já corrigidas em alguns pontos (MachineReliabilityTab.tsx:174 e BatchApprovalPreviewModal.tsx:97,151 já usam toLocaleDateString('pt-BR'); BIAIInsights.tsx:90 já usa toLocaleString('pt-BR',...)), mas moeda continua com .toFixed(2) sem separador de milhar/Intl em ExecutionRecordView.tsx:150,360, pdfExport.ts:395, MachineTPMTimeline.tsx:91 e EnergyChartTabs.tsx (tooltip/ranking). Nenhuma regra de ESLint encontrada. | grep toFixed(2) nos 4 arquivos confirma linhas exatas citadas pelo auditor.
  - Fontes: docs/plano-190-etapas-261122.md:484-488
  - Verificação: 2/2 confirmaram
- **A0831** — morto
  - Falta: 0 consumidores de `SwipeActionPresets`
  - Evidência: src/components/mobile/SwipeActions.tsx:131 (único hit de `grep -rln 'SwipeActionPresets' src/`)
  - Fontes: achado antigo A0831
  - Verificação: revalidado: ainda vale
- **A0833** — morto
  - Falta: 0 consumidores de `FadeTransition`/`ScaleFade`/`SlideTransition`/`LoadingOverlay` fora do próprio módulo (só reexportados em src/components/loading/index.ts, sem import externo)
  - Evidência: src/components/loading/ContentTransition.tsx:133,163,189,228; reexport em src/components/loading/index.ts; `grep -rln` só retorna esses 2 arquivos
  - Fontes: achado antigo A0833
  - Verificação: revalidado: ainda vale
- **A0835** — morto
  - Falta: 0 consumidores de `LiveRegion`
  - Evidência: src/components/accessibility/index.tsx:81 (único hit de `grep -rln 'LiveRegion\b' src/`)
  - Fontes: achado antigo A0835
  - Verificação: revalidado: ainda vale
- **A0836** — morto
  - Falta: 0 consumidores de `useLiveAnnounce`
  - Evidência: src/components/accessibility/AccessibilityProvider.tsx:9 (único hit de `grep -rln 'useLiveAnnounce\b' src/`); AccessibilityProvider está montado (src/main.tsx) mas o hook de anúncio não é chamado por nenhum componente
  - Fontes: achado antigo A0836
  - Verificação: revalidado: ainda vale
- **A0776** — morto
  - Falta: `GlobalSearch` e `CompactSearch` continuam sem nenhum importador fora do próprio arquivo.
  - Evidência: src/components/navigation/GlobalSearch.tsx:34 (`export function GlobalSearch`) e :271 (`export function CompactSearch`); `grep -rln "GlobalSearch\|CompactSearch" src --include=*.tsx --include=*.ts` só retorna o próprio arquivo.
  - Fontes: achado antigo A0776
  - Verificação: revalidado: ainda vale
- **A0790** — morto
  - Falta: usePrefersReducedMotion duplicado em src/components/accessibility/hooks.ts:3-22 continua com 0 consumidores; o hook vivo é src/hooks/use-device.tsx:198-201 (re-exporta o valor de useDevice()).
  - Evidência: grep -rn "usePrefersReducedMotion" src --include=*.ts --include=*.tsx → só a definição em accessibility/hooks.ts:3 e a definição+uso em use-device.tsx:198-200; nenhum import de accessibility/hooks.ts.
  - Fontes: achado antigo A0790
  - Verificação: revalidado: ainda vale
- **A0791** — morto
  - Falta: useKeyboardNavigation (hooks.ts:24-48) e useAnnounce (hooks.ts:50-61) continuam sem nenhum consumidor fora do próprio arquivo.
  - Evidência: grep -rn "useKeyboardNavigation" e "useAnnounce\b" src --include=*.ts --include=*.tsx → 0 ocorrências fora de src/components/accessibility/hooks.ts.
  - Fontes: achado antigo A0791
  - Verificação: revalidado: ainda vale
- **A1170** — morto
  - Falta: useInfiniteScroll (src/hooks/useInfiniteScroll.ts:22), useClickOutside (src/hooks/useClickOutside.ts:6) e useMediaQuery (src/hooks/useMediaQuery.ts:11) continuam só reexportados pelo barrel src/hooks/utils/index.ts:4-6, sem nenhum importador do barrel em src/ ou tests/. Nenhuma linha mudou desde a1170; código ainda inalcançável.
  - Evidência: grep -rnE "useInfiniteScroll|useClickOutside|useMediaQuery|hooks/utils" src tests, excluindo os 3 arquivos-fonte, só retorna src/hooks/utils/index.ts:4-6 (HEAD 44d5d2c9/70e63261).
  - Fontes: achado antigo A1170
  - Verificação: revalidado: ainda vale
- **A0811** — parcial
  - Falta: index.html:2 mantém <html lang="pt-BR"> fixo; LanguageSwitcher (src/components/layout/LanguageSwitcher.tsx:22) chama i18n.changeLanguage(languageCode) mas nunca seta document.documentElement.lang, então o atributo lang do HTML não acompanha a troca de idioma.
  - Evidência: index.html:2 `<html lang="pt-BR">`; grep -n 'lang' src/components/layout/LanguageSwitcher.tsx não mostra nenhuma atualização de documentElement.lang; grep -rn 'documentElement.lang' src → 0 ocorrências
  - Fontes: achado antigo A0811
  - Verificação: revalidado: ainda vale
- **A1311** — parcial
  - Falta: jobs.statusUpdated (toast ao mudar status) e jobs.viewDetailsAndManage (cabeçalho do modal de job) continuam sem entrada em pt-BR.json — i18next renderiza a chave crua nesses dois pontos. Não revalidei nesta sessão a contagem completa de chaves ausentes em es-ES/en-US do achado original (fora do orçamento desta revalidação).
  - Evidência: python3 carregando src/i18n/locales/pt-BR.json (393 chaves) confirma 'jobs.statusUpdated' e 'jobs.viewDetailsAndManage' ausentes; src/components/dashboard/RecentJobsTable.tsx:101 t('jobs.statusUpdated', {status}); src/components/jobs/JobDetailsModal.tsx:257 t('jobs.viewDetailsAndManage')
  - Fontes: achado antigo A1311
  - Verificação: revalidado: ainda vale
- **A0793** — parcial
  - Falta: 35 de 683 arquivos .tsx usam useTranslation (~5,1%); o restante continua com texto PT-BR hardcoded.
  - Evidência: find src -name "*.tsx" | wc -l → 683; grep -rl "useTranslation" src --include=*.tsx | wc -l → 35.
  - Fontes: achado antigo A0793
  - Verificação: revalidado: ainda vale
- **A0849** — parcial
  - Falta: i18n continua raso: só 38 de ~908 arquivos .ts/.tsx em src/ usam useTranslation/react-i18next (grep -rln "useTranslation\|react-i18next" src), e os dicionários têm só ~390 chaves (pt-BR.json: 393, en-US.json: 392, es-ES.json: 331 — espanhol incompleto, faltam ~62 chaves vs pt-BR/en-US). A maior parte das ~870 telas/componentes restantes tem texto PT-BR hardcoded, sem passar por t().
  - Evidência: src/i18n/index.ts:1-60 (setup real com i18next-browser-languagedetector e 3 idiomas); src/i18n/locales/{pt-BR,en-US,es-ES}.json (393/392/331 chaves, contadas via script Python); grep -rln "useTranslation\|react-i18next" src --include=*.tsx --include=*.ts | wc -l = 38 arquivos, de 908 .ts/.tsx totais em src.
  - Fontes: achado antigo A0849
  - Verificação: revalidado: ainda vale
- **A1138** — parcial
  - Falta: A 'fachada' deixou de ser dívida silenciosa: a ADR 0004 (aceita em 2026-10-01) documenta explicitamente que pt-BR é o idioma oficial e en-US/es-ES são stubs sem promessa de cobertura total. Na prática en-US está quase completo (apenas 1 de 393 chaves faltando, 15 idênticas ao pt-BR). es-ES tem lacuna real: 62 chaves faltando e 70 idênticas ao pt-BR (caem no fallback), de 393 chaves totais — quem troca para espanhol ainda vê texto em português misturado, e isso não é mencionado na UI do seletor de idioma.
  - Evidência: docs/adr/0004-i18n-ptbr.md (decisão formal); comparação programática pt-BR(393)/en-US(392, 1 faltando/15 iguais)/es-ES(331, 62 faltando/70 iguais) feita sobre src/i18n/locales/*.json; src/components/layout/LanguageSwitcher.tsx:14-39 (seletor oferece as 3 línguas sem aviso de cobertura parcial)
  - Fontes: achado antigo A1138
  - Verificação: revalidado: parcialmente corrigido
- **A0332** — ausente
  - Falta: en-US e es-ES continuam como traduções quase completas (não 'stubs mínimos' como a ADR 0004:9-10 decidiu), e a defasagem de es-ES cresceu: pt-BR tem 393 chaves-folha, en-US 392 (1 atrás) e es-ES 331 (62 atrás, fallback parcial no que falta). Falta reduzir en-US/es-ES a stub mínimo ou atualizar a ADR para assumir manutenção full das 3 línguas.
  - Evidência: ls -la src/i18n/locales → en-US.json 15658B, es-ES.json 13989B, pt-BR.json 16543B (mod. 29/11); contagem de folhas via json: pt-BR=393, en-US=392, es-ES=331; docs/adr/0004-i18n-ptbr.md:9-10 ainda pede stub mínimo; HEAD 70e63261.
  - Fontes: achado antigo A0332
  - Verificação: revalidado: ainda vale
- **i18n es-ES com 59 chaves faltando e poucos arquivos usando tradução** — parcial
  - Falta: Igual ao reportado, com números ligeiramente diferentes mas mesma conclusão: es-ES com ~60 chaves faltando e a esmagadora maioria dos componentes .tsx (648 de 683) sem useTranslation.
  - Evidência: src/i18n/locales/*.json (contagem de chaves); grep 'useTranslation' em src/**/*.tsx ~32 ocorrências de arquivo. | Contagem via python3 json: src/i18n/locales/{pt-BR,en-US,es-ES}.json = 393/392/331; grep -rl useTranslation src --include=*.tsx | wc -l = 35; find src -name *.tsx | wc -l = 683.
  - Fontes: auditorias-anteriores.md §6 B21
  - Verificação: 2/2 confirmaram
- **A0792** — parcial
  - Falta: Gap entre locales aumentou: pt-BR 393 chaves, en-US 392, es-ES 331 (62 faltando, era 59 no commit antigo).
  - Evidência: contagem recursiva de chaves em src/i18n/locales/pt-BR.json (393), en-US.json (392), es-ES.json (331) via script Python nesta sessão.
  - Fontes: achado antigo A0792
  - Verificação: revalidado: ainda vale
- **A1094** — parcial
  - Falta: Contagem atual (recursiva, chaves folha): pt-BR 393, en-US 392, es-ES 331 (62 faltando vs. pt-BR); 35/683 arquivos .tsx usam `useTranslation` — cobertura de i18n ainda muito baixa e es-ES ainda incompleto.
  - Evidência: src/i18n/locales/{pt-BR,en-US,es-ES}.json (contagem via script); `grep -rl useTranslation src --include=*.tsx | wc -l` = 35; `find src -name *.tsx | wc -l` = 683
  - Fontes: achado antigo A1094
  - Verificação: revalidado: ainda vale
- **A0093** — parcial
  - Falta: Piorou em proporção: 9 de 63 páginas em src/pages usam useTranslation (antes 7 de 56); a maioria das strings ainda é literal em pt-BR. es-ES agora falta 62 chaves (era 59) contra pt-BR; en-US falta 1 (igual, aceitável pelo ADR 0004, que continua vigente tratando en/es como stubs). Nenhuma regra de lint para string literal/i18n foi adicionada.
  - Evidência: ls src/pages/*.tsx | wc -l → 63; grep -l useTranslation src/pages/*.tsx | wc -l → 9; cálculo python de chaves achatadas: pt-BR.json tem 393 chaves, es-ES.json falta 62, en-US.json falta 1; docs/adr/0004-i18n-ptbr.md existe; grep i18n eslint.config.* → 0 ocorrências.
  - Fontes: achado antigo A0093
  - Verificação: revalidado: ainda vale
- **A1020** — parcial
  - Falta: en-US tem 392 folhas vs 393 em pt-BR (baseline); falta a chave `logistics.freightCost` (pt-BR tem `"freightCost": "Custo de Frete"` em src/i18n/locales/pt-BR.json:384, ausente em en-US.json).
  - Evidência: contagem de folhas: pt-BR=393, en-US=392 (python3 flatten de src/i18n/locales/*.json); grep '"freightCost"' não bate em src/i18n/locales/en-US.json; bate em pt-BR.json:384.
  - Fontes: achado antigo A1020
  - Verificação: revalidado: ainda vale
- **A1021** — parcial
  - Falta: es-ES tem 331 folhas vs 393 em pt-BR (62 faltando) — toda a seção `gamification.*` (62 chaves: balance, history, infiniteStock, level, ranking, redeem, shop, xpProgress etc.) não existe em es-ES.json; pt-BR.json:423 define `"gamification": {`, es-ES.json não tem essa chave.
  - Evidência: contagem de folhas: pt-BR=393, es-ES=331 (diff=62, igual ao achado original — número absoluto não mudou); grep '"gamification"' só bate em pt-BR.json:423, não em es-ES.json.
  - Fontes: achado antigo A1021
  - Verificação: revalidado: ainda vale
- **A1006** — parcial
  - Falta: es-ES piorou (agora 62 chaves faltando vs. 59 do achado antigo) e en-US continua com 1 chave faltando (`logistics.freightCost`), comparado a pt-BR como referência (393 chaves).
  - Evidência: comparação feita nesta sessão (script Python flatten de JSON) sobre src/i18n/locales/pt-BR.json (393 chaves), en-US.json (392 chaves, falta `logistics.freightCost`) e es-ES.json (331 chaves, 62 faltando, ex.: `gamification.balance`, `gamification.history`, `gamification.ranking`, ...)
  - Fontes: achado antigo A1006
  - Verificação: revalidado: ainda vale
- **A0794** — morto
  - Falta: TranslationKey (src/i18n/index.ts:74) continua definido e sem nenhum uso fora do arquivo.
  - Evidência: grep -rn "TranslationKey" src --include=*.ts --include=*.tsx → só a definição em src/i18n/index.ts:74.
  - Fontes: achado antigo A0794
  - Verificação: revalidado: ainda vale
- **A0333** — parcial
  - Falta: Cobertura de i18next cresceu um pouco mas continua minoritária: 37/≈pasta src usam useTranslation (era 33) e só 9 de 63 páginas em src/pages usam o hook (era 7/58) — ADR 0004:8-9 descreve uma infra de i18n que cobre a maior parte da UI, mas o restante das páginas (54/63) ainda tem string fixa em PT. Falta ou expandir a cobertura real ou reescrever a ADR para registrar que PT-BR fixo é o padrão de fato fora de um núcleo pequeno de telas.
  - Evidência: grep -rl useTranslation src | wc -l → 37; grep -rl useTranslation src/pages | wc -l → 9; ls src/pages | wc -l → 63; grep -rlE "from 'react-i18next'|i18n\.t\(" src | wc -l → 27; docs/adr/0004-i18n-ptbr.md:8-9; HEAD 70e63261.
  - Fontes: achado antigo A0333
  - Verificação: revalidado: ainda vale
- **A0219** — ausente
  - Falta: Continua sem barrels/regra de lint; o número de imports profundos até cresceu (295→339 com a mesma regex). eslint.config.js (129 linhas) ainda não tem nenhuma regra no-restricted-imports/boundaries.
  - Evidência: grep -n 'no-restricted-imports|boundaries' eslint.config.js → 0 resultados; grep -rhoE '@/features/[^/]+/(components|hooks|services|lib|utils|types|api)' src | wc -l → 339 (era 287/295 no achado antigo)
  - Fontes: achado antigo A0219
  - Verificação: revalidado: ainda vale
- **A0798** — parcial
  - Falta: KeyboardShortcutsProvider (src/components/shortcuts/KeyboardShortcuts.tsx) está montado em ProductDesignProvider.tsx:59 e os GLOBAL_NAV_SHORTCUTS default funcionam; mas registerShortcut/unregisterShortcut (linhas 159-166) e o hook useRegisterShortcut (linhas 279-286, que os consome internamente) continuam sem nenhum chamador fora do próprio arquivo — nenhum componente registra shortcut próprio.
  - Evidência: grep -rn "useRegisterShortcut" e "useKeyboardShortcuts\b" src --include=*.ts --include=*.tsx → 0 ocorrências fora de KeyboardShortcuts.tsx; grep "KeyboardShortcutsProvider" → único uso em src/components/design-system/ProductDesignProvider.tsx:4,59.
  - Fontes: achado antigo A0798
  - Verificação: revalidado: ainda vale
- **A0797** — morto
  - Falta: KioskModeButton (src/components/kiosk/KioskMode.tsx:409) continua sem nenhum consumidor.
  - Evidência: grep -rln "KioskModeButton" src → só src/components/kiosk/KioskMode.tsx (a própria definição).
  - Fontes: achado antigo A0797
  - Verificação: revalidado: ainda vale
- **A0854** — morto
  - Falta: Igual — `src/lib/validation.ts` continua referenciado só em testes (`src/test/authFlow.test.ts`, `src/test/validation.test.ts`); nenhum componente/hook de produção importa o módulo.
  - Evidência: `grep -rln "lib/validation" src --include=*.tsx --include=*.ts` → só src/test/authFlow.test.ts e src/test/validation.test.ts.
  - Fontes: achado antigo A0854
  - Verificação: revalidado: ainda vale
- **A1162** — ausente
  - Falta: Sem alteração: o link "Documentação completa" continua apontando para /docs/HOOKS_API.md, que não existe em public/ nem em docs/. Continua caindo no catch-all SPA → NotFound.
  - Evidência: src/components/design-system/HooksExamplesSection.tsx:31 `href="/docs/HOOKS_API.md"` (confirmado hoje, mesma linha); `ls public/docs/HOOKS_API.md docs/HOOKS_API.md` → 'No such file or directory' nos dois; `git ls-files | grep -i hooks_api` → vazio.
  - Fontes: achado antigo A1162
  - Verificação: revalidado: ainda vale
- **A0087** — parcial
  - Falta: Criar teste ou crawler automatizado que percorra os onClick/navigate de todos os componentes e valide contra as rotas de AppRoutes.tsx, para pegar futuros links órfãos — hoje esse tipo de regressão só é detectado manualmente.
  - Evidência: src/components/kanban/KanbanFiltersBar.tsx:151 → onClick={() => navigate('/new-job')}; src/routes/AppRoutes.tsx:208 → <Route path="/new-job" element={<ProtectedPage ...><NewJobPage /></ProtectedPage>} /> (rota válida, confirmado por leitura direta); comando `find tests -iname '*link*' -o -iname '*route*'` em /home/user/Fast_Gravacoes_V2 retornou vazio, confirmando ausência de teste de crawler de rotas.
  - Fontes: achado antigo A0087
  - Verificação: contraprova derrubou o "corrigido"
- **A0796** — morto
  - Falta: PullToRefresh (src/components/mobile/PullToRefresh.tsx:13) e MobilePullToRefresh (linha 141) continuam sem consumidor JSX fora do próprio arquivo; a única referência a <PullToRefresh é a chamada interna de MobilePullToRefresh (linha 165), que por sua vez também não é usada em nenhuma página/feature.
  - Evidência: grep -rn "<PullToRefresh|<MobilePullToRefresh" src --include=*.tsx → só PullToRefresh.tsx:165 (uso interno); nenhum import do componente em outro arquivo (o hook usePullToRefresh em src/hooks/use-pull-to-refresh.tsx é um utilitário separado, não o componente).
  - Fontes: achado antigo A0796
  - Verificação: revalidado: ainda vale
- **A0795** — morto
  - Falta: SwipeActionPresets (src/components/mobile/SwipeActions.tsx:131) continua sem nenhum consumidor.
  - Evidência: grep -rn "SwipeActionPresets" src --include=*.ts --include=*.tsx → só a definição em SwipeActions.tsx:131.
  - Fontes: achado antigo A0795
  - Verificação: revalidado: ainda vale
- **A1158** — parcial
  - Falta: /admin/monitoring foi adicionado ao menu: sidebarNavConfig.ts:109 agora tem `{ icon: Gauge, label: 'Monitoramento', href: '/admin/monitoring', allowedRoles: STAFF_ONLY }` dentro de adminNavItems. Porém /status continua sem nenhuma entrada de navegação (ausente de adminNavItems e de qualquer outro menu) e nenhuma das duas rotas foi adicionada à paleta de comandos (CommandPaletteCommands.tsx não tem 'status' nem 'monitoring' entre os comandos nav-*, só itens como nav-security, nav-settings). Falta: adicionar /status ao sidebar (ex.: ALL_ROLES, já que SystemStatusPage é de uso geral) e incluir /admin/monitoring e /status como itens nav-* na paleta.
  - Evidência: src/components/layout/sidebar/sidebarNavConfig.ts:108-114 (adminNavItems agora inclui /admin/monitoring na linha 109; /status ausente). src/components/navigation/CommandPaletteCommands.tsx:69-89 (lista de comandos nav-*, sem nav-status nem nav-monitoring). Rotas continuam registradas em AppRoutes.tsx (SystemMonitoringPage e SystemStatusPage).
  - Fontes: achado antigo A1158
  - Verificação: revalidado: parcialmente corrigido
- **A1164** — parcial
  - Falta: Das 13 páginas listadas, 12 continuam com 0 ocorrências de isError/error: ABCCostingDashboard, AlertsDashboard, BIDashboard, EfficiencyDashboard, KPIDashboard, LogisticsPage, MLPredictionsDashboard, MachineComparisonPage, OperatorHistoryPage, OperatorProductivityPage, OperatorsPage, PackagingDashboard (confirmado por grep hoje). DigitalTwin.tsx foi a única corrigida: agora trata erro de energia (`hasError: energyError` de useEnergy, linha 33) e mostra '--'/'Indisponível' quando falha (linhas 43, 101-109), mas ainda não lê isLoading/isError de useKPIs (não há skeleton para o KPI principal, só fallback '--' quando o valor é null/undefined). O QueryClient global (src/lib/queryConfig.ts) continua sem QueryCache/onError — grep hoje não encontrou 'onError' nem 'QueryCache' no arquivo.
  - Evidência: loop grep -ciE 'isError|error' src/pages/<p>.tsx hoje → 0 nas 12 páginas restantes, 3 em DigitalTwin.tsx (linhas 31,33,43); grep -n 'onError|QueryCache' src/lib/queryConfig.ts → vazio.
  - Fontes: achado antigo A1164
  - Verificação: revalidado: parcialmente corrigido
- **A1190** — morto
  - Falta: Continua morto no HEAD atual (70e63261, filho de 44d5d2c9). usePrefetchRoute (src/hooks/useRoutePrefetch.ts:99) e prefetchRoutes/getPrefetchHandler/isRoutePrefetched (src/lib/prefetch.ts:45,52,59 — linhas mudaram desde a auditoria antiga, que citava :67,:74,:81) ainda não têm nenhum consumidor fora do próprio arquivo de definição. O caminho real usado é prefetchRoute() direto: src/components/layout/sidebar/NavButton.tsx:4,35,39 e src/components/layout/AppSidebar.tsx:19,97,198; useRoutePrefetch() é chamado em src/routes/AppRoutes.tsx:160 (era :158). Falta só remover os 4 wrappers órfãos ou usá-los; nenhuma funcionalidade de prefetch quebrada.
  - Evidência: grep -rn 'usePrefetchRoute\|prefetchRoutes\|getPrefetchHandler\|isRoutePrefetched' src tests (excluindo .test.) → só as definições em src/hooks/useRoutePrefetch.ts:99 e src/lib/prefetch.ts:45,52,59. prefetchRoute (símbolo em uso) aparece em NavButton.tsx:4,35,39 e AppSidebar.tsx:19,97,198; useRoutePrefetch() em AppRoutes.tsx:160.
  - Fontes: achado antigo A1190
  - Verificação: revalidado: ainda vale
- **A0950** — morto
  - Falta: `prefetchRoutes` (src/lib/prefetch.ts:45) continua sem nenhum consumidor; grep em todo `src`/`tests` só acha a própria definição.
  - Evidência: src/lib/prefetch.ts:45; `grep -rln "prefetchRoutes" --include=*.ts --include=*.tsx .` → só src/lib/prefetch.ts
  - Fontes: achado antigo A0950
  - Verificação: revalidado: ainda vale
- **A0951** — morto
  - Falta: `getPrefetchHandler` (src/lib/prefetch.ts:52) continua sem consumidor fora do próprio arquivo.
  - Evidência: src/lib/prefetch.ts:52; `grep -rln "getPrefetchHandler" --include=*.ts --include=*.tsx .` → só src/lib/prefetch.ts
  - Fontes: achado antigo A0951
  - Verificação: revalidado: ainda vale
- **A0952** — morto
  - Falta: `isRoutePrefetched` (src/lib/prefetch.ts:59) continua sem consumidor fora do próprio arquivo.
  - Evidência: src/lib/prefetch.ts:59; `grep -rln "isRoutePrefetched" --include=*.ts --include=*.tsx .` → só src/lib/prefetch.ts
  - Fontes: achado antigo A0952
  - Verificação: revalidado: ainda vale
- **A0846** — morto
  - Falta: FeedbackProvider continua montado em src/providers/AppProviders.tsx:95 sem leitor de useFeedback (src/components/feedback/FeedbackProvider.tsx:108); grep não retorna chamador.
  - Evidência: src/providers/AppProviders.tsx:95 monta FeedbackProvider; src/components/feedback/FeedbackProvider.tsx:108 define useFeedback; grep -rn "useFeedback\b" src não encontrou uso fora do arquivo.
  - Fontes: achado antigo A0846
  - Verificação: revalidado: ainda vale
- **A1120** — parcial
  - Falta: APP_PROVIDERS ainda tem 21 providers aninhados (ThemeContextProvider…FeedbackProvider), mais 6 providers externos ao array (HelmetProvider, ErrorBoundary, QueryClientProvider, BrowserRouter, DirtyGuardProvider, ThemeProvider do next-themes) em AppProviders.tsx. zustand@5.1.0 está em package.json:143 mas `grep -rn zustand src` = 0 ocorrências — dependência instalada e nunca usada para substituir os providers.
  - Evidência: src/providers/AppProviders.tsx:74-95 (array APP_PROVIDERS, 21 itens); package.json:143 "zustand": "^5.1.0"; grep -rn "zustand" src --include="*.ts*" → 0 matches
  - Fontes: achado antigo A1120
  - Verificação: revalidado: ainda vale
- **A0837** — morto
  - Falta: `KeyboardShortcutsProvider` está montado (via src/components/design-system/ProductDesignProvider.tsx:59, usado em MainLayout e AppProviders) mas `useRegisterShortcut`/`useKeyboardShortcuts`/`registerShortcut`/`unregisterShortcut` não têm nenhum chamador fora de src/components/shortcuts/KeyboardShortcuts.tsx — provider ligado sem nenhum componente registrando atalho
  - Evidência: src/components/shortcuts/KeyboardShortcuts.tsx:40 (useKeyboardShortcuts), :279 (useRegisterShortcut); `grep -rn "useRegisterShortcut(" src/` só retorna o próprio arquivo
  - Fontes: achado antigo A0837
  - Verificação: revalidado: ainda vale
- **A0839** — morto
  - Falta: `SearchProvider` está montado em src/providers/AppProviders.tsx:81 mas `useSearchContext` (único leitor do contexto) não tem nenhum chamador em src/ — provider sem leitor confirmado
  - Evidência: src/contexts/SearchContext.tsx:14 (SearchProvider), :34 (useSearchContext); `grep -rln 'SearchContext' src/` só retorna AppProviders.tsx (import do provider) e o próprio arquivo de definição; `useSearch` (usado em várias páginas) é um hook distinto de src/hooks/useFuseSearch.ts, não lê este contexto
  - Fontes: achado antigo A0839
  - Verificação: revalidado: ainda vale
- **A0840** — morto
  - Falta: SidebarProvider continua montado em src/providers/AppProviders.tsx:82 e seu hook useSidebarContext (src/contexts/SidebarContext.tsx:37) não tem nenhum leitor no código: `grep -rn "useSidebarContext" src` só retorna a própria definição. Remover o provider (ou adotar o hook em algum componente real).
  - Evidência: src/providers/AppProviders.tsx:82 monta SidebarProvider; src/contexts/SidebarContext.tsx:37 define useSidebarContext; grep -rn "useSidebarContext" src --include=*.tsx --include=*.ts não encontrou chamador fora do próprio arquivo.
  - Fontes: achado antigo A0840
  - Verificação: revalidado: ainda vale
- **A0841** — morto
  - Falta: ThemeContextProvider continua montado em src/providers/AppProviders.tsx:75 sem nenhum leitor de useThemeContext (src/contexts/ThemeContext.tsx:32); grep não encontra nenhum chamador. Tema real da app é feito via `next-themes` (ThemeProvider em AppProviders.tsx:99), então este contexto é código morto paralelo.
  - Evidência: src/providers/AppProviders.tsx:75 monta ThemeContextProvider; src/contexts/ThemeContext.tsx:32 define useThemeContext; grep -rn "useThemeContext" src não encontrou uso fora do arquivo de definição.
  - Fontes: achado antigo A0841
  - Verificação: revalidado: ainda vale
- **A1073** — ausente
  - Falta: 21 providers no array APP_PROVIDERS mais o ThemeProvider (next-themes) por fora continuam aninhados sem nenhuma redução.
  - Evidência: AppProviders.tsx:74-95 (21 itens no array) e linha 100 (ThemeProvider envolvendo ComposedProviders)
  - Fontes: achado antigo A1073
  - Verificação: revalidado: ainda vale
- **A1072** — morto
  - Falta: WebSocketProvider, SearchProvider, ThemeContextProvider e FeedbackProvider seguem montados em AppProviders sem nenhum componente usando seus hooks próprios (useWebSocketContext/useSearchContext/useThemeContext/useFeedback = 0 ocorrências fora dos arquivos que os definem); useSessionManager.tsx continua um arquivo vazio (`export {}`); a edge function image-optimizer não tem nenhuma chamada em src/.
  - Evidência: AppProviders.tsx:35-41 (imports), 74-95 (array APP_PROVIDERS); grep 'useWebSocketContext('/'useSearchContext('/'useThemeContext('/'useFeedback(' fora dos arquivos de contexto = 0; useSessionManager.tsx:1-2; grep 'image-optimizer' em src/ e supabase/ (fora da própria função) = 0
  - Fontes: achado antigo A1072
  - Verificação: revalidado: ainda vale
- **A0180** — parcial
  - Falta: Continua faltando justificar a posição de cada um dos 21 providers de APP_PROVIDERS (sem comentários dentro do array) e auditar quais servem uma única rota para rebaixá-los ao layout/rota; nenhuma medição de re-render foi adicionada.
  - Evidência: src/providers/AppProviders.tsx:74-95 (array com 21 providers: ThemeContextProvider…FeedbackProvider, sem comentário em nenhum item); comentários no arquivo só fora do array (ex. :21-22, :48, :96-97); docs/agentes/arquitetura.md:56 ainda só lista a árvore sem justificativa por item.
  - Fontes: achado antigo A0180
  - Verificação: revalidado: ainda vale
- **A1004** — morto
  - Falta: Remover ou efetivamente consumir os providers sem leitor: na árvore de 21 providers (src/providers/AppProviders.tsx:74-95) ainda há 9 cujo hook de contexto não é importado em nenhum outro arquivo de src/ — UserPreferencesProvider (useUserPreferences), ThemeContextProvider (useThemeContext), PermissionsProvider (usePermissionsContext), WebSocketProvider (useWebSocketContext), SearchProvider (useSearchContext), CelebrationProvider (useCelebration), SidebarProvider (useSidebarContext), FeedbackProvider (useFeedback) e FeatureFlagsProvider (useFeatureFlags do contexto).
  - Evidência: src/providers/AppProviders.tsx:74-95 (array de 21 providers); confirmado por grep nesta sessão: `grep -rl "\buseXxx\b" src/` para cada hook acima retorna 0 arquivos consumidores fora do próprio arquivo de definição (ex.: src/contexts/UserPreferencesContext.tsx, ThemeContext.tsx, PermissionsContext.tsx, WebSocketContext.tsx, SearchContext.tsx, SidebarContext.tsx, src/components/ui/celebration.tsx, src/components/feedback/FeedbackProvider.tsx, src/contexts/FeatureFlagsContext.tsx)
  - Fontes: achado antigo A1004
  - Verificação: revalidado: ainda vale
- **A1005** — morto
  - Falta: Mesma causa de A1004 (é uma instância do mesmo problema de fundo): `useFeatureFlags()` de src/contexts/FeatureFlagsContext.tsx:50-54 não é importado por nenhum componente; só existe o `FeatureFlagsProvider` montado em src/providers/AppProviders.tsx:79. (Há um hook homônimo não relacionado em src/features/admin/hooks/useFeatureFlags.ts, que não usa este contexto.)
  - Evidência: grep nesta sessão em src/ por `FeatureFlagsContext` só aparece em src/contexts/FeatureFlagsContext.tsx e no import do provider em src/providers/AppProviders.tsx:32/79 — nenhum componente consome `useFeatureFlags` desse contexto
  - Fontes: achado antigo A1005
  - Verificação: revalidado: ainda vale
- **A0848** — parcial
  - Falta: Dos 8 providers sem leitor listados no achado antigo (+FeatureFlagsProvider), 1 foi corrigido (ReauthProvider, ver A0843) e 7 continuam mortos: SidebarProvider (AppProviders.tsx:82), ThemeContextProvider (:75), UserPreferencesProvider (:78), PermissionsProvider (:87), WebSocketProvider (:90), CelebrationProvider (:94), FeedbackProvider (:95). FeatureFlagsProvider (:79) também confirmado sem leitor hoje: seu hook useFeatureFlags (src/contexts/FeatureFlagsContext.tsx:50) não é usado em nenhum lugar — o hook de mesmo nome realmente consumido (src/features/admin/hooks/useFeatureFlags.ts:17) é uma implementação totalmente diferente, ligada à tabela `feature_flags` via TanStack Query, sem relação com este contexto/provider.
  - Evidência: src/providers/AppProviders.tsx:74-96 (array APP_PROVIDERS); grep de cada hook (useSidebarContext, useThemeContext, useUserPreferences, usePermissionsContext, useWebSocketContext, useCelebration, useFeedback, useFeatureFlags de @/contexts/FeatureFlagsContext) não retorna chamador fora do próprio arquivo de definição.
  - Fontes: achado antigo A0848
  - Verificação: revalidado: parcialmente corrigido
- **A0774** — parcial
  - Falta: `/admin/monitoring` já tem entrada na sidebar; `/status` e `/simulation` continuam só por URL direta, sem item de navegação.
  - Evidência: src/routes/AppRoutes.tsx:267-269 define as 3 rotas; src/components/layout/sidebar/sidebarNavConfig.ts:109 tem `{ icon: Gauge, label: 'Monitoramento', href: '/admin/monitoring', ... }`; grep por `/status` e `/simulation` em `src/components/layout/` e `src/components/navigation/` não retorna nenhum link de navegação para essas duas rotas.
  - Fontes: achado antigo A0774
  - Verificação: revalidado: parcialmente corrigido
- **A0953** — morto
  - Falta: `sanitizeControlChars` (src/lib/sanitize.ts:89) só é chamada em testes (src/test/sanitize.test.ts, src/test/offlineStorage.test.ts); nenhum caminho de produção importa a função.
  - Evidência: src/lib/sanitize.ts:89; consumidores: src/test/sanitize.test.ts:6, src/test/offlineStorage.test.ts:49 (ambos arquivos de teste)
  - Fontes: achado antigo A0953
  - Verificação: revalidado: ainda vale
- **A0777** — morto
  - Falta: Provider ainda montado em AppProviders; `useSearchContext` continua sem nenhum consumidor no restante do código.
  - Evidência: src/providers/AppProviders.tsx:35,81 importa e monta `SearchProvider`; `grep -rln useSearchContext src` só retorna `src/contexts/SearchContext.tsx` (definição), nenhum consumidor.
  - Fontes: achado antigo A0777
  - Verificação: revalidado: ainda vale
- **A1243** — parcial
  - Falta: Continua idêntico: os 7 formulários ainda usam `<SelectItem value="">` (Radix Select v2, que lança erro em runtime com value vazio) em vez de um sentinel ('none'/'_empty_') convertido para null no submit. package.json mantém @radix-ui/react-select ^2.4.1.
  - Evidência: src/pages/TraceabilityPage.tsx:374; src/components/shift/CreateHandoverModal.tsx:153; src/components/shift/OccurrencesPanel.tsx:170; src/components/shift/checklist-templates/TemplateForm.tsx:67; src/components/traceability/LotComponentsTab.tsx:61; src/components/documents/DocumentUploadModal.tsx:182; src/components/traceability/CreateLotModal.tsx:70 (todos `<SelectItem value="">`); package.json:88 `"@radix-ui/react-select": "^2.4.1"`
  - Fontes: achado antigo A1243
  - Verificação: revalidado: ainda vale
- **A0778** — morto
  - Falta: Idem A0777: `SidebarProvider` montado, `useSidebarContext` sem consumidor.
  - Evidência: src/providers/AppProviders.tsx:36,82 importa e monta `SidebarProvider`; `grep -rln useSidebarContext src` só retorna `src/contexts/SidebarContext.tsx` (definição), nenhum consumidor.
  - Fontes: achado antigo A0778
  - Verificação: revalidado: ainda vale
- **A0799** — morto
  - Falta: ToastContainer (src/features/notifications/components/ToastWithUndo.tsx:300) continua montado em src/components/design-system/ProductDesignProvider.tsx:52 (via enableToastWithUndo=true, default em AppProviders.tsx:67), mas nenhum código do app chama showToast() ou importa o objeto `toast`/`ToastWithUndo` exportado em features/notifications/index.ts:23 para efetivamente disparar um toast com undo.
  - Evidência: grep -rn "showToast(" src --include=*.ts --include=*.tsx | grep -v ToastWithUndo.tsx → 0 resultados; grep -rn "from ['\"]@/features/notifications" src → nenhum import de `toast`/`ToastWithUndo`, só ProductDesignProvider.tsx:5 importando o componente ToastContainer.
  - Fontes: achado antigo A0799
  - Verificação: revalidado: ainda vale
- **A0920** — morto
  - Falta: src/components/ui/resizable.tsx (34 linhas) continua sem nenhum importador fora do próprio teste; zero uso em src/ ou tests/ via `components/ui/resizable` ou `./resizable` em outro arquivo. Remover o primitivo e seu teste.
  - Evidência: grep -rn "components/ui/resizable" src tests → 0 ocorrências fora do próprio arquivo; único importador é src/components/ui/resizable.test.tsx:3 (importa de si mesmo)
  - Fontes: achado antigo A0920
  - Verificação: revalidado: ainda vale
- **A0921** — morto
  - Falta: src/components/ui/responsive-table.tsx (116 linhas) continua sem nenhum importador, inclusive sem teste próprio. Remover o primitivo.
  - Evidência: grep -rn "responsive-table" src tests → só ocorrências internas ao próprio arquivo (definição, JSDoc, export); 0 importadores
  - Fontes: achado antigo A0921
  - Verificação: revalidado: ainda vale
- **A1185** — morto
  - Falta: useIsTablet, useIsDesktop, useIsTouch, useOrientation e usePrefersReducedMotion (src/hooks/use-device.tsx:178,183,188,193,198 — linhas inalteradas) continuam sem consumidor em src/ ou tests/; só useDevice e useIsMobile são usados. A cópia de usePrefersReducedMotion em src/components/accessibility/hooks.ts:3 também continua sem nenhum import no projeto.
  - Evidência: grep -rnE "\b(useIsTablet|useIsDesktop|useIsTouch|useOrientation|usePrefersReducedMotion)\b" src tests → só as duas definições (use-device.tsx:178-198 e accessibility/hooks.ts:3). grep -rn "accessibility/hooks" src → vazio (nenhum import do arquivo).
  - Fontes: achado antigo A1185
  - Verificação: revalidado: ainda vale
- **A1186** — morto
  - Falta: useHapticButton e useHapticInteraction (src/hooks/use-haptic-feedback.tsx:57,75 — linhas inalteradas) continuam sem nenhum importador em src/, tests/ ou scripts/; todos os 11 importadores do arquivo (MobileNavigation, MobileHeader, MobileQuickActions, BackButton, Breadcrumbs, CelebrationMoment, NavButton, SwipeActions, JobBlock, use-navigation-hotkeys, OEEDashboard) usam só useHapticFeedback.
  - Evidência: grep -rnE "\b(useHapticButton|useHapticInteraction)\b" src tests → só as definições em use-haptic-feedback.tsx:57 e :75.
  - Fontes: achado antigo A1186
  - Verificação: revalidado: ainda vale
- **A1187** — morto
  - Falta: useDebouncedCallback, useDebouncedState, useDebounceWithLoading e useSearchDebounce (src/hooks/useDebounce.ts, linhas inalteradas desde o achado antigo) continuam sem importador fora do próprio arquivo; único uso real em produção é useDebounce.
  - Evidência: grep -rnE "useDebouncedCallback|useDebouncedState|useDebounceWithLoading|useSearchDebounce" src tests supabase, excluindo src/hooks/useDebounce.ts → saída vazia (nenhum consumidor externo).
  - Fontes: achado antigo A1187
  - Verificação: revalidado: ainda vale
- **A1188** — morto
  - Falta: useFuseSearchWithDetails, createFuseInstance e highlightMatches (src/hooks/useFuseSearch.ts:69,112,134 — linhas inalteradas) continuam sem consumidor; nenhuma das páginas que usam useFuseSearch (KanbanBoard, PendingQueue, TraceabilityPage, TechnicalKnowledgeBase, OperatorsPage, NotFound, OperatorProductivityPage, OEEMachineTable, OperatorAuditHistory) pede os matches detalhados nem destaca o termo buscado.
  - Evidência: grep -rn "useFuseSearchWithDetails\|createFuseInstance\|highlightMatches" src tests supabase scripts → só as definições em useFuseSearch.ts:69,112,134.
  - Fontes: achado antigo A1188
  - Verificação: revalidado: ainda vale
- **A1169** — morto
  - Falta: Sem alteração: src/hooks/use-pull-to-refresh.tsx e src/components/mobile/PullToRefresh.tsx (PullToRefresh/MobilePullToRefresh) continuam sem nenhum consumidor em src/ fora dos próprios arquivos. Falta decidir entre integrar em OperatorView.tsx (passando refetch como onRefresh) ou remover os dois arquivos e a menção solta em useCodeQualityMetrics.ts.
  - Evidência: ls src/hooks/use-pull-to-refresh.tsx src/components/mobile/PullToRefresh.tsx → ambos existem; grep -rn 'PullToRefresh' src --include=*.tsx, excluindo os dois próprios arquivos → 0 resultados hoje.
  - Fontes: achado antigo A1169
  - Verificação: revalidado: ainda vale
- **A0734** — parcial
  - Falta: Continuam 9 de 11 montagens de VoiceButton sem prop onCommand (comando de voz reconhecido mas sem ação real): EfficiencyDashboard.tsx:66, GamificationPage.tsx:137, Index.tsx:245, KPIDashboard.tsx:295, MachinesPage.tsx:179, OEEDashboard.tsx:279, SecurityDashboard.tsx:88, TPMDashboard.tsx:134, TraceabilityPage.tsx:322. Só ExecutiveDashboard.tsx:234 e OperatorView.tsx:117 passam onCommand.
  - Evidência: grep "VoiceButton" nos 11 arquivos citados; onCommand presente apenas em src/pages/ExecutiveDashboard.tsx:234 e src/pages/OperatorView.tsx:117
  - Fontes: achado antigo A0734
  - Verificação: revalidado: ainda vale
- **A0736** — morto
  - Falta: VoiceFeedbackButton continua exportado em VoiceCommands.tsx sem nenhum importador em src/.
  - Evidência: src/components/voice/VoiceCommands.tsx:363 (export function VoiceFeedbackButton); grep -rln "VoiceFeedbackButton" src/ --include=*.tsx retorna só o próprio arquivo de definição
  - Fontes: achado antigo A0736
  - Verificação: revalidado: ainda vale
- **A0735** — fabricado
  - Falta: Resposta de voz para consulta de produção continua com número fixo na string de resposta, sem consultar jobs reais.
  - Evidência: src/components/voice/VoiceCommands.tsx:201 — `const responseText = \`No momento temos 8 jobs em produção ativa.\`;`
  - Fontes: achado antigo A0735
  - Verificação: revalidado: ainda vale
- **A1115** — parcial
  - Falta: `onFID` (API depreciada do web-vitals) continua importada e chamada, coexistindo com `onINP` (já presente) — não foi removida, apenas adicionada a nova
  - Evidência: src/main.tsx:4 (`import { onCLS, onFID, onLCP, onTTFB, onINP } from "web-vitals"`), 42 (`onFID(sendToSentry)`), 45 (`onINP(sendToSentry)`)
  - Fontes: achado antigo A1115
  - Verificação: revalidado: ainda vale

<a id="a19-offline-pwa-performance"></a>
## A.19. Offline, app instalável e desempenho (59 pendências)

- **Não repetir consultas negadas por permissão (AppError objeto literal)** — ausente
  - Falta: Em shouldRetry, antes do `instanceof Error`, falta tratar objetos com o campo 'retryable', o que reaproveitaria a classificação de errorHandling. Hoje um AppError (objeto literal) cai no 'return true' padrão e a consulta é repetida.
  - Evidência: src/lib/queryConfig.ts:74-76 `export function shouldRetry(error: unknown)` → `if (error instanceof Error)`; :127-128 `// Default: retry up to max retries  return true;`. src/lib/errorHandling.ts:9 `export interface AppError` com `retryable` (:16, :153, :162). 05-PROGRESSO.md:99 [ ].
  - Fontes: docs/qa/04-PLANO.md:866 Etapa 045 (EST-03)
- **Service worker com cache versionado e stale-while-revalidate** — ausente
  - Falta: Gerar um sufixo de build no CACHE_NAME e trocar 'cache primeiro' por stale-while-revalidate, sem perder o funcionamento offline.
  - Evidência: public/sw.js:1 tem const CACHE_NAME = 'fast-grava-v2' fixo. A limpeza em :25-28 filtra name !== CACHE_NAME e :61-65 devolve a resposta do cache antes de buscar na rede.
  - Fontes: docs/qa/04-PLANO.md:2766 (Etapa 143, INF-06)
- **Tirar html2canvas/jspdf do pacote da rota inicial** — ausente
  - Falta: Passar para importação dinâmica dentro dos tratadores em DashboardExport.tsx e TPMReports.tsx. Tornar DashboardExport preguiçoso em Index.tsx. Medir com bundle:report antes e depois.
  - Evidência: src/components/dashboard/DashboardExport.tsx:4-5 ainda tem `import html2canvas from 'html2canvas'; import jsPDF from 'jspdf'`. src/pages/Index.tsx:45 importa DashboardExport de forma estática e o usa em :232. src/features/maintenance/components/TPMReports.tsx:11-13 importa jspdf e jspdf-autotable de
  - Fontes: docs/qa/04-PLANO.md:3535 (Etapa 181, PERF-05)
- **Prefetch de rota no mobile (touchstart)** — parcial
  - Falta: Disparar prefetchRoute em touchstart no MobileNavigation e ao abrir grupo no AppSidebar mobile, com limite de 2 prefetches simultâneos. Falta também a medição Playwright em tablet.
  - Evidência: Existe prefetch no hover/foco do desktop (src/components/layout/sidebar/NavButton.tsx:33-38, onMouseEnter/onFocus) e prefetch em idle das rotas críticas (src/hooks/useRoutePrefetch.ts:5-35, chamado em AppRoutes.tsx:161). grep 'prefetch|touchstart|onTouchStart' em src/components/navigation/MobileNavi
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:415 (etapa 38)
- **Aviso quando o chunk da rota falha ao carregar** — parcial
  - Falta: Depois que as tentativas e o reload único se esgotam, o erro sobe para o GlobalErrorBoundary e derruba o app inteiro. Falta uma UI 'Não consegui carregar esta tela' por rota, com 'Tentar de novo' e 'Voltar' (depende da etapa 30), o evento em navTelemetry e o teste com page.route() bloqueando o chunk.
  - Evidência: src/lib/lazyWithRetry.ts:84-92: com attempt >= MAX_ATTEMPTS tenta tryReloadOnce() e depois faz 'throw error' (comentário em :11: 'propagados para o ErrorBoundary'). Não há boundary por rota (AppRoutes.tsx:126-150). src/components/error/GlobalErrorBoundary.tsx:40 só faz window.location.reload(), sem 
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:423 (etapa 39)
- **Predictive back no PWA Android** — ausente
  - Falta: Avaliação e decisão do dono (etapa [DONO]). Se aprovada: flag desligada e roteiro de teste manual em tablet no docs/operacoes/RUNBOOK.md.
  - Evidência: public/manifest.json:6 'display': 'standalone' e :9 'orientation': 'portrait-primary' seguem iguais. grep 'predictive' em src só acha alertas de TPM preditivo, nada de navegação.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:439 (etapa 41, [DONO])
- **Corrigir o atalho /jobs do PWA que abre 404** — ausente
  - Falta: Adicionar <Route path='/jobs' element={<Navigate to='/kanban' replace />}> em AppRoutes.tsx, no padrão dos redirects /abc e /operators/productivity, ou apontar o shortcut para /kanban. Falta também o e2e page.goto('/jobs') terminando em /kanban.
  - Evidência: public/manifest.json:71 '"url": "/jobs"'. grep '/jobs' em src/routes e vercel.json: nada. AppRoutes.tsx:275 path='*' renderiza NotFound. Os redirects existentes ficam em AppRoutes.tsx:223 e :235.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:471 (etapa 45)
- **PullToRefresh órfão nas telas de operação** — morto
  - Falta: Adotar em /operator, /pending, /packaging e /kiosk, ligado ao refetch e sem conflitar com o scroll do <main> nem com o swipe-back. Falta o e2e mobile.
  - Evidência: grep 'PullToRefresh|usePullToRefresh|use-pull-to-refresh' src -> só os próprios arquivos e uma lista de nomes em src/features/admin/hooks/useCodeQualityMetrics.ts:109
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:747 (etapa 79)
- **Orientação livre no PWA** — ausente
  - Falta: Trocar "orientation" para "any" no manifest, validar o reflow do kiosk nas duas orientações e criar o e2e de 1280×800 e 800×1280.
  - Evidência: public/manifest.json:9 "orientation": "portrait-primary"
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:839 etapa 90
- **Fila offline com estado por item** — parcial
  - Falta: A UI só mostra contadores (pendingActionsCount). Faltam a lista por item com 'aguardando', 'enviando' e 'falhou — tentar de novo', a ação por item, a exibição das failedActions (o hook as expõe, mas nenhum componente renderiza) e o e2e offline.
  - Evidência: src/hooks/useOfflineSync.ts:776-792 retorna pendingActions, failedActions e clearFailedActions. grep 'failedActions|clearFailedActions' em componentes .tsx não acha nada. src/components/offline/OfflineSyncIndicator.tsx:50-67,126-129 e OfflineReadyIndicator.tsx:101-123,171-175 mostram só a contagem.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1251 etapa 141
- **Teste de carga de navegação no tablet real** — ausente
  - Falta: Depende de o dono liberar o tablet de produção. Falta a planilha antes/depois com tempo até o h1 e quedas de frame em /kiosk, /packaging/kiosk, /pending e /kanban.
  - Evidência: ls docs/relatorios → No such file or directory; nenhum artefato de medição em dispositivo real no repo
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1479 (etapa 169) [DONO]
- **Avisar nova versão do app** — parcial
  - Falta: Hoje só há reload único automático em falha de chunk. Faltam a faixa 'Nova versão disponível — Recarregar' (detecção por versão do build ou SW waiting) e a preservação explícita da rota. Falta o teste.
  - Evidência: src/lib/lazyWithRetry.ts:80-85: na última tentativa chama tryReloadOnce() (window.location.reload na linha 55). Grep por 'Nova versão|updatefound|controllerchange|__APP_VERSION__|version.json' em src, sw.js e vite.config.ts: só 'Nova versão criada!' em useDocuments.ts:195, sem relação. public/sw.js:
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1723 (etapa 199)
- **Remover GlobalSearch órfão (~317 linhas)** — morto
  - Falta: Apagar src/components/navigation/GlobalSearch.tsx, que nenhum arquivo importa, e medir o bundle a cada onda.
  - Evidência: `wc -l` dá 316 linhas em src/components/navigation/GlobalSearch.tsx. Grep por 'GlobalSearch' em src (fora do próprio arquivo): só comentários em MainLayout.tsx:287 e AppProviders.tsx:52, nenhum import.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1746 (Riscos: custo de bundle / etapa 78)
- **Atalho PWA '/jobs' abre NotFound** — ausente
  - Falta: Trocar a url do atalho 'Jobs' no manifest para uma rota existente (ex.: /kanban) ou registrar redirect /jobs.
  - Evidência: public/manifest.json:70-71 tem "name": "Jobs", "url": "/jobs". Grep por '"/jobs|'/jobs' em src/routes/AppRoutes.tsx: nenhum resultado. AppRoutes.tsx:275 manda path="*" para NotFound.
  - Fontes: docs/plano-ux-navegacao-200-etapas-261122.md:1759 (Próximos passos 3 / etapa 45)

### Achados da rodada de continuação (15 trechos novos + revalidação dos 1.384 achados herdados)

- **error_logs (2,3M linhas/1GB) lido com predicado RLS que nunca casa (user_id sempre NULL)** — ausente
  - Falta: Igual ao reportado: preencher user_id em logger.ts na gravação e ajustar a policy de leitura admin para não depender de auth.uid()=user_id.
  - Evidência: `grep -n user_id src/lib/logger.ts` -> 0 ocorrencias; a insercao em error_logs (logger.ts:~111) continua sem user_id. | policies.md linhas 70-71: 'Users can insert error logs' (INSERT, auth.uid() IS NOT NULL) e 'Users can view their own error logs' (SELECT, auth.uid()=user_id) — únicas duas policies da tabela.
  - Fontes: docs/qa/03-ACHADOS.md:1199-1206 (PERF-01)
  - Verificação: 2/2 confirmaram
- **PERF-01/02/03 — custo de consulta do painel de erros (41min), 4 consultas repetidas no monitoramento (~8,5s/min/aba), gráfico de tendência cortado em 1000 linhas** — nao_verificavel
  - Falta: Rodar EXPLAIN ANALYZE/medição real contra o projeto Supabase de produção e abrir as telas autenticadas correspondentes, algo fora do escopo somente-leitura desta sessão.
  - Evidência: snapshot docs/contexto/supabase/project-config.md (max_rows (PostgREST): 1000); sem acesso a MCP Supabase do projeto real nesta sessão. | git show origin/contexto:docs/contexto/supabase/project-config.md confirma 'max_rows (PostgREST) | 1000'.
  - Fontes: 02-CENARIOS.md G7/G8/G9
  - Verificação: 2/2 confirmaram
- **SystemMonitoringPage com 4 hooks em polling simultaneo sem enabled/visibilidade** — ausente
  - Falta: Igual ao reportado: alinhar refetchInterval ao custo real da query e condicionar com `enabled` por aba/seção visível.
  - Evidência: useCronHealth.ts:31 refetchInterval: 60_000 (inalterado); useMonitoringData.ts:31 30_000; useSystemStatusSummary.ts:61 120_000; useCronHealthHistory.ts:66 300_000; `grep -n enabled src/pages/SystemMonitoringPage.tsx` -> 0 ocorrencias. | Saída do grep combinado confirmou os 4 valores exatos nos 4 hooks.
  - Fontes: docs/qa/03-ACHADOS.md:1208-1215 (PERF-02)
  - Verificação: 2/2 confirmaram
- **useCronHealthHistory pede .limit(2000) onde max_rows do PostgREST e 1000** — ausente
  - Falta: Igual ao reportado: paginar com fetchAllRowsByCursor ou agregar via rollup_cron_p95_daily/cron_p95_daily.
  - Evidência: src/features/admin/hooks/useCronHealthHistory.ts:78 continua `.limit(2000)`; git show origin/contexto:docs/contexto/supabase/project-config.md confirma max_rows (PostgREST): 1000, inalterado. | supabase/migrations/20260726161618_...sql e 20260726161334_...sql definem rollup_cron_p95_daily; docs/qa/04-PLANO.md:3502 recomenda exatamente essa correção, ainda não aplicada no código.
  - Fontes: docs/qa/03-ACHADOS.md:1217-1224 (PERF-03)
  - Verificação: 2/2 confirmaram
- **jobsService.getAll() busca jobs inteira com joins aninhados sem limit/range** — ausente
  - Falta: Igual ao reportado: migrar consumidores de lista para usePaginatedJobs e consolidar as 3 invalidações em uma/debounce.
  - Evidência: src/features/jobs/services/jobsService.ts:113 `supabase.from('jobs').select('*, machines(name, code), techniques:technique_id(*)')` sem .limit/.range; src/features/jobs/hooks/useJobs.ts:43-47 ainda dispara 3 invalidateQueries (JOBS, JOBS_RECENT, PAGINATED_JOBS) por evento de realtime. | grep -rln "useJobs()" src/ retornou 12 arquivos não-teste ainda usando a versão sem paginação.
  - Fontes: docs/qa/03-ACHADOS.md:1226-1233 (PERF-04)
  - Verificação: 2/2 confirmaram
- **DashboardExport importa html2canvas/jspdf estaticamente, puxando para o chunk da rota '/'** — ausente
  - Falta: Igual ao reportado: mover imports de html2canvas/jsPDF para dentro dos handlers com `await import` e tornar DashboardExport lazyWithRetry em Index.tsx.
  - Evidência: src/components/dashboard/DashboardExport.tsx:4-5 ainda `import html2canvas from 'html2canvas'; import jsPDF from 'jspdf';` no topo; src/pages/Index.tsx:45 ainda import estatico de DashboardExport (nao lazy). | Index.tsx:29-44 mostra o padrão lazyWithRetry usado por 15 outros widgets, contrastando com o import direto de DashboardExport na linha 45.
  - Fontes: docs/qa/03-ACHADOS.md:1289-1296 (PERF-05)
  - Verificação: 2/2 confirmaram
- **Gate de budget por rota soma so chunks de mesmo nome, ignora grafo de imports estaticos** — ausente
  - Falta: Igual ao reportado: fazer o fechamento transitivo dos imports estáticos via manifest do Rollup antes de somar, excluindo dynamicImports.
  - Evidência: scripts/bundle-report.mjs:60-106 (collectViolations) continua sem nenhuma leitura de `imports`/`dynamicImports` do manifest - a logica e identica a descrita no achado. | Nenhuma ocorrência de 'imports' ou 'dynamicImports' no trecho 55-110 de bundle-report.mjs.
  - Fontes: docs/qa/03-ACHADOS.md:1298-1305 (PERF-06)
  - Verificação: 2/2 confirmaram
- **Fotos de evidencia: sem compressao, bucket sem limite, upload serial, miniatura serve original** — parcial
  - Falta: Igual ao reportado: falta compressão/resize client-side antes do upload e trocar o loop serial por Promise.all com concorrência limitada em ProductionRegistrationModal.tsx:140.
  - Evidência: JA CORRIGIDO: os 3 buckets (execution-evidence, production-photos, tpm-evidences) agora tem file_size_limit=10MB (git show .../supabase/storage.md, atualizado em 2026-11-21). AINDA PENDENTE: `grep -rn compress|canvas.toBlob|resize` em src/ -> 0 ocorrencias; ProductionRegistrationModal.tsx:140 ainda usa `for (const file of Array.from(files))` serial. | storage.md linhas 7,8,10 mostram file_size_limit 10.0 MB nos 3 buckets, já corrigido; grep de compressão deu 0 ocorrências relevantes.
  - Fontes: docs/qa/03-ACHADOS.md:1307-1314 (PERF-07)
  - Verificação: 2/2 confirmaram
- **A0099** — parcial
  - Falta: InAppNotificationWatcher, SmartAlertsWatcher e BIAlertsWatcher continuam import estático em AppProviders.tsx (CelebrationProvider idem), montados condicionalmente por isAuthenticated mas presentes no chunk de bootstrap mesmo assim. prefetch.ts e useRoutePrefetch.ts continuam sem checar saveData/effectiveType (0 ocorrências). Medição real de LCP/INP/CLS continua não verificável nesta auditoria estática.
  - Evidência: src/providers/AppProviders.tsx:14 `import { CelebrationProvider }`, :26-28 `import { InAppNotificationWatcher }`, `{ SmartAlertsWatcher }`, `{ BIAlertsWatcher }` (estáticos), :124-126 montagem desses 3 componentes dentro de `isAuthenticated &&`; src/hooks/useNetworkStatus.tsx:70-78 (hook lê `navigator.connection`, mas não é usado por prefetch.ts/useRoutePrefetch.ts); grep connection\|effectiveType\|saveData\|navigator em src/lib/prefetch.ts src/hooks/useRoutePrefetch.ts → 0 ocorrências em ambos.
  - Fontes: achado antigo A0099
  - Verificação: revalidado: ainda vale
- **A0096** — parcial
  - Falta: Mesmos 3 pontos do achado antigo: (2) entrypoint '/' continua orçado em 800 KB gzip, muito acima dos ≤250 do plano; (3) CSS ainda usa só o teto genérico por asset (maxAssetKb 500), sem budget dedicado de CSS nem teto total de CSS; (9) não existe fluxo de exceção aprovada no CI (nenhuma menção a override/waiver em bundle-report.mjs ou no workflow).
  - Evidência: bundle-budget.json:5 `"maxAssetKb": 500`; bundle-budget.json:30 `"/": 800` dentro de `entrypoints`; scripts/bundle-report.mjs:25 `defaults: { maxChunkKb: 500, maxAssetKb: 1000, maxTotalKb: 10000 }`; scripts/bundle-report.mjs:73 `?? (isCss ? defaults.maxAssetKb : defaults.maxChunkKb)`; .github/workflows/ci.yml:297-308 (job que roda bundle:report sem passo de exceção/aprovação).
  - Fontes: achado antigo A0096
  - Verificação: revalidado: ainda vale
- **A0132** — parcial
  - Falta: Baixar o budget do entrypoint '/' de 800 KB para 250 KB e tornar DashboardExport lazy (ou import() dinâmico de jspdf/html2canvas); continua import estático no topo de Index.tsx.
  - Evidência: bundle-budget.json:30 '"/": 800'; src/components/dashboard/DashboardExport.tsx:4-5 'import html2canvas from \'html2canvas\'' e 'import jsPDF from \'jspdf\'' estáticos; src/pages/Index.tsx:45 'import { DashboardExport } from ...' estático (linha 232 usa o componente), enquanto outros widgets do mesmo arquivo (linhas 30-36) usam lazyWithRetry — DashboardExport é a exceção não convertida.
  - Fontes: achado antigo A0132
  - Verificação: revalidado: ainda vale
- **A0208** — nao_verificavel
  - Falta: Medir statements de src/lib/offlineStorage.ts e confirmar ≥70%. Os testes existem; sem suíte executável nesta sessão não há como medir o percentual real.
  - Evidência: wc -l (HEAD 70e63261): src/lib/offlineStorage.test.ts 552 (igual); src/test/offlineStorage.test.ts 168 (igual). Sem relatório de cobertura publicado para offlineStorage.ts em docs/estado/.
  - Fontes: achado antigo A0208
  - Verificação: revalidado: ainda vale
- **A0820** — morto
  - Falta: Excluir src/components/mobile/PullToRefresh.tsx (e o componente MobilePullToRefresh nele) — nenhum arquivo em src/ importa 'mobile/PullToRefresh'; só o hook usePullToRefresh (src/hooks/use-pull-to-refresh.tsx) é usado, o componente wrapper não.
  - Evidência: grep -rn "mobile/PullToRefresh" src — só o próprio arquivo src/components/mobile/PullToRefresh.tsx aparece; nenhum outro componente/página importa PullToRefresh ou MobilePullToRefresh.
  - Fontes: achado antigo A0820
  - Verificação: revalidado: ainda vale
- **A0928** — fabricado
  - Falta: Badges de Core Web Vitals (FCP/LCP/TTI) continuam com `status` e `statusColor` fixos no array literal (linhas 42-44 de CodeQualityPerformanceTab.tsx), não derivados do `value` medido ao lado. Falta calcular o status a partir do valor real (ex.: thresholds padrão do Web Vitals) em vez de string fixa.
  - Evidência: src/components/design-system/sections/code-quality/CodeQualityPerformanceTab.tsx:42-44 — 'Bom'/'Precisa Melhorar' hardcoded no objeto, independente de `performanceMetrics.*`
  - Fontes: achado antigo A0928
  - Verificação: revalidado: ainda vale
- **A0785** — morto
  - Falta: OfflineOverlay e NetworkStatusIcon (src/hooks/useNetworkStatus.tsx) continuam sem nenhum consumidor fora do próprio arquivo, apesar de NetworkStatusProvider e NetworkStatusIndicator (mesmo arquivo) estarem ativos via AppProviders.
  - Evidência: src/hooks/useNetworkStatus.tsx:278 (OfflineOverlay), :340 (NetworkStatusIcon); `grep -rn "OfflineOverlay\|NetworkStatusIcon" src` só acerta as próprias definições.
  - Fontes: achado antigo A0785
  - Verificação: revalidado: ainda vale
- **A0235** — parcial
  - Falta: docs/agentes/arquitetura.md:75 continua afirmando 'PWA via `vite-plugin-pwa`', mas o pacote não existe no projeto (0 ocorrências em package.json/vite.config.ts/package-lock.json); o PWA real é manual: service worker em public/sw.js, registrado em src/main.tsx:69-75 só em PROD, consumido por src/hooks/useOfflineSync.ts:268-275, mais public/manifest.json. A funcionalidade PWA em si está íntegra, só a descrição está errada.
  - Evidência: docs/agentes/arquitetura.md:75 texto idêntico ('PWA via vite-plugin-pwa'). `grep -c 'vite-plugin-pwa|VitePWA' package.json package-lock.json vite.config.ts` → 0/0/0. `ls public` → manifest.json, sw.js. src/main.tsx:68-75 `if ('serviceWorker' in navigator && import.meta.env.PROD) { ... navigator.serviceWorker.register('/sw.js', { scope: '/' })...}`. src/hooks/useOfflineSync.ts:268-275 `navigator.serviceWorker.addEventListener('message', onMessage)`.
  - Fontes: achado antigo A0235
  - Verificação: revalidado: ainda vale
- **A0517** — parcial
  - Falta: Houve avanço parcial: o tipo de ação offline agora declara `'create_lot'` e `'record_maintenance'` (antes só existiam update_job/register_production/qr_scan), mas nenhum dos dois é de fato implementado: não há nenhum lugar no código que enfileire uma ação `create_lot`/`record_maintenance`, e o replay (`processPendingAction`) não trata esses tipos — cai no `default: return 'retry'`, ou seja, ficariam retentando para sempre se existissem. Criação de lote/movimentação de estoque continua sem suporte offline real.
  - Evidência: src/lib/offlineStorage.ts:12 (`type: 'update_job' | 'register_production' | 'qr_scan' | 'create_lot' | 'record_maintenance'`); `grep -rn "'create_lot'\|record_maintenance" src/` só acha essa linha de declaração de tipo, nenhum enfileiramento; src/lib/offline/replayPendingAction.ts:8-84 só tem `case` para `update_job`, `register_production` e `qr_scan`, com `default: return 'retry'` em :82-83 cobrindo `create_lot`/`record_maintenance`.
  - Fontes: achado antigo A0517
  - Verificação: revalidado: parcialmente corrigido
- **Etapa 139 — Corrigir manifest e ícones do PWA** — ausente
  - Falta: Igual ao reportado.
  - Evidência: public/manifest.json:8-9,17,71 ('theme_color':'#FF5A1F','orientation':'portrait-primary','purpose':'maskable any','url':'/jobs'); index.html:38,50 (theme-color #f97316; apple-touch-icon sizes="180x180" href="/pwa-icons/icon-192x192.png"). | grep 'path="/jobs"' src/routes/AppRoutes.tsx → 0 resultados (rotas reais incluem /packaging, /packaging/kiosk, mas não /jobs).
  - Fontes: docs/plano-190-etapas-261122.md:950-954
  - Verificação: 2/2 confirmaram
- **Etapa 140 — robots.txt adequado a sistema interno** — ausente
  - Falta: Igual ao reportado.
  - Evidência: public/robots.txt — 5 blocos 'User-agent: ...' todos com 'Allow: /'; grep -rln noindex src/ public/ → vazio. | cat public/robots.txt confirma os 5 blocos; grep -rln noindex src public → vazio; grep noindex vercel.json → vazio.
  - Fontes: docs/plano-190-etapas-261122.md:956-960
  - Verificação: 2/2 confirmaram
- **Etapa 141 — Service worker com versão e aviso de atualização** — parcial
  - Falta: Igual ao reportado: adicionar listener de updatefound/controllerchange com aviso ao usuário, e remover os 4 console.log de debug do sw.js.
  - Evidência: public/sw.js:5-6 (BUILD_ID injetado); scripts/ci/inject-sw-version.mjs (troca __BUILD_ID__ no dist); package.json:14 `vite build && node scripts/ci/inject-sw-version.mjs`; grep updatefound|controllerchange src/main.tsx → 0; public/sw.js ainda com console.log em :20,113,166,195. | grep -n 'updatefound|controllerchange' src/main.tsx → 0; public/sw.js linhas 20,113,166,195 confirmadas como console.log.
  - Fontes: docs/plano-190-etapas-261122.md:962-966
  - Verificação: 2/2 confirmaram
- **Etapa 146 — Tirar jspdf e html2canvas da home** — ausente
  - Falta: Envolver DashboardExport em lazyWithRetry() no Index.tsx e trocar os imports estáticos de html2canvas/jsPDF em DashboardExport.tsx por import() dinâmico dentro dos handlers (padrão já usado em src/lib/pdfExport.ts e src/lib/calendarExports.ts). Os outros 5 arquivos citados seguem estáticos.
  - Evidência: src/pages/Index.tsx:45 `import { DashboardExport } from '@/components/dashboard/DashboardExport'`; src/components/dashboard/DashboardExport.tsx:4-5 `import html2canvas from 'html2canvas'; import jsPDF from 'jspdf'`. | nenhuma
  - Fontes: docs/plano-190-etapas-261122.md:998-1002
  - Verificação: 2/2 confirmaram
- **Etapa 147 — Reduzir framer-motion no shell** — ausente
  - Falta: Mesmo item do plano, apenas corrigir a citação do caminho para src/routes/AppRoutes.tsx no relatório final; a substância do achado (framer-motion não reduzido no shell) está correta e nada foi implementado.
  - Evidência: src/components/routing/AppRoutes.tsx:4 `import { AnimatePresence } from "framer-motion"`, uso em :187; src/App.tsx:3 `import { PushNotificationPrompt } ...` sem lazy; src/components/ui/button.tsx:4 `import { motion } from "framer-motion"`. | find src -iname AppRoutes* retorna só src/routes/AppRoutes.tsx
  - Fontes: docs/plano-190-etapas-261122.md:1004-1008
  - Verificação: 2/2 confirmaram
- **Etapa 148 — Fontes sem bloquear a primeira pintura** — ausente
  - Falta: Nada implementado: sem preload, sem self-host. Falta criar public/fonts com os arquivos .woff2 e @font-face com font-display, ou adicionar <link rel="preload" as="font">.
  - Evidência: index.html:74-76 (preconnect sem preload, link stylesheet para fonts.googleapis.com com múltiplos pesos); `find public/fonts` → diretório não existe. | nenhuma
  - Fontes: docs/plano-190-etapas-261122.md:1010-1014
  - Verificação: 2/2 confirmaram
- **Etapa 151 — SystemMonitoringPage contornando o wrapper do recharts** — ausente
  - Falta: Trocar o import direto de 'recharts' para '@/lib/recharts' em SystemMonitoringPage.tsx.
  - Evidência: src/pages/SystemMonitoringPage.tsx:35 `} from "recharts";` (import direto, não de @/lib/recharts). | nenhuma
  - Fontes: docs/plano-190-etapas-261122.md:1028-1032
  - Verificação: 2/2 confirmaram
- **Etapa 152 — Carregar sob demanda react-joyride, confetti e exceljs** — ausente
  - Falta: Mover restartOnboarding para uma função que faça import() dinâmico de SystemOnboarding, ou expor um helper separado sem dependência de react-joyride; converter os imports de @/lib/excel em TPMReports.tsx e ReportBuilderPage.tsx para dynamic import().
  - Evidência: src/components/settings/SettingsGeneralTab.tsx:8 `import { restartOnboarding } from '@/components/onboarding/SystemOnboarding'`; src/components/onboarding/SystemOnboarding.tsx:2 `import { Joyride as JoyrideBase, ... } from 'react-joyride'` (mesmo módulo, import estático no topo); src/components/layout/MainLayout.tsx:27 usa lazyWithRetry para o mesmo módulo; src/features/maintenance/components/TPMReports.tsx:18 e src/pages/ReportBuilderPage.tsx:51 `import { downloadWorkbook, objectsToRows } from '@/lib/excel'` sem lazy. | nenhuma
  - Fontes: docs/plano-190-etapas-261122.md:1034-1038
  - Verificação: 2/2 confirmaram
- **Etapa 153 — Alinhar o orçamento de bundle com os chunks reais** — ausente
  - Falta: Remover vendor-forms/vendor-i18n do budget (ou criar os chunks de fato), adicionar vendor-dnd/vendor-sentry ao budget, e remover 'dayjs' de optimizeDeps.include já que não há uso em src/.
  - Evidência: bundle-budget.json linhas 16-17 ('vendor-forms':80,'vendor-i18n':80); vite.config.ts:113-121 (zod/react-hook-form→'vendor-utils'), :123-124 ('/@dnd-kit/'→'vendor-dnd', '@sentry/'→'vendor-sentry', sem entrada correspondente no budget); vite.config.ts:142 ('dayjs' em optimizeDeps.include); grep -rn "from 'dayjs'" src/ → 0. | nenhuma
  - Fontes: docs/plano-190-etapas-261122.md:1040-1044
  - Verificação: 2/2 confirmaram
- **Etapa 154 — Virtualizar as listas grandes restantes** — ausente
  - Falta: Nada a corrigir: item e evidência batem com o código atual.
  - Evidência: grep -rln react-virtual src --include=*.tsx --include=*.ts → só os 4 arquivos citados no plano (fora de testes); wc -l confirma AdminTelemetriaPage.tsx 563, SystemMonitoringPage.tsx 437, ExecutionRecordView.tsx 441, BINormalView.tsx 434, SPCDashboard.tsx 361, OEEMachineTable.tsx 342, nenhum importando react-virtual. | grep -rln react-virtual src --include=*.tsx --include=*.ts | grep -v test → 4 arquivos; wc -l nos 6 arquivos citados confirma os tamanhos; grep -l react-virtual nesses 6 → vazio.
  - Fontes: docs/plano-190-etapas-261122.md:1046-1050
  - Verificação: 2/2 confirmaram
- **Etapa 159 — Unificar os dois sistemas de offline** — ausente
  - Falta: Nada a corrigir: item e evidência batem com o código atual.
  - Evidência: src/hooks/useOfflineSync.ts e src/lib/offlineStorage.ts coexistem; grep -rln 'OfflineProvider|OfflineSyncProvider' src --include=*.tsx → src/providers/AppProviders.tsx e src/contexts/OfflineSyncContext.tsx, dois mecanismos distintos. | find src -iname offlineStorage.ts → encontrado; grep -rln 'OfflineProvider|OfflineSyncProvider' src --include=*.tsx → AppProviders.tsx, OfflineSyncContext.tsx, OfflineBanner.tsx.
  - Fontes: docs/plano-190-etapas-261122.md:1076-1080
  - Verificação: 1/2 confirmaram
- **Etapa 285 — Ligar a preferência de atualização automática** — ausente
  - Falta: Igual ao original.
  - Evidência: grep 'autoRefresh|refetchOnWindowFocus|refetchInterval' em src/lib/queryConfig.ts só mostra o valor fixo na linha 160; grep mais amplo não encontra leitura de `autoRefresh` fora de SettingsPage.tsx. | grep -rn 'autoRefresh' src/ confirma: único uso de 'preferência' é leitura/escrita local em SettingsPage/SettingsGeneralTab; KioskPage.tsx:43 é um setInterval próprio, sem relação com a chave 'autoRefresh' de settings.
  - Fontes: src/components/settings/SettingsGeneralTab.tsx:53; src/lib/queryConfig.ts:160
  - Verificação: 2/2 confirmaram
- **A0832** — morto
  - Falta: 0 consumidores de `OfflineOverlay`/`NetworkStatusIcon` fora do próprio hook
  - Evidência: src/hooks/useNetworkStatus.tsx:278 e :340 (único hit cada em `grep -rln` em src/)
  - Fontes: achado antigo A0832
  - Verificação: revalidado: ainda vale
- **A0331** — parcial
  - Falta: src/features/jobs/services/jobsService.ts:112-113 (jobsService.getAll) ainda faz supabase.from('jobs').select(...) sem .limit()/.range() e sem fetchAllRows, dependendo do limite default do PostgREST (max_rows) em vez de paginar. grep -rl fetchAllRows src ainda retorna só 5 consumidores (fora a própria lib): useGamification.ts, useDataExport.ts, useInventory.ts, useExecutiveDashboard.ts, SettingsPage.tsx — os ~29 outros arquivos citados na ADR 0003 (LoadBalancingPanel.tsx, ProductionRegistrationModal.tsx, QRScanner.tsx, RecentJobsTable.tsx, KanbanBoard.tsx, PublicTrackingPage.tsx etc., todos ainda existem em src/) continuam sem migrar. Falta migrar jobsService.getAll e a lista da ADR 0003 §3.5, e criar a regra de lint/guard mencionada no achado original — nada disso foi feito.
  - Evidência: grep -rl fetchAllRows src → 6 arquivos (src/lib/fetchAllRows.ts + 5 consumidores) | src/features/jobs/services/jobsService.ts:112-122 (getAll sem limit/fetchAllRows) | docs/adr/0003-fetchallrows-paginacao.md §3.5 continua listando os mesmos arquivos sem fetchAllRows; HEAD 70e63261.
  - Fontes: achado antigo A0331
  - Verificação: revalidado: ainda vale
- **A0104** — parcial
  - Falta: O defeito principal do achado antigo foi corrigido: agora existe `clearOfflineQueueStorage()` (limpa as STORAGE_KEYS do localStorage) chamada ao final de `quarantineOfflineQueueStorage`, disparada pelo handler de SIGNED_OUT em useOfflineSync.ts:200+, e a fila pendente/falhas/confirmações do usuário que sai é isolada por `ownerId` em `quarantineKey(ownerId) = fastgravacoes_orphan_queue_${ownerId}` antes de limpar. Ainda falta: teste de quota cheia na escrita (hoje só getStorageInfo é testado), teste de atualização do SW, e o e2e offline continua com só 1 `test(`.
  - Evidência: src/lib/offline/offlineQueue.ts:43-50 (clearOfflineQueueStorage); src/lib/offline/offlineQueue.ts:65 (quarantineKey por ownerId); src/lib/offline/offlineQueue.ts:99-121 (quarantina por ownerId e chama clearOfflineQueueStorage ao final); src/hooks/useOfflineSync.ts:199-200 (handler SIGNED_OUT); grep -c 'test(' tests/e2e/offline.spec.ts → 1.
  - Fontes: achado antigo A0104
  - Verificação: revalidado: parcialmente corrigido
- **A0102** — parcial
  - Falta: Sem mudança: Inter, JetBrains Mono e Outfit continuam vindo de fonts.googleapis.com (não hospedadas no projeto); `public/fonts` continua inexistente; só existe `public/logo.webp`, nenhum .avif; public/pwa-icons tem os mesmos 8 PNGs (72 a 512).
  - Evidência: index.html:74 (preconnect fonts.googleapis.com), index.html:76 (link css2?family=Inter...900&family=JetBrains+Mono&family=Outfit); `ls public/fonts` → No such file or directory; `ls public/*.webp` → só logo.webp; `ls public/*.avif` → No such file or directory; `ls public/pwa-icons` → 8 PNGs 72x72 a 512x512.
  - Fontes: achado antigo A0102
  - Verificação: revalidado: ainda vale
- **A0098** — parcial
  - Falta: html2canvas e jspdf continuam import estático no topo de DashboardExport.tsx (entram no grafo de módulos carregado eagerly mesmo estando em chunk separado pelo manualChunks do vite, já que não há `import()` nesse ponto). qrcode.react continua estático nos mesmos 10 componentes do achado antigo.
  - Evidência: src/components/dashboard/DashboardExport.tsx:4 `import html2canvas from 'html2canvas';` e :5 `import jsPDF from 'jspdf';`, usados em :27 e :59; src/routes/AppRoutes.tsx:24 `const Index = lazyWithRetry(...)`, :197 rota '/' usa Index (lazy só no nível de rota, não isola as libs dentro dela); vite.config.ts:105-107 (`lib-pdf`, `lib-html2canvas`, `lib-qrcode` só definem o nome do chunk, não tornam o import dinâmico); grep -rln "from 'qrcode.react'" src → 10 arquivos, mesma lista do achado antigo (MachineQRDialog, OperatorQRBadgeDialog, TwoFactorSetup, QRLabelModal, KnowledgeSheetQRCode, JobQRCode, LotLabelPrint, LotQRCode, PackagingThermalLabel, BatchQRLabelModal).
  - Fontes: achado antigo A0098
  - Verificação: revalidado: ainda vale
- **A0025** — parcial
  - Falta: Sub 3-4 e sub 8 ainda valem: 6 arquivos continuam ouvindo navigator.onLine/addEventListener('online') por conta própria (NetworkStatusToaster.tsx, use-device.tsx, useNetworkStatus.tsx, useOfflineSync.ts, lazyWithRetry.ts, InstallAppPage.tsx) e não há criptografia dos dados offline (só crypto.subtle em PasswordStrengthIndicator.tsx, não relacionado). CORRIGIDO: no SIGNED_OUT, useOfflineSync.ts agora chama quarantineOfflineQueueStorage(ownerId,...) que move a fila para uma chave por usuário (fastgravacoes_orphan_queue_<ownerId>) e limpa STORAGE_KEYS (PENDING_ACTIONS/ACKNOWLEDGED_ACTIONS/FAILED_ACTIONS) do localStorage ativo — a fila deixou de ficar no device sem dono e passou a ser particionada por user_id.
  - Evidência: grep -rl navigator.onLine src → 6 arquivos (mesmos do achado antigo); grep crypto.subtle em src → só PasswordStrengthIndicator.tsx:27 (SHA-1); src/hooks/useOfflineSync.ts:199-215 'if (event !== "SIGNED_OUT") return' + quarantineOfflineQueueStorage(ownerId,...); src/lib/offline/offlineQueue.ts:43-46 clearOfflineQueueStorage() limpa STORAGE_KEYS; offlineQueue.ts:83-121 quarantineOfflineQueueStorage grava em quarantineKey(ownerId)=`fastgravacoes_orphan_queue_${ownerId}` antes de limpar
  - Fontes: achado antigo A0025
  - Verificação: revalidado: parcialmente corrigido
- **A1109** — parcial
  - Falta: OfflineProvider foi removido, mas OfflineSyncProvider e NetworkStatusProvider continuam coexistindo como dois subsistemas separados em vez de consolidados em um único provider — mesmas linhas do achado antigo.
  - Evidência: src/providers/AppProviders.tsx:12 (import OfflineSyncProvider), :16-17 (import NetworkStatusProvider + comentário 'OfflineProvider removed'), :88-89 (ambos registrados na árvore de providers); src/components/offline/OfflineBanner.tsx:7-9 confirma remoção do OfflineProvider mas não unificação.
  - Fontes: achado antigo A1109
  - Verificação: revalidado: ainda vale
- **A1382** — parcial
  - Falta: registerProductionOffline continua exposto por useOfflineSync (definição e no retorno do hook) e o replay trata 'register_production', mas nenhum componente fora do próprio hook o chama — registro de produção offline não tem caminho de entrada na UI. updateJobOffline e recordQRScanOffline continuam sendo os únicos usados de fato.
  - Evidência: src/hooks/useOfflineSync.ts:653 (definição de registerProductionOffline), linha 796 (export no retorno do hook); grep -rn "registerProductionOffline" src/ → só essas 2 ocorrências, ambas dentro do próprio arquivo (nenhum chamador em componente/página). src/lib/offline/replayPendingAction.ts:27 trata case 'register_production' no replay, mas sem produtor de eventos desse tipo.
  - Fontes: achado antigo A1382
  - Verificação: revalidado: ainda vale
- **A1189** — morto
  - Falta: OfflineOverlay (src/hooks/useNetworkStatus.tsx:278) e NetworkStatusIcon (:340 — linhas inalteradas) continuam exportados sem nenhum import/render em src/ ou tests/. O estado offline que chega ao usuário continua vindo só de NetworkStatusIndicator (MainLayout.tsx:9,167,195) e NetworkStatusProvider (AppProviders.tsx:16,89).
  - Evidência: grep -rn "OfflineOverlay\|NetworkStatusIcon\b" src tests → só as definições em useNetworkStatus.tsx:278 e :340. grep -n "NetworkStatusIndicator\|NetworkStatusProvider" MainLayout.tsx/AppProviders.tsx confirma os únicos consumidores reais do módulo.
  - Fontes: achado antigo A1189
  - Verificação: revalidado: ainda vale
- **OfflineProvider citado no documento não existe mais (nome desatualizado)** — parcial
  - Falta: Nada a corrigir; item preciso.
  - Evidência: src/providers/AppProviders.tsx:17 comentário '// OfflineProvider removed (redundant)'; hoje coexistem OfflineSyncProvider (contexts/OfflineSyncContext) e NetworkStatusProvider (hooks/useNetworkStatus), não um único OfflineProvider como o documento nomeia. | src/providers/AppProviders.tsx:12-17 (imports de OfflineSyncProvider e NetworkStatusProvider seguidos do comentário '// OfflineProvider removed (redundant)'); arquivos existentes: src/contexts/OfflineSyncContext.tsx, src/hooks/useNetworkStatus.tsx, src/components/offline/OfflineSyncIndicator.tsx, src/components/offline/NetworkStatusToaster.tsx.
  - Fontes: regras-de-negocio.md 'Offline / PWA' l.73
  - Verificação: 2/2 confirmaram
- **A1123** — parcial
  - Falta: Continuam só 14 usos de `.range(` e 1 de `useInfiniteQuery` em src/; maioria das listagens ainda carrega tudo de uma vez, e o PostgREST de produção segue com max_rows=1000.
  - Evidência: grep -rn "\.range(" src --include="*.ts*" | wc -l → 14; grep -rln useInfiniteQuery src --include="*.ts*" | wc -l → 1; origin/contexto:docs/contexto/supabase/project-config.md:9,69 (max_rows 1000)
  - Fontes: achado antigo A1123
  - Verificação: revalidado: ainda vale
- **A0081** — parcial
  - Falta: Nenhuma medição de renders foi registrada; os providers de feature (WebSocketProvider, EfficiencyNotificationProvider, RealtimeNotificationsProvider, ProductDesignFeatureProvider, CelebrationProvider) continuam na árvore global dentro de APP_PROVIDERS; zustand continua com 0 imports no código mas ainda é dependência em package.json (decisão zustand-ou-remover não tomada).
  - Evidência: src/providers/AppProviders.tsx:74-96 (APP_PROVIDERS, 21 itens, incluindo WebSocketProvider:90, EfficiencyNotificationProvider:91, RealtimeNotificationsProvider:92, ProductDesignFeatureProvider:93, CelebrationProvider:94). src/providers/AppProviders.tsx:108-124 (função Observers; watchers continuam dentro de `isAuthenticated &&` em 122-126 — isso já estava ok). `grep -rl "from 'zustand'" src` → 0 resultados (`wc -l` vazio). `grep -n zustand package.json` → linha 143: "zustand": "^5.1.0".
  - Fontes: achado antigo A0081
  - Verificação: revalidado: ainda vale
- **A1191** — morto
  - Falta: Sem mudança: requestPersistentStorage() segue em src/lib/offlineStorage.ts:283-289 chamando navigator.storage.persist(), mas só é usada em src/lib/offlineStorage.test.ts (linhas 2, 538, 545, 550). Nenhum ponto de inicialização do modo offline/service worker chama a função; o navegador nunca recebe o pedido de armazenamento persistente.
  - Evidência: grep -rn 'requestPersistentStorage\|storage.persist' src → src/lib/offlineStorage.ts:283,285 e src/lib/offlineStorage.test.ts:2,538,545,550, mesmas linhas da auditoria antiga.
  - Fontes: achado antigo A1191
  - Verificação: revalidado: ainda vale
- **A0133** — nao_verificavel
  - Falta: Ainda não há gate nem relatório de Core Web Vitals (Lighthouse CI ou leitura do Sentry) com metas de p75; a coleta web-vitals só é enviada ao Sentry quando há DSN configurado, e não há onde ler os números no repo.
  - Evidência: src/main.tsx:4 'import { onCLS, onFID, onLCP, onTTFB, onINP } from "web-vitals"'; src/main.tsx:41-45 chamam onCLS/onFID/onLCP/onTTFB/onINP(sendToSentry); busca por 'lighthouse|lhci' em .github/ e por lighthouserc* na raiz não retornou nenhum arquivo.
  - Fontes: achado antigo A0133
  - Verificação: revalidado: ainda vale
- **A0103** — parcial
  - Falta: O cache agora é versionado por build (CACHE_NAME usa BUILD_ID injetado em build, resolvendo o problema de /manifest.json/ícones ficarem presos em cache velho), mas ainda não há migração para Workbox/vite-plugin-pwa, `self.skipWaiting()` continua automático sem prompt de atualização ao usuário, a estratégia continua cache-first simples (sem diferenciação por tipo de recurso) e src/main.tsx ainda só faz `register('/sw.js')` sem tratar `onupdatefound`. Sem rollback de versão de SW.
  - Evidência: public/sw.js:1-7 (CACHE_NAME=`fast-grava-${BUILD_ID}`, comentário citando scripts/ci/inject-sw-version.mjs); public/sw.js:24 (self.skipWaiting()); public/sw.js:73-74 (caches.match antes do fetch, cache-first); src/main.tsx:69-76 (register sem onupdatefound); package.json sem 'vite-plugin-pwa' nem 'workbox'.
  - Fontes: achado antigo A0103
  - Verificação: revalidado: parcialmente corrigido
- **A0175** — parcial
  - Falta: Sem teste/procedimento de upgrade de Service Worker com skipWaiting+clients.claim; docs/agentes/arquitetura.md:75 ainda afirma 'PWA via vite-plugin-pwa', mas a dependência continua ausente do lockfile; offline.spec.ts ainda só bloqueia o SW em vez de testar a troca de versão.
  - Evidência: grep -c vite-plugin-pwa package-lock.json → 0; public/sw.js:24 self.skipWaiting(), :38 self.clients.claim(); src/main.tsx:69-72 navigator.serviceWorker.register('/sw.js', { scope: '/' }); tests/e2e/offline.spec.ts:44 page.route('**/sw.js', route => route.abort()); docs/agentes/arquitetura.md:75 'PWA via `vite-plugin-pwa`'
  - Fontes: achado antigo A0175
  - Verificação: revalidado: ainda vale

<a id="a20-banco-rls-funcoes-migrations"></a>

---

# d08 — A.20 (Banco: RLS, funções, migrations) e A.21 (Edge Functions)

Faixa: docs/estado/BALANCO-DOCS-2026-11-29.md linhas 7435–8489 (209 entradas: 145 em A.20, 64 em A.21).
Fonte principal: snapshot `origin/contexto` f300dd5e (2026-12-04 23:11 UTC), `docs/contexto/supabase/*`. Código: main a9594c30.
PRs abertas consultadas via REST (gh api .../pulls?state=open).

Regra usada: DDL técnico sem PR nenhuma = NAO_INICIADO; vira PARALISADO_DONO quando há PR aberta aguardando o dono ou quando a pendência é decisão de negócio, custo ou segredo.
Duplicatas foram fundidas: a contagem é de **problemas únicos**. Em cada linha, `#n@linha` = número do item na faixa @ linha absoluta no BALANCO.

## Contagem (problemas únicos)

| categoria | A.20 | A.21 | total |
|---|---|---|---|
| CORRIGIDO | 1 | 1 | 2 |
| NAO_INICIADO | 35 | 9 | 44 |
| PARCIAL_ABANDONADO | 4 | 8 | 12 |
| PARALISADO_DONO | 11 | 8 | 19 |
| IMPLEMENTADO_ERRADO | 2 | 2 | 4 |
| FALSO_POSITIVO | 3 | 0 | 3 |
| **únicos** | **56** | **28** | **84** |
| entradas no BALANCO | 145 | 64 | 209 |

Snapshot geral: 337 policies (334 PERMISSIVE, 3 RESTRICTIVE), 5 lints ALTA, 12 `rpc_anon_executable` (eram 13), 81 `policy_auth_fn_not_wrapped` (eram 80), PITR=não, as 33 edge functions estão ACTIVE e só 10 jobs de cron.

## A.20 — Banco

### CORRIGIDO
- #2@7441 (STO-01, evidências com link expirado): migration 20261129250000_etapa022_normalizar_evidencias.sql já aplicada (contexto migrations.md:286).

### IMPLEMENTADO_ERRADO
- E1 search_path nas 5 SECURITY DEFINER — #1@7437 #49@7637 #50@7642 #78@7792 #91@7863 #128@8062 #129@8067 #130@8073 #133@8088 (+ parte de #131/#132). Um documento afirma que está corrigido (auditorias-anteriores §3.2), mas `lints.md:7-11` ainda tem 5 ALTA `secdef_mutable_search_path`.
- E2 RPCs SECURITY DEFINER executáveis por anon — #43@7605 #47@7626 #77@7787 #87@7841 #88@7846 #92@7869 #99@7909 #112@7978 #131@8078 #134@8093. As migrations revogam só de `public` (20261122120000_f010_rpc_record_defect_atomic.sql: "revoke all ... from public"), não de anon. Resultado: `lints.md` ainda lista 12 RPCs anon, entre elas record_packaging_defect, assign_packaging_task, update_shipment_status, get_user_role, is_staff e has_any_active_role. Só public.has_role foi corrigida: está restrita a service_role (functions.md:70).

### NAO_INICIADO
- N1 #3@7445 — retenção de 7–14 dias em error_logs e VACUUM — nenhuma migration altera purge_old_logs
- N2 #4@7449 #45@7616 #46@7621 — admin sem policy de escrita em jobs/role_permissions/blocked_ips — policies.md (jobs: só coord/manager; role_permissions/blocked_ips: só coordinator); has_role não trata admin como superconjunto. Só erp_api_keys ganhou admin (20261130000100)
- N3 #44@7609 — F-002: admin puro não vê os pedidos de reset — policies.md password_reset_requests SELECT/UPDATE só coord/manager
- N4 #5@7453 #51@7647 #52@7652 #93@7875 #118@8010 #120@8021 — "Anyone can see defects" USING(true) — policies.md:156
- N5 #7@7461 #54@7662 #55@7668 — is_staff() sem `is_active` — functions/public/is_staff (WHERE só role IN …)
- N6 #9@7469 #57@7679 — INSERT só com `auth.uid() IS NOT NULL` em error_logs/shift_handovers/telemetry_traces — policies.md:70 (+shift_handovers e telemetry_traces)
- N7 #10@7473 #58@7685 — índice único de reset pendente por e-mail — indexes.md:223-226 (não existe)
- N8 #11@7477 #59@7690 #90@7857 — default privileges de public dão arwdDxtm/X a anon — grants.md:457-459
- N9 #12@7481 #41@7597 #42@7601 #60@7696 — bloqueios `false` PERMISSIVE em vez de RESTRICTIVE — policies.md:18,90 + bitrix24_oauth_* + login_lockouts
- N10 #13@7485 #64@7718 #102@7925 #103@7931 — índices duplicados em audit_log e 3 CHECKs iguais em inventory_items — indexes.md:35-38; tables/public/inventory_items.md
- N11 #14@7489 #30–#36@7553–7577 #65@7724 #96@7893 #104@7937 — auth.uid() fora de subselect — lints.md: 81 `policy_auth_fn_not_wrapped`, piorou de 80
- N12 #15@7493 #66@7729 — FKs sem índice (4, com erp_api_keys.created_by) — lints.md:13-16
- N13 #16@7497 #67@7734 — REPLICA IDENTITY FULL em packaging_defects/tasks — lints.md (realtime_replica_identity)
- N14 #37@7581 #38@7585 #39@7589 #53@7657 — 4 trilhas de auditoria em jobs — nenhuma migration com DROP TRIGGER
- N15 #40@7593 — query_telemetry aceita `user_id IS NULL` — policies.md (query_telemetry INSERT)
- N16 #61@7702 — enqueuePersist não grava user_id, então o painel de erros fica vazio — src/lib/logger.ts:149-168
- N17 #62@7707 — checagem de saúde do cron gasta ~3,2h de CPU — sem migration (a PR #481, só do front, está aberta)
- N18 #63@7712 — shipments sem UNIQUE(job_id)/CHECK — tables/public/shipments.md:59 (só a pkey)
- N19 #76@7782 #89@7851 — anon com DELETE/INSERT/UPDATE/TRUNCATE nas tabelas — tables/public/audit_log.md (Grants: anon DELETE…TRUNCATE)
- N20 #71@7756 #110@7967 — corrida no hash de audit_trigger_func sem lock — nenhuma migration nova
- N21 #70@7750 — ARCHITECTURE.md com contagem antiga de policies — arquivo não mudou
- N22 #82@7813 — relatório formal migrations×banco vivo — inexistente
- N23 #81@7807 #83@7818 — objetos só em produção, sem migration (create_operator, exec_sql, triggers e policies de geo) — não mudou
- N24 #84@7824 #108@7957 — sem baseline; mistura de nomes UUID e descritivos — 291 migrations no snapshot
- N25 #94@7881 — policies sobrepostas em profiles/user_roles — policies.md
- N26 #95@7887 #119@8016 — policies com TO public em vez de authenticated — policies.md, ~107 linhas `| public |`
- N27 #97@7899 #98@7904 — sem teste no CI que barre exec_sql para anon — rls-regression.mjs só ganhou retry
- N28 #101@7920 #106@7947 — CI sem lint SQL, sem checagem de timestamp duplicado e sem template de rollback — .github sem job
- N29 #105@7942 #113@7984 #115@7995 #121@8026 #124@8042 (matriz) #145@8151 — falta a matriz de testes RLS e de AAL2 — scripts/rls-regression.mjs (diff só no signInWithRetry)
- N30 #109@7962 — 3 FKs de auditoria apontam para auth.users — não mudou
- N31 #123@8037 — matriz manual tabela×papel em 07-REGRAS — só existe o dump automático
- N32 #124@8042 (parte) #126@8052 — app_private.runtime_config sem RLS — snapshot sem policy
- N33 #135@8099 — 116 `select('*')`, nenhuma view — não mudou
- N34 #136@8104 — falta lint de fronteiras entre módulos — eslint.config.js não mudou
- N35 #144@8146 — CI não faz diff do types.ts gerado — não mudou

### PARCIAL_ABANDONADO
- P1 #18@7505 — energy_alerts trocou a policy ALL por policies por comando, mas o DELETE ainda aceita operator — policies.md:55
- P2 #79@7797 — o trigger de motivo de cancelamento está ativo, mas a regra não entrou em regras/manual
- P3 #80@7802 #127@8057 — o check de drift existe só em migration-repair.yml (manual, continue-on-error) — o arquivo não mudou
- P4 #72@7761 — src/schemas/index.ts é código morto — arquivo inalterado e sem importador

### PARALISADO_DONO
- D1 #8@7465 #19–#29@7509–7549 #56@7673 #116@8000 #117@8005 #122@8031 — policy ALL `has_any_active_role()` em 11 tabelas (operador pode apagar tudo). A PR #437 (20261202134500_etapas155a165_rls_por_comando.sql) está aberta e BEHIND, esperando o dono — policies.md:107,110,126 etc.
- D2 #6@7457 — permissão por coluna em jobs: o dono precisa aprovar a lista de colunas; a PR #451 (external_ref imutável) cobre só uma parte e está aberta
- D3 #17@7501 #68@7739 — mover pg_net: o próprio plano manda não fazer sem o dono — lints.md:12
- D4 #48@7631 — produção sem PITR (custo) — project-config.md:11
- D5 #69@7744 — Security Advisor oficial: falta credencial da Management API
- D6 #73@7766 #74@7771 #75@7776 — provar que o banco se reconstrói (db reset no CI) depende de runner com Docker
- D7 #86@7835 — tabelas fantasma do ref externo dependem de acesso do dono
- D8 #100@7914 — funções órfãs no banco (create_operator, check_tpm_…): apagar depende do dono
- D9 #111@7972 — decisão do ref canônico (A0004); a parte do CSP já foi resolvida
- D10 #114@7989 — exigir AAL2 em outras tabelas sensíveis é decisão de produto
- D11 #125@8047 #137@8109 #138@8114 #139@8120 #140@8126 #141@8131 #142@8136 — 4 tabelas sem consumidor (rls_test_results, technical_sheet_audit_logs, technical_sheet_versions, tpm_execution_audit_logs); kpi_alerts já tem leitor

### FALSO_POSITIVO
- F1 #85@7829 — checkbox de ENVIRONMENTS.md: o próprio BALANCO diz que a correção do cron 13 já está aplicada (cron.md id 13 ativo)
- F2 #107@7952 — A0892 não tem arquivo nem linha de evidência
- F3 #143@8141 — tpm_execution_checklist só existe no histórico de migrations (dropada em 20261001150000); não está em produção

## A.21 — Edge Functions

### CORRIGIDO
- #149@8172 #164@8248 (EDG-07, update-operator): supabase/functions/update-operator/index.ts:53-63 (checkRateLimit 10/h), :84-105 (alvo precisa ser operator ativo); _shared/validation.ts:110 (uuid)

### IMPLEMENTADO_ERRADO
- IE1 #151@8180 #165@8253 #171@8285 #172@8290 — INF-07 consta como "✅ derrubado/todas pinadas", mas há 9 functions com `npm:@supabase/supabase-js` sem versão: approve-password-reset/index.ts:1, cleanup-security-logs:1, tpm-notifications:2, update-operator:1, new-device-alert:1, daily-maintenance-summary:1, security-alert:1, create-operator:1, check-login-lockout:1. O import_map está pinado, mas sem deno.json ninguém o usa
- IE2 #167@8264 #173@8295 #200@8438 #201@8443 — config.toml:129 e functions/README.md:70 dizem que csp-report é a única function sem JWT, mas config.toml:41 tem bitrix24-sync com verify_jwt=false; o README ainda descreve bitrix como HMAC

### NAO_INICIADO
- M1 #168@8269 — calculate-rankings e send-email-report agregam em JS — calculate-rankings/index.ts:132-139; send-email-report/index.ts:164-179
- M2 #169@8274 — scripts/audit/run.mjs (CORS e autenticação) não roda em nenhum workflow
- M3 #186@8367 — falta schema mínimo nas 11 functions de cron/manutenção — grep z.object/safeParse = 0 nas 11
- M4 #188@8377 #204@8458 — contratos front↔edge — src/contracts inexistente
- M5 #194@8408 — falta _shared/httpError.ts — ausente em _shared/
- M6 #195@8413 — deno.json — ausente
- M7 #196@8418 — readJsonBody — ausente
- M8 #197@8423 — assertMethod — ausente
- M9 #202@8448 — REGISTRY sem colunas owner/AAL/timeout/SLO — arquivo não mudou

### PARCIAL_ABANDONADO
- Q1 #147@8164 — o requireCronSecret fail-closed entrou (backup-scheduler/index.ts:37, cleanup-security-logs:13), mas o código ainda exige BACKUP_API_KEY/CRON_API_KEY (backup-scheduler:42, cleanup:17, validate-login-ip:49), que não existem; resposta sempre 401
- Q2 #179@8329 #181@8340 #192@8398 — authenticate() em 11/33; auth.getUser local ainda em 7 (auto-promote-jobs, bitrix24-sync, calc-inventory, check-login-lockout, erp-api, security-alert, send-push); jsonOk/jsonError em 0
- Q3 #182@8345 #193@8403 #206@8468 — validação compartilhada em 10/33 (eram 8)
- Q4 #187@8372 — erp-api importa ERPListResponseSchema e não usa — erp-api/index.ts:6
- Q5 #189@8382 — fetch sem AbortSignal.timeout em check-login-lockout (1), health-monitor (2) e cron-alert-email (1)
- Q6 #198@8428 #199@8433 — 17 index.ts sem handleCorsPreflight; backup-scheduler e metrics-collector sem nenhum CORS
- Q7 #184@8356 — o REGISTRY melhorou, mas os READMEs por function seguem só com metadados
- Q8 #203@8453 #207@8473 #208@8478 #209@8483 — código morto: external-db-bridge/validate_contract.ts e os schemas webhookPayload, bitrix24Data e stripeData (1 ocorrência, só a definição)

### PARALISADO_DONO
- R1 #146@8160 — o segredo APP_URL não existe (edge-functions.md, seção Secrets) e o código cai em domínio morto — _shared/cors.ts:21; approve-password-reset/index.ts:9
- R2 #148@8168 #174@8300 #175@8306 — external-db-bridge ACTIVE com service role, sem chamador (PR #471 aberta só com testes)
- R3 #150@8176 #152–#154@8184–8192 #158@8213 #159@8219 #161@8231 #162@8237 #180@8334 — destino das functions sem chamador (backup-scheduler, cleanup-security-logs, excel-export, security-alert, send-email-report, cron-cleanup, tpm-notifications, health-check); todas ACTIVE
- R4 #156@8200 #157@8207 #176@8312 #183@8350 #190@8387 #191@8393 — image-optimizer é stub 501, ACTIVE v340
- R5 #155@8196 #160@8225 #205@8463 — validate-login-ip órfã e ACTIVE v357
- R6 #163@8243 #170@8279 #177@8318 #178@8324 — functions documentadas como cron sem job (cron.md tem só 10 jobs; já existem metrics-collector, health-monitor e cron-alert-email)
- R7 #166@8258 — os segredos BACKUP_API_KEY, CRON_API_KEY, WEBHOOK_API_KEY e APP_URL não existem — edge-functions.md, Secrets (12 nomes)
- R8 #185@8361 — excel-export com limit fixo; depende do destino da function — excel-export/index.ts:93

## TOP 10 críticos (linguagem de dono)

1. **Funções do banco que qualquer pessoa sem login consegue chamar** (E2). Dá para registrar defeito, assumir tarefa de embalagem, mudar status de envio e sondar o papel de cada usuário. As migrations que deveriam bloquear isso bloquearam o alvo errado.
2. **Usuário anônimo tem permissão de apagar e alterar todas as tabelas** (N19+N8). Hoje só as regras de linha (RLS) seguram. Uma regra mal escrita basta para vazar ou apagar dados, e toda tabela nova já nasce assim.
3. **Sem recuperação ponto-a-ponto (PITR)** (D4). Um erro ou ataque pode fazer perder até um dia de produção. Decisão de custo sua.
4. **Em 11 tabelas, qualquer operador pode apagar qualquer registro** (D1): inspeções, paradas, ocorrências de turno, peças e insumos de TPM. A correção está pronta na PR #437 e espera sua aprovação.
5. **Qualquer usuário logado vê todos os defeitos de embalagem** (N4), mesmo os de tarefas que não são dele.
6. **Coordenador ou gestor desativado continua vendo todos os perfis e papéis** (N5).
7. **Cinco funções privilegiadas sem proteção de caminho (search_path)** (E1). É o único alerta de severidade ALTA do banco, e um documento o marca como corrigido sem que esteja.
8. **Cadastro aberto + escrita livre**: qualquer conta nova grava em logs, passagem de turno e telemetria (N6), e um anônimo pode lotar a fila de pedidos de senha, porque não existe o índice que limita isso (N7).
9. **O backup automático e a limpeza de logs nunca funcionam** (Q1/R7/R3): exigem chaves que não existem e respondem 401. Junto disso, a ponte external-db-bridge segue no ar com chave de serviço e sem uso (R2).
10. **O admin vê os botões, mas o banco recusa** (N2/N3). Criar ou editar OS, mexer em permissões e bloquear IP falham para quem é só admin, e ele não vê os pedidos de troca de senha (F-002).

---

# d09 — Revalidação A.22–A.25 (BALANCO linhas 8490–10690) em origin/main a9594c30

Base: 434 entradas do inventário (A.22=244, A.23=94, A.24=68, A.25=28). Duplicatas agrupadas: **279 pendências únicas**. Grupo conta 1 vez (categoria do grupo = 1º membro).

## Contagem (únicas)

| Domínio | CORRIGIDO | NAO_INICIADO | PARCIAL_ABANDONADO | PARALISADO_DONO | IMPLEMENTADO_ERRADO | FALSO_POSITIVO | Total |
|---|---|---|---|---|---|---|---|
| A.22 Testes/CI | 9 | 52 | 59 | 16 | 0 | 1 | 137 |
| A.23 Deploy/monit./LGPD | 8 | 23 | 16 | 10 | 1 | 0 | 58 |
| A.24 Docs/processo | 3 | 12 | 32 | 5 | 0 | 6 | 58 |
| A.25 Graphify | 0 | 4 | 22 | 1 | 0 | 0 | 27 |
| **Total** | 20 | 91 | 129 | 32 | 1 | 7 | 280 |

Contagem bruta (com duplicatas, 434): CORRIGIDO=32, NAO_INICIADO=133, PARCIAL_ABANDONADO=220, PARALISADO_DONO=41, IMPLEMENTADO_ERRADO=1, FALSO_POSITIVO=7

Achados NOVOS (fora do inventário, introduzidos depois de 0292a5e) — listados em IMPLEMENTADO_ERRADO como NOVO-1..3, não somados acima.

## Itens por categoria

Formato: `ID — descrição — evidência`. "(inalterado desde 0292a5e)" = arquivo da evidência não mudou; confirmado por amostragem.

### CORRIGIDO

- L8504, CI-03 — scripts/ai-context/gerar.mjs bloco QUALIDADE (escopo = src sem teste; any lido de .any-baseline.json); baseline.json qualidade.any=2
- L8520, Etapa 254, L8753 — src/test/externalDbBridgePolicy.test.ts:18-27 importa policy.ts real e trava user_roles/audit_log; roda no vitest do CI
- L8528 — src/features/packaging/services/packagingService.test.ts; src/features/packaging/types/packaging.schema.test.ts:2 importa schema real
- L8758, A0904 — tests/e2e/dashboard.spec.ts:16-17, maintenance.spec.ts:14-15, system-status.spec.ts:20-21,41-42
- L8773, A1007, A0627, A1152, A1286 — página/hook removidos; src/routes/AppRoutes.tsx sem /code-quality; trava src/test/codeQualityPanel.test.ts:12
- A1319 — tests/e2e/production.spec.ts:39-40 e simulation.spec.ts:29-30 exigem conteúdo e reprovam negação
- Etapa 293 — AuditTrailDrawer montado (src/pages/AuditTrailPage.drawer.test.tsx), DelaysAnalysis montado (FuturisticBI.delays.test.tsx), AIInsights.tsx removido; fora de baseline.json componentes_orfaos
- A1110 — package-lock.json sem nenhum resolved europe-west1 (grep = 0)
- A0459 — src/components/layout/sidebar/sidebarNavConfig.ts:96 entrada /simulation
- L9719, A1285 — src/pages/AdminTelemetriaPage.tsx:520-537 mostra só valores de telemetry_traces; frase falsa removida
- L9747 — .env.production/.env.staging removidos; .env.production.example/.env.staging.example versionados
- L9759 — src/features/admin/hooks/useCronHealthHistory.ts:74 fetchAllRowsByCursor
- Etapa 250 — docs/operacoes/RETENCAO-DE-LOGS.md (purge-old-logs-daily ativo, cleanup-security-logs sem agendamento); LGPD.md:14
- Etapa 251 — docs/operacoes/RUNBOOK.md topo: bloco "proteção de dados hoje" com pitr_enabled:false e perda de até 24h
- A0300, A0225, A0337 — .github/workflows/db-backup.yml job restore-test restaura e confere contagens a cada execução; RUNBOOK.md
- A1145 — supabase/functions/external-db-bridge/index.ts:193 chama emitTelemetry → insert query_telemetry (:26)
- A0335 — RUNBOOK.md tabela Crons: 10 agendamentos conferidos
- L10195 — docs/qa/05-PROGRESSO.md:289 (etapa 122: lista atual 18 em src + 3 funções e regra de extração)
- Etapa 248 — docs/pendencias/F-004..F-006 :6 status: parcial
- Etapa 249 — docs/pendencias/F-009-...md:6 status: parcial

### NAO_INICIADO

- L8516, L8748, A0111, A0163, Etapa 41, A1324 — Rodar no CI os testes Deno das funções (não só _shared) — .github/workflows/ci.yml:220 (arquivo mudou; pendência confirmada no código atual)
- L8532 — Testes da cadeia de alerta (cron-alert-email e health-monitor) — index.ts (inalterado desde 0292a5e)
- L8572, A0903, A1315, A0113 — Remover test.skip condicional que esconde falha — tests/e2e/jobs.spec.ts:64 (arquivo mudou; pendência confirmada no código atual)
- L8596 — noUnusedLocals e lint de fronteiras e ciclos — tsconfig.app.json:18 (inalterado desde 0292a5e)
- L8608 — Lint para aria-label em botão-ícone — eslint.config.js:6 (inalterado desde 0292a5e)
- L8616 — Verificação automatizada de contraste dos tokens — ls scripts | grep contrast sem resultado; grep 'contrast' em scripts/ sem result (inalterado desde 0292a5e)
- L8620 — Teste e2e: Voltar fecha o modal antes de sair da página — tests/e2e/navigation.spec.ts (arquivo mudou; pendência confirmada no código atual)
- L8624 — Teste e2e: Voltar preserva filtro e aba — use-modal-param.ts (inalterado desde 0292a5e)
- L8632 — Teste e2e: fallback de rota-pai por rota — tests/e2e/navigation.spec.ts:24 (arquivo mudou; pendência confirmada no código atual)
- L8640 — Teste e2e: swipe-back não dispara durante arraste no Kanban — grep 'touchstart|swipe' em tests/: 0 ocorrências (inalterado desde 0292a5e)
- L8644 — Teste e2e: foco no h1 depois de navegar — src/components/layout/MainLayout.tsx:71-98 (arquivo mudou; pendência confirmada no código atual)
- L8660 — Testes de unidade para use-tab-param e use-filter-params — use-modal-param.ts (inalterado desde 0292a5e)
- L8664 — Baseline visual das telas de navegação — tests/e2e/visual-regression.spec.ts (inalterado desde 0292a5e)
- L8680 — Testes com dois contextos Playwright para 184-187 — Grep por 'newContext|newPage' em tests/: nenhum resultado. (inalterado desde 0292a5e)
- Etapa 252 — Etapa 252 — Travar com teste a correção dos gatilhos de auditoria de OS — scripts/rls-regression.mjs (arquivo mudou; pendência confirmada no código atual)
- Etapa 253 — Etapa 253 — Travar com teste a regra que impede excluir OS com produção — scripts/rls-regression.mjs (arquivo mudou; pendência confirmada no código atual)
- L8763 — Cadeia de alerta de cron sem teste algum e incapaz de alertar sobre a propria — supabase/functions/cron-alert-email/index.ts:66,75 (arquivo mudou; pendência confirmada no código atual)
- A0191 — Rodar o CI 3× no mesmo SHA (re-run) e registrar os resultados; isso só se — nenhum registro de 3 re-runs
- A1090, A0010, A0210, A0199, A0201 — Nenhum workflow executa db reset/rebuild automatizado em CI. `migration-repair.yml` (reconciliação de históric — migration-repair.yml (inalterado desde 0292a5e)
- A0206 — Medir a cobertura de branches de scheduling.ts, useSchedulingConflicts e useSchedulingData e confirmar ≥80%. O — medição de cobertura não registrada
- A0829, A0808 — Excluir ou integrar src/lib/validation.ts (safeParse, safeParseArray, uuidSchema, paginationSchema, dateRangeS — src/test/authFlow.test.ts (inalterado desde 0292a5e)
- A1193 — Os 5 exports continuam sem consumidor de produção, só linhas mudaram: STATIC_STALE_TIME em src/features/jobs/h — use-smart-back.test.tsx (inalterado desde 0292a5e)
- A1091 — Drift de schema (`db diff`) só é verificado no `migration-repair.yml`, que continua 100% manual (`workflow_dis — .github/workflows/migration-repair.yml:13-14 (inalterado desde 0292a5e)
- A0112 — Instância Supabase E2E dedicada ou local (supabase start + seed + reset), mocks/stubs de terceiros — tests/e2e/README.md:3-9 (inalterado desde 0292a5e)
- A0168 — Nenhum documento de estratégia de testes por camada (unit/integração/e2e) com metas e priorização por risco — docs/estrategia-testes.md (inalterado desde 0292a5e)
- Etapa 289 — Etapa 289 — Alinhar o arquivo de tipos às nove tabelas com divergência — docs/contexto/codigo/baseline.json (inalterado desde 0292a5e)
- Etapa 299 — Etapa 299 — Travar com verificação automática a correspondência entre rotas e menu — ausen — rotas.json (inalterado desde 0292a5e)
- Etapa 42 — Etapa 42 — Corrigir o teste de webhook-handler que contradiz o código — supabase/functions/webhook-handler/index.test.ts:5-17 (inalterado desde 0292a5e)
- Etapa 43 — Etapa 43 — Suite de contrato obrigatória por função — index.test.ts (inalterado desde 0292a5e)
- Etapa 45 — Etapa 45 — Gate de cobertura de contrato no CI — find . -iname '*edge-contract*' = nenhum resultado; ls scripts/ci/ não lista o a (inalterado desde 0292a5e)
- Etapa 50 — Etapa 50 — Testes de compatibilidade retroativa e de depreciação — find . -iname '*golden*' (fora node_modules) = nenhum resultado | find . -iname  (inalterado desde 0292a5e)
- A0662 — Nenhum job ou script no CI valida o grant de execução de exec_sql (ex.: has_function_privilege); — comando `grep -rn "exec_sql" .github/workflows/ scripts/` no HEAD atual (70e6326 (inalterado desde 0292a5e)
- A1194 — Verificação amostral hoje confirma o padrão: cronHealthRowSchema, cronHealthHistoryRowSchema, cronP95DailyRowS — grep -rln de cada símbolo em src/tests/e2e/scripts/supabase → cada um só no arqu (inalterado desde 0292a5e)
- A0940 — Remover `useDebouncedCallback` (ou achar consumidor) — zero uso em src/ e tests/ fora da própria — src/hooks/useDebounce.ts:53 (inalterado desde 0292a5e)
- A0941 — Remover `useDebouncedState` (ou achar consumidor) — zero uso fora da definição. — src/hooks/useDebounce.ts:138 (inalterado desde 0292a5e)
- A0942 — Remover `useDebounceWithLoading` (ou achar consumidor) — zero uso fora da definição. — src/hooks/useDebounce.ts:165 (inalterado desde 0292a5e)
- A0943 — Remover `useSearchDebounce` (ou achar consumidor) — zero uso fora da definição. — src/hooks/useDebounce.ts:208 (inalterado desde 0292a5e)
- A0944 — Remover `useFuseSearchWithDetails` (ou achar consumidor) — zero uso fora da definição. — src/hooks/useFuseSearch.ts:69 (inalterado desde 0292a5e)
- A0945 — Remover `createFuseInstance` (ou achar consumidor) — zero uso fora da definição. — src/hooks/useFuseSearch.ts:112 (inalterado desde 0292a5e)
- A0946 — Remover `highlightMatches` (ou achar consumidor) — zero uso fora da definição. — src/hooks/useFuseSearch.ts:134 (inalterado desde 0292a5e)
- A0083, A1074 — Páginas grandes continuam sem decomposição; algumas cresceram desde a auditoria antiga (OEEDashboard 580→647, — OEEDashboard.tsx (inalterado desde 0292a5e)
- L9461, A1088 — pgTAP ausente no CI — grep 'pgtap' .github -r = 0 ocorrências. | Comando grep -ri pgtap -r . (filtrand (inalterado desde 0292a5e)
- L9476 — Harness de teste de contrato reutilizável (runContractSuite) — supabase/functions/_shared/test-utils.ts:5-40 (arquivo mudou; pendência confirmada no código atual)
- A1326 — Script npm audit:pdf continua sendo um stub que não auditoria nada: só ecoa 'not found' — package.json:25 (arquivo mudou; pendência confirmada no código atual)
- A0205 — Escrever docs/estrategia-testes.md com metas por camada (unit/integração/e2e) e ordem de ataque por risco (est — docs/estrategia-testes.md (inalterado desde 0292a5e)
- A0106 — Sem mudança: nenhum módulo de factory/builder de fixtures em src/test ou tests/e2e/helpers (só credentials.ts, — credentials.ts (inalterado desde 0292a5e)
- A0218 — Continua sem job de Lighthouse CI (lhci) em nenhum workflow nem script; nenhum orçamento de — package.json (arquivo mudou; pendência confirmada no código atual)
- A0013 — Criar script de lint no CI para nome AAAAMMDDHHMMSS_slug.sql, unicidade, ordem crescente, refs de projeto — scripts/audit/regras.json (inalterado desde 0292a5e)
- A0105 — Continua sem teste de carga (k6 ou similar) contra PostgREST/Edge Functions/cron/Realtime com P50/P95, e sem — package.json (arquivo mudou; pendência confirmada no código atual)
- A1234 — rls_test_results continua tabela fantasma: nenhum consumidor real em src/, supabase/functions/, scripts/, test — src/integrations/supabase/types.ts (arquivo mudou; pendência confirmada no código atual)
- A1099 — `tailwindcss` continua em `^3.4.17` (não migrou para v4). A cadeia braces/micromatch/fast-glob/chokidar/tailwi — package.json:176 (arquivo mudou; pendência confirmada no código atual)
- A1093 — `noUnusedLocals` e `noUnusedParameters` continuam `false`; TypeScript não falha por variáveis/parâmetros não u — tsconfig.app.json:18-19 (inalterado desde 0292a5e)
- L9711 — Diagnóstico da origem do volume de error_logs — stats.md (inalterado desde 0292a5e)
- L9723, L9751, L9822 — error_logs com user_id + leitura para papel elevado + índice — src/lib/logger.ts:101-110 (arquivo mudou; pendência confirmada no código atual)
- L9755 — Intervalo de get_cron_health de 60 s para 5 min — src/features/admin/hooks/useCronHealth.ts:31 (inalterado desde 0292a5e)
- L9767 — Remover onFID e mandar Web Vitals como medição — src/main.tsx:4 (inalterado desde 0292a5e)
- L9771 — Voltar instrumentado como métrica contável — src/lib/navTelemetry.ts:9-16 (inalterado desde 0292a5e)
- L9775 — KPI de retrocessos repetidos (nav.back.streak) — src/components/ui/badge.tsx:20 (inalterado desde 0292a5e)
- L9779 — KPI de tempo até a primeira ação útil por rota — src/main.tsx:43-45 (inalterado desde 0292a5e)
- L9783 — KPI de 404 por rota de origem (nav.404) — src/pages/NotFound.tsx:57-59 (inalterado desde 0292a5e)
- L9791 — KPI de rage click e toque duplo — grep 'rage' em src: 0 ocorrências (inalterado desde 0292a5e)
- L9795 — KPI de abandono por etapa no NewJobPage — grep 'flow.step' em src: 0 ocorrências (inalterado desde 0292a5e)
- L9799 — KPI de uso real de cada atalho e gesto — src/lib/navTelemetry.ts:7 (inalterado desde 0292a5e)
- Etapa 258 — Etapa 258 — Avisar quando o deploy falhar — .github/workflows/deploy.yml (inalterado desde 0292a5e)
- A0226 — Continua sem um documento único consolidando as tarefas de manutenção periódica (crons dos workflows + — docs/plano-50-etapas-260924.md (inalterado desde 0292a5e)
- A0190, L9933, Etapa 95 — Não existe nenhum header Content-Security-Policy-Report-Only em vercel.json (só o enforce). Pôr script-src sem — vercel.json:48-49 (arquivo mudou; pendência confirmada no código atual)
- A0223 — docs/operacoes/ continua com apenas LGPD.md, RETENCAO-DE-LOGS.md, RUNBOOK.md e openapi-edge-functions.yaml; nã — LGPD.md (inalterado desde 0292a5e)
- A0334 — .github/workflows/db-admin.yml:379 ainda grava BASE_URL='https://supabase.atomicabr.com.br/functions/v1' hardc — .github/workflows/db-admin.yml:379 (inalterado desde 0292a5e)
- A0307 — Atualizar docs/agentes/vercel-deploy.md:76 para o connect-src real de vercel.json: *.supabase.co/.in (https+ws — vercel.json (arquivo mudou; pendência confirmada no código atual)
- A0319 — Inalterado: exige checar ao vivo (API Vercel ou bundle baixado) que VITE_SUPABASE_URL e VITE_SUPABASE_PUBLISHA — nenhuma checagem automatizada (ver A0321)
- L10089 — Rotação de credenciais (service-role key, DB password, Bitrix/Resend/Twilio) — nao_verific — edge-functions.md (inalterado desde 0292a5e)
- A0117 — Projeto/branch Supabase de staging e job no deploy.yml que aplique migrations/edge functions em staging antes — .github/workflows/deploy.yml:4-6 (inalterado desde 0292a5e)
- A0321 — Continua sem script/workflow versionado que leia as envs do projeto Vercel (production/preview) via API e — src/lib/envGuard.ts:11-19 (inalterado desde 0292a5e)
- A0310 — Mesma lacuna de antes: confirmar via API/painel Vercel se fastgravacoes.com.br está de fato ligado ao — verificável via MCP Vercel; nada registrado
- A0306 — Esta sessão não tem MCP Vercel disponível para confirmar team/projeto de forma independente. O próprio — idem A0310
- L10211 — Documentar perfil de acessibilidade (docs/agentes/acessibilidade.md) — acessibilidade.md (inalterado desde 0292a5e)
- L10219 — docs/agentes/navegacao.md com as regras de navegação — arquitetura.md (inalterado desde 0292a5e)
- A0275 — Recalcular/verificar etapa a etapa a linha de plano-graphify-50-etapas.md em docs/estado/BALANCO-DOCS-2026-10- — recontagem não feita
- A0069 — Só falta corrigir docs/plano-mestre-10-10.md:41, que ainda diz 'Deno check | NAO_VERIFICADO — sem binário deno — docs/plano-mestre-10-10.md:41 (inalterado desde 0292a5e)
- A0068 — Só falta corrigir o texto: docs/plano-mestre-10-10.md:24 e :40 ainda afirmam que 'npm ci continua quebrado' — docs/plano-mestre-10-10.md:24,40 (inalterado desde 0292a5e)
- Etapa 300 — Etapa 300 — Regerar o contexto e conferir que os alertas refletem as correções — docs/qa/05-PROGRESSO.md (arquivo mudou; pendência confirmada no código atual)
- Etapa 48 — Etapa 48 — ADR de versionamento e política de depreciação — 0001-...-unico.md (inalterado desde 0292a5e)
- A0264 — Continua sem um bloco copiável em docs/graphify/README.md com os comandos graph:query/graph:build/graph:check — docs/graphify/README.md (inalterado desde 0292a5e)
- L10494 — Atualizar o OpenAPI (components.schemas.Error, contagem de functions, verify_jwt) — ausent — docs/operacoes/openapi-edge-functions.yaml:6,21,40-44 (inalterado desde 0292a5e)
- A0274 — Em docs/graphify/README.md, acrescentar referência cruzada ao motor local (scripts/graphify-local.mjs, saída g — docs/agentes/graphify.md (inalterado desde 0292a5e)
- A0268 — docs/graphify/README.md (seção 'CI e agentes', linhas 150-164) continua documentando só o workflow graphify.ym — contexto.yml (inalterado desde 0292a5e)
- A0124 — Ainda não existe scorecard final 10/10 com evidência, nem registro de pen test, teste de — docs/prod-readiness.md:3 (inalterado desde 0292a5e)
- A0279 — Rodar `npm run graph:build -- --profile security|frontend|backend` e conferir graphify-out/profiles/<perfil>/g — perfis não reexecutados
- A0278 — Repetir o ensaio de upgrade/rollback da graphifyy 0.9.77→0.9.48 numa sessão com permissão de instalação (npm/p — ensaio não repetido
- A0243 — Selecionar o corpus (plano mestre, ADRs, contratos) e marcar relatórios como histórico. Definir schema separad — graphify.config.json:6 (inalterado desde 0292a5e)
- A0255 — Avaliar se os comandos npm bastam; se não, implementar lock MCP separado, configuração stdio local, — .mcp.json (inalterado desde 0292a5e)

### PARCIAL_ABANDONADO

- L8496, L8540, L8727 — Remover os trinta componentes órfãos — 30→5 órfãos; restam ResponsiveContainer, PullToRefresh, CalendarSkeleton, QuickActions, responsive-table — origin/contexto baseline.json alertas.componentes_orfaos
- L8500, L8732, A0084 — Quebrar os nove ciclos de importação — 9→4 ciclos — origin/contexto baseline.json alertas.ciclos_de_import=4; src/lib/logger.ts:114 import dinâmico mantido
- L8524 — Testes de ponta a ponta reprovam quando o acesso é negado — specs pararam de aceitar negação (dashboard.spec.ts:12-17, maintenance.spec.ts:12-15, system-status.spec.ts:18-21); falta caso do operador
- L8556 — Testes para as 15 maiores telas sem teste — KanbanBoard.test.tsx (inalterado desde 0292a5e)
- L8560 — Regressão de fuso horário e lint contra toISOString().split — src/test/dateUtils.test.ts:46 (inalterado desde 0292a5e)
- L8564, L8604, L8668, A0211, A0213, A0173 — axe nas 12 telas principais — tests/e2e/accessibility.spec.ts:9 (inalterado desde 0292a5e)
- L8568 — Regressão visual das 12 telas principais — tests/e2e/visual-regression.spec.ts (inalterado desde 0292a5e)
- L8580, L9739 — Um lockfile só e versão de Node fixada — bun.lock/bun.lockb removidos, package.json:5 packageManager npm; faltam engines e .nvmrc
- L8612 — Lint contra onClick em não interativo, com baseline — eslint.config.js:61-63 (inalterado desde 0292a5e)
- L8628 — Teste e2e: deep link com modal e item — tests/e2e/navigation.spec.ts:141 (arquivo mudou; pendência confirmada no código atual)
- L8636 — Teste e2e: dirty-guard em todos os formulários migrados — tests/e2e/navigation.spec.ts:78-113 (arquivo mudou; pendência confirmada no código atual)
- L8648 — Teste e2e: títulos únicos por rota — src/test/pageTitles.test.ts (unidade: título = rótulo do menu); falta o e2e de unicidade
- L8652 — Teste e2e: aria-current único na navegação — tests/e2e/navigation.spec.ts:64 (arquivo mudou; pendência confirmada no código atual)
- L8656 — Teste de unidade para routeHierarchy e routeLabels — src/test/routePathMaps.test.ts:41 valida chaves de mapas de rota contra AppRoutes; routeHierarchy segue inexistente
- A0320 — A checagem de allowed_actions continua rodando dentro do próprio GitHub Actions (cron agendado do Actions), — .github/workflows/settings-guard.yml:7-9 (inalterado desde 0292a5e)
- A0056, L9537, A1089, A0008, A0073 — Pin por SHA continua correto (já estava ok antes). Ainda faltam: geração de SBOM (CycloneDX — package.json (arquivo mudou; pendência confirmada no código atual)
- A0179, A1095, A0233 — A regra (barrel por feature, exceção intra-feature) continua só documentada, sem lint de fronteira. O — docs/agentes/arquitetura.md:65-66 (arquivo mudou; pendência confirmada no código atual)
- A0157 — docs/plano-mestre-10-10.md ainda tem exatamente 10 linhas 🟨 na tabela do Bloco A (etapas 2-10, linhas — docs/plano-mestre-10-10.md (inalterado desde 0292a5e)
- A0354 — docs/ci/README.md:3-4 ainda afirma 'o CI roda --check e falha se este arquivo divergir', mas nenhum — package.json:23 (arquivo mudou; pendência confirmada no código atual)
- A1100 — O check obrigatório 'Quality Gate ✅' está verde no HEAD atual de main (c966d78e), mas — navigation.spec.ts:124 corrigido; E2E saiu do needs do Quality Gate (ci.yml:611)
- A0907, A0897 — O step "Report test counts to summary" ainda escreve números fixos no `$GITHUB_STEP_SUMMARY` ("500+", "~50", — .github/workflows/ci.yml:253-260 (arquivo mudou; pendência confirmada no código atual)
- A0150, A0189, L9040, A1036, A0118 — Nenhum job de .github/workflows/deploy.yml ou ci.yml usa `environment:`, então os secrets de deploy (SUPABASE_ — .github/workflows/deploy.yml (inalterado desde 0292a5e)
- A0358 — docs/AUTOMACAO_LOCAL.md:95-102 ainda diz 'Workflows anteriores preservados: 7' e lista só ci.yml, contexto.yml — docs/AUTOMACAO_LOCAL.md:95 (inalterado desde 0292a5e)
- A0357 — docs/AUTOMACAO_LOCAL.md:35-38 lista só 4 suites ('scripts/automation.unit.mjs', 'scripts/maintenance/maintenan — docs/AUTOMACAO_LOCAL.md:33-38 (inalterado desde 0292a5e)
- A0302, A1328 — Corrigir docs/agentes/github-ci.md:49 e :95 de 'npm run lint -- --max-warnings 9999' para 'npm run lint — .github/workflows/ci.yml:61 (arquivo mudou; pendência confirmada no código atual)
- A0305 — Acrescentar SETTINGS_GUARD_TOKEN à lista de secrets em docs/agentes/github-ci.md:78-81 (usado por .github/work — docs/agentes/github-ci.md:78-81 (inalterado desde 0292a5e)
- A0200 — Rodar o drift diff e versionar o resultado como relatório em docs/ (ex.: docs/estado/). Gerar — .github/workflows/migration-repair.yml:14 (inalterado desde 0292a5e)
- A0171 — Esperas fixas aumentaram, não diminuíram: hoje são 24 waitForTimeout (não mais 21), espalhadas em 5 — accessibility.spec.ts (inalterado desde 0292a5e)
- A0174 — Visual regression continua com 3 snapshots dentro do job e2e advisory/quarentena; não há registro de — tests/e2e/visual-regression.spec.ts:24,42 (inalterado desde 0292a5e)
- A0898 — Continua: o step 'Check E2E prerequisites' (ci.yml:470-485) falha fechado com `exit 1` (linha 484) se — .github/workflows/ci.yml:470-485 (arquivo mudou; pendência confirmada no código atual)
- A0905 — Mesmo padrão na linha do "Estado geral": aceita o estado real OU a mensagem de — tests/e2e/system-status.spec.ts:25 (arquivo mudou; pendência confirmada no código atual)
- A1316 — dashboard.spec.ts:51 expect(page.locator('button').first()).toBeVisible() continua sem await — promise solta n — tests/e2e/dashboard.spec.ts:17,46,51 (arquivo mudou; pendência confirmada no código atual)
- A0906 — Guards `if (await x.isVisible())` sem `else`/fail continuam nos mesmos pontos: se o elemento não aparecer — tests/e2e/jobs.spec.ts:22,29,40,71 (arquivo mudou; pendência confirmada no código atual)
- A1317 — packaging.spec.ts:93 calcula hasIndicator via activeIndicator.isVisible() e nunca usa a variável em um assert; — tests/e2e/packaging.spec.ts:93 (inalterado desde 0292a5e)
- A1318 — logistics.spec.ts:18, maintenance.spec.ts:17 (return) e :30 (if alertTab), e system-status.spec.ts:43 (return — return removido; seguem if-sem-else em logistics.spec.ts:18, maintenance.spec.ts:30, system-status.spec.ts:45
- A1192, A0948, A0949, A0947 — As 5 funções (showSuccessToast, withErrorHandling, isErrorCode, isNetworkError, isAuthError) continuam em src/ — isAuthError passou a ter uso (AuthProvider.tsx); showSuccessToast/withErrorHandling/isErrorCode seguem mortos em src/lib/errorHandling.ts
- A0914 — Igual ao achado original: eslint.config.js ainda ignora o diretório scripts/ por completo, então os scripts — eslint.config.js:9 (inalterado desde 0292a5e)
- Etapa 290 — Etapa 290 — Decidir o destino dos hooks órfãos do módulo de administração — useSavedFilters e useDashboardSettings removidos; useDataImport segue só reexportado em src/features/admin/index.ts:9
- Etapa 46 — Etapa 46 — Testes de contrato dos webhooks com assinatura e replay — só supabase/functions/_shared/bitrixWebhookAuth.test.ts (autenticação do webhook Bitrix); sem replay/idempotência nas demais entradas
- L9323, A1097 — ghcr.io rate-limit — mitigação parcial — .github/workflows/deploy.yml:223-235 (inalterado desde 0292a5e)
- A0266 — graphify-baseline.json continua com a revisão de 2026-10-05 (3415/490), sem revisão desde então, apesar do pró — graphify-baseline.json:3 (inalterado desde 0292a5e)
- A0262 — No contexto.yml, falha ou grafo menor do pipeline 'graphify update' continua engolida por continue-on-error, s — .github/workflows/contexto.yml:149 (inalterado desde 0292a5e)
- A0261 — Falta teste de rename/move: mover um arquivo-fonte entre dois builds e conferir que o caminho — docs/plano-graphify-50-etapas.md:538 (inalterado desde 0292a5e)
- A0276 — Adicionar gatilho `push: branches: [main]` (ou schedule) em .github/workflows/graphify.yml para certificar a m — .github/workflows/graphify.yml:3-18 (inalterado desde 0292a5e)
- L9420, A0661, A0160, A0016 — Matriz completa de testes RLS (~137 tabelas) — ci.yml:521 (inalterado desde 0292a5e)
- A1332 — 3 dos 21 módulos ganharam teste real desde então: src/features/jobs/lib/pending-queue.ts (importado em src/pag — grep -rl por import real em *.test.*/*.spec.* para cada módulo: 0 ocorrências pa (inalterado desde 0292a5e)
- A0769 — Já existe 1 teste do domínio — `src/hooks/technical-sheets/useRegisterSheetView.test.ts` (criado junto com o f — src/hooks/technical-sheets/useRegisterSheetView.test.ts (inalterado desde 0292a5e)
- A0154 — `--ignore-scripts` ainda falta em todos os `npm ci` de ci.yml (9 ocorrências hoje, não 8) — .github/workflows/ci.yml (arquivo mudou; pendência confirmada no código atual)
- A0178 — Budget de bundle continua ativo e bloqueante; Web Vitals (CLS/FID/LCP/TTFB/INP) já são coletados e mandados — bundle-budget.json (inalterado desde 0292a5e)
- A0316 — O bloqueio de negócio em si foi resolvido: PR #184 e #189 estão CLOSED (não — .github/dependabot.yml (inalterado desde 0292a5e)
- A0913 — quality:gate continua sem nenhum uso em .github/workflows/ (grep por 'quality:gate' em todo o diretório retorn — package.json:23 (arquivo mudou; pendência confirmada no código atual)
- A1321 — Jobs e2e (condição em ci.yml:429) e rls-regression (condição em ci.yml:554) só rodam em push para — .github/workflows/ci.yml:429 (arquivo mudou; pendência confirmada no código atual)
- A0085 — Continua sem baseline de linhas/complexidade por arquivo com proibição de regressão, sem gate para ciclos — graphify-baseline.json:9 (inalterado desde 0292a5e)
- A0895, A0901, A0902, A0910, A0984, A1133, A0144, A0894 — Sem alteração: src/test/loadStress.test.ts:19-21 ainda define um `WebhookPayloadSchema` próprio com `event: z. — src/test/loadStress.test.ts:19 (inalterado desde 0292a5e)
- A1327 — Script npm 'ci' continua rodando só quality:any + build + test:e2e, sem lint, sem typecheck — package.json:44 (arquivo mudou; pendência confirmada no código atual)
- A1331 — Agora verificável via GitHub (github_list_actions_secrets): E2E_EMAIL, E2E_PASSWORD, E2E_TOTP_SECRET, E2E_OPER — contexto.yml:208 (inalterado desde 0292a5e)
- A1329 — Ainda há 6 steps com continue-on-error: true engolindo falha, mas a composição mudou desde o — .github/workflows/ci.yml:342 (arquivo mudou; pendência confirmada no código atual)
- A0317 — Lista continua incompleta: o repo tem 12 workflows ativos (dependency-review.yml foi adicionado via PR #205), — automation-local.yml (inalterado desde 0292a5e)
- A0323 — Agora é verificável via API do GitHub (não precisa mais ficar 'não verificável'): branch-hygiene-audit.yml já — branch-hygiene-audit.yml (inalterado desde 0292a5e)
- L9727, L9827, L9865, A1080, A0019 — backup-scheduler grava em tabela inexistente — backup real agora via .github/workflows/db-backup.yml; supabase/functions/backup-scheduler continua quebrada e deployada
- L9731 — health-monitor grava em security_events — supabase/functions/health-monitor/index.ts:109-121 (arquivo mudou; pendência confirmada no código atual)
- L9787 — KPI da taxa de uso do fallback de deep-link — src/lib/navTelemetry.ts:27-33 (inalterado desde 0292a5e)
- L9844 — .lovable/plan.md §2 — dashboard de telemetria deve ter "captura imediata" de erros/degrada — src/pages/AdminTelemetriaPage.tsx:79,123,166 (arquivo mudou; pendência confirmada no código atual)
- A0146 — Atualizar o checklist em ENVIRONMENTS.md: os secrets SUPABASE_PROJECT_ID, SUPABASE_ACCESS_TOKEN e SUPABASE_DB_ — supabase/ENVIRONMENTS.md:30-31 (inalterado desde 0292a5e)
- L9876 — Tabelas fantasma archived_jobs, backups, backup_logs, system_metrics — docs/contexto/supabase/cron.md (inalterado desde 0292a5e)
- A0336 — 2 dos 3 jobs do achado antigo foram versionados desde então: cron-alert-email-every-30min e health-monitor-eve — supabase/migrations/20261126120000_restore_internal_cron_calls.sql:112-130 (inalterado desde 0292a5e)
- A1222 — CORS: backup-scheduler/index.ts e metrics-collector/index.ts continuam sem importar _shared/cors.ts. Logger: a — /index.ts (inalterado desde 0292a5e)
- A1309, A0640, A0641, A0642 — .env.example continua listando VITE_SUPABASE_PROJECT_ID, VITE_APP_DEBUG, VITE_GOOGLE_MAPS_API_KEY e VITE_GOOGL — vitest.config.ts:11,28 (arquivo mudou; pendência confirmada no código atual)
- A0120, A0033, A0182, A0222, A0066 — Continuam ausentes: SLOs (ex. 99,9%) e error budget formalizados, métricas RED, alertas com link para — supabase/functions/_shared/logger.ts:1-25 (inalterado desde 0292a5e)
- A1218 — health-check continua checando só SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY e SUPABASE_ANON_KEY em CRITICAL_SECR — supabase/functions/health-check/index.ts:17-20 (arquivo mudou; pendência confirmada no código atual)
- A0177 — A mitigação estrutural (buffer + flush debounced + dedup) está no código, mas a medição — src/lib/logger.ts:40-46 (arquivo mudou; pendência confirmada no código atual)
- A0338 — RUNBOOK.md:17-30 continua descrevendo o deploy do banco/functions só via CLI manual ('supabase link'/'db push' — .github/workflows/deploy.yml:174 (inalterado desde 0292a5e)
- A0224 — docs/runbooks/ continua inexistente. Faltam runbooks dedicados de rotação de credenciais, MFA (recuperação/res — docs/operacoes/RUNBOOK.md (arquivo mudou; pendência confirmada no código atual)
- A0183 — Mesmas lacunas: nenhuma referência a Bitrix24 no RUNBOOK.md, docs/runbooks ainda não existe, docs/operacoes/dr — docs/operacoes/RUNBOOK.md (arquivo mudou; pendência confirmada no código atual)
- A1130 — A UI evoluiu (AdminTelemetriaPage.tsx lê query_telemetry direto, rota /admin/telemetria registrada em AppRoute — docs/contexto/supabase/stats.md (inalterado desde 0292a5e)
- L10199 — Diagnóstico do plano desatualizado frente ao HEAD — src/components/calendar/CalendarHeader.tsx:51 (inalterado desde 0292a5e)
- A0285 — docs/ARCHITECTURE.md:190-191 ainda cita '326 policies do banco canônico (auditado ... em 2026-09-24)'. O snaps — docs/contexto/supabase/README.md:22 (inalterado desde 0292a5e)
- A0286 — docs/ARCHITECTURE.md:204-206 ainda usa packaging_defects/packaging_waste como exemplo de padrão de composição — docs/contexto/supabase/policies.md:156-159 (inalterado desde 0292a5e)
- A0283 — docs/ARCHITECTURE.md:175-185 ainda usa 'calculate_efficiency_metrics' como exemplo de RPC — não está em ALLOWE — docs/ARCHITECTURE.md (inalterado desde 0292a5e)
- A0284 — docs/ARCHITECTURE.md:102-111 ainda generaliza 'Erro (400/500): { error, telemetry }' para qualquer erro. No có — supabase/functions/external-db-bridge/index.ts:220-224 (arquivo mudou; pendência confirmada no código atual)
- A0281 — docs/ARCHITECTURE.md:51 ainda lista '/src/services/' como pasta real; não existe. A camada fica em src/feature — App.tsx (inalterado desde 0292a5e)
- A0289 — docs/agentes/arquitetura.md:65 segue listando só 8 domínios (auth, jobs, inventory, production, maintenance, a — src/components/layout/AppSidebar.tsx (arquivo mudou; pendência confirmada no código atual)
- A0287 — docs/agentes/arquitetura.md:27 ainda descreve 'npm run ci # build + e2e'; o script real roda quality:any — package.json:44 (arquivo mudou; pendência confirmada no código atual)
- A0288 — docs/agentes/arquitetura.md:54 e :75 ainda afirmam que src/main.tsx monta um 'OfflineProvider'. Isso foi remov — src/main.tsx:14,80,82 (inalterado desde 0292a5e)
- A0267 — docs/AUTOMACAO_LOCAL.md foi reescrito desde o achado antigo. O ponto do número de workflows (7→12) foi — docs/AUTOMACAO_LOCAL.md:38-42 (inalterado desde 0292a5e)
- A0139 — A linha F–J de docs/estado/BALANCO-DOCS-2026-10-28.md:13 ('11 implementadas / 5 pendentes') continua sem corre — docs/estado/BALANCO-DOCS-2026-10-28.md:13 (inalterado desde 0292a5e)
- A0311, A0296, A0304, A0356 — Trocar 'a cada 10 min (minuto 3)' por 'a cada 30 min (minutos 3 e — .github/workflows/contexto.yml:46 (inalterado desde 0292a5e)
- A0082, A0138 — docs/agentes/arquitetura.md:81 ainda afirma 'Client/global state: React Context ... and Zustand where used' — — docs/agentes/arquitetura.md:81 (arquivo mudou; pendência confirmada no código atual)
- A0216, A0137 — vite-plugin-pwa continua removido do código (0 ocorrências em package.json/package-lock.json), mas docs/agente — package.json (arquivo mudou; pendência confirmada no código atual)
- A0292, A0295 — docs/agentes/mapa-repo.md:45 diz '243 `.sql`' em supabase/migrations/, mas hoje são 282 arquivos (número avanç — docs/agentes/mapa-repo.md:45 (inalterado desde 0292a5e)
- A0297 — docs/agentes/banco.md:58-59 diz '326 policies ativas / 137 tabelas'; o snapshot de hoje (origin/contexto) most — docs/contexto/supabase/README.md (inalterado desde 0292a5e)
- A0293 — docs/agentes/mapa-repo.md:47 diz '65 arquivos *.test.ts*' (hoje 119) e :52 diz '977 arquivos em src/' (hoje — .test.ts (inalterado desde 0292a5e)
- A0298 — docs/agentes/banco.md:81-82 cita 'deploy.yml:170' (db push) e ':221' (functions deploy); hoje as linhas reais — .github/workflows/deploy.yml:174 (inalterado desde 0292a5e)
- A0290 — docs/agentes/arquitetura.md:84 continua afirmando 'noUnusedLocals/Parameters on', mas tsconfig.app.json:18-19 — docs/agentes/arquitetura.md:84 (arquivo mudou; pendência confirmada no código atual)
- A0291 — docs/agentes/arquitetura.md:93 ainda cita 'VITE_BITRIX_WEBHOOK_URL' como var pública documentada em .env.examp — docs/agentes/arquitetura.md:93 (arquivo mudou; pendência confirmada no código atual)
- A0303 — Incluir automation-local.yml, branch-hygiene-audit.yml, dependency-review.yml, inventario-estado-semanal.yml e — automation-local.yml (inalterado desde 0292a5e)
- A0361 — A regra funciona, só o caminho no doc está errado. docs/contexto/regras/manual/regras-implementadas-2026-11.md — src/features/jobs/services/jobStateMachine.ts (arquivo mudou; pendência confirmada no código atual)
- A0294 — A tabela 'Automações (scripts/)' em docs/agentes/mapa-repo.md:58-70 continua sem citar scripts/automation.mjs, — automation.mjs (inalterado desde 0292a5e)
- A0121 — Nenhum workflow/script valida openapi-edge-functions.yaml ou REGISTRY.md contra os 34 diretórios reais em supa — docs/ARCHITECTURE.md:1-12 (inalterado desde 0292a5e)
- A0184, A0228 — Mesmas lacunas: ESTADO_ATUAL.md ainda datado 2026-08-16 e ANALISE_TECNICA_SISTEMA.md ainda 2026-05-20 (não atu — ESTADO_ATUAL.md (arquivo mudou; pendência confirmada no código atual)
- A0122 — Continuam faltando: ADR dedicado de hosting na Vercel (só há menção de arquivo vercel.json em — docs/adr/0005-supabase-cloud-e-o-backend-oficial.md (inalterado desde 0292a5e)
- A0269 — docs/plano-graphify-50-etapas.md (etapa 44) e docs/graphify/VALIDACAO.md (lista 'Ainda não certificado') conti — docs/plano-graphify-50-etapas.md:552 (inalterado desde 0292a5e)
- A0263, A0265, A0259 — docs/plano-graphify-50-etapas.md e docs/graphify/VALIDACAO.md continuam com contagens/versões desatualizadas e — docs/graphify/VALIDACAO.md:3-7 (inalterado desde 0292a5e)
- A0123 — Direitos do titular seguem via SQL manual (sem export/anonimização automatizados), sem tabela de registro de — docs/operacoes/LGPD.md:27-46 (arquivo mudou; pendência confirmada no código atual)
- A0227 — docs/prod-readiness.md foi atualizado (Data 2026-11-17, main HEAD 32c02f03) e usa critérios próprios ('Resumo — docs/prod-readiness.md:1-18 (inalterado desde 0292a5e)
- A0136 — Validar docs/operacoes/openapi-edge-functions.yaml no CI (ainda não há lint/check) e criar ADRs faltantes de V — docs/operacoes/openapi-edge-functions.yaml (inalterado desde 0292a5e)
- A0271 — Trocar 'seção 9 de AGENTS.md' por 'seção "Grafo de código (graphify)" de AGENTS.md' em docs/agentes/graphify.m — docs/agentes/graphify.md:5 (inalterado desde 0292a5e)
- A0253 — Instalar os hooks locais (post-commit/post-merge/post-checkout) e integrá-los ao Husky; hoje eles só marcam (' — scripts/automation.mjs (inalterado desde 0292a5e)
- A0254 — Executar o dataset com e sem grafo, medir tempo mediano/contexto recuperado, registrar hardware e cache — docs/plano-graphify-50-etapas.md:574 (inalterado desde 0292a5e)
- A0258 — Permissões efetivas do workflow graphify.yml agora estão confirmadas (ver evidência — o bloco `permissions: co — .github/workflows/graphify.yml:20-21 (inalterado desde 0292a5e)
- A0250 — Classificar os candidatos a código morto (confirmado / falso positivo por lazy-dynamic-Deno / não verificável) — graphify-out/dead-code-candidates.json (inalterado desde 0292a5e)
- A0237 — graphify-benchmark.json continua com só 20 perguntas, todas usando `expected_terms` (nenhuma pergunta sobre de — graphify-benchmark.json (inalterado desde 0292a5e)
- A0249 — Classificar os SCCs atuais (import de tipo, barrel ou execução), priorizar por domínio, medir duplicação — graphify-out/cycle-report.json (inalterado desde 0292a5e)
- A0245 — Ligar data_access_candidates (.from/.rpc) às tabelas e funções SQL do snapshot real, ligar mutations aos contr — architecture.json (inalterado desde 0292a5e)
- A0240 — Mapear as URLs `/functions/v1/<nome>` construídas estaticamente. Adicionar um flag explícito de chamada dinâmi — graphify-out/architecture.json (inalterado desde 0292a5e)
- A0248 — Modelar producer→preferência→handler→provider e incluir o cron real (docs/contexto/supabase/cron.md, em vez do — docs/contexto/supabase/cron.md (inalterado desde 0292a5e)
- A0238 — Nenhum teste de alias/barrel em scripts/graphify/tests/test_integration.py (o único teste relacionado, `test_r — scripts/graphify-local.mjs:586 (inalterado desde 0292a5e)
- A0244 — Criar IDs estáveis para as subetapas (continuam 0 detectadas). Relacionar requisitos a artefatos e checkpoints — graphify-out/requirements-traceability.json (inalterado desde 0292a5e)
- A0239 — `_routes`/`_providers` em scripts/graphify/enrich.py:44-65 continuam baseados em regex simples: `_routes` só c — graphify-out/architecture.json (inalterado desde 0292a5e)
- A0246 — Mapear operação→auth exigida→papel/AAL usando as policies reais (docs/contexto/supabase/policies.md, não as mi — scripts/graphify-local.mjs (inalterado desde 0292a5e)
- A0247 — Classificar cada ocorrência (ID, jitter ou métrica exibida) e mapear a trilha página→hook→persistência dos val — scripts/graphify/enrich.py:273 — `simulations = _matches(root, paths, r'\bMath\. (inalterado desde 0292a5e)
- A0242 — Criar fixtures de PL/pgSQL (DO $$ / funções), EXECUTE dinâmico, IF NOT EXISTS/condicional e sequência — scripts/graphify-local.mjs:511 (inalterado desde 0292a5e)
- A0241 — Resolver os imports (relativos e `@/`) para o módulo de produção real. Diferenciar teste de — scripts/graphify/enrich.py:218-235 (_test_contracts, inalterado desde a3d0c08);  (inalterado desde 0292a5e)
- A0251 — Gerar visualização HTML por jornada com filtros de camada/confiança, data do último build e link — journey-views.json (inalterado desde 0292a5e)
- A0272 — Atualizar a contagem fixa na etapa 31 (docs/plano-graphify-50-etapas.md:395) ou trocar por referência dinâmica — docs/plano-graphify-50-etapas.md:395 (inalterado desde 0292a5e)
- A0252 — Revisar a baseline (congelada em 2026-10-05) ou registrar exceção com prazo para a regressão real — graphify-baseline.json (inalterado desde 0292a5e)
- A0273 — Mover a checagem `args.profile != 'all'` do comando `ratchet` para antes de `inventory`/`check_snapshot` em sc — scripts/graphify/run.py:49 'detection, files, _, signature = inventory(ROOT, con (inalterado desde 0292a5e)
- A0270 — Corrigir docs/graphify/README.md:163-165 para descrever os dois hooks PreToolUse ativos (matcher 'Bash|Grep' → — docs/graphify/README.md:163-165 (inalterado desde 0292a5e)
- A0256 — Anexar artefatos reais do ensaio (log de build, lock regerado, saída de graph:diff como arquivo) — docs/graphify/VALIDACAO.md:46-70 (inalterado desde 0292a5e)

### PARALISADO_DONO

- L8492, A0899 — Quality Gate falhar fechado — .github/workflows/ci.yml:647-653 — skipped/cancelled/abandoned ainda aprovam; sem issue automática
- L8508, INF-04, A1325 — CI roda test:scripts e ci:test — ci.yml:71 (inalterado desde 0292a5e)
- L8512 — Orçamento de pacote por rota somar o fechamento transitivo de imports — scripts/bundle-report.mjs:79-107 (inalterado desde 0292a5e)
- L8536, L8768, A0181 — Trava de tipo solto (any) estendida às funções de servidor — scripts/check-any-baseline.mjs:30 (inalterado desde 0292a5e)
- L8544, L9007, A0900, A0908, A1096, A1112, A1330, A0912, L9833, A0135, A0063, L9939 — deploy.yml dependente do Quality Gate — .github/workflows/deploy.yml:3-6 (inalterado desde 0292a5e)
- L8548, L8672, L8684, CI-01, L8711, CI-01, L8742, A0234, A0148, A0909, A0911, A1098, A1320, A1085, L9118, A0057, A0896, A0147, A0009, A0065, A0115 — Tirar o E2E da quarentena — .github/workflows/ci.yml:603-611 — e2e saiu do needs do Quality Gate em a9594c30; continua não bloqueante
- L8552, L8885, A1121, A1134, A0107, A0170, A0172, A1086, A0130, A1114, A0114, A0167, A0203, A0204, A1323, A0236 — Cobertura exigida e subindo em degraus — vitest.config.ts:50-57 (arquivo mudou; pendência confirmada no código atual)
- L8576, A0131, A0212, A1322 — mobile-chrome no CI — playwright.config.ts:18 (inalterado desde 0292a5e)
- L8584 — Versão exata das actions e permissions por job — .github/workflows/ci.yml:199 (arquivo mudou; pendência confirmada no código atual)
- L8588 — Endurecer o scan de segredos e de dependências — .github/workflows/ci.yml:108-114 (arquivo mudou; pendência confirmada no código atual)
- L8592 — Revisão, enforce_admins e squash-only na main — scripts/ci/github-settings-baseline.json (inalterado desde 0292a5e)
- L8600 — Catraca plano-190-ratchet.mjs — plano-190-ratchet.mjs (inalterado desde 0292a5e)
- L8676 — Teste em tablet real — O próprio plano (linha 1748) diz que o teste 'depende de acesso ao equipamento — (inalterado desde 0292a5e)
- A0301 — Criar o secret SETTINGS_GUARD_TOKEN (PAT fine-grained com administration:read + metadata:read, só neste repo) — secret SETTINGS_GUARD_TOKEN depende do dono
- A0260 — Tornar o job 'Architecture graph' (workflow graphify.yml) obrigatório na proteção da main ou no needs — .github/workflows/ci.yml:603 (arquivo mudou; pendência confirmada no código atual)
- A0359 — Conferir no host local 'systemctl --user status repo-maintenance.timer' (ou equivalente) e a cadeia do callbac — timer no host local do dono
- L9703, L9763, L9849, Etapa 160, A1310, A0635, A1037, A1125 — Monitoramento de erros do servidor (SENTRY_DSN) — supabase/functions/health-monitor/index.ts:124 (arquivo mudou; pendência confirmada no código atual)
- L9707, A1034, L10066, L10072, A0134 — PITR no banco de produção — project-config.md (inalterado desde 0292a5e)
- L9735 — Build de produção do site espera o deploy.yml — vercel.json (arquivo mudou; pendência confirmada no código atual)
- L9743, L9839 — Verificação pós-deploy (health-check) no deploy.yml — .github/workflows/deploy.yml (inalterado desde 0292a5e)
- A1117 — `.env` continua fora do versionamento (só exemplos), mas purga do histórico git remoto permanece não — purga de histórico remoto exige ação do dono
- Etapa 94 — Etapa 94 — chave de API e URL de webhook expostas no bundle — src/pages/MasterAPIPage.tsx:27 (arquivo mudou; pendência confirmada no código atual)
- Etapa 96 — Etapa 96 — faltam COOP/COEP/CORP nos headers — vercel.json (arquivo mudou; pendência confirmada no código atual)
- A0339 — Continua não verificável sem acesso ao painel do Supabase (Dashboard) nem query direta em produção — depende de painel Supabase
- A0315 — Inalterado: exige get_logs do Supabase e logs de deploy da Vercel com token/acesso que este — depende de acesso a logs Supabase/Vercel
- A1035 — Monitor interno continua existindo (cron pg_cron 'health-monitor-every-5min', agora id 40 no snapshot, antes c — monitor externo = custo/decisão do dono
- L10203 — Ondas de execução (semanas 1-10 e contínuo) — src/components/chat/QuickChat.tsx:44 (inalterado desde 0292a5e)
- L10207 — Checklist de navegação no template de PR — .github/PULL_REQUEST_TEMPLATE.md:5-13 (inalterado desde 0292a5e)
- L10215 — Roteiro de teste com usuários reais (3 perfis) — ls docs/relatorios → No such file or directory (inalterado desde 0292a5e)
- A0067, A0048, A0000 — Backlog rastreável do plano-mestre continua sem existir como issues/projeto com owners atribuídos; a listagem — docs/plano-mestre-10-10.md:11 (inalterado desde 0292a5e)
- A0343 — Nome e e-mail do encarregado pela privacidade continuam como placeholder '[PREENCHER]' — decisão do dono. — docs/operacoes/LGPD.md:56 (arquivo mudou; pendência confirmada no código atual)
- A0257 — Outro desenvolvedor executar o fluxo em checkout limpo e registrar checklist assinado, logs, tempo e — depende de pessoa externa

### IMPLEMENTADO_ERRADO

- NOVO-1 — Gate "RLS Regression" nunca mais falha: saída vai por `| tee` sem pipefail — .github/workflows/ci.yml:594 (commit b11c6c2b, 04/12); shell padrão do Actions é `bash -e`, status = do tee. Além disso :634 procura rls-regression.out em outro job (arquivo nunca existe ali) e, se achasse, :643 `continue` aprova em vez de bloquear, contrariando o comentário :627-630
- NOVO-2 — E2E saiu do `needs` do Quality Gate, mas AGENTS.md ainda diz que o job e2e é advisory "nele" — .github/workflows/ci.yml:611 vs AGENTS.md (seção Serviços/GitHub)
- NOVO-3 — 3 novos testes Deno escritos e nunca executados (auto-promote-jobs, technical-assistant, tpm-notifications index.test.ts) — ci.yml:220 só roda _shared/*.test.ts; vitest.config.ts:34 exclui supabase/functions
- L9715 — Agregação/deduplicação no logger antes de gravar em error_logs — src/lib/logger.ts:57 anuncia janela de 60s, mas :76 só soma se a linha ainda está na fila, que esvazia a cada 2s (:46,:136) — dedup efetiva ~2s

### FALSO_POSITIVO

- A0125 — Não é possível rodar typecheck, deno check ou eslint --max-warnings 0 nesta sessão (sem node_modules, — não é pendência: só registra que a sessão não rodou typecheck; CI exige
- A1030 — Achado original sem conteúdo decifrável: campos item/o_que_falta/evidência vieram só como símbolos (✅/❌/⬛), se — achado sem conteúdo (só símbolos)
- A1031 — Mesmo problema do A1030: campos do achado vieram só como símbolos, sem descrição do defeito. — idem A1030
- A0299 — Mesma conclusão da auditoria antiga: nada exigido pelo doc de origem (docs/agentes/banco.md:16-24 lista corret — nada exigido: banco.md lista corretamente os refs proibidos
- L10468 — .hermes.md: regras de barreira do plugin 'project-guard' (bloqueio de write_file/patch for — runtime do agente, fora do repo
- L10525 — Segredo em docs/estado/ ainda contém o texto 'sk_live_fast_XXXX' (placeholder, não é chave — placeholder, sem risco
- L10530 — Worktree local `_worktrees/Fast_Gravacoes_V2-pr116` — relatório afirma removido em 2026-11 — nada a fazer


## TOP 10 críticos (linguagem para o dono)

1. **Trava de segurança do banco desligada sem ninguém ver (NOVO-1).** Desde 04/12 o teste que confere se um usuário consegue gravar onde não deve "passa sempre", mesmo quando falha: a saída passa por `| tee` sem pipefail — .github/workflows/ci.yml:594 (commit b11c6c2b). Uma regressão de permissão chega à produção com o selo verde.
2. **Sem volta a um ponto no tempo (PITR).** Num incidente perde-se até ~24h de OS, apontamentos e manutenções. O backup diário com teste de restauração agora existe (.github/workflows/db-backup.yml). Fechar isso depende de custo aprovado pelo dono — RUNBOOK.md, no topo.
3. **Mudança de banco vai para produção sem esperar o portão de qualidade nem aprovação.** O deploy.yml roda a cada push na main, com `db push` e sem `environment:` com revisor — .github/workflows/deploy.yml:3-6,174.
4. **Os testes de ponta a ponta não bloqueiam nada.** Agora o E2E nem entra no Quality Gate (ci.yml:611). Além disso, jobs "pulados" ou "cancelados" continuam aprovando (ci.yml:647-653), e test.skip ainda esconde falha (jobs.spec.ts:64).
5. **A cobertura de permissões é mínima.** A trava cobre 1 tabela de ~132 (scripts/rls-regression.mjs). Não há trava para "não excluir OS com produção" nem para os gatilhos de auditoria de OS (etapas 252/253).
6. **Erros de produção ficam invisíveis.** O Sentry depende de DSN, que é decisão do dono, e captureException nunca é chamado. O painel de erros lê por user_id, que o logger não grava (src/lib/logger.ts). A deduplicação nova só agrupa por ~2s, não pelos 60s que anuncia (logger.ts:46,57,76).
7. **Os testes das funções de servidor nunca rodam.** O CI só executa _shared/*.test.ts (ci.yml:220). Ficam de fora o webhook-handler e mais 3 testes novos (auto-promote-jobs, technical-assistant, tpm-notifications).
8. **A segurança do site no navegador está fraca.** O CSP tem unsafe-eval e não há COOP/CORP (vercel.json). A URL do webhook de alerta vai exposta no bundle público (VITE_ALERT_WEBHOOK_URL, src/lib/logger.ts:392).
9. **O deploy pode ficar pela metade sem aviso.** Não há health-check depois do deploy nem aviso de falha (etapa 258). O site (Vercel) e o banco/funções sobem sem ordem entre si (vercel.json sem ignoreCommand).
10. **LGPD.** O encarregado de privacidade continua "[PREENCHER]" (docs/operacoes/LGPD.md:56), os direitos do titular são atendidos por SQL manual e a rotina que desbloqueia IP vencido não tem agendamento (RETENCAO-DE-LOGS.md).

Destaques positivos (CORRIGIDO): testes de embalagem e do túnel de banco com o código real, painel /code-quality com números inventados removido, Web Vitals fixos removidos da Telemetria, um só lockfile (npm), backup diário com restauração testada, dossiês F-004/5/6/9 corrigidos e órfãos reduzidos de 30 para 5.

---

# D10 — Rastreador QA (05-PROGRESSO), PRs e branches — revalidação em origin/main a9594c30 (2026-12-04)

Somente leitura. Evidências: código em a9594c30, snapshot `origin/contexto`, API do GitHub (05/12/2026).

## (a) docs/qa/05-PROGRESSO.md — contagem real

| Estado | Linhas reais (`^- [.] `) | Cabeçalho do arquivo diz |
|---|---|---|
| `[x]` concluída | **107** | 99 |
| `[ ]` aberta | **185** (116 "aprovação do dono" + 69 livres) | 198 |
| `[~]` parada | **8** (005, 006, 199, 211, 215, 257, 281, 292) | 2 |
| `[A]` aguardando dono | **1** (053) | 1 |
| Total | 301 (300 + B-01) | 300 |

`grep -c '\[x\]'` dá 109/187/10/3 porque conta a legenda; os números acima são só das linhas de etapa. O cabeçalho "Situação em 02/12" está desatualizado.

Marcadas `[x]` desde 0292a5e: **87** (diff do arquivo). Amostra verificada adversarialmente contra o código: **32** (011, 022, 023, 041, 043, 048, 049, 050, 051, 054, 055, 068, 081, 082, 095, 098, 100, 117, 119, 137, 139, 142, 143, 145, 149, 177, 191/286, 194, 209, 276, 279, 296).

### IMPLEMENTADO_ERRADO (marcadas [x] sem cumprir o critério do 04-PLANO)
- **023** — limites dos baldes: o progresso diz "incluindo .doc/.docx conforme o accept da tela"; em produção o balde `technical-documents` aceita só imagens+PDF (`origin/contexto:docs/contexto/supabase/storage.md`), porque a migration `20261130091000` (do PR **fechado sem merge #345**) foi aplicada **depois** da `20261129260000` da main e sobrescreveu a lista. A tela segue oferecendo `.doc,.docx` (`src/components/documents/DocumentUploadModal.tsx:114`) → upload de Word é recusado.
- **194** — "cadastrar e editar" marcada `[x]`, mas o critério do plano exige criar + editar + **desativar** (04-PLANO, "crie um item, edite o nome e desative"); a própria 281 está `[~]` dizendo "Desativar NÃO" (`inventory_items` sem `is_active`).
- **276** — fechada como "enunciado desatualizado" citando `EXPORT_ROW_LIMIT = 20000` (`supabase/functions/excel-export/index.ts:89-93`), mas o PostgREST de produção tem `max_rows = 1000` (`project-config.md:9`): a exportação corta em 1000 linhas em silêncio e não registra quantas linhas incluiu (o plano pede paginação com `range` e contagem). Função sem chamador no front.
- **296** — etapa é "decisão do dono registrada por escrito"; foi fechada como "já na main" pela entrega técnica (#431). Não há decisão do dono registrada.
- **119** (parcial) — "remover os 30 componentes órfãos": 13 removidos; o baseline atual ainda lista 5 órfãos (`QuickActions`, `CalendarSkeleton`, `ResponsiveContainer`, `PullToRefresh`, `responsive-table` — `origin/contexto:docs/contexto/codigo/baseline.json:1059-1065`). E há PRs abertas (#466/#479/#491) ressuscitando `GlobalSearch`, que a main apagou em `cb2429be`.
- **022/021** (processo) — código na main, mas a migration `20261130090000_evidencia_guarda_caminho` do PR **fechado sem merge #344** também foi aplicada em produção (versão órfã, ver abaixo).

Demais da amostra: conferem com o código (ex.: 048 `jobsService.ts:197-215`; 049 `auto-promote-jobs/index.ts:107-119`; 050 `BufferStatusWidget.tsx:123`; 055 `NewJobPage.tsx:15,33` + `JobDetailsModal.tsx:54,61`; 068 `DigitalTwin.tsx:33-36`; 082 `OEEDashboard.tsx:468-479`; 098 `CommandPaletteAdvanced.tsx:96`; 149 `client.ts:37-40`; 279 todos os `computeSla(` passam overrides; 209 `src/test/externalDbBridgePolicy.test.ts:27`). Ressalva geral: quase todas as `[x]` "Já implementado no main" (commits 3b506f67, 1e87b7c6) registram só `tsc`/`vitest`, não a verificação funcional que o plano pede (navegador/request) — o próprio 030/014 admite que o banco de produção não responde.

### Inverso: entregue na main e ainda `[ ]` (rastreador atrasado)
- **056** verificada: `user_roles`/`audit_log` já fora de `ALLOWED_TABLES` (`supabase/functions/external-db-bridge/policy.ts:19-33`) e teste trava (`src/test/externalDbBridgePolicy.test.ts:27`) — segue `[ ]`.
- **237** verificada (`jobsService.update(..., { expectedUpdatedAt })`, `jobsService.ts:197,217`) — segue `[ ]`.
- Segundo mensagens de commit na main, NÃO VERIFICADO em código: 102, 110, 111, 121, 166-169, 179, 183, 193, 196, 197, 271-274, 282, 283 (+112 parcial: "10/10" ainda em `OEEDashboard.tsx:436`, `SecurityDashboard.tsx:76`, `MachineComparisonPage.tsx:148`). Três PRs abertas tentam marcar isso (#477, #482, #486) e conflitam entre si.

### `[ ]` por onda
| Onda | Aprovação do dono | Livres (executáveis sem o dono) |
|---|---|---|
| 1 | 53: 007-010, 012, 013, 017-020, 024-026, 029, 031, 033-035, 056-058, 086-091, 116, 147, 154-165, 218-223, 231, 234-236, 287, 288 | 0 |
| 2 | 10: 062, 063, 127, 138, 140, 200-204 | 5: 123, 124, 125, 255, 256 |
| 3 | 18: 092, 093, 101, 105, 106, 108, 130, 134, 205-207, 224-230 | 5: 064, 065, 071, 126, 179 |
| 4 | 1: 132 | 16: 074, 085, 170, 172-176, 193, 196-198, 282-285 |
| 5 | 1: 103 | 13: 080, 102, 128, 129, 133, 136, 166-169, 237, 294, 295 |
| 6 | 11: 104, 150-152, 184-190 | 4: 178, 180, 181, 183 |
| 7 | 0 | 7: 110-112, 271-274 |
| 8 | 22: 094, 107, 115, 141, 153, 182, 208, 214, 238-247, 258, 297-299 | 19: 109, 114, 121, 210, 212, 213, 216, 217, 248-254, 290, 291, 293, 300 |
| **Total** | **116** | **69** |

49 das etapas "dono" já têm migration escrita, parada nas PRs #450/#493 (ver b).

## (b) PRs

Abertas: **41** (37 de `adm01-debug`/copilot+claude, 4 dependabot). Fechadas sem merge: **70** no total, 26 desde 28/11.

### Achado crítico de processo: migrations aplicadas em produção fora da main
`origin/contexto:docs/contexto/supabase/migrations.md` tem 5 versões que **não existem na main**: `20261130090000` (PR fechado #344), `20261130091000` (PR fechado #345), `20261202144500` (#470 aberta, também em #450/#493), `20261203120000` e `20261203140000` (só em #450/#493). DDL aplicado de branch não mergeada — contra `banco.md` — e repete o problema da etapa 001. Além disso, o `deploy.yml` da main falha **8 vezes seguidas** desde 04/12 04:17 (último sucesso 02/12 18:58, `498672fa`) em "Validate Supabase Target": `failed to connect to postgres ... Connection terminated unexpectedly` (run 47441604490). Pendente de deploy: só a refatoração do `external-db-bridge` (`3cd00cbd`). `db-backup.yml` também falhou em 04/12.
Colisão de versão: `20261204010000` usada por `f029_retencao_error_logs` (#450/#493) e `jobs_external_ref_imutavel` (#451).

### Abertas agrupadas
**Duplicadas / substituídas (fechar uma do par):**
- #450 ⟷ #493 — mesmo título "recuperar trabalho não mergeado de 22 branches"; #493 (225 arq., 98 commits, 54 migrations novas) refaz #450 (246 arq., `dirty`). Mesmas 54 migrations. Megapr misturando ~49 DDLs de etapas "dono" + front + CI → item 8, não mergeável como está.
- #466 ⟷ #479 ⟷ #491 — busca global/ações rápidas (etapa 217); #479 é só merge da main na #466; #491 refaz. **Conflita** com a main, que apagou `GlobalSearch.tsx` em `cb2429be` (#472).
- #460 ⟷ #468 ⟷ #489 ⟷ #475 — botões sem ação (084/171/assistente/gêmeo). **Conflita em direção** com a main (#442 / a9594c30 já resolveu 084 e 171 **removendo** os botões; estas PRs implementam ação). #489 (100 arq., 71k linhas) engloba #468. Decisão de produto.
- #463 (100% idêntica à main: 2/2 arquivos) e #483 — telemetria/Web Vitals (etapa 075), já entregue por #442. **Já na main / redundantes.**
- #464 e #484 — menu Logística/Simulação/Status (etapa 099), já na main (`sidebarNavConfig.ts:68,96,112`); #484 inclusive troca `STAFF_ONLY` por lista própria (regressão).
- #477 ⟷ #482 ⟷ #486 — três PRs só no `05-PROGRESSO.md`, todas `dirty`.
- #438 (draft, 125 commits atrás) ⟷ main #473 (gate sem esperar E2E) — **já na main**; #492 é complemento de 1 linha.
- #455 ⟷ #414 (date-fns 4) e #456 ⟷ #413 (react-helmet 3) — copilot substitui dependabot; branch sem PR `copilot/chore-minorpatch-261204-1500` substitui #426.
- #437 (RLS por comando, 155-165) ⟷ migrations f154-f165 dentro de #450/#493.
- #471 — 14/19 arquivos já idênticos na main (bridge via #478); sobra calendário + e2e; branch sem PR `copilot/e2e-titulo-unico-261204` é superset.

**Paradas:** #438 (02/12, draft), #437 (02/12, aguardando dono — DDL), #413/#414/#420/#426 (dependabot desde 30/11–01/12). As demais foram criadas/atualizadas em 04–05/12 em lote, quase todas `behind`/`dirty` (12 `dirty`, 26 `behind`, 2 `blocked`).

**Prontas para revisão (escopo isolado, sem equivalente na main; só `behind`):** #465 (override cross-spawn), #458 (testes de estoque, +120 linhas), #457 (Bitrix: todas as páginas), #462 (Bitrix: teto por IP), #474 (erro em BI/produtividade 166-168), #476 (drilldown KPI 172), #480 (erro no painel de manutenção 295), #481 (cron-health a cada 5 min 178), #487 (estado vazio 110), #469 (testes SQL de OS), #459 (importação CSV; parte SPC já na main via `000ad7f1`), #488 (títulos "10/10" — ainda existem na main, mas `dirty`). DDL que exige o dono (item 8): #470 (heif — já aplicada em prod, merge só regulariza a órfã), #461, #451 (colisão de versão), #437.

### Fechadas sem merge relevantes (desde 28/11)
Conteúdo depois chegou à main por outro caminho: #448→#467, #441→`64f08afd`/`493a3d52`, #425→#424, #404→`4c822eba`, #398/#432→`c60df1a1`, #428/#430/#433/#434/#435 (merge "lote-consolidado" `498672fa`), #410→#418, #340→#431. Etapa 021 teve **5 PRs** (#344, #385, #392, #393, #408) — retrabalho; #344/#345 deixaram migration órfã em produção.

## (c) Branches remotas

110 heads: 65 `claude/*`, 38 `copilot/*`, 4 dependabot, `main`, `contexto`, `computador_local`.
- **47 sem commit exclusivo** (`git cherry` vazio): 40 sem PR + 7 com PR → integradas; podem ser apagadas.
- **62 com commit exclusivo** (excluindo `contexto`): 48 com PR (41 abertas + 7 fechadas) e **13 sem PR**:
  - 10 `claude/*` de 02/12 (`test-teste-gatilho-auditoria-os`, `test-teste-excluir-os-com-producao`, `feat-hooks-orfaos-admin-e-spc`, `feat-apoio-busca-e-acoes`, `fix-teto-webhook-crm`, `fix-crm-importa-todas-as-paginas`, `fix-varre-botoes-sem-acao`, `fix-telemetria-sem-kpi-fixo`, `fix-telas-so-por-url`, `fix-balde-aceita-heif`) — são as "22 branches" que as PRs `recupera-*` (#457-#471) e #450/#493 reempacotam; trabalho triplicado.
  - 3 `copilot/*` de 04/12: `e2e-titulo-unico-261204` (4 commits, superset de #471), `fix-botoes-com-acao-261204-2140` (2, ≈#468), `chore-minorpatch-261204-1500` (2, substitui #426).
- Fechadas com commit exclusivo: #448, #441, #425, #404, #398 (conteúdo na main por squash/outra PR) e #344/#345 (migrations órfãs aplicadas em produção).

## Auditoria 2026-11-28 (auditoria-tecnica-10-10) — achados ausentes do BALANCO e ainda abertos
O BALANCO não cita este documento (0 ocorrências de `auditoria-tecnica-10-10`).
- **R3** — renomear usuário/operador falha: `audit_profile_change` grava `previous_data/new_data/changed_by` em `operator_status_audit`, que só tem `id, operator_id, operator_name, action, performed_by, performed_by_name, reason, created_at` (`origin/contexto:.../functions/public/audit_profile_change__12ae32cb1ec02d01.sql:8`; `tables/public/operator_status_audit.md`). Trigger ativo (`triggers.md:68`). Também ausente do 04-PLANO.
- **R5** — saída de estoque com quantidade negativa aumenta o estoque: input sem `min` (`InventoryCard.tsx:192`), checagem só `> current_stock` (`:48`, `useInventory.ts:159`), trigger `validate_stock_before_movement` só trata `< 0` como saída.
- **R2** — curingas `https://fast-*-gravacoes-v2.vercel.app/**` seguem na `uri_allow_list` (`auth.md:291`); a etapa 005 `[~]` registra os curingas como intencionais ("previews"), sem tratar o risco de tomada de conta.
- **R8** — `snapshot_cron_health` não lê `net._http_response` (0 ocorrências) → cron HTTP com 401 aparece "succeeded".
- **R9** — `deploy.yml` sem `environment:` protegido para aplicar DDL em produção.
- **R10** — CI/E2E usam o banco de produção (`ci.yml:473-478`).
- **R12** — repo público + `contexto.yml` publicando o mapa do banco a cada 30 min (`contexto.yml:46`).
- Sessão sem expiração (`sessions_inactivity_timeout:0`, `sessions_timebox:0`, `auth.md`).
- Escalada de papel: policy "Staff can update non-privileged roles" segue em `user_roles` (`policies.md`).
- `useABCMutations.ts:38` apaga custos sem checar erro antes de reinserir.
Fechados desde então: R6 (`auto-promote-jobs` ordena por `created_at`, `index.ts:165-175`), R7 (26 tabelas publicadas, `realtime.md`). R1 parcial (`db-backup.yml` diário com restore-test; falhou em 04/12).

---

## Verificação adversarial (39 afirmações)

- **CONFIRMADO** — 1. rls-regression sempre passa por falta de pipefail (ci.yml:594) e o quality-gate procura rls-regression.out em outro job onde o arquivo não existe (~634) — ci.yml:594 `run: node scripts/rls-regression.mjs 2>&1 | tee rls-regression.out`, sem `shell:` no step e sem `defaults:` no arquivo (grep por shell/defaults vazio). O shell padrão do Actions é `bash -e {0}`, sem pipefail, então o exit code que vale é o do `tee` (0). O quality-gate (ci.yml:600-611) é outro job, sem checkout nem download de artifact, e ci.yml:634 testa `[ -f rls-regression.out ]`, que é sempre falso ali. Por isso a lógica DB_DOWN nunca dispara. Ressalva: o job ainda pode falhar no step de pré-requisitos (`exit 1` quando faltam secrets, ci.yml:~583). 'Sempre passa' vale para o step do teste em si.
- **CONFIRMADO** — 2. deploy.yml aplica migrations em produção sem esperar o Quality Gate e sem environment: com revisor — deploy.yml:3-6 dispara em `on: push: branches: [main]` (e workflow_dispatch), sem workflow_run ligado ao CI. apply-migrations (deploy.yml:151-174) tem `needs: [security-scan, test, validate-supabase]` e `if: github.ref == 'refs/heads/main'`, sem chave `environment:`, e roda `supabase db push --include-all --yes`. Ressalva: o próprio deploy.yml roda gates internos antes (audit-gate, trufflehog, testes unitários e dry-run do db push), mas não espera o Quality Gate do ci.yml.
- **CONFIRMADO** — 3. deploy.yml na main falhou várias vezes seguidas desde 04/12 com 'failed to connect to postgres'; último sucesso em 02/12 — Via gh api, runs de deploy.yml na main: 8 falhas seguidas em 2026-12-04 (47265482097 às 04:17Z até 47441604490 às 22:49Z, este no head a9594c30). Último sucesso: 46945830667 em 2026-12-02T18:58Z. O job que falha é 'Validate Supabase Target (dry-run)', e os logs dos jobs 145425279199 e 144816883711 trazem `failed to connect to postgres: failed to connect to host=aws-0-ca-central-1.pooler.supabase.com ... Connection terminated unexpectedly`. Com isso apply-migrations e deploy de functions não rodam.
- **CONFIRMADO** — 4. Testes Deno das edge functions no CI só cobrem supabase/functions/_shared (ci.yml:~220) — ci.yml:220 `deno test ... supabase/functions/_shared/*.test.ts`. Existem 4 testes fora de _shared que nenhum workflow executa: auto-promote-jobs/index.test.ts, technical-assistant/index.test.ts, tpm-notifications/index.test.ts e webhook-handler/index.test.ts (grep em .github/workflows sem outra ocorrência; o vitest.config.ts:34 exclui `**/supabase/functions/**`). Ressalva: o `deno check` (ci.yml:205-213) faz type-check do index.ts de todas as functions, mas sem executar testes.
- **CONFIRMADO** — 1. Produção tem migrations que NÃO estão na main: 20261130090000, 20261130091000, 20261202144500, 20261203120000, 20261203140000 — origin/contexto:docs/contexto/supabase/migrations.md:289-294 lista as 5 versões como aplicadas (evidencia_guarda_caminho, limites_dos_baldes_de_arquivo, baldes_aceitam_image_heif, remove_sobrecarga_verify_audit_chain, publicar_password_reset_requests). Em `git ls-tree origin/main supabase/migrations/` nenhuma delas existe, nem com outro número de versão. Desse bloco só a 20261130092000 (realtime_republish_tabelas) está na main. As 5 só aparecem nos arquivos das PRs abertas #450 e #493.
- **CONFIRMADO** — 2. A versão 20261204010000 é usada por duas migrations diferentes em PRs distintas (#451 e #450/#493) — PR #451 (aberta, branch copilot/fix-external-ref-imutavel-261204-0530) traz supabase/migrations/20261204010000_jobs_external_ref_imutavel.sql. As PRs #450 e #493 (abertas) trazem supabase/migrations/20261204010000_f029_retencao_error_logs.sql. Fonte: gh api .../pulls/{n}/files --paginate.
- **CONFIRMADO** — 3. Etapa 023: o bucket technical-documents em produção aceita só imagem e PDF (sem .doc/.docx), mas DocumentUploadModal.tsx:~114 oferece .doc/.docx e 05-PROGRESSO diz que aceita — origin/contexto:docs/contexto/supabase/storage.md:9 mostra technical-documents com limite de 20 MB e tipos jpeg/png/webp/heic/heif/pdf, sem nenhum tipo Word. A 20261129260000_etapa023 incluía o mime do .docx, mas a 20261130091000_limites_dos_baldes_de_arquivo (posterior) regravou allowed_mime_types só com imagens + application/pdf. src/components/documents/DocumentUploadModal.tsx:114 tem accept=".pdf,.doc,.docx,.png,.jpg,.jpeg" e a linha 144 anuncia 'máx. 50MB', acima do limite real de 20 MB. docs/qa/05-PROGRESSO.md:35 diz 'incluindo .doc/.docx conforme o accept da tela'.
- **CONFIRMADO** — 4. Etapa 276: o PostgREST de produção tem max_rows=1000 e a exportação corta em 1000 linhas sem avisar — origin/contexto:docs/contexto/supabase/project-config.md:9 e :69 mostram max_rows = 1000. supabase/functions/excel-export/index.ts:89-93 usa EXPORT_ROW_LIMIT = 20000 em .limit() via adminClient (PostgREST). O max_rows do PostgREST limita a resposta a 1000 linhas mesmo com service_role, e o CSV é montado sem count nem aviso de truncamento (linhas 109-137). Por isso a análise de docs/qa/05-PROGRESSO.md:170/542, que conta com 20000, ignora esse teto. Ressalva: a função não tem chamador no front (grep 'excel-export' em src/ vazio), então hoje o corte não afeta ninguém. Não testei com request real.
- **CONFIRMADO** — 12 funções SQL SECURITY DEFINER continuam executáveis pelo papel anon porque as migrations de correção revogaram de PUBLIC/papel errado (ex.: 20261122120000_f010_rpc_record_defect_atomic.sql). — O mecanismo se confirma. Em supabase/migrations/20261122120000_f010_rpc_record_defect_atomic.sql:151-155 há `revoke all ... from public` seguido de `grant execute ... to authenticated`, sem revoke de anon. O anon recebe EXECUTE direto pelos default privileges (grants.md: `public | postgres | functions | ... anon=X/postgres`), por isso continua com acesso. Em origin/contexto functions.md, record_packaging_defect (linha do snapshot) e assign_packaging_task (l.32) aparecem com security definer=sim e EXECUTE 'anon, authenticated, service_role'. A contagem, porém, não bate exatamente: são 13 SECURITY DEFINER não-trigger executáveis por anon (41 contando funções de trigger, de 66 SECDEF no total). As 13 são: app_private.has_role, assign_packaging_task, check_and_notify_kpi_alert, get_public_tracking, get_user_role, has_any_active_role, has_permission, increment_sheet_view_count, is_staff, record_packaging_defect, rollup_cron_p95_daily, snapshot_cron_health e update_shipment_status. Tirando get_public_tracking, que é anon por design (página pública de rastreio), ficam as 12.
- **CONFIRMADO** — O papel anon tem GRANT de DELETE/UPDATE em todas as tabelas public (grants.md ~457-459) e default privileges dão isso a tabelas novas. — Em grants.md (origin/contexto), todas as linhas `public.* | anon` da seção 'Tabelas e views' trazem 'DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE'. Um grep por linhas anon de public sem DELETE/UPDATE não retornou nada, e nenhum objeto public ficou sem linha anon (só storage.bucket_lifecycle_states e storage.lifecycle_abandoned_artifacts estão sem anon). Na seção 'Default privileges (aplicam-se a objetos NOVOS)', as linhas 457 e 459 trazem `public | postgres | tables | ... anon=arwdDxtm/postgres` (o mesmo vale para o owner supabase_admin). Também há TRUNCATE para anon, o que piora o quadro, porque TRUNCATE não passa por RLS.
- **CONFIRMADO** — Cinco funções privilegiadas sem search_path fixo (lint de severidade alta) — confira lints.md. — lints.md (origin/contexto) tem exatamente 5 linhas 'ALTA | secdef_mutable_search_path': app_private.runtime_config_get(p_key text), public.auto_reassign_stale_packaging_tasks(), public.notify_loss_risk(), public.trigger_auto_promotion() e public.trigger_send_tpm_email(), todas descritas como 'SECURITY DEFINER sem SET search_path'.
- **CONFIRMADO** — is_staff() não verifica se o papel está ativo. — Corpo em origin/contexto:docs/contexto/supabase/functions/public/is_staff__12ae32cb1ec02d01.sql: `SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role IN ('coordinator','manager','admin'))`, sem filtro `is_active`. Para comparar, has_any_active_role() filtra `AND is_active = true`, o que mostra que a coluna existe. Agravante: is_staff é SECURITY DEFINER e tem EXECUTE para anon (functions.md l.75).
- **CONFIRMADO** — approve_maintenance_record aceita o aprovador vindo da tela e não confere auth.uid() — useTPMApprovalMutations.ts:63 e :165 passam `p_approver_id: data.approver_id`, valor vindo do cliente. No snapshot functions/public/approve_maintenance_record__5db177f44d48f661.sql o corpo faz `SET approver_id = p_approver_id` WHERE status='completed', sem nenhuma referência a auth.uid() nem checagem de papel. A função é SECURITY INVOKER (functions.md:29, coluna secdef='não') e tem EXECUTE para anon/authenticated. Então só a RLS de maintenance_records limita quem pode chamar: a policy 'Owner or elevated can update' aceita `performed_by = auth.uid()`, o que deixa o próprio executor aprovar o seu registro gravando qualquer approver_id.
- **CONFIRMADO** — Transição de status de OS só é validada no front; não há trigger no banco validando a transição — Os triggers de public.jobs no snapshot (functions.md) são: audit_jobs, on_job_finished_promote, tr_audit_job_changes, tr_audit_job_status, trg_job_cancelled_hold_packaging, trg_on_job_finished_create_packaging_task, trg_validate_job_cancel_reason, trg_validate_job_delete_allowed, trg_validate_job_rework_depth, trigger_check_job_overlap, trigger_log_job_status_change e update_jobs_updated_at. Nenhum compara OLD.status com NEW.status para barrar uma transição. log_job_status_change e audit_job_status_change só registram a mudança. validate_job_cancel_reason só exige cancel_reason quando o status é 'cancelled'. check_job_overlap só verifica conflito de agenda. Ressalva: isso vem do snapshot da branch contexto; o banco ao vivo não foi consultado.
- **CONFIRMADO** — Policy 'Operators can update jobs on assigned machines' deixa o operador alterar qualquer coluna da OS — policies.md:97: UPDATE com USING `has_role(operator) AND machine_id IN (operator_machines do auth.uid())` e coluna WITH CHECK vazia. Sem WITH CHECK, o Postgres reaplica a mesma condição do USING, então o machine_id só precisa continuar sendo uma máquina atribuída ao operador. grants.md:125 dá UPDATE em public.jobs para authenticated no nível da tabela, sem grant por coluna, e nenhum trigger de jobs restringe colunas por papel. Ressalvas: o operador pode mover a OS só para outra máquina atribuída a ele, e os triggers de cancel_reason, overlap e rework continuam valendo.
- **CONFIRMADO** — 'Salvar Parcial' do PreProductionChecklist.tsx (~72-76) inicia a produção, burlando o checklist — PreProductionChecklist.tsx: o botão chama handleSubmit com o rótulo `allChecked ? 'Confirmar Checklist' : 'Salvar Parcial'` e fica desabilitado apenas durante o envio (disabled={isSubmitting}). handleSubmit grava completed_at como null quando o checklist está incompleto (linha 72) e chama onComplete?.() mesmo assim (linha 76). PreProductionChecklistModal.tsx repassa esse onComplete para onComplete(jobId). OperatorView.tsx:72-76 (handleChecklistComplete) então executa `updateStatus.mutateAsync({ status: 'production' })` sem checar se o checklist foi completado. E, pelo item 2, o banco também não barra essa transição.
- **CONFIRMADO** — ProductionPhotos.tsx:~80,93 usa o valor gravado (agora caminho de storage, não URL) direto como src, então as fotos de produção não abrem. — ProductionPhotos.tsx:80 `src={photo}` e :93 `src={photos[selectedPhotoIndex ?? index]}`, sem resolver URL. ProductionRegistrationModal.tsx:162-163 grava `upload.path` (uploadOwnedFile). storage.ts:23 diz que quem persiste guarda o path e resolve a URL na hora de exibir. storage.md do snapshot: bucket production-photos com público=não. Quem chama (JobDetailsModal.tsx:540, LotDetailsModal.tsx:86, PublicTrackingPage.tsx:295) passa o array cru. Linhas antigas que ainda guardem URL completa podem abrir. Não consegui ver os valores no banco ao vivo: execute_sql deu permissão negada.
- **CONFIRMADO** — Rastreio público (get_public_tracking) aceita número de pedido sequencial sem segundo fator e devolve fotos de produção a anônimo. — No snapshot, get_public_tracking é SECURITY DEFINER com EXECUTE para anon (functions.md:61). O WHERE aceita só `f.order_number = p_order_number`, sem outro fator, e o retorno inclui 'production_photos'. PublicTrackingPage.tsx:101 chama a função passando só p_order_number. Ressalva: jobs.order_number é text UNIQUE sem default ou sequence (tables/public/jobs.md:20,61). Que o número seja sequencial/adivinhável sai só do padrão 'OS-001' visto nos testes, sem verificação no banco. Além disso, as fotos voltam como caminhos de um bucket privado, então o anônimo recebe o caminho e não a imagem.
- **CONFIRMADO** — Resgate de prêmio da gamificação só confere saldo no navegador (useGamification.ts:~217-245). — useGamification.ts:216-245: calcula earned/spent e o estoque no cliente e depois faz insert direto em reward_redemptions. A única policy de INSERT exige só `auth.uid() = user_id` (policies.md:212). reward_redemptions.md do snapshot mostra 'Triggers: _nenhum_'. Não há RPC nem validação no servidor.
- **CONFIRMADO** — calculate-rankings não tem cron e operator_rankings tem 0 linhas. — cron.md (snapshot) lista os jobs 3, 7, 9, 12, 13, 22, 35, 39, 40 e 41. Nenhum se chama rankings, e os que usam net.http_post são auto-promote, cron-alert-email, health-monitor e metrics-collector (o command fica oculto no snapshot). A edge function calculate-rankings está ACTIVE (edge-functions.md:12). stats.md:76 dá `public.operator_rankings | 0` linhas (valor aproximado). Não consegui confirmar ao vivo: execute_sql deu permissão negada.
- **CONFIRMADO** — record_failure (lockout) pode ser chamado com o e-mail de qualquer funcionário e trava a conta dele. — supabase/functions/check-login-lockout/index.ts:323-339 só exige prova de posse da sessão no action=record_success; record_failure (442-486) aceita qualquer e-mail do body e trava em 5 falhas (MAX_FAILED_ATTEMPTS=5, l.10; locked_until em 452-457). verify_jwt=true (config.toml:49-50) é satisfeito pela anon key pública. Limites: rate limit 30/min por IP (l.162-169), anti-flood por IP >20 (l.436) e lock do IP em 10 falhas (l.502). Isso atrasa o ataque, mas não o impede: um IP consegue travar cerca de 2 contas antes de ser bloqueado, e com IPs diferentes trava qualquer conta.
- **CONFIRMADO** — disable_signup=false no Auth de produção (auth.md). — origin/contexto docs/contexto/supabase/auth.md:13 diz "signup desabilitado | não", e a l.29 tem "disable_signup": false.
- **CONFIRMADO** — F-002 (reset de senha) está marcado resolvido mas o fluxo não fecha: sem SMTP próprio (limite 2 e-mails/h) e o link não leva a /reset-password. — docs/pendencias/F-002-*.md: status resolvida. Em auth.md: smtp_host/smtp_user null (l.284-290) e rate_limit_email_sent: 2 (l.239). O fluxo real passa por AuthPage.tsx:167, que grava em password_reset_requests, e depois pelo gestor via edge approve-password-reset. Essa edge usa APP_URL = env || 'https://fastgravacoes.com.br' (index.ts:9), e APP_URL não está entre os secrets (edge-functions.md). Como a origem do admin (*.vercel.app) difere da de APP_URL, o redirect cai em https://fastgravacoes.com.br/reset-password (l.133-143). Esse endereço não está no uri_allow_list (auth.md:291), então o Supabase manda para o site_url, a raiz https://fast-gravacoes-v2-juca1.vercel.app/, e não para /reset-password. A rota /reset-password existe (AppRoutes.tsx:190), mas o link não chega a ela.
- **REFUTADO** — F-007 (PermissionManager) marcado resolvido mas só a rota /energy consome as permissões configuradas (AppRoutes.tsx:~239). — O "só" é falso. Entre as rotas, de fato só /energy usa requiredPermission="energy:read" (AppRoutes.tsx:239). Mas há outros consumidores de role_permissions: src/pages/InventoryPage.tsx:49-50 usa hasPermission('inventory:adjust'), src/pages/DigitalTwin.tsx:25-26 usa hasPermission('energy:read'), e no RLS has_permission('energy:read') protege energy_alerts, energy_consumption e energy_targets (policies.md). O fundo da afirmação procede: na prática só energy:read e inventory:adjust são consumidos, e as demais permissões configuradas não têm efeito. A afirmação literal, porém, está errada.
- **CONFIRMADO** — F-016 (troca de papel/edição de perfil) marcado resolvido mas editar perfil de outro usuário falha; "Excluir"/"Convidar" usuário mostram sucesso sem efeito. — Confirmado com uma ressalva no Convidar. Editar perfil de outro usuário: as policies UPDATE de profiles são só auth.uid()=id (policies.md), e UserManagement.tsx:107-115 lança o erro 'permite editar apenas seus proprios dados'. Excluir: profiles não tem policy de DELETE (policies.md), então o delete afeta 0 linhas sem erro, e UserManagement.tsx:186-194 mostra toast.success('Usuário removido com sucesso!'). Convidar: supabase.auth.admin.inviteUserByEmail no browser (l.207) falha sem service_role, e o onError (l.222-225) mostra toast.info 'requer configuração adicional' e fecha o modal. Não é toast de sucesso, mas também não tem efeito. Extra: user_roles tem policies RESTRICTIVE que exigem AAL2 em INSERT e DELETE, então a troca de papel (delete+insert) falha para admin sem MFA.
- **CONFIRMADO** — Auditoria 28/11 R3: renomear usuário falha porque audit_profile_change grava em colunas inexistentes de operator_status_audit. — Snapshot functions/public/audit_profile_change: INSERT INTO operator_status_audit (operator_id, previous_data, new_data, changed_by, reason), disparado quando full_name/avatar_url muda. tables/public/operator_status_audit.md tem só id, operator_id, operator_name, action (NOT NULL, CHECK activated/deactivated/removed), performed_by (NOT NULL), performed_by_name, reason, created_at. previous_data/new_data/changed_by não existem. O trigger tr_audit_profile_change é AFTER UPDATE e está enabled em profiles (profiles.md:128), então o UPDATE do nome dá erro e é desfeito.
- **CONFIRMADO** — Auditoria 28/11 R5: saída de estoque com quantidade negativa aumenta o estoque. — inventory_movements.quantity é numeric NOT NULL e a tabela não tem CHECK (a única constraint listada é a FK item_id). Com type='OUT' e quantity=-5: validate_inventory_stock só barra se current_stock < -5, o que nunca acontece; validate_stock_before_movement só barra se current_stock < 5. Depois, update_inventory_stock (AFTER INSERT) faz current_stock = current_stock - NEW.quantity, ou seja, +5. A policy de INSERT exige só has_any_active_role() AND user_id = auth.uid(). Comportamento deduzido do código do snapshot, não executado.
- **CONFIRMADO** — Auditoria 28/11 R2: uri_allow_list do Auth mantém curingas fast-*-gravacoes-v2.vercel.app (risco de tomada de conta por link de recuperação). — auth.md:291 do snapshot: uri_allow_list contém https://fast-*-gravacoes-v2.vercel.app e /**, além de https://fast-*-gravacoes-v2-juca1.vercel.app e /**. Esses curingas aceitam qualquer subdomínio *.vercel.app que case com o padrão, inclusive de outra conta Vercel. O risco de tomada de conta é inferência da auditoria e não foi testado aqui.
- **CONFIRMADO** — Policy "Staff can update non-privileged roles" permite escalada de papel. — policies.md:325 / user_roles.md: UPDATE com USING e WITH CHECK = admin OR ((coordinator OR manager) AND role NOT IN (admin, manager)). Os valores do enum app_role são coordinator, operator, manager e admin (types.ts:6250). Um coordinator pode mudar a linha de um operator para role='coordinator', ou trocar o user_id. Isso fura a policy específica 'Coordinators can manage operator roles' (role = 'operator'), porque policies permissivas são combinadas com OR. A escalada fica limitada ao nível coordinator; não dá para chegar a admin ou manager. A policy restritiva 'AAL2 required for user_roles updates' exige MFA, mas não impede. O trigger log_role_changes só registra a mudança, não bloqueia.
- **CONFIRMADO** — logger.ts grava logs sem user_id e a policy só deixa ler os próprios, logo ninguém lê; dedup de 60s só agrupa repetições dentro do flush de ~2s — Correção de nome: a tabela é error_logs, não app_logs (src/lib/logger.ts:115, insert em 'error_logs'). O resto procede. A linha montada em enqueuePersist (logger.ts:~152-164) não tem user_id. A coluna user_id não tem default (migration 20260508180707) e triggers.md não cita trigger em error_logs. A única policy de SELECT é auth.uid() = user_id (policies.md:71), então pelo cliente nenhuma linha é legível; só service_role lê. Dedup: logger.ts:76 só soma se a linha ainda está em persistQueue, e flushLogs esvazia a fila (logger.ts:109) após 2s (FLUSH_DEBOUNCE_MS, :46) ou com 25 itens (:47). Na prática a janela de 60s (:57) vale só até o flush.
- **CONFIRMADO** — Rota /documents não tem trava de papel (AppRoutes.tsx:~249) — src/routes/AppRoutes.tsx:249 tem <ProtectedPage ...><DocumentsPage/> sem allowedRoles (as linhas 243-244 vizinhas têm). src/pages/DocumentsPage.tsx também não verifica papel.
- **CONFIRMADO** — VoiceCommands.tsx:~201 responde sempre '8 jobs em produção' — src/components/voice/VoiceCommands.tsx:~201: responseText = `No momento temos 8 jobs em produção ativa.` está fixo no código, sem consulta. (Na linha ~192, 'eficiência da máquina' também responde 92% fixo.)
- **CONFIRMADO** — ChatMessage.tsx:~85 mostra alerta 'Bypass autorizado' quando a resposta contém '800 mm/s' — src/components/technical-assistant/ChatMessage.tsx:~85: {content.includes('800 mm/s') && <SafetyAlert ... onConfirm={() => toast.success("Bypass autorizado")} />}. Precisão: o alerta é o SafetyAlert, e o toast 'Bypass autorizado' só aparece ao clicar em confirmar.
- **CONFIRMADO** — manifest.json:~71 tem atalho para /jobs, rota que não existe — public/manifest.json:70-71 tem o atalho "name": "Jobs", "url": "/jobs". Em src/routes/AppRoutes.tsx não há path="/jobs" nem redirect para ele, então cai no catch-all path="*" → NotFound (AppRoutes.tsx:273).
- **CONFIRMADO** — 1. Desfazer movimento mostra sucesso com 0 linhas; transferência por operador grava movimento sem mover item; transferência não atômica (useInventory.ts:~184-237) — useInventory.ts:184-193: delete().eq('id') sem .select()/checagem de contagem, toast 'Movimentação desfeita'. Policy DELETE de inventory_movements (policies.md:85) exige user_id = auth.uid(): apagar movimento de outro usuário afeta 0 linhas e ainda mostra sucesso (só nesse caso). Transferência :203-225: UPDATE em inventory_items, depois INSERT em inventory_movements, em 2 requisições sem RPC/transação (não atômica). O UPDATE só é permitido a admin/manager/coordinator (policies.md:84); o INSERT, a qualquer papel ativo (:86). Com operador, o UPDATE afeta 0 linhas sem erro e o movimento TRANSFER é gravado mesmo assim. O trigger update_inventory_stock só trata IN/OUT/ADJUST e não move a localização. WarehouseMap (InventoryPage.tsx:244) não é condicionado a canManageItems.
- **CONFIRMADO** — 2. useJobInventoryCheck.ts:~14-35 trata material como disponível quando a consulta falha — useJobInventoryCheck.ts:14-28 desestrutura só { data } (o error é ignorado) nas consultas de technical_sheets e technical_sheet_materials. Se a consulta falha, data=null e retorna []. A disponibilidade começa com isAvailable: true (:35-36) e nada a muda, então o material é tratado como disponível.
- **CONFIRMADO** — 3. Excel do OEE diz sucesso e não gera arquivo (useOEE.ts:~533) — useOEE.ts:533-536: downloadReport só chama logger.debug ('Basic implementation'). OEEDashboard.tsx:207-218: para 'excel' chama downloadReport(reportFormat) e em seguida toast.success('Relatório exportado com sucesso!'). CSV e PDF têm exportadores reais; Excel não gera arquivo.
- **CONFIRMADO** — 4. OEE mostra 100% quando não há dado (oeeCalculations.ts:~68) — oeeCalculations.ts:54-68: availability, performance e quality valem 100 sem dados, e oee = finishedJobs.length > 0 ? ... : 100. useOEE.ts:413 usa calculateRealOEE(periodJobs) para o OEE geral sem guarda. OEEDashboard.tsx:255 só mostra estado vazio se data for nulo, o que só ocorre sem jobs/machines/techniques (useOEE.ts:195); com zero jobs finalizados o painel mostra 100%. MachineDetailsModal.tsx:141-145 tem guarda própria (hasFinishedJob), mas o painel principal não.
- **CONFIRMADO** — 5. Contador do sino só soma 1 de 4 tipos de notificação (useNotifications.ts:~118-128) embora etapa 286 esteja [x] — useNotifications.ts:118-142: unreadCount conta apenas push_notifications. Esse valor é o que aparece no sino e no menu (MainLayout.tsx:57/176-209, AppSidebar.tsx:49, MobileNavigation.tsx:289). O comentário em :144-145 lista 4 fontes (m-, p-, s-, push-). docs/qa/05-PROGRESSO.md:210 marca [x] 286, mas a correção cobriu só markAllAsRead. O plano (04-PLANO.md:5621-5626) exigia também a contagem batendo com AppSidebar:49. Ressalva: os resumos diários (s-) não têm estado de leitura por desenho, então a falha real é de 2 fontes (manutenção e predições) fora da contagem.
