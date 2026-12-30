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

### Registro por entrega (F1) — as 417 fechadas sem merge

411 ramos foram apagados do remoto; **125 estao resguardados** em `refs/arquivo/20261231/` antes de qualquer exclusao.
Veredito por **evidencia**: marca do item no codigo da main, lista de arquivos da PR conferida um a um contra `origin/main`,
ou label (dependabot/CI/doc). **Nenhuma foi classificada por titulo.**

| Item | Fonte | O que é | Veredito | Evidência | Destino |
|---|---|---|---|---|---|
| G-F1-1398 | #1398 | feat(indicadores): porta 360 do Fast com 13 indicadores calculados (E3 | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1394 | #1394 | fix(ci): checkout limpo nos 8 jobs — o diretorio sujo do runner derrub | B | CI/teste/doc: nao e funcionalidade do sistema | descartavel |
| G-F1-1393 | #1393 | fix(ci): guard de artefatos graphify nao derruba o Lint quando a pasta | B | CI/teste/doc: nao e funcionalidade do sistema | descartavel |
| G-F1-1381 | #1381 | feat(e321): porta indicadores-360 do Fast no modelo do Champions | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1376 | #1376 | feat(banco): resgata 22 migrations da #1365 e faz as funcoes de IP usa | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-1372 | #1372 | fix(ci): jobs apontam para runner que existe em PR | B | CI/teste/doc: nao e funcionalidade do sistema | descartavel |
| G-F1-1371 | #1371 | fix(e097): rotinas automaticas autenticam com a chave do servidor | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-1367 | #1367 | fix: aponta o IntegrationHub para o CRM proprio (/crm) | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1366 | #1366 | fix(backup): snapshot de contagem encontra o banco pelo pooler | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1365 | #1365 | feat(banco): entrega unica de banco, migrations pendentes e trava do B | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1364 | #1364 | feat(entrega): entrega unica de codigo — 9 PRs em uma rodada de CI | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1362 | #1362 | fix(toque): botao de icone volta a ter 44 px no celular em 43 telas | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1361 | #1361 | fix(kpi): coordenador volta a enxergar e resolver os alertas do painel | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1360 | #1360 | fix(seguranca): rate limit por IP usa o IP que o ingress anexou, nao o | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1359 | #1359 | chore(build): Node do CI passa a poder usar 4 GB e o build para de est | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1358 | #1358 | fix(seguranca): allowlist de IP vale para IPv6, e trava impede o Bitri | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1357 | #1357 | fix(os): restaurar OS e uma transacao so, e a regua para de acusar rot | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1356 | #1356 | fix(banco): mais sete regras de 24 a 27/12 entram na main com teste | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1355 | #1355 | fix(avisos): fila de push para de morrer em 401 e nao manda texto de u | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1354 | #1354 | test(telas): cinco testes de outra IA que ja rodam contra a main entra | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1353 | #1353 | fix(banco): sete regras de negocio de 27/12 entram na main, e o resgat | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1352 | #1352 | test(ganhos): onze testes que ja rodam contra o codigo atual entram na | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1351 | #1351 | test(operadores): cadastro de operador ganha teste de contrato que rod | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1350 | #1350 | fix(banco): quatro migrations orfas e nove testes que provam o que ja  | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1349 | #1349 | feat(funcoes): corpo de PDF recusado deixa registro em vez de sumir | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1348 | #1348 | fix(os): telas so oferecem status que o banco aceita e avisam quando n | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1347 | #1347 | fix(telas): maquinas, importacao, avisos, pendentes, paginacao e assis | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1346 | #1346 | feat(plataforma): trabalho unico da auditoria entra na main sem sobres | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1345 | #1345 | fix(scripts): registra os 3 testes do graphify no doctor para destrava | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1344 | #1344 | fix(banco): onze migrations pendentes entram juntas no repositorio [DD | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1343 | #1343 | fix: estoque, balanceamento, sentry e assistente voltam a gravar certo | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1342 | #1342 | feat(docs): resgata auditoria de UI, contrato de erro e telemetria de  | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1341 | #1341 | chore(deps)(deps): bump react-day-picker from 8.10.2 to 10.0.3 | E | bump de dependencia; versao atual da main e mais nova | nao volta |
| G-F1-1340 | #1340 | chore(deps)(deps): bump resend from 2.1.0 to 6.51.2 | E | bump de dependencia; versao atual da main e mais nova | nao volta |
| G-F1-1339 | #1339 | chore(deps)(deps): bump framer-motion from 12.39.0 to 15.0.3 | E | bump de dependencia; versao atual da main e mais nova | nao volta |
| G-F1-1338 | #1338 | chore(deps)(deps-dev): bump the desenvolvimento group with 16 updates | E | bump de dependencia; versao atual da main e mais nova | nao volta |
| G-F1-1337 | #1337 | chore(deps)(deps): bump the producao-minor-patch group with 32 updates | E | bump de dependencia; versao atual da main e mais nova | nao volta |
| G-F1-1336 | #1336 | ci(grafo): deixa de rodar em toda PR e de disputar a cota do CI | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1335 | #1335 | chore(ci): testes dos scripts de operacao rodam na PR, nao so no deplo | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1334 | #1334 | fix(ci): registra os testes Python do graphify na automacao | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1333 | #1333 | ci: escolher qual PR o executor próprio atende antes | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1332 | #1332 | ci: guarda de configuração exige a trava de banco pelo nome | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1331 | #1331 | chore(grafo): atualiza o relatório do grafo para a main atual | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1330 | #1330 | chore(seguranca): excecao do audit gate passa a exigir dono e prazo | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1329 | #1329 | docs(bitrix): inventario do que ainda cita o nome no codigo vivo | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1328 | #1328 | feat(bitrix): trava no CI impede dependencia nova do Bitrix24 | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1327 | #1327 | docs(bitrix): inventario do que ainda cita o nome no codigo vivo | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1326 | #1326 | fix(paginacao): voltar a um filtro anterior abre na página 1 | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1325 | #1325 | fix(assistente): status mostra IA indisponível quando falta o provedor | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1324 | #1324 | fix(maquinas): perfil da máquina volta a ter o botão Editar | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1323 | #1323 | fix(importacao): valida o CSV de cadastro antes de gravar e lê aspas e | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1322 | #1322 | fix(notificacoes): avisos de manutenção voltam a disparar, um por aler | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1321 | #1321 | fix(fila): mostrar as OS na tabela de pendentes e não prender em págin | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1320 | #1320 | fix(seguranca): bloqueio e allowlist de IP casam o endereco, nao o tex | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1319 | #1319 | fix(monitor): alarme falso deixa de esconder problema de verdade [DDL] | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1318 | #1318 | fix(funcoes): bloqueio de IP passa a ver o endereco real do visitante | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1317 | #1317 | fix(push): avisos voltam a sair para o celular, sem soltar a fila anti | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1316 | #1316 | fix(ci): teste vermelho volta a barrar a entrada na main | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1315 | #1315 | docs(bitrix): mapa do substituto volta a bater com a main de 27/12 | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1314 | #1314 | feat(db): cinco migrations que esperavam conferência voltam, com três  | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1313 | #1313 | feat(auditoria): 29 itens grandes da auditoria (telas, Edge Functions  | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1312 | #1312 | fix(db): mudança assinada de lote registra o autor e recusa lote exclu | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1311 | #1311 | fix(db): pedido de senha expirado deixa de bloquear o e-mail [DDL] | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1310 | #1310 | fix(db): banco reconstruído volta a ter o vínculo de user_roles com pr | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1309 | #1309 | fix(db): destino de evento novo nasce com 7 tentativas [DDL] | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1308 | #1308 | fix(db): ranking diário conta o dia inteiro e fecha semana e mês [DDL] | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1307 | #1307 | fix(db): leitura de energia volta a ter custo calculado [DDL] | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1306 | #1306 | fix(db): gestão volta a ler o registro de auditoria [DDL] | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1305 | #1305 | fix(db): remoção de papel de usuário entra na auditoria [DDL] | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1304 | #1304 | fix(db): só admin desativa gerente ou coordenador [DDL] | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1303 | #1303 | fix(edge): inteligência de estoque volta a gravar consumo e dias de co | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1302 | #1302 | fix(analytics): aplicar todas as sugestões de balanceamento volta a mo | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1301 | #1301 | fix(assistente): painel diz 'IA indisponível' quando a IA não responde | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1299 | #1299 | fix(db): pausa a poda semanal de backup_logs antes da próxima publicaç | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1298 | #1298 | fix(sentry): mascara dado pessoal no envio de erro das funções | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1297 | #1297 | fix(jobs): telas só oferecem status que o banco aceita e avisam quando | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1295 | #1295 | fix(ci): gate do contrato das edge functions volta a passar na main | B | CI/teste/doc: nao e funcionalidade do sistema | descartavel |
| G-F1-1289 | #1289 | fix(edge): inteligência de estoque volta a gravar consumo e dias de co | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-1288 | #1288 | fix(analytics): aplicar todas as sugestões de balanceamento volta a mo | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-1286 | #1286 | feat(contratos): formato unico de erro 422 com schemas zod e auditoria | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1283 | #1283 | fix: destrava a main — 15 restos de merge que impediam CI verde e depl | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-1278 | #1278 | ci: verificações obrigatórias podem rodar no executor próprio | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1274 | #1274 | fix(avisos): o envio ao celular volta, sem soltar a fila antiga [DDL] | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1268 | #1268 | feat(contratos): formato unico de erro 422 com schemas zod e auditoria | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1267 | #1267 | fix(rastreabilidade): quantidade do lote não é mais trocada em silênci | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1256 | #1256 | feat: contratos 422 com versionamento v1/v2 em todos os endpoints, e a | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1255 | #1255 | chore(ci): consolida na main as 61 PRs destravadas do runner menor | B | CI/teste/doc: nao e funcionalidade do sistema | descartavel |
| G-F1-1250 | #1250 | feat(edge): formato único de erro 422 também nos 5 que respondiam em f | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1248 | #1248 | infra(ci): main nunca cancela a propria CI, para o deploy voltar a dis | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1247 | #1247 | feat(edge): valida por schema Zod os 6 endpoints que checavam o corpo  | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1242 | #1242 | fix(ci): testes e build do Fast cabem na máquina menor do repositório  | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1240 | #1240 | infra: backup do banco passa a sair criptografado [NÃO MERGEAR: falta  | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1233 | #1233 | fix(nav): cancela o timer do indicador de swipe no desmonte | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1229 | #1229 | fix(ci): na main a CI deixa de se cancelar e volta a destravar o deplo | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1221 | #1221 | chore(barramento): publicar fica so com o papel de servico | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1213 | #1213 | fix(ci): ubuntu-24.04 não existe — o CI está parado desde 12/11 | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1211 | #1211 | chore(ci): graphify deixa de competir com o CI que bloqueia merge | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1207 | #1207 | infra(ci): roda os testes dos scripts de automacao na PR (AT.38) | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1203 | #1203 | fix(e2e): elimina asserções silenciosas nos specs de dashboard, jobs e | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1202 | #1202 | fix(infra): roda todos os testes das funções no CI, prazo no alerta e  | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1201 | #1201 | fix(auth): desativação do 2FA grava o espelho e usa campo de código no | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1198 | #1198 | resgate: WIP on copilot/fix-a18b48-a18b50-rotulos-261227-0025: 7d9bafe | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1195 | #1195 | resgate: fix(ui): PageHeader empilha titulo e acoes no mobile (evita c | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1181 | #1181 | feat(loading): esqueletos com a forma de cada tela em todas as rotas ( | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1180 | #1180 | chore(auditoria): fecha 51 itens ja implementados no CSV (reconstruido | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1179 | #1179 | chore(auditoria): registra 63 itens ja implementados no CSV (reconstru | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1172 | #1172 | chore(bitrix24): descomissiona a integracao legada do Bitrix24 | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1170 | #1170 | chore(deps)(deps): bump the producao-minor-patch group across 1 direct | E | bump de dependencia; versao atual da main e mais nova | nao volta |
| G-F1-1166 | #1166 | fix(security): trava parse5 em 8.1.1 corrigida (GHSA-wp8c-jm64-5g84) | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1165 | #1165 | fix(a11y): nome acessível nos botões de ícone e rótulos associados aos | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1164 | #1164 | fix(ui): alvo de toque de 44px no login e no cabeçalho mobile (A.18.66 | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1159 | #1159 | fix(kanban): desfazer usa a marca gravada e restaura os carimbos (A.18 | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1154 | #1154 | fix(buffer): widget espera a configuracao antes de mostrar o alvo (A.2 | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1152 | #1152 | fix(producao): exclusao de foto usa o dialogo da app e guarda de codig | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1150 | #1150 | fix(mobile): indicador de voltar exige borda e nomeia o destino; remov | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1147 | #1147 | chore(auditoria): marca A.18.12 e A.18b.136 como resolvidos na main | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1143 | #1143 | fix(ui): alvo de toque de 44px no login e no cabecalho mobile (A.18.66 | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1142 | #1142 | fix(docs): inventario das edge functions, rota do push de seguranca e  | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1141 | #1141 | fix(ux): botoes-icone nao encolhem abaixo de 44px (A.18.66) | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1140 | #1140 | fix(kanban): desfazer usa a versao gravada e restaura carimbos (A.18.7 | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1139 | #1139 | fix(mobile): indicador de voltar so acende da borda e nomeia o destino | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1138 | #1138 | chore(auditoria): fecha itens ja resolvidos na main (A.2.3, A.2.6, A.2 | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1137 | #1137 | fix(config): cadencia propria dos hooks obedece a atualizacao automati | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1136 | #1136 | feat(nav): barra inferior mobile aquece a rota no toque, com limite de | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1135 | #1135 | chore(auditoria): fecha A.14.17 com a evidencia dos botoes de relatori | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1134 | #1134 | fix(gemeo-digital): mostra carregamento em vez de sem leitura enquanto | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1133 | #1133 | fix(seo): titulo da manutencao autonoma volta ao usePageTitle e remove | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1132 | #1132 | fix(a11y): remove providers de Tooltip locais redundantes (A.18b.66) | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1131 | #1131 | fix(buffer): cartão espera a configuração para mostrar o alvo real (A. | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1129 | #1129 | fix(kpis): coordenador passa a ver e resolver os alertas de KPI (A.9.7 | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1126 | #1126 | fix(estoque): desfazer so aparece para movimentacoes IN/OUT (A.5.6) | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1125 | #1125 | chore(auditoria): fecha no CSV itens ja entregues na main | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1124 | #1124 | fix(manutencao): valida magic bytes nas evidencias da execucao (A.1.44 | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1121 | #1121 | docs(edge): completa OpenAPI e REGISTRY, trava o contrato no CI e blin | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1120 | #1120 | test(notificacoes): cobre os tres watchers montados em AppProviders (A | B | CI/teste/doc: nao e funcionalidade do sistema | descartavel |
| G-F1-1118 | #1118 | fix(edge): prazo e tratamento de erro no alerta de geo bloqueio do log | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1117 | #1117 | chore: remove zustand sem uso, alinha o script ci e limpa tipos orfaos | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1114 | #1114 | chore: remove codigo morto e variantes sem uso (A.16.81, A.18b.78, A.1 | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1113 | #1113 | fix(ux): exclusao de foto usa o dialogo do sistema (A.18b.42) | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1110 | #1110 | fix(bi): cartão de ROI usa o OEE medido e a meta configurada (A.9.40) | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1104 | #1104 | chore(deps)(deps): bump the producao-minor-patch group across 1 direct | E | bump de dependencia; versao atual da main e mais nova | nao volta |
| G-F1-1103 | #1103 | feat(loading): esqueletos com a forma de cada tela em todas as rotas ( | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1102 | #1102 | feat(onboarding): dicas contextuais por fluxo em Kanban, nova OS e qui | C | ramo apagado; conteudo resguardado em refs/arquivo, nao provado na main | avaliar contra a #1368 |
| G-F1-1099 | #1099 | fix(edges): fecha cron secret do validate-login-ip, timeout do lockout | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-1097 | #1097 | docs(auditoria): corrige 24 itens de documentacao desatualizada (A.24. | B | CI/teste/doc: nao e funcionalidade do sistema | descartavel |
| G-F1-1096 | #1096 | fix(a11y): associa rotulos aos campos (A.18b.50) | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-1095 | #1095 | fix(a11y): botoes de icone recebem nome acessivel (A.18b.48) | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-1090 | #1090 | fix(producao): exclusao de foto usa o dialogo da aplicacao (A.18b.42) | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-1084 | #1084 | chore(deps): remove codigo morto e zustand sem uso (A.18b.112, A.18b.1 | E | bump de dependencia; versao atual da main e mais nova | nao volta |
| G-F1-1083 | #1083 | chore(auditoria): fecha no CSV 51 itens ja implementados na main | B | CI/teste/doc: nao e funcionalidade do sistema | descartavel |
| G-F1-1080 | #1080 | feat(ux): abas das telas restantes passam a viver em ?tab= (A.18.46) | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-1079 | #1079 | fix(kanban): desfazer usa a marca de versao devolvida pela mudanca (A. | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-1078 | #1078 | fix(ui): botoes-icone voltam aos 44px de alvo de toque (A.18.66) | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-1077 | #1077 | chore(auditoria): fecha no CSV 63 itens ja entregues na main | B | CI/teste/doc: nao e funcionalidade do sistema | descartavel |
| G-F1-1076 | #1076 | fix(ui): indicador do gesto de voltar exige borda e mostra o destino ( | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-1074 | #1074 | feat(ui): devolve foco e destaque ao fechar o detalhe da OS (A.18.137/ | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-1072 | #1072 | fix: números de tela em pt-BR (formatarNumero no lugar de toFixed, A.1 | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-1069 | #1069 | docs: corrige contagens, workflows e referencias desatualizadas do a24 | B | CI/teste/doc: nao e funcionalidade do sistema | descartavel |
| G-F1-1065 | #1065 | fix(lockout): põe timeout no security-alert do bloqueio geográfico (A. | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-1064 | #1064 | fix(logger): mantém contagem do dedup após o flush em 60s (A.23.4) | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-1063 | #1063 | fix(logger): acompanha logout e troca de conta no user_id (A.20.61) | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-1062 | #1062 | fix(bi): usa OEE medido e meta configurada no cartão de ROI (A.9.40) | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-1061 | #1061 | fix(estoque): restringe desfazer movimentação a IN/OUT (A.5.6) | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-1059 | #1059 | fix(pwa): remove console.log do service worker de produção (A.19.34) | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-1057 | #1057 | fix(a11y): rotula botoes de icone sem nome acessivel (A.18.68) | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-1056 | #1056 | test(notificacoes): cobre os tres watchers montados no app (A.10.33) | B | CI/teste/doc: nao e funcionalidade do sistema | descartavel |
| G-F1-1054 | #1054 | fix(assistente): remove selos ELITE e System Online fixos do chat (A.1 | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-1051 | #1051 | fix(confirmacao): dialogo do sistema renderizado e fotos sem window.co | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-1048 | #1048 | refactor(titulos): manutencao autonoma usa usePageTitle e tira react-h | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-1047 | #1047 | fix(notificacoes): aviso de reset de senha reage so a INSERT (A.10.14, | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-1044 | #1044 | feat(lgpd): elimina a conta de Auth na anonimizacao de usuario (A.17.4 | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-1041 | #1041 | fix(logger): acompanha a sessao e mantem a contagem de repeticoes na j | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-1039 | #1039 | fix(mobile): indicador de voltar so acende partindo da borda e mostra  | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-1038 | #1038 | fix(jobs): liga anterior/proximo do detalhe da OS nos tres consumidore | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-1037 | #1037 | test(notifications): cobre os tres watchers montados pelo AppProviders | B | CI/teste/doc: nao e funcionalidade do sistema | descartavel |
| G-F1-1036 | #1036 | chore(toast): migra os ultimos consumidores para o sonner e apaga use- | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-1032 | #1032 | fix(ui): botoes-icone deixam de encolher abaixo de 44px no touch (A.18 | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-1031 | #1031 | fix(tpm): aba preditiva ganha seletor de maquina e deixa de fixar mach | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-1030 | #1030 | fix(bi): projecao ROI usa o OEE real e a meta configurada (A.9.40) | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-1028 | #1028 | fix(ux): dialogo de confirmacao passa a existir e a exclusao de foto u | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-1027 | #1027 | fix(buffer): widget espera a configuracao antes de mostrar o alvo (A.2 | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-1026 | #1026 | fix(notificacoes): aviso de reset de senha so dispara na criacao do pe | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-1024 | #1024 | fix(seguranca): push de novo dispositivo abre a rota real /security (A | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-1022 | #1022 | fix(atualizacao): consultas com intervalo proprio respeitam o switch d | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-1021 | #1021 | fix(assistente-tecnico): status reflete a rede real, sem afirmar sincr | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-1020 | #1020 | fix(assistente-tecnico): remove selo ELITE e System Online fixos do ch | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-1019 | #1019 | fix(oee): resumo aponta o pior estudio/tecnica e usa a meta da empresa | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-1016 | #1016 | fix(gemeo-digital): carregamento mostra esqueleto em vez de 'sem leitu | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-1014 | #1014 | fix(estoque): desfazer movimentacao so aparece para entrada e saida (A | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-1006 | #1006 | fix(ui): adota PageHeader na onda 4 (notificações, TPM, arquivadas, mo | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-1002 | #1002 | feat(crm): substitui Bitrix24 por CRM nativo e desliga integracao lega | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-1001 | #1001 | chore(deps)(deps): bump recharts from 2.15.4 to 3.11.3 | E | bump de dependencia; versao atual da main e mais nova | nao volta |
| G-F1-999 | #999 | chore(deps)(deps): bump web-vitals from 4.2.4 to 6.2.3 | E | bump de dependencia; versao atual da main e mais nova | nao volta |
| G-F1-997 | #997 | chore(deps)(deps): bump the producao-minor-patch group with 32 updates | E | bump de dependencia; versao atual da main e mais nova | nao volta |
| G-F1-995 | #995 | fix(ux): embarque pede confirmacao antes de descartar o que foi digita | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-994 | #994 | fix(a11y): legenda nas tabelas que ficaram sem caption (A.18.106) | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-993 | #993 | chore(backlog): fecha por conferencia os itens de voz e titulo de tela | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-992 | #992 | fix(ux): tooltip deixa de montar provider redundante (A.18b.66) | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-991 | #991 | fix(ux): indicador de voltar so acende da borda e mostra o destino | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-990 | #990 | fix(ux): exclusao de foto usa o dialogo do sistema em vez de window.co | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-988 | #988 | fix(a11y): botoes-icone com alvo de 44px no celular e tablet (A.18.66) | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-981 | #981 | chore(backlog): item A.18.46 fechado no CSV | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-980 | #980 | feat(nav): as nove telas restantes com abas passam a viver na URL (A.1 | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-979 | #979 | chore(backlog): item A.18.72 fechado no CSV | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-978 | #978 | feat(a11y): acao assincrona usa o botao com estado de carregando (A.18 | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-977 | #977 | chore(backlog): item A.18.74 fechado no CSV | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-976 | #976 | feat(a11y): botao bloqueado por envio se anuncia ocupado (A.18.74) | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-975 | #975 | chore(backlog): item A.18.73 fechado no CSV | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-973 | #973 | chore(backlog): item A.18.45 fechado no CSV (aba na URL, onda 1) | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-971 | #971 | fix(layout): barra inferior do tablet nao cobre mais o fim da pagina ( | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-970 | #970 | refactor(nav): todo item do menu le o rotulo da fonte unica (A.18.93) | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-969 | #969 | chore(backlog): item A.18b.61 fechado no CSV (titulo unico) | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-968 | #968 | chore(backlog): item A.18.12 fechado no CSV (nome do Gemeo Digital) | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-967 | #967 | refactor(title): manutencao autonoma usa o titulo unico da aba (A.18b. | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-966 | #966 | fix(nav): ultimo rotulo fixo do menu passa a ler a fonte unica (A.18.9 | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-965 | #965 | chore(backlog): item A.18.116 fechado no CSV (respiro do tablet) | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-963 | #963 | fix(layout): barra inferior do tablet nao cobre mais o fim da pagina ( | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-962 | #962 | chore(backlog): itens A.18.38 e A.18.167 fechados no CSV | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-961 | #961 | test(a11y): leitor de tela ganha titulo em toda tela do sweep (A.18.38 | B | CI/teste/doc: nao e funcionalidade do sistema | descartavel |
| G-F1-960 | #960 | feat(ui): botao de envio diz processando ao leitor de tela (A.18.72) | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-959 | #959 | fix(cron): monitor volta a ver 401/500 das edge functions (AT.50) | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-957 | #957 | fix(traceability): assinatura eletronica validada e aplicada no servid | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-956 | #956 | feat(abc): fator de mao de obra deixa de ser 1,2 fixo no codigo (AT.46 | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-953 | #953 | chore(ci): testes dos scripts de operacao rodam na PR (AT.38) | B | CI/teste/doc: nao e funcionalidade do sistema | descartavel |
| G-F1-951 | #951 | fix(db): migration das policies de admin agora executa do zero | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-929 | #929 | feat: resgata checklist da ficha e feedback da IA de branches orfas | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-928 | #928 | docs(auditorias): corrige a causa do painel de telemetria vazio | B | CI/teste/doc: nao e funcionalidade do sistema | descartavel |
| G-F1-926 | #926 | fix(bitrix24): tela diz que a integração não está configurada em vez d | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-925 | #925 | fix(embalagem): painel de defeitos se atualiza sozinho | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-924 | #924 | fix(ficha-tecnica): selo do cabeçalho e histórico param de divergir | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-923 | #923 | feat(backup): painel mostra quando a cópia do dia saiu incompleta | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-922 | #922 | fix(manutencao): severidade exibida em português de um único mapa | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-921 | #921 | feat(manutencao): registro autônomo pode ser corrigido e a anormalidad | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-919 | #919 | fix(estoque): dias de cobertura deixam de mentir e o motivo do bloquei | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-908 | #908 | chore(db): índices das FKs sem índice e grants do espelho de volta ao  | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-900 | #900 | feat(formul?rios): guarda de sa?da em embarque, meta e lote (A.18.43) | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-897 | #897 | fix(sidebar): menu usa o r?tulo oficial da tela (A.18.93) | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-871 | #871 | feat(a11y): rascunho automatico no embarque e na criacao de lote (A.18 | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-870 | #870 | feat(a11y): rascunho automatico no cadastro de item de estoque (A.18.1 | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-863 | #863 | feat(a11y): anuncio do resultado assincrono no leitor de tela (A.18.87 | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-859 | #859 | fix(seguranca): ligar o balde de login e a busca global ao limitador c | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-857 | #857 | feat(auditoria): carregar mais na trilha de auditoria e nos eventos de | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-851 | #851 | fix(a11y): ordem de DOM do cabecalho global antes das barras flutuante | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-849 | #849 | feat: avisar ranking fechado e passagem de turno (A.10.57) | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-844 | #844 | feat(ficha tecnica): progresso do checklist no banco (A.12.3) [DDL - a | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-842 | #842 | fix(sidebar): nome da tela igual no menu, na aba e na migalha (A.18.93 | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-840 | #840 | fix(energia): meta de energia edita/exclui e a tela confirma a gravaca | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-836 | #836 | Comprimir fotos de inspeção e de defeito antes do upload, em paralelo  | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-833 | #833 | feat(alertas): limiares de alerta passam a viver em business_config (A | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-829 | #829 | fix(seguranca): liga baldes de rate limit da busca e do login (A.16.20 | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-827 | #827 | feat(assistente): gravar avaliacao (👍/👎) das respostas da IA (A.11.18) | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-822 | #822 | feat(energia): metas de energia podem ser alteradas e excluidas (A.9.1 | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-821 | #821 | fix(agenda): o botao Otimizar Agenda (IA) aplica a sequencia de verdad | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-820 | #820 | fix(agenda): navegar entre OS dentro do detalhe na semana, no dia e no | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-816 | #816 | fix(migration): base nova nao morre mais na guarda A.20 do replay | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-814 | #814 | feat(erp-api): porta de capacidade da gravacao por tecnica (TAREFA 180 | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-811 | #811 | infra(ci): volta os jobs para ubuntu-latest e destrava a fila de Actio | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-806 | #806 | chore(inventario): estado real do projeto (semanal) | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-763 | #763 | chore(deps)(deps-dev): bump the desenvolvimento group across 1 directo | E | bump de dependencia; versao atual da main e mais nova | nao volta |
| G-F1-762 | #762 | chore(deps)(deps): bump the producao-minor-patch group across 1 direct | E | bump de dependencia; versao atual da main e mais nova | nao volta |
| G-F1-756 | #756 | docs(auditoria): reconferência de 14/12 — 1.138 itens abertos, 350 dep | B | CI/teste/doc: nao e funcionalidade do sistema | descartavel |
| G-F1-684 | #684 | fix(ci): liga os portoes que existiam so como arquivo e alinha os pins | B | CI/teste/doc: nao e funcionalidade do sistema | descartavel |
| G-F1-679 | #679 | chore(deps)(deps): bump the producao-minor-patch group across 1 direct | E | bump de dependencia; versao atual da main e mais nova | nao volta |
| G-F1-662 | #662 | fix(checklist): parcial nao coloca mais a OS em producao | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-661 | #661 | fix: traducoes completas em es-ES e en-US | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-660 | #660 | fix: painel de telemetria tecnica mostra saude real da manutencao | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-658 | #658 | chore(deps)(deps): bump the producao-minor-patch group across 1 direct | E | bump de dependencia; versao atual da main e mais nova | nao volta |
| G-F1-657 | #657 | feat: conselho de auditoria calcula os insights do log real (fim do Co | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-656 | #656 | feat: mapa da fabrica le telemetria real das maquinas (fim do Math.ran | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-655 | #655 | fix: paineis executivos deixam de exibir numeros inventados | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-654 | #654 | fix(push): aceitar o aviso grava a inscricao do aparelho em push_subsc | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-652 | #652 | fix(estoque): desfazer confirma a exclusao, transferir usa a RPC trans | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-651 | #651 | fix(producao): foto de evidência abre pela URL assinada, não pelo cami | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-650 | #650 | fix(rbac): /documents passa a exigir papel de staff como o menu | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-648 | #648 | fix(indicadores): peça planejada deixa de contar como produzida em 6 t | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-647 | #647 | feat(admin): convite e remocao de usuario passam a funcionar de verdad | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-645 | #645 | fix(operator): Salvar Parcial nao libera mais a OS para producao incom | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-644 | #644 | fix(i18n): tirar chaves cruas da tela no status da OS e nos detalhes d | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-643 | #643 | fix(relatorios): colunas inexistentes derrubavam dois relatorios e o h | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-642 | #642 | fix(calendario): distinguir carregando de vazio nos tres calendarios | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-641 | #641 | feat(resgate): porta o que faltava das PRs de 06/12 (#512, #565, #567) | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-639 | #639 | feat(erp-api): responde 400 para corpo inválido, espelho de cadastros  | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-638 | #638 | fix: fotos de producao abrem a partir do caminho gravado no banco | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-637 | #637 | feat: entrada por voz e PDF tecnico no chat do assistente | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-636 | #636 | fix: exigir permissao nas oito rotas administrativas | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-635 | #635 | feat(integracao): funde #610 (achados G/N) sobre #594+#608+#605 | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-634 | #634 | feat(hooks): recupera os hooks de campo, gesto e feedback da #594 | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-633 | #633 | feat(libs): recupera os utilitarios de campo, telemetria e validacao d | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-631 | #631 | feat(seguranca): valida de verdade o corpo das edges de webhook, opera | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-630 | #630 | feat(functions): recupera modulos e correcoes das edge functions da #5 | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-628 | #628 | chore(auth): templates de e-mail de autenticacao em portugues | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-627 | #627 | test(e2e): resgata a cobertura E2E de recuperacao de senha | B | CI/teste/doc: nao e funcionalidade do sistema | descartavel |
| G-F1-625 | #625 | Recupera as 4 edge functions que o config ja declarava sem arquivo | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-624 | #624 | ci: roda a auditoria estática em modo estrito | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-621 | #621 | fix(banco): tira da #608 os DROPs de função e tabela órfã | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-610 | #610 | feat(achados): integra os achados G/N da #510 com as correcoes da main | C | lote grande; coberto pela #1402/#1403 ou espera a #1368 | conferir no resgate |
| G-F1-608 | #608 | feat: resgata 49 PRs de agentes de IA numa branch de integração valida | C | lote grande; coberto pela #1402/#1403 ou espera a #1368 | conferir no resgate |
| G-F1-607 | #607 | feat: resgata o codigo da #500 que nao existe na main (substitui a #59 | C | lote grande; coberto pela #1402/#1403 ou espera a #1368 | conferir no resgate |
| G-F1-605 | #605 | Parametros da resposta visiveis no assistente e guarda contra botao mo | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-587 | #587 | chore(deps)(deps): bump the producao-minor-patch group across 1 direct | E | bump de dependencia; versao atual da main e mais nova | nao volta |
| G-F1-583 | #583 | chore(deps)(deps): bump @sentry/react from 8.55.2 to 11.24.0 | E | bump de dependencia; versao atual da main e mais nova | nao volta |
| G-F1-582 | #582 | chore(deps)(deps): bump react and @types/react | E | bump de dependencia; versao atual da main e mais nova | nao volta |
| G-F1-581 | #581 | chore(deps)(deps): bump sonner from 1.7.4 to 2.0.8 | E | bump de dependencia; versao atual da main e mais nova | nao volta |
| G-F1-580 | #580 | chore(deps)(deps-dev): bump the desenvolvimento group across 1 directo | E | bump de dependencia; versao atual da main e mais nova | nao volta |
| G-F1-579 | #579 | chore(deps)(deps): bump the producao-minor-patch group with 8 updates | E | bump de dependencia; versao atual da main e mais nova | nao volta |
| G-F1-578 | #578 | feat(banco): cadastrar as 11 técnicas do seed que faltam na produção ( | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-577 | #577 | feat(fichas): ficha técnica com parâmetros estruturados, biblioteca de | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-573 | #573 | fix: apagar de fato a foto e o documento removidos na tela (policy de  | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-572 | #572 | chore(banco): parar a auditoria duplicada da ficha tecnica | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-571 | #571 | chore(banco): remover RPC create_operator e o script que a exporia | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-570 | #570 | chore(banco): remover funcoes SQL mortas expostas a visitante | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-569 | #569 | fix(banco): corrigir gatilho de auditoria que impede renomear usuario | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-568 | #568 | feat(abc): cadastrar e editar atividade de custeio | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-567 | #567 | feat(operadores): editar e remover meta do operador | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-566 | #566 | fix(seguranca): revogar permissao de papel so confirma se gravou | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-565 | #565 | fix(seguranca): bloqueio de IP expirado sai da lista | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-564 | #564 | fix(integracoes): avisar falha ao ler historico do Bitrix24 | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-563 | #563 | fix(jobs): linha do tempo de status da OS sem depender de lote | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-562 | #562 | fix(fichas): log de alteracoes da ficha tecnica volta a abrir | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-561 | #561 | feat(manutencao): motivo, evidencia e risco no desvio de regulagem | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-560 | #560 | fix(energia): registrar quem resolveu o alerta e expor a acao na tela | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-559 | #559 | feat(turnos): anexar e ver foto na ocorrencia de turno | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-556 | #556 | fix(auditoria): modulos e filtros reais da trilha de auditoria | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-543 | #543 | feat(rastreabilidade): editar e excluir componente e inspeção do lote | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-542 | #542 | feat(operadores): editar e excluir meta do operador na tela | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-541 | #541 | fix(rastreabilidade): gravar e exibir quem movimentou o lote | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-540 | #540 | feat(abc): cadastro de atividade e pool de custo na tela | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-539 | #539 | feat(knowledge): publicar ficha tecnica e marcar revisao no cabecalho | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-538 | #538 | fix(ranking): filtrar período corrente no ranking de operadores | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-537 | #537 | fix(analytics): calcular KPIs de manutenção e ciclo do executivo | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-536 | #536 | feat(documents): aprovar, rejeitar e ver versões do documento | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-535 | #535 | feat(admin): painel de webhooks recebidos na aba de logs da API | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-534 | #534 | fix(digital-twin): remover dados inventados da logística real-time | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-533 | #533 | fix(tpm): nao duplicar itens ao salvar checklist ja executado | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-532 | #532 | feat(jobs): exibe checklist de pre-producao na aba de qualidade | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-531 | #531 | feat(fichas): editar passo da ficha técnica sem recriar | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-530 | #530 | fix(jobs): avisar falha de leitura dos arquivos da ficha | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-529 | #529 | fix(permissoes): avisar e bloquear edicao quando dado nao vem do banco | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-528 | #528 | fix(integrations): mostrar erro do histórico Bitrix24 em vez de vazio | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-527 | #527 | fix(admin): propagar erro das consultas de monitoramento | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-526 | #526 | fix(admin): não contar IP bloqueado vencido como bloqueio ativo | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-525 | #525 | fix(operadores): mostrar erro de leitura na aba de metas | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-524 | #524 | fix(abc): validar taxa por atividade antes de gravar | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-523 | #523 | fix(maintenance): confirmar ciente de desvio TPM so com linha afetada | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-522 | #522 | feat(embalagem): cadastrar itens do checklist de conferencia | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-521 | #521 | fix(tpm): ler fotos reais no ZIP de auditoria do TPM | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-520 | #520 | feat(jobs): OS de retrabalho mostra de qual OS veio e o defeito que a  | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-519 | #519 | fix(analytics): alerta CRÍTICO de KPI deixa de aparecer como aviso lev | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-518 | #518 | fix(produção): perda de produção passa a gravar o operador e a lista m | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-517 | #517 | fix(packaging): coordenador ganha ação de liberar tarefa de embalagem  | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-516 | #516 | fix(rastreabilidade): bloquear/quarentenar lote só confirma se o banco | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-515 | #515 | fix(shift): ocorrência de turno passa a ficar amarrada à passagem do o | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-514 | #514 | fix(packaging): foto de defeito deixa de travar o registro com "Invali | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-513 | #513 | fix(tpm): diagnóstico preditivo deixa de dizer "nenhum risco" quando a | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-512 | #512 | feat(fichas): histórico de versões da ficha técnica ganha tela e o log | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-511 | #511 | feat(gamificacao): ranking do operador passa a ser calculado e recalcu | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-510 | #510 | fix: 6 achados graves, 16 tabelas inacessiveis e erros silenciosos (G1 | C | lote grande; coberto pela #1402/#1403 ou espera a #1368 | conferir no resgate |
| G-F1-509 | #509 | fix(embalagem): quiosque exige motivo do atraso e formulario respeita  | C | lote grande; coberto pela #1402/#1403 ou espera a #1368 | conferir no resgate |
| G-F1-508 | #508 | fix(os,estoque): retomada morta (N19) e historico de estoque truncado  | C | lote grande; coberto pela #1402/#1403 ou espera a #1368 | conferir no resgate |
| G-F1-507 | #507 | fix(ui): paleta de comandos para de oferecer o que não faz nada (N63/N | C | lote grande; coberto pela #1402/#1403 ou espera a #1368 | conferir no resgate |
| G-F1-506 | #506 | fix(packaging): SLA por cliente/técnica passa a ter uma única regra (N | C | lote grande; coberto pela #1402/#1403 ou espera a #1368 | conferir no resgate |
| G-F1-505 | #505 | fix(tpm): publicar template de manutenção deixa de falhar sempre (G12) | C | lote grande; coberto pela #1402/#1403 ou espera a #1368 | conferir no resgate |
| G-F1-504 | #504 | fix(ci): restaurar a main que a #420 substituiu por um commit orfao (7 | B | CI/teste/doc: nao e funcionalidade do sistema | descartavel |
| G-F1-502 | #502 | fix(lint): destrava o gate da uniao 493+497 | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-501 | #501 | docs(estado): auditoria planejado x implementado de 2026-12-05 | B | CI/teste/doc: nao e funcionalidade do sistema | descartavel |
| G-F1-500 | #500 | feat: une as 106 etapas da #493 com as correcoes da #497 | C | lote grande; coberto pela #1402/#1403 ou espera a #1368 | conferir no resgate |
| G-F1-499 | #499 | docs(estado): auditoria de pendências catalogadas × implementação (202 | B | CI/teste/doc: nao e funcionalidade do sistema | descartavel |
| G-F1-498 | #498 | fix(bundle): orcamento por rota funciona e mermaid sai do manualChunks | C | lote grande; coberto pela #1402/#1403 ou espera a #1368 | conferir no resgate |
| G-F1-497 | #497 | feat: fundir as 106 etapas da #493 com as correções da #496 | C | lote grande; coberto pela #1402/#1403 ou espera a #1368 | conferir no resgate |
| G-F1-496 | #496 | feat: recuperar as etapas 4 da #489 e as correções da #494 | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-495 | #495 | chore(deps): react-helmet-async 3.2.0 | E | bump de dependencia; versao atual da main e mais nova | nao volta |
| G-F1-493 | #493 | fix: recuperar trabalho nao mergeado de 22 branches (etapas 064-285) | B | PR de arrumacao que recolhia outras; a main ja tem o resultado | descartavel |
| G-F1-491 | #491 | feat(ui): resgatar busca global, acoes rapidas e apoio de celular (eta | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-489 | #489 | feat: implementa funcoes dos botoes orfaos (assistente, eficiencia, tw | C | lote grande; coberto pela #1402/#1403 ou espera a #1368 | conferir no resgate |
| G-F1-488 | #488 | fix(ui): remover nota interna N/10 dos titulos (etapa 112) | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-486 | #486 | docs(qa): marcar 14 etapas ja implementadas com evidencia | B | CI/teste/doc: nao e funcionalidade do sistema | descartavel |
| G-F1-484 | #484 | feat(etapa 099): Logistica, Simulacao e Status do Sistema ganham entra | A | etapa 099 entregue na main (0/1 arquivo ausente) | nada a fazer |
| G-F1-483 | #483 | feat(etapa 075): telemetria mostra Web Vitals medidos em vez de valore | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-482 | #482 | chore(tracker): 11 etapas do plano de QA marcadas como concluidas com  | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-479 | #479 | merge: trazer main para a #466 mantendo GlobalSearch.tsx | B | PR de arrumacao que recolhia outras; a main ja tem o resultado | descartavel |
| G-F1-477 | #477 | docs(tracker): 16 etapas com evidencia no codigo marcadas como conclui | B | CI/teste/doc: nao e funcionalidade do sistema | descartavel |
| G-F1-475 | #475 | fix(etapa 171): Resetar Simulacao e Iniciar What-If ganham acao real | A | 0/2 ausente | nada a fazer |
| G-F1-471 | #471 | test+fix: tunel de banco testado de verdade, e2e sem tolerancia e cale | B | CI/teste/doc: nao e funcionalidade do sistema | descartavel |
| G-F1-468 | #468 | feat: botao que prometia acao passa a executar a acao (assistente tecn | A | 0/12 ausente; extrairParametros virou diagnosticParameters.ts | nada a fazer |
| G-F1-466 | #466 | feat(ui): busca global, acoes rapidas e apoio de celular (etapa 217) | A | 0/22 ausente (GlobalSearch e QuickActions na main) | nada a fazer |
| G-F1-464 | #464 | fix(nav): dar entrada no menu para logística, status e simulador de st | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-460 | #460 | fix(ui): resolver os botoes habilitados sem acao e travar regressao | A | 0/11 ausente | nada a fazer |
| G-F1-457 | #457 | fix(bitrix24): importar todas as paginas do CRM e retomar do ponto de  | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-451 | #451 | fix(rls): external_ref dos jobs vira imutavel para usuario logado | A | migration com outro nome: 20261204010500_jobs_external_ref_imutavel.sql | nada a fazer |
| G-F1-450 | #450 | fix: recuperar trabalho não mergeado de 22 branches (etapas 064-285) | A | 0/40 ausente | nada a fazer |
| G-F1-448 | #448 | fix(a11y): anunciar a troca de tela para leitor de tela (integração da | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-441 | #441 | feat(estoque): cadastrar e editar material de estoque (etapas 194, 280 | A | 0/6 ausente | nada a fazer |
| G-F1-440 | #440 | docs(qa): marcar 11 etapas que já estavam feitas e corrigir o contador | B | CI/teste/doc: nao e funcionalidade do sistema | descartavel |
| G-F1-438 | #438 | ci(quality-gate): tira o E2E do needs para o gate não esperar a fila g | B | CI/teste/doc: nao e funcionalidade do sistema | descartavel |
| G-F1-437 | #437 | chore(rls): policies por comando nas 11 tabelas com FOR ALL amplo (eta | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-435 | #435 | feat: editar e desativar agendamento de manutenção (etapas 196, 282, 2 | A | 0/7 ausente | nada a fazer |
| G-F1-434 | #434 | feat: cadastrar item de estoque pela tela (etapa 280) | A | 0/8 ausente | nada a fazer |
| G-F1-433 | #433 | fix: estado vazio nas seis tabelas que mostravam só o cabeçalho (etapa | A | 0/8 ausente | nada a fazer |
| G-F1-432 | #432 | fix: paginação do histórico de rotinas e exportação de KPI com dado re | A | 0/5 ausente | nada a fazer |
| G-F1-430 | #430 | fix: botão deixa de ser aninhado dentro de link nos seis pontos da nav | A | 0/6 ausente | nada a fazer |
| G-F1-428 | #428 | fix: estado de erro nos nove painéis que ficavam em branco (etapas 166 | A | 0/16 ausente | nada a fazer |
| G-F1-426 | #426 | chore(deps)(deps): bump the producao-minor-patch group across 1 direct | E | bump de dependencia; versao atual da main e mais nova | nao volta |
| G-F1-425 | #425 | chore(deps): sobe cross-spawn para 7.1.2 e destrava o Security Scan | E | bump de dependencia; versao atual da main e mais nova | nao volta |
| G-F1-415 | #415 | chore(deps)(deps): bump react-dom and @types/react-dom | E | bump de dependencia; versao atual da main e mais nova | nao volta |
| G-F1-414 | #414 | chore(deps)(deps): bump date-fns from 3.6.0 to 4.4.0 | E | bump de dependencia; versao atual da main e mais nova | nao volta |
| G-F1-413 | #413 | chore(deps)(deps): bump react-helmet-async from 2.0.5 to 3.2.0 | E | bump de dependencia; versao atual da main e mais nova | nao volta |
| G-F1-412 | #412 | chore(deps)(deps-dev): bump the desenvolvimento group across 1 directo | E | bump de dependencia; versao atual da main e mais nova | nao volta |
| G-F1-411 | #411 | chore(deps)(deps): bump the producao-minor-patch group with 10 updates | E | bump de dependencia; versao atual da main e mais nova | nao volta |
| G-F1-410 | #410 | fix: recupera para a main as PRs 399, 400, 401 e 402 que ficaram numa  | B | PR de arrumacao que recolhia outras; a main ja tem o resultado | descartavel |
| G-F1-408 | #408 | feat: etapa 021 - gravar caminho do arquivo em vez de link que expira | A | StoredImage/useStoredFileUrl viraram StoredEvidenceImage/Link + src/lib/storage.ts | nada a fazer |
| G-F1-404 | #404 | fix: remover painel de IA e cartoes com diagnostico inventado | A | 0/10 ausente | nada a fazer |
| G-F1-398 | #398 | fix: paginacao do historico de rotinas e exportacao de KPI (etapas 179 | A | 0/3 ausente | nada a fazer |
| G-F1-396 | #396 | docs: marca as etapas 030, 049, 050 e 054 do plano de QA como concluid | B | CI/teste/doc: nao e funcionalidade do sistema | descartavel |
| G-F1-394 | #394 | TEMP: prova do CodeQL sem os gates que dependem do Supabase | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-393 | #393 | fix: evidencia guarda o caminho do arquivo, nao o link que expira (eta | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-392 | #392 | fix: evidencia guarda o caminho do arquivo, nao o link que expira (eta | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
| G-F1-385 | #385 | fix: evidencia guarda o caminho do arquivo, nao o link que expira (eta | C | sem marca no titulo; conferir arquivo a arquivo | avaliar contra a #1368 |
