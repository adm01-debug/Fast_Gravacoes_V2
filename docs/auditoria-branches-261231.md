# Auditoria de branches — 31/12/2026

Fotografia de 31/12/2026, 11:35 UTC. Branch padrão: `main` em `cd8a6fcd` (única protegida). Clone completo, 56 branches além da `main`, 42 PRs abertas.

**Resultado:** 6 EXCLUÍDAS · 8 MANTIDAS · 42 ATIVAS (commit nas últimas 24h, não tocadas). Nenhuma PR aberta foi fechada: nenhuma das excluídas tinha PR aberta.

## Como foi provado

1. `git rev-list --count origin/main..B` = 0.
2. `git merge-tree --write-tree origin/main B` com saída 0 e árvore igual à da `main` (`c9265c7c`).
3. No resto, comparação por arquivo e por linha: mesmo blob na `main`; blob que já esteve na `main`, com o commit; linhas de B ausentes na `main`, com o commit que as trocou.

Título, nome da branch e status da PR não contaram como prova.

## EXCLUÍDAS (6)

Restaurar: `git push origin <SHA>:refs/heads/<branch>`. A ponta foi reconferida antes de excluir e a ausência, depois (`git ls-remote`).

| Branch | SHA | PR | Prova |
|---|---|---|---|
| `computador_local` | `da5f0706a6dd03ac632b8c4e1dd9e16c26aea5c7` | — | Passo 1: 0 commits à frente. |
| `tmp1006` | `826c0e4a3c274a9a7bbe69c56a4a311af62bba29` | — | Passo 2: merge devolve a própria árvore da `main`. |
| `claude/fix-rascunho-agendamento-261227-1100` | `dfd3531c72f0bd6129383044e24868f32671de66` | #1284 mergeada | Mesmo patch-id do squash `89c7dfb4`. Única linha diferente: `saveDraft`, sem uso, retirado em `ef09296f` (`QuickJobDrawer.tsx:47`). |
| `copilot/chore-relatorios-os-qualidade-261227-1603` | `fdf6a58e9c4bab6575870dae2bca419c20d0971f` | #1182 mergeada | Mesmo patch-id do squash `8dd81daa`; 0 linhas ausentes na `main`. |
| `copilot/fix-nav-crm-1172-261230` | `6293791cb3be7653b7514dcbe1e4c2402a627166` | #1177 mergeada | Conteúdo entrou no squash `25a10940`. O que difere foi substituído: rótulo do CRM (`5e4018d0`, `permissions.ts:202`), teste do webhook (`d245c5cc`), README das functions (`f07c521c`), baseline de `any` (`404b8ac2`). |
| `copilot/fix-runners-pr-261229-2330` | `d48d5699423c7d1ed9e0823947c799f99370eef3` | #1372 fechada | Obsoleta: `cd8a6fcd` (#1390) trocou de propósito os mesmos 10 `runs-on` do `ci.yml` (linhas 39 a 734), com alternativa ao runner fixo. |

## MANTIDAS (8)

Todas têm conteúdo que não existe na `main`. "Arquivos" = arquivos com ao menos um trecho ausente ou diferente.

