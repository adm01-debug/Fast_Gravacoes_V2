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
