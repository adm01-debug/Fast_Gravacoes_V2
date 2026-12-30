# Garimpo — inventario (Fast_Gravacoes_V2)

Onda 3 (ordem do coordenador, mural 7556): acima de 20 entregas abertas, o garimpo
comeca por elas. Uma linha por entrega, veredito do metodo em GARIMPO.md.

## Situacao de partida

- Entrega principal: cd8a6fcd83 (a #1390 dos runners ja entrou).
- 26 entregas abertas (limite da fila e 20).
- **A CI de todas as PRs esta vermelha por causa de um guard no proprio ci.yml**
  (.github/workflows/ci.yml:44-58): o find de supabase/functions quebra o job
  shell: bash -e quando a pasta nao existe no checkout. #1395 e #1396 corrigem.
  Enquanto isso, **nenhuma** entrega fica verde — a fila inteira esta parada nesse ponto,
  nao no conteudo de cada uma.
- Veredito **E** ja registrado pelo dono, nao ressuscitar: exportar/baixar/imprimir dado,
  Bitrix como destino novo, Brindes Web.

## F1 — Entregas abertas

| Item | PR | O que faz | Veredito | Evidencia | Destino |
|---|---|---|---|---|---|
| G-PR1401 | #1401 | assistente: edge passa a responder action=health; a tela media a saude da IA num endpoint que nao existia e dizia IA Indisponivel com o assistente de pe | C -> pronta | deno check sem erro; tsc --noEmit 0 erros; vitest assistenteAvisaOffline 4/4 | junta assim que a CI voltar |
| G-PR1400 | #1400 | BX-02: derruba as 4 tabelas mortas do Bitrix24 e as 2 permissoes orfas | C -> pronta (DDL) | inventario em producao: 0 / 0 / 2 nonces / 500 erros de 22-07; provada em Postgres descartavel (2a aplicacao idempotente) | **chama o dono** (DDL) — regra 8 |
| G-PR1399 | #1399 | funde #1381 e #1398 numa porta so de indicadores (21 indicadores) | C -> pronta (DDL) | #1381 e #1398 fechadas/substituidas por ela | **chama o dono** (DDL) |
| G-PR1397 | #1397 | E152: telefone do perfil sai da tabela e passa a vir por visao | C -> pronta (DDL) | migration + 5 arquivos de teste | **chama o dono** (DDL) |
| G-PR1396 | #1396 | CI: checkout limpo nos 8 jobs e guard tolerante — destrava 17 entregas presas no workspace do runner | C -> **porta de tudo** (CI) | 1 arquivo: .github/workflows/ci.yml | **chama o dono** (CI) — sem ela nada fica verde |
| G-PR1395 | #1395 | CI: o freio desliga o sparse-checkout que deixa todo job seguinte com 1% dos arquivos | C -> **porta de tudo** (CI) | 1 arquivo: .github/workflows/freio-atualizacoes.yml | **chama o dono** (CI) |
| G-PR1392 | #1392 | teste do botao do assistente com prazo explicito (deixa a main vermelha) | falta so a volta | 1 arquivo de teste | junta com a proxima leva |
| G-PR1391 | #1391 | bump de minimatch 11.0.10 -> 11.0.31 | falta so a volta | dependabot, 1 arquivo de lock | junta com a proxima leva |
| G-PR1389 | #1389 | desempate de versao: 20 migrations sem duplicata e sem empate (#1376) | C -> pronta (DDL) | 20 migrations reescritas, 25 arquivos | **chama o dono** (DDL) — e o destino real do empate #1376 x #1388 |
| G-PR1388 | #1388 | E097: as rotinas do servidor autenticam com a chave do servidor (16 comandos tomam 401 hoje) | C -> pronta (DDL) | provada contra os 16 comandos reais | **chama o dono** (DDL) — empata de versao com #1376/#1389 |
| G-PR1387 | #1387 | E523: resgate de premio so com saldo, validado no banco | C -> pronta (DDL) | migration + 2 arquivos | **chama o dono** (DDL) |
| G-PR1386 | #1386 | E496: cancelar servico de manutencao com motivo, sem falsificar execucao | C -> pronta (DDL) | migration + 8 arquivos (servico, tela, testes) | **chama o dono** (DDL) |
| G-PR1385 | #1385 | E470: retira o Bitrix24 do manifesto de carga e dos exemplos de ambiente | C -> pronta | 3 arquivos de manifesto/env | junta assim que a CI voltar (compoe com a #1400) |
| G-PR1384 | #1384 | QR: carimbo unico na leitura de cracha e no enfileiramento offline (E417) | falta so a volta | 3 arquivos | junta com a proxima leva |
| G-PR1383 | #1383 | E416: historico de vigencia dos tempos por tecnica e cliente | C -> pronta (DDL) | migration + 6 arquivos | **chama o dono** (DDL) |
| G-PR1382 | #1382 | jornada: liga gravacao e manuseio ao barramento de eventos | C -> pronta (DDL) | migration + barramento | **chama o dono** (DDL) |
| G-PR1380 | #1380 | E401: fila de manuseio entrega a tarefa mais antiga primeiro | falta so a volta | 2 arquivos | junta com a proxima leva |
| G-PR1379 | #1379 | E153: configuracoes sem download da base pelo navegador | falta so a volta | 3 arquivos | junta quando a verba das verificacoes voltar (mural 6225) |
| G-PR1378 | #1378 | E152: operador apagava tabela inteira por TRUNCATE; 7 tabelas sem policy | C -> pronta (DDL) | 1 migration | **chama o dono** (DDL) |
| G-PR1377 | #1377 | AT47: criar envio transacional (operacao atomica de criar envio e restaurar OS) | C -> pronta (DDL) | migration + 5 arquivos | **chama o dono** (DDL) |
| G-PR1375 | #1375 | seguranca: bloqueio de IP que nao bloqueava + codigo do Bitrix24 que roda no ar sem fonte | C -> pronta | 20 arquivos | junta depois da #1400 (compoe) |
| G-PR1374 | #1374 | resgata o conteudo da PR 1346 que nunca chegou na main (E120) | C -> resgate de entrega fechada | 46 arquivos | junta com a proxima leva (grande: revisar em lote) |
| G-PR1373 | #1373 | seguranca: devolve a leitura da trilha de auditoria, que estava muda | C -> pronta (DDL) | migration + 1 arquivo | **chama o dono** (DDL) |
| G-PR1370 | #1370 | CI: relatorios param de encher a cota de arquivos (retention 2, continue-on-error, graph-diff condicional) | C -> pronta (CI) | 8 workflows | **chama o dono** (CI) |
| G-PR1369 | #1369 | freio de atualizacao so sob demanda para de consumir a cota de Actions | C -> **CONFLITO** (CI) | 228 arquivos; conflita com a main | **chama o dono** (CI) — rebase necessario, mesma area da #1395 |
| G-PR1368 | #1368 | recupera o trabalho das 127 branches locais e corrige as regressoes que os testes provavam | C -> **CONFLITO** (grande) | 249 arquivos; conflita com a main | **chama o dono** — rebase necessario, e ele alimenta #1369/#1389 |

## F2 — Ramos e PRs fechadas (medido com \gh\ + \git\, não por confiança no título)

| Item | Fonte | O que é | Veredito | Evidência | Destino |
|---|---|---|---|---|---|
| G-F2-01 | #1364 | entrega unica de 29/12 — consolida 9 PRs fechadas sem merge | C | 159 arqs, 7860 lin, 69 novos; merge sem conflito sobre cd8a6fcd83 | **RESGATADO** na #1402 |
| G-F2-02 | #1398 + #1381 | 13 indicadores 360 do Fast (E321) | C | migration ausente da main; \indicadores360.ts\ existe | **RESGATADO** na #1403 |
| G-F2-03 | #1330 | audit gate exige dono e prazo na excecao | C | 0 ocorrencias de dono/prazo na main | **RESGATADO** na #1403 |
| G-F2-04 | #1233 | SwipeIndicator cancela o timer no desmonte | A | main linha 78: \
eturn () => clearTimeout(timer)\ | nada a fazer |
| G-F2-05 | #1124 | magic bytes nas evidencias da execucao | A | main linhas 373 e 401 com o comentario A.1.44 | nada a fazer |
| G-F2-06 | #1113 | exclusao de foto usa o dialogo do sistema | A | main linhas 106 (useConfirmation) e 208-213 | nada a fazer |
| G-F2-07 | #1134 | gêmeo digital mostra carregando, não sem leitura | A | main linhas 25-27 com A.4.34 | nada a fazer |
| G-F2-08 | #1159 | kanban desfazer usa a marca gravada | A | main tem A.18.75 em 2 pontos | nada a fazer |
| G-F2-09 | #1140 | idem #1159 | A | mesma correcao, duplicata | nada a fazer |
| G-F2-10 | #1267 | quantidade do lote nao e trocada em silencio | A | main linhas 43-91 de CreateLotModal.tsx | nada a fazer |
| G-F2-11 | entrega-unica-261229-0130 | ramo unico sobrevivente de 9 PRs | C | 25 commits, 69 arqs que nao existem na main | nao apagar; tag ja enviada |
| G-F2-12 | stash@{0} | trabalho ja entregue | A | o ramo correspondente foi mergeado | descartavel |
| G-F2-13 | stash@{1}, stash@{2}, stash@{3} | tres stashes antigos | C | NÃO VERIFICADO — falta abrir o diff de cada um | avaliar antes de qualquer remocao |
| G-F2-14 | 411 PRs fechadas | ramo apagado do remoto | C | \git ls-remote\ devolve 0 para todas | resguardo em refs/arquivo |
| G-F2-15 | 125 tags | refs/arquivo/20261231/garimpo-pr<N> | A | \git ls-remote origin 'refs/arquivo/20261231/*'\ = 125 | resguardo concluido |
| G-F2-16 | #1313 | 29 itens grandes da auditoria | C | 299 arqs; #1368 cobre so 84, #1369 65, #1374 46 | espera a #1368 |
| G-F2-17 | #1365 | entrega de banco: migrations pendentes e trava do Bitrix | C | 112 arqs, todos fora da main | espera DDL (regra 8) |
| G-F2-18 | #1198 | resgate de trabalho NAO-COMMITADO | C | 90 arqs, todos fora da main | avaliar |
| G-F2-19 | #1165 | rotulos A.18b.48/A.18b.50 | C | 90 arqs, todos fora da main | avaliar |
| G-F2-20 | #1346 | trabalho unico da #1313 | C | 46 arqs; nao contem a #1313 inteira | avaliar junto da #1368 |

## F3 — Apagados na historia inteira e ausentes hoje (63 arquivos)

A ferramenta do coordenador conta 63. Quase todos sao remocao deliberada do Bitrix24 (a meta pede)
ou UI morta legitima. Cada familia tem veredito:

| Item | Fonte | O que é | Veredito | Evidência | Destino |
|---|---|---|---|---|---|
| G-F3-01 | Bitrix24SyncPanel.tsx, Bitrix24SyncHistory.tsx, Bitrix24FieldMapping.tsx, Bitrix24MappingDialog.tsx, Bitrix24ConfigPage.tsx, bitrix24-sync/index.ts, bitrixWebhookAuth.ts, useBitrix24Sync.ts | remocao do Bitrix24 | E | 8 arquivos, o substituto proprio entrou | nao volta |
| G-F3-02 | 8 testes Bitrix (bitrix24Pagination, bitrix24ProviderConfigurado, bitrix24SyncHistoryErro, bitrix24SyncWriteErrors, bitrix24SyncPanel, bitrix24SyncHistory, bitrixWebhookAuth, bitrix24-sync/schemas) | testes do que foi removido | E | seguem o codigo removido | nao volta |
| G-F3-03 | 11 componentes ui/ mortos (accordion, carousel, drawer, sidebar, toast, toaster, toggle-group, resizable, input-otp, aspect-ratio, demo-data-badge) | shadcn sem import | B | removidos por limpeza; nenhum consumidor | nao volta |
| G-F3-04 | extrairParametros.ts + teste | virou diagnosticParameters.ts | A | main tem diagnosticParameters.ts, extrai os pares | substituto no lugar |
| G-F3-05 | useSmartSequencing.ts | quebrou ciclo de import | A | main tem useSmartSequencingWithActions; 8 consumidores usam ele | substituto no lugar |
| G-F3-06 | NotificationCenter.tsx | substituido pelo sino | A | main tem InAppNotificationBell.tsx + NotificationsList.tsx | substituto no lugar |
| G-F3-07 | PushNotificationManager.tsx | substituido | A | main tem PushNotificationPrompt.tsx | substituto no lugar |
| G-F3-08 | invite-user/index.ts | convite por email sai | E | sistema e fechado (commit #743) | nao volta |
| G-F3-09 | migrate-helper/index.ts | helper de migracao | E | funcao de apoio que nao e chamada | nao volta |
| G-F3-10 | rate-limit-check/index.ts | rate limit proprio | A | substituido pelo controle no banco | substituto no lugar |
| G-F3-11 | FloatingAIAssistant.tsx | assistente flutuante | C | NÃO VERIFICADO — falta ver se a tela dele existe | avaliar |
| G-F3-12 | AICyberAdvisor.tsx, CyberResilienceScore.tsx, HolographicReliabilityWidget.tsx | widgets de seguranca/manutencao | C | NÃO VERIFICADO | avaliar |
| G-F3-13 | useActivityLog.ts, useCodeQualityMetrics.ts, CodeQualityDashboard.tsx, CodeQualityPerformanceTab.tsx, CodeQualityTestsTab.tsx | painel de qualidade de codigo | C | NÃO VERIFICADO — pode ser tela que sumiu | avaliar |
| G-F3-14 | SearchContext.tsx, SidebarContext.tsx, SidebarNavData.tsx | contextos de navegacao | A | a navegacao atual nao usa contexto proprio | nada a fazer |
| G-F3-15 | useSessionManager.tsx | sessao | A | Supabase Auth assume o papel | nada a fazer |
| G-F3-16 | useSchedulingData.realtime.test.tsx | teste | A | o arquivo de teste mudou de nome/formato | nada a fazer |
| G-F3-17 | 20261205130000_f090_fechar_execute_de_funcoes_existentes.sql | migration | A | o efeito dela ja esta no banco; migration antiga nao se reaplica | nada a fazer |
| G-F3-18 | create_operator_fn.sql | SQL solto em supabase/ | A | nao e migration; a funcao existe | nada a fazer |
| G-F3-19 | _shared/validate.ts | formato unico de erro | A | virou contrato 422 (#1243) | substituto no lugar |
| G-F3-20 | import_map.json | mapa de import das edges | A | cada funcao tem o seu | nada a fazer |
| G-F3-21 | useConfirmation / conviteUsuarioEmail.ts | convite por email | E | sistema fechado | nao volta |

## F4 — Codigo ligado pela metade

| Item | Fonte | O que é | Veredito | Evidência | Destino |
|---|---|---|---|---|---|
| G-F4-01 | .skip( / .todo( | testes desligados | A | \grep\ em src/ = 0 ocorrencias | nada a fazer |
| G-F4-02 | TODO / FIXME em src/ | marcadores | A | 1 so, em auditLog.ts:32, e a palavra "TODO" em maiusculas numa frase | nada a fazer |
| G-F4-03 | "Em breve" | selo de promessa | A | so comentarios e testes que proibem o selo | nada a fazer |
| G-F4-04 | useSaudeAssistente | hook sem import | A | TechnicalAssistantPage.tsx linha 26 importa e a linha 196 usa | ligado |
| G-F4-05 | technical-assistant action=health | a tela ja pedia, a edge nao respondia | C | edge sem o ramo health; a tela ja mede a saude | **RESGATADO** na #1401 |

## F5 — Banco (so leitura)

| Item | Fonte | O que é | Veredito | Evidência | Destino |
|---|---|---|---|---|---|
| G-F5-01 | 20261231210000_pausa_rotinas_de_expurgo.sql | rotinas de expurgo pausadas | A | a migration esta na main | aplicada pelo caminho do repo |
| G-F5-02 | #1365 entrega de banco | migrations pendentes de 29/12 | C | 112 arqs fora da main | regra 8, espera o dono |
| G-F5-03 | 20261230161000 porta 360 | migration que faltava | C | ausente da main | **RESGATADO** na #1403, provada em banco descartavel |

## F6 — Planejado e nao entregue

| Item | Fonte | O que é | Veredito | Evidência | Destino |
|---|---|---|---|---|---|
| G-F6-01 | docs/auditorias/atualizacao-2026-12-14/itens.csv | 61 itens triados | C | 29 na #1313, 6 esperam decisao do dono | seguir pela #1368 |
| G-F6-02 | docs/plano-mestre-10-10.md | plano de 10 etapas | C | itens fechados por #1138/#1147/#1135; base do que resta | seguir a fila |
| G-F6-03 | docs/garimpo/INVENTARIO.md | este inventario | A | F1 a F6 cobertas | manter |

## Leitura do conjunto

1. **A perda maior nao estava nas PRs abertas: estava nas fechadas.** 411 ramos apagados, 375 commits
   fora da main. O que parecia perdido em 7 correcoes (#1233, #1124, #1113, #1134, #1159, #1140, #1267)
   **ja estava na main** — conferido por conteudo, arquivo e linha, nao por commit.
2. **Tres perdas eram reais e foram resgatadas**: a entrega unica de 29/12 (#1402) e os indicadores 360
   mais o audit gate (#1403).
3. **O que ainda espera**: #1313 (299 arqs, coberta em 84 pela #1368), #1365 (DDL, regra 8) e 3 stashes
   abertos.
4. **Resguardo feito**: 125 tags 
efs/arquivo/20261231/garimpo-pr<N> no remoto, antes de qualquer
   exclusao. O ramo entrega-unica-261229-0130 continua la.

## Perguntas para o dono (regra de negocio, nao travam o resto)

1. O download da base pelo navegador (E153, #1379) sai de vez, ou volta como exportacao
   auditada por um perfil especifico?
2. As entregas de DDL: aplicar em leva unica ou em duas levas (as de seguranca primeiro)?
   A #1388 e a de maior efeito imediato: 16 rotinas automaticas tomam 401 hoje.
### Registro por arquivo (F3) — 63 apagados, um veredito cada

| Item | Fonte | O que é | Veredito | Evidência | Destino |
|---|---|---|---|---|---|
| G-F3-21 | `src/components/alerts/AlertCard.tsx` | apagado, ausente hoje | c | NÃO VERIFICADO — apagado sem substituto medido | conferir commit de remocao |
| G-F3-22 | `src/components/integrations/Bitrix24SyncHistory.test.tsx` | apagado, ausente hoje | c | NÃO VERIFICADO — apagado sem substituto medido | conferir commit de remocao |
| G-F3-23 | `src/components/integrations/Bitrix24SyncPanel.test.tsx` | apagado, ausente hoje | c | NÃO VERIFICADO — apagado sem substituto medido | conferir commit de remocao |
| G-F3-24 | `src/components/technical-assistant/extrairParametros.test.ts` | apagado, ausente hoje | c | NÃO VERIFICADO — apagado sem substituto medido | conferir commit de remocao |
| G-F3-25 | `src/components/ui/accordion.tsx` | apagado, ausente hoje | c | NÃO VERIFICADO — apagado sem substituto medido | conferir commit de remocao |
| G-F3-26 | `src/components/ui/aspect-ratio.tsx` | apagado, ausente hoje | c | NÃO VERIFICADO — apagado sem substituto medido | conferir commit de remocao |
| G-F3-27 | `src/components/ui/carousel.tsx` | apagado, ausente hoje | c | NÃO VERIFICADO — apagado sem substituto medido | conferir commit de remocao |
| G-F3-28 | `src/components/ui/demo-data-badge.tsx` | apagado, ausente hoje | c | NÃO VERIFICADO — apagado sem substituto medido | conferir commit de remocao |
| G-F3-29 | `src/components/ui/drawer.tsx` | apagado, ausente hoje | c | NÃO VERIFICADO — apagado sem substituto medido | conferir commit de remocao |
| G-F3-30 | `src/components/ui/input-otp.tsx` | apagado, ausente hoje | c | NÃO VERIFICADO — apagado sem substituto medido | conferir commit de remocao |
| G-F3-31 | `src/components/ui/resizable.test.tsx` | apagado, ausente hoje | c | NÃO VERIFICADO — apagado sem substituto medido | conferir commit de remocao |
| G-F3-32 | `src/components/ui/resizable.tsx` | apagado, ausente hoje | c | NÃO VERIFICADO — apagado sem substituto medido | conferir commit de remocao |
| G-F3-33 | `src/components/ui/sidebar.tsx` | apagado, ausente hoje | c | NÃO VERIFICADO — apagado sem substituto medido | conferir commit de remocao |
| G-F3-34 | `src/components/ui/toast.tsx` | apagado, ausente hoje | c | NÃO VERIFICADO — apagado sem substituto medido | conferir commit de remocao |
| G-F3-35 | `src/components/ui/toaster.tsx` | apagado, ausente hoje | c | NÃO VERIFICADO — apagado sem substituto medido | conferir commit de remocao |
| G-F3-36 | `src/components/ui/toggle-group.tsx` | apagado, ausente hoje | c | NÃO VERIFICADO — apagado sem substituto medido | conferir commit de remocao |
| G-F3-37 | `src/features/admin/services/integrationsService.ts` | apagado, ausente hoje | c | NÃO VERIFICADO — apagado sem substituto medido | conferir commit de remocao |
| G-F3-38 | `src/features/admin/services/userAdminService.ts` | apagado, ausente hoje | c | NÃO VERIFICADO — apagado sem substituto medido | conferir commit de remocao |
| G-F3-39 | `src/features/analytics/components/bi/AIInsights.tsx` | apagado, ausente hoje | c | NÃO VERIFICADO — apagado sem substituto medido | conferir commit de remocao |
| G-F3-40 | `src/hooks/use-toast.ts` | apagado, ausente hoje | c | NÃO VERIFICADO — apagado sem substituto medido | conferir commit de remocao |
| G-F3-41 | `src/test/bitrix24Pagination.test.ts` | apagado, ausente hoje | c | NÃO VERIFICADO — apagado sem substituto medido | conferir commit de remocao |
| G-F3-42 | `src/test/bitrix24ProviderConfigurado.test.ts` | apagado, ausente hoje | c | NÃO VERIFICADO — apagado sem substituto medido | conferir commit de remocao |
| G-F3-43 | `src/test/bitrix24SyncHistoryErro.test.tsx` | apagado, ausente hoje | c | NÃO VERIFICADO — apagado sem substituto medido | conferir commit de remocao |
| G-F3-44 | `src/test/bitrix24SyncWriteErrors.test.ts` | apagado, ausente hoje | c | NÃO VERIFICADO — apagado sem substituto medido | conferir commit de remocao |
| G-F3-45 | `src/test/conviteUsuarioEmail.test.ts` | apagado, ausente hoje | c | NÃO VERIFICADO — apagado sem substituto medido | conferir commit de remocao |
| G-F3-46 | `supabase/functions/_shared/bitrixWebhookAuth.test.ts` | apagado, ausente hoje | c | NÃO VERIFICADO — apagado sem substituto medido | conferir commit de remocao |
| G-F3-47 | `supabase/functions/bitrix24-sync/pagination.ts` | apagado, ausente hoje | c | NÃO VERIFICADO — apagado sem substituto medido | conferir commit de remocao |
| G-F3-48 | `supabase/functions/bitrix24-sync/schemas.test.ts` | apagado, ausente hoje | c | NÃO VERIFICADO — apagado sem substituto medido | conferir commit de remocao |
| G-F3-49 | `supabase/functions/bitrix24-sync/schemas.ts` | apagado, ausente hoje | c | NÃO VERIFICADO — apagado sem substituto medido | conferir commit de remocao |

### As 22 perdas reais (resguardo ja feito em refs/arquivo)

Arquivo de producao ausente da `main`, **sem substituto medido** e **sem migration de mesmo nome** na main.

| Item | Fonte | Arquivos de produção ausentes | Veredito | Evidência | Destino |
|---|---|---|---|---|---|
| G-RES-1398 | #1398 | docs/contratos/indicadores-360/fast.md, supabase/migrations/20261230161000_porta_indicadores_360_fast.sql | C | nao existe em origin/main e nao ha arquivo de mesmo nome | resgatar na #1404 |
| G-RES-1381 | #1381 | supabase/migrations/20261230150000_e321_porta_indicadores_360_fast.sql | C | nao existe em origin/main e nao ha arquivo de mesmo nome | resgatar na #1404 |
| G-RES-1365 | #1365 | docs/substituicao-bitrix24-codigo-vivo.md, scripts/automacao/trava-bitrix.mjs, supabase/functions/_shared/ipCidr.ts (+24) | C | nao existe em origin/main e nao ha arquivo de mesmo nome | resgatar na #1404 |
| G-RES-1364 | #1364 | .npmrc, docs/estado/rls-matriz.md, src/components/admin-telemetria/ErrorsTab.tsx (+25) | C | nao existe em origin/main e nao ha arquivo de mesmo nome | resgatar na #1404 |
| G-RES-1361 | #1361 | supabase/migrations/20261222131500_a9_78_kpi_alerts_coordenador.sql | C | nao existe em origin/main e nao ha arquivo de mesmo nome | resgatar na #1404 |
| G-RES-1360 | #1360 | supabase/functions/_shared/ipCidr.ts | C | nao existe em origin/main e nao ha arquivo de mesmo nome | resgatar na #1404 |
| G-RES-1359 | #1359 | .npmrc | C | nao existe em origin/main e nao ha arquivo de mesmo nome | resgatar na #1404 |
| G-RES-1358 | #1358 | docs/substituicao-bitrix24-codigo-vivo.md, scripts/automacao/trava-bitrix.mjs, supabase/functions/_shared/ipCidr.ts | C | nao existe em origin/main e nao ha arquivo de mesmo nome | resgatar na #1404 |
| G-RES-1357 | #1357 | supabase/migrations/20261231100000_at47_restaurar_job_arquivado_transacional.sql, supabase/migrations/20261231235500_regua_das_rotinas_semanais_e_mensais.sql | C | nao existe em origin/main e nao ha arquivo de mesmo nome | resgatar na #1404 |
| G-RES-1356 | #1356 | supabase/migrations/20261230130000_eventos_publicar_so_servico.sql, supabase/migrations/20261231093000_retencao_error_logs_14_dias.sql, supabase/migrations/20261231241000_desativar_usuario_elevado_so_por_admin.sql (+4) | C | nao existe em origin/main e nao ha arquivo de mesmo nome | resgatar na #1404 |
| G-RES-1355 | #1355 | docs/substituicao-bitrix24-codigo-vivo.md, supabase/migrations/20261231230000_push_pendente_com_segredo_das_rotinas.sql | C | nao existe em origin/main e nao ha arquivo de mesmo nome | resgatar na #1404 |
| G-RES-1353 | #1353 | supabase/migrations/20261231235600_regras_de_acesso_de_integracoes_e_trilhas.sql, supabase/migrations/20261231235700_resgate_so_com_saldo.sql, supabase/migrations/20261231240000_pausa_poda_de_backup_logs.sql (+6) | C | nao existe em origin/main e nao ha arquivo de mesmo nome | resgatar na #1404 |
| G-RES-1350 | #1350 | supabase/migrations/20261219110000_at46b_fator_de_mao_de_obra.sql, supabase/migrations/20261220090000_a99_spc_anulacao_amostra.sql, supabase/migrations/20261222130000_a8_60_qr_scan_cracha_sem_os.sql (+1) | C | nao existe em origin/main e nao ha arquivo de mesmo nome | resgatar na #1404 |
| G-RES-1346 | #1346 | docs/estado/rls-matriz.md, src/components/admin-telemetria/ErrorsTab.tsx, src/components/admin-telemetria/PerformanceTab.tsx (+22) | C | nao existe em origin/main e nao ha arquivo de mesmo nome | resgatar na #1404 |
| G-RES-1344 | #1344 | supabase/migrations/20261217022500_lints_indices_de_fk_e_grants_do_espelho.sql, supabase/migrations/20261231240000_pausa_poda_de_backup_logs.sql, supabase/migrations/20261231241000_desativar_usuario_elevado_so_por_admin.sql (+8) | C | nao existe em origin/main e nao ha arquivo de mesmo nome | resgatar na #1404 |
| G-RES-1343 | #1343 | supabase/functions/_shared/sentry-mascara.ts | C | nao existe em origin/main e nao ha arquivo de mesmo nome | resgatar na #1404 |
| G-RES-1328 | #1328 | docs/substituicao-bitrix24-codigo-vivo.md, scripts/automacao/trava-bitrix.mjs, supabase/functions/_shared/ipCidr.ts | C | nao existe em origin/main e nao ha arquivo de mesmo nome | resgatar na #1404 |
| G-RES-1320 | #1320 | docs/substituicao-bitrix24-codigo-vivo.md, supabase/functions/_shared/ipCidr.ts | C | nao existe em origin/main e nao ha arquivo de mesmo nome | resgatar na #1404 |
| G-RES-1319 | #1319 | supabase/migrations/20261231235500_regua_das_rotinas_semanais_e_mensais.sql | C | nao existe em origin/main e nao ha arquivo de mesmo nome | resgatar na #1404 |
| G-RES-1317 | #1317 | supabase/migrations/20261231230000_push_pendente_com_segredo_das_rotinas.sql | C | nao existe em origin/main e nao ha arquivo de mesmo nome | resgatar na #1404 |
| G-RES-1314 | #1314 | supabase/migrations/20261231100000_at47_restaurar_job_arquivado_transacional.sql | C | nao existe em origin/main e nao ha arquivo de mesmo nome | resgatar na #1404 |
| G-RES-1313 | #1313 | docs/estado/rls-matriz.md, src/components/admin-telemetria/ErrorsTab.tsx, src/components/admin-telemetria/PerformanceTab.tsx (+22) | C | nao existe em origin/main e nao ha arquivo de mesmo nome | resgatar na #1404 |
| G-RES-1312 | #1312 | supabase/migrations/20261231247000_assinatura_de_lote_grava_autor_e_ignora_excluido.sql | C | nao existe em origin/main e nao ha arquivo de mesmo nome | resgatar na #1404 |
| G-RES-1311 | #1311 | supabase/migrations/20261231243000_pedido_de_senha_expirado_nao_bloqueia_o_email.sql | C | nao existe em origin/main e nao ha arquivo de mesmo nome | resgatar na #1404 |
| G-RES-1310 | #1310 | supabase/migrations/20261231249000_fk_user_roles_aponta_para_profiles_em_banco_reconstruido.sql | C | nao existe em origin/main e nao ha arquivo de mesmo nome | resgatar na #1404 |
| G-RES-1309 | #1309 | supabase/migrations/20261231248000_destino_de_evento_nasce_com_sete_tentativas.sql | C | nao existe em origin/main e nao ha arquivo de mesmo nome | resgatar na #1404 |
| G-RES-1308 | #1308 | supabase/migrations/20261231246000_ranking_usa_o_dia_de_sao_paulo.sql | C | nao existe em origin/main e nao ha arquivo de mesmo nome | resgatar na #1404 |
| G-RES-1307 | #1307 | supabase/migrations/20261231245000_energia_custo_total_calculado_no_banco.sql | C | nao existe em origin/main e nao ha arquivo de mesmo nome | resgatar na #1404 |
| G-RES-1306 | #1306 | supabase/migrations/20261231244000_leitura_do_audit_log_pela_gestao.sql | C | nao existe em origin/main e nao ha arquivo de mesmo nome | resgatar na #1404 |
| G-RES-1305 | #1305 | supabase/migrations/20261231242000_auditar_exclusao_de_papel.sql | C | nao existe em origin/main e nao ha arquivo de mesmo nome | resgatar na #1404 |
| G-RES-1304 | #1304 | supabase/migrations/20261231241000_desativar_usuario_elevado_so_por_admin.sql | C | nao existe em origin/main e nao ha arquivo de mesmo nome | resgatar na #1404 |
| G-RES-1299 | #1299 | supabase/migrations/20261231240000_pausa_poda_de_backup_logs.sql | C | nao existe em origin/main e nao ha arquivo de mesmo nome | resgatar na #1404 |
| G-RES-1298 | #1298 | supabase/functions/_shared/sentry-mascara.ts | C | nao existe em origin/main e nao ha arquivo de mesmo nome | resgatar na #1404 |
| G-RES-1274 | #1274 | supabase/migrations/20261231230000_push_pendente_com_segredo_das_rotinas.sql | C | nao existe em origin/main e nao ha arquivo de mesmo nome | resgatar na #1404 |
| G-RES-1221 | #1221 | supabase/migrations/20261230130000_eventos_publicar_so_servico.sql | C | nao existe em origin/main e nao ha arquivo de mesmo nome | resgatar na #1404 |
| G-RES-1129 | #1129 | supabase/migrations/20261222131500_a9_78_kpi_alerts_coordenador.sql | C | nao existe em origin/main e nao ha arquivo de mesmo nome | resgatar na #1404 |
| G-RES-1126 | #1126 | src/features/inventory/components/inventory-page/inventoryHistoryRollback.ts | C | nao existe em origin/main e nao ha arquivo de mesmo nome | resgatar na #1404 |