| Branch | SHA | PR | O que falta na `main` | Por que não foi portada |
|---|---|---|---|---|
| `copilot/docs-correcao-auditoria-261227-1611` | `733229f9a3` | #1185 mergeada | 24 linhas do `itens.csv` desfeitas por `9b7f6230` (#1208). O restante já está na `main`. | Portada na #1418. Excluir quando ela for mergeada e a prova for refeita. |
| `copilot/recupera-branches-locais-261231-1300` | `2a97d7fde1` | #1368 aberta, em conflito | 243 arquivos: telas, testes, edge functions, 3 workflows e migrations. | Grande, com DDL e CI. |
| `copilot/fix-cota-actions-freio-261231-1400` | `3ae64ac233` | #1369 aberta, em conflito | 222 arquivos. É ancestral da #1368: todos os commits dela estão lá. | Grande, com DDL e CI. |
| `entrega-unica-261229-0130` | `bf093424ec` | — | 159 arquivos. É ancestral da #1402: todos os commits dela estão lá. | Grande. Pode sair quando a #1402 for mergeada. |
| `claude/chore-consolida-61-prs-261225-2235` | `731fbc6eb2` | #1255 fechada | 92 arquivos: recharts 2 → 3 (`package.json:141`, `src/lib/recharts.ts`), formulários com esquema (metas, logística, limites), `useSchedulingData`, `edgeAuthMatrix.test.ts`, 4 migrations. | Grande, com DDL e versão major de dependência. |
| `resgate/1128b` | `18084b5c45` | — | 67 arquivos, todos também na lista da branch acima. Inclui as mesmas 4 migrations. | Grande, com DDL. |
| `copilot/resgata-1365-migrations-261229-2240` | `b8a6369b73` | #1376 fechada | 49 arquivos, 22 migrations, duas delas retiradas da `main` em `ef09296f` (#1300). A #1389 (aberta) leva a maior parte, renumerada. | DDL em produção. |
| `copilot/fix-e097-rotinas-aceitas-261230-0200` | `0218eb07fd` | #1371 fechada | Migration `20261231250000_e097_…` e o arquivo de volta. Comentário na PR diz que ela não aplica e que a #1388 (aberta) a reescreve. | DDL em produção. Nada na `main` a substitui ainda. |

**Banco: NÃO VERIFICADO.** O acesso ao projeto `uoujzvpecohinketylud` foi negado nesta sessão (MCP sem permissão; API de gestão com 401). Nenhuma exclusão dependeu disso: toda branch com migration ausente na `main` foi mantida.

## ATIVAS (42)

Corte: 30/12/2026 11:27 UTC. Prova: data do último commit (`git log -1 --format=%cd`). "Resíduo" = `git diff --shortstat` entre a `main` e o merge simulado.

