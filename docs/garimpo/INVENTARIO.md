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

## Leitura do conjunto

1. **15 das 26 sao DDL** (migration em producao) e por isso estao na regra 8 — prontas,
   esperando a marca do dono. Nao e falta de trabalho: e a fila.
2. **4 sao CI** (#1395, #1396, #1370, #1369) e **2 delas destravam todas as outras**.
   Enquanto a CI estiver vermelha por causa do guard, nada fica verde — inclusive o que ja esta pronto.
3. **3 estao prontas e podem juntar sem esperar nada**, assim que houver verificacao verde:
   #1401, #1385, #1375 (as duas ultimas compoem com a #1400).
4. **2 tem conflito** (#1368, #1369) e sao as maiores; precisam de rebase em ramo proprio.

## Perguntas para o dono (regra de negocio, nao travam o resto)

1. O download da base pelo navegador (E153, #1379) sai de vez, ou volta como exportacao
   auditada por um perfil especifico? O veredito E (exportar/baixar dado nao volta)
   fecha o assunto, mas ninguem registrou o porque ao usuario.
2. As 15 entregas de DDL: aplicar em leva unica (mais rapido, mais risco por rodada) ou em
   duas levas (as de seguranca primeiro)? A #1388 e a de maior efeito imediato: 16 rotinas
   automaticas tomam 401 hoje.

## F2 — Git (ramos, stash, worktrees)

Varredura: 2.613 ramos remotos fora da main e de arquivo/*; 4 stash; 44 worktrees.
Dos 2.613: 554 sao origin-pull/N (espelhos de PR), 1.134 pr/N, 856 prhead/N, 1.198 de PR fechada.
Sobram 45 ramos com nome de agente; 26 tem entrega aberta (ja inventariados acima) e **13 nao tem PR**.

| Item | Ramo | O que faz | Veredito | Evidencia | Destino |
|---|---|---|---|---|---|
| G-F2-01 | entrega-unica-261229-0130 | consolidou 9 ramos de agente **que nao existem mais no remoto** (botoes-de-toque, ip-real-do-visitante, memoria-do-build, testes-oculos, testes-gamificacao-e-hooks, resgate-telas, contrato-de-erro, acoes-recusadas-pelo-banco, correcoes-de-telas) | **C — maior resgate pendente** | 25 commits; 159 arquivos alterados (7.860 linhas) e **69 arquivos que nao existem na main** (query-state.tsx, Podium, RewardsShop, useExecucaoTPM, edgeFunctions.ts, 30+ testes); esta 1 commit atras da main | ramo proprio a partir da main, aplicar e provar antes de marcar arquivo/ |
| G-F2-02 | copilot/fix-e097-rotinas-aceitas-261230-0200 | versao ANTERIOR da E097 (7 commits, sem volta) | **B** — a #1388 e a versao madura (validada contra os 16 comandos reais e com arquivo de volta) | mesmo caminho de migration, menos a prova | marcar arquivo/ e apagar |
| G-F2-03 | copilot/fix-guard-graphify-sem-pasta-261230-1200 | guard tolerante quando supabase/functions nao existe | **B** — a #1396 faz isso **e** o checkout limpo nos 8 jobs | git diff #1396 x este ramo = so as 4 linhas do guard | marcar arquivo/ e apagar |
| G-F2-04 | copilot/infra-checkout-limpo-261230-1215 | checkout limpo em todos os jobs do ci.yml | **B** — e exatamente a metade clean: true da #1396 | 1 commit 7a6307c53c; diff contra #1396 = so o guard | marcar arquivo/ e apagar |
| G-F2-05 | copilot/fix-runners-pr-261229-2330 | jobs apontavam para executor-local fixo | **A/superada** — a #1390 ja entrou e usa a forma condicional (ars.EXECUTOR_LOCAL) nos 8 jobs; a fixa quebraria em PR de fork | git show origin/main:.github/workflows/ci.yml = 8 ocorrencias condicionais | marcar arquivo/ e apagar (a fixa e pior) |
| G-F2-06 | tmp1006 | adota PageHeader em 6 telas + remove duplicado do Design System | **A** — a main ja tem PageHeader nas 6 | grep -c PageHeader = 2 em cada uma das 6 na main | marcar arquivo/ e apagar |
| G-F2-07 | claude/fix-rascunho-agendamento-261227-1100 | rascunho do QuickJobDrawer + teste de guarda | **A** — main tem 24 ocorrencias de rascunho/draft e o guarda.test | git show origin/main:...QuickJobDrawer.tsx | marcar arquivo/ e apagar |
| G-F2-08 | copilot/chore-relatorios-os-qualidade-261227-1603 | linha no itens.csv da auditoria | **A** — o csv foi consolidado pela #1208 | itens.csv na main ja tem 9 PRs concorrentes | marcar arquivo/ e apagar |
| G-F2-09 | copilot/docs-correcao-auditoria-261227-1611 | 6 docs corrigidos | **A** — 1 identico, 5 no csv/mesma familia ja consolidada pela #1208 | git diff origin/main.. | marcar arquivo/ e apagar |
| G-F2-10 | resgate/1128b | 81 commits, 242 arquivos | **B (duplicata)** — conteudo identico ao claude/chore-consolida-61-prs | git diff entre os dois = vazio | marcar arquivo/ e apagar (guardar o outro) |
| G-F2-11 | claude/chore-consolida-61-prs-261225-2235 | 79 commits, 269 arquivos | **C — resgatar parcial** | nao esta na main; e o gemeo sobrevivente do 1128b | avaliar junto com G-F2-01 |
| G-F2-12 | claude/fix-rascunho-.../copilot/fix-nav-crm-1172-261230 | navegacao do CRM + 68 arquivos | **C** | nao esta na main | avaliar (68 arqs) |
| G-F2-13 | copilot/resgata-1365-migrations-261229-2240 | resgate da 1365: 51 arquivos, trava-bitrix.mjs, substituicao-bitrix24-codigo-vivo.md | **C** | nao esta na main | **avaliar primeiro: mexe no Bitrix** |

### Stash (4)

| Item | Stash | O que e | Veredito |
|---|---|---|---|
| G-F2-S0 | stash@{0} | WIP em copilot/fix-e401-ordem-da-fila (o ramo entregou f028340abf) | **A** — o trabalho segue no ramo da #1380 |
| G-F2-S1 | stash@{1} | merge do claude/fix-carimbo-cron-auto-promote | **NAO VERIFICADO** — precisa abrir e comparar com a main |
| G-F2-S2 | stash@{2} | merge do claude/fix-assinatura-lote | **NAO VERIFICADO** |
| G-F2-S3 | stash@{3} | contrato-deno-globalthis | **NAO VERIFICADO** |

**Proibido** git stash drop durante o garimpo: os 3 nao verificados ficam onde estao.
