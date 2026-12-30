# Substituição do Bitrix24 no Fast_Gravacoes_V2 — inventário de código vivo

Medido em **27/12/2026** sobre `origin/main`. Este arquivo responde só a uma pergunta: **o que no código
ainda depende do Bitrix24 hoje?** Histórico, migrations antigas e documentação ficam no mapa principal
(`docs/substituicao-bitrix24.md`).

## Como medir (para não repetir a confusão de números)

| Medição | O que conta | Fast_Gravacoes_V2 em 27/12 |
|---|---|---|
| `gh api search/code?q=bitrix+repo:...` (`.total_count`) | **arquivos com o nome no caminho ou no conteúdo**, todos os tipos | **110** |
| `git grep -il bitrix origin/main \| wc -l` | arquivos versionados que citam a palavra | **118** |
| código vivo (`src/`, `supabase/functions/`) | arquivos de aplicação | **10** |

Os três números não são comparáveis entre si nem com o mapa de 23/12, que conta **portas** (edge functions).
A diferença entre 110 e 118 é só de indexação: a busca do GitHub não indexa tudo (binário, arquivo grande,
`.gitignore`) e às vezes conta o mesmo conteúdo por caminho. **Nenhum dos dois mede dependência.**

## Portas: nenhuma

`git ls-tree -r --name-only origin/main supabase/functions/` → **41 funções, nenhuma com "bitrix"**. As
funções `bitrix24-integration` e `bitrix24-sync` foram removidas e há teste que impede o retorno
(`src/test/syncAgendaSemBitrix24Migration.test.ts`, migration `20261229120000_bx01_agenda_sem_bitrix24.sql`).

## Código vivo que cita o nome — e por que fica

| Arquivo | Linha | Natureza | Ação |
|---|---|---|---|
| `src/features/crm/services/crmService.ts` | 8, 80 | comentário: o CRM nativo substitui o funil do Bitrix | fica (registro histórico) |
| `src/features/crm/services/crmService.test.ts` | — | teste do substituto | fica |
| `src/components/integrations/IntegrationHub.tsx` | 126 | comentário: o hub aponta para a tela nativa | fica |
| `src/pages/CrmPipelinePage.tsx` | 354 | rótulo de **origem do dado**: `origem === 'importado_bitrix'` → "Importado do Bitrix24" | fica: descreve a procedência de negócio que veio na migração |
| `src/pages/CrmPipelinePage.tsx` | 464 | comentário | fica |
| `src/integrations/supabase/types.ts` | — | tipo gerado das tabelas `bitrix24_*` que ainda existem no banco | fica enquanto as tabelas existirem |
| `src/test/routePathMaps.test.ts` | 8 | comentário: a rota `/bitrix` foi retirada do app | fica |
| `src/test/agendarSyncCadastrosMigration.test.ts` | 8 | comentário | fica |
| `supabase/functions/_shared/promo-tarefas/contratos.gerado.ts` + teste | — | contrato do produto (promo-tarefas) compartilhado entre sistemas | fica |
| `supabase/promo-tarefas/*.sql` | — | modelo de dados do produto promo-tarefas | fica |

**Nenhum desses chama a API do Bitrix.** Não há URL, webhook, token nem chamada HTTP do Bitrix no código
vivo — a verificação é o próprio grep: os 10 arquivos acima são comentário, rótulo, tipo gerado ou contrato.

## Tabelas que continuam no banco (não são dependência de código)

Criadas em dez/2025 e ainda presentes: `bitrix24_sync_history`, `bitrix24_oauth_tokens`,
`bitrix24_field_mappings`, `bitrix24_oauth_states`. Nenhuma edge function as consulta. Só devem ser
removidas depois de conferir, com o dono, que nenhum relatório histórico depende delas — o registro de
sincronização que existiu é dado de auditoria.

## O que ainda precisa de decisão (não é Bitrix, mas nasceu da saída dele)

Quando `IntegracaoBitrix.tsx` e a edge `bitrix24-integration` saíram, a tela que editava os parâmetros de
negócio saiu junto. Continuam gravados, sem tela: `bitrix_spa_ocorrencias_id`, **meta de OTIF** e
**horas de SLA**.

- `bitrix_spa_ocorrencias_id`: **o Fast não lê** (`git grep` → zero ocorrências em `src/` e
  `supabase/functions/`; só aparece no comentário `supabase/promo-tarefas/modelo_chaves_mestras.sql:8`).
  Não é perda do Fast.
- **Meta de OTIF** e **horas de SLA**: o Fast calcula SLA por tarefa de embalagem (`computeSla`,
  `src/pages/PackagingDashboard.tsx:56-61`) a partir de `packaging_sla_overrides` e das configurações da
  tela — não desse parâmetro. A tela de parâmetros de negócio é do produto promo-tarefas.

Registrado aqui para não se perder: a dívida é de tela do produto promo-tarefas, não do Fast.