| Branch | SHA | Último commit (UTC) | Frente/atrás | PR | Resíduo |
|---|---|---|---|---|---|
| `copilot/lote-d-funcionalidade-261231-0735` | `08622013ce` | 31/12 11:11 Copilot App | +2/-0 | #1417 aberta | 10 arq +548 |
| `copilot/lote-b-guarda-desfazer-261231-1100` | `6820d53915` | 31/12 11:04 Copilot App | +2/-0 | #1416 aberta | 12 arq +690 |
| `copilot/lote-b-banco-261231-0710` | `e80e9a8cb1` | 31/12 10:29 Copilot | +1/-0 | #1415 aberta | 12 arq +648 |
| `copilot/resgate-banco-1365-261231-0600` | `c1a15fa896` | 31/12 09:59 Copilot | +1/-0 | #1414 aberta | 15 arq +799 -8 |
| `copilot/fix-alarme-falso-rotina-261231-0930` | `8c09eee486` | 31/12 08:41 copilot | +1/-0 | #1413 aberta | 8 arq +614 -9 |
| `copilot/fix-ip-real-do-visitante-261231-0810` | `0df79395fd` | 31/12 08:17 Copilot App | +2/-0 | #1412 aberta | 10 arq +338 -76 |
| `copilot/fix-stub-uv-restaura-graphify-261231-0655` | `761f772ba7` | 31/12 07:24 Copilot App | +1/-0 | #1411 aberta | 1 arq +9 -7 |
| `copilot/infra-freio-desliga-sparse-261231-0750` | `231963a8d0` | 31/12 05:10 Copilot App | +3/-0 | #1410 aberta | 2 arq +120 -3 |
| `resg/copilot-resg-1365-completo-261231-0200` | `b5813c2cb5` | 31/12 04:44 Copilot | +6/-0 | #1407 aberta | 21 arq +1144 -38 |
| `resg/copilot-lote-b-rotinas-261231-0500` | `6266d4af36` | 31/12 03:55 Copilot App | +1/-0 | #1409 aberta | 11 arq +1070 -6 |
| `resg/copilot-lote-a-seguranca-261231-0445` | `6db7b20920` | 31/12 03:24 Copilot | +3/-0 | #1408 aberta | 20 arq +1277 -5 |
| `copilot/fix-e097-formato-real-261230-0845` | `4523a1589d` | 31/12 02:43 Copilot | +9/-0 | #1388 aberta | 6 arq +622 |
| `resg/copilot-resg-telas-auditoria-261230-2150` | `4db13adb0d` | 31/12 00:42 Copilot | +1/-0 | #1406 aberta | 46 arq +4234 |
| `resg/copilot-resg-c-seg-261230-2140` | `5ee8e18727` | 31/12 00:41 copilot | +4/-0 | #1405 aberta | 16 arq +624 -67 |
| `copilot/feat-resgata-22-perdas-261231-2345` | `b43c58edbf` | 30/12 22:40 Copilot | +3/-0 | #1404 aberta | 59 arq +5038 -1 |
| `copilot/feat-resgata-e321-e-auditgate-261231-1730` | `82394f9e6c` | 30/12 22:40 Copilot | +4/-0 | #1403 aberta | 6 arq +576 -3 |
| `copilot/fix-a1148-assistente-status-real-261231-2150` | `7aa21cd0ad` | 30/12 20:43 Copilot App | +8/-0 | #1401 aberta | 3 arq +803 |
| `copilot/feat-resgata-entrega-unica-261231-1635` | `88cc13a3e4` | 30/12 19:47 Copilot App | +26/-0 | #1402 aberta | 159 arq +7860 -443 |
| `copilot/fix-e470-bx02-derruba-tabelas-bitrix-261231-2100` | `5b485f2579` | 30/12 18:30 copilot | +1/-0 | #1400 aberta | 3 arq +220 |
| `copilot/fix-e321-funde-1381-1398-261231-1600` | `f4bfa9fb45` | 30/12 18:02 Copilot | +2/-0 | #1399 aberta | 2 arq +633 |
| `copilot/fix-telefone-perfil-visao-261230-1340` | `66c6d03412` | 30/12 17:25 Copilot App | +1/-0 | #1397 aberta | 5 arq +90 -4 |
| `copilot/infra-ci-workspace-limpo-261230-1330` | `f7b6f1a246` | 30/12 16:16 Copilot App | +1/-0 | #1396 aberta | 1 arq +22 |
| `copilot/infra-freio-limpa-sparse-261230-1230` | `d4587a25c4` | 30/12 15:37 Copilot App | +1/-0 | #1395 aberta | 1 arq +12 |
| `copilot/infra-checkout-limpo-261230-1215` | `7a6307c53c` | 30/12 15:02 Copilot App | +1/-0 | #1394 fechada | 1 arq +15 |
| `copilot/fix-guard-graphify-sem-pasta-261230-1200` | `35b88a1941` | 30/12 15:00 Copilot App | +1/-0 | #1393 fechada | 1 arq +7 |
| `copilot/fix-cota-artefatos-261230-0100` | `5848356181` | 30/12 14:54 Copilot App | +1/-0 | #1370 aberta | 8 arq +39 -12 |
| `copilot/fix-auditoria-muda-261229-2115` | `3776b9c1f6` | 30/12 14:54 Copilot App | +1/-0 | #1373 aberta | 2 arq +55 |
| `copilot/recupera-pr1346-261229-2139` | `4e7d7d5d2a` | 30/12 14:54 Copilot App | +1/-0 | #1374 aberta | 46 arq +4234 |
| `copilot/recupera-pr1364-261229-2155` | `1c5a868ac2` | 30/12 14:54 Copilot App | +2/-0 | #1375 aberta | 20 arq +4481 |
| `copilot/fix-regressao-1223-logistica-261230-0000` | `ff6ec18689` | 30/12 14:54 Copilot App | +1/-0 | #1377 aberta | 6 arq +151 -67 |
| `copilot/fix-e152-truncate-e-tabelas-sem-policy-261230-0330` | `27c84ff4b7` | 30/12 14:54 Copilot | +1/-0 | #1378 aberta | 1 arq +127 |
| `copilot/fix-e153-sem-download-da-base-261230-0410` | `a0d63637ae` | 30/12 14:54 Copilot | +2/-0 | #1379 aberta | 3 arq +40 -28 |
| `copilot/fix-e401-ordem-da-fila-261230-0445` | `1cdab5654b` | 30/12 14:54 Copilot App | +1/-0 | #1380 aberta | 2 arq +20 -3 |
| `copilot/feat-jornada-barramento-261230-0545` | `ef5b2014bd` | 30/12 14:54 Copilot | +1/-0 | #1382 aberta | 1 arq +122 |
| `copilot/feat-e416-historico-sla-261230-0625` | `f77318ca43` | 30/12 14:54 Copilot App | +1/-0 | #1383 aberta | 7 arq +346 -10 |
| `copilot/fix-e417-leitura-sem-carimbo-261230-0645` | `c64ec0e6d3` | 30/12 14:54 Copilot App | +1/-0 | #1384 aberta | 3 arq +65 -8 |
| `copilot/fix-e470-manifesto-sem-bitrix-261230-0655` | `397c865b70` | 30/12 14:54 Copilot App | +1/-0 | #1385 aberta | 3 arq +49 -4 |
| `copilot/feat-e496-cancelar-manutencao-261230-0715` | `9c923db687` | 30/12 14:54 Copilot | +1/-0 | #1386 aberta | 9 arq +501 -13 |
| `copilot/fix-e523-resgate-saldo-validado-261230-0810` | `16b922c0e9` | 30/12 14:54 Copilot | +2/-0 | #1387 aberta | 3 arq +282 -5 |
| `copilot/fix-1376-sem-duplicata-nem-empate-261230-0940` | `064bfdbbd1` | 30/12 14:53 Copilot | +1/-0 | #1389 aberta | 25 arq +2142 -36 |
| `copilot/fix-teste-mainlayout-flaky-261230-1150` | `ba24796d84` | 30/12 14:52 Copilot App | +1/-0 | #1392 aberta | 1 arq +8 -3 |
| `dependabot/npm_and_yarn/minimatch-11.0.31` | `647b1a4c8b` | 30/12 13:03 dependabot | +1/-1 | #1391 aberta | 1 arq +8 -82 (bot, não portar) |

## Criadas nesta auditoria

| Branch | PR | Conteúdo |
|---|---|---|
| `claude/chore-restaura-24-itens-csv-261231-1131` | #1418 | As 24 linhas perdidas do `itens.csv`, reconferidas na `main` atual. |
| `claude/chore-auditoria-branches-261231-1135` | #1419 | Este arquivo. |

## Achados fora do escopo (não corrigidos)

- **CI sem aprovar nada desde 26/12.** Último `ci.yml` verde: 26/12 17:41 UTC. Dois defeitos independentes medidos nos logs: o checkout do runner próprio vem incompleto (`Dependencies lock file is not found`, nas #1416 e #1418) e, quando vem completo, 2 testes de automação caem com `Comando uv falhou` (na #1410). As correções estão espalhadas nas #1395, #1396, #1410 e #1411.
- **Branch `contexto` não existe mais no remoto.** O `AGENTS.md` manda lê-la antes de toda tarefa.
- **`itens.csv`:** as linhas A.18.86 e A.18.92 estão coladas num registro só (19 colunas em vez de 10).
- **`openapi-edge-functions.yaml:6`** diz 38 functions; há 41 pastas.
