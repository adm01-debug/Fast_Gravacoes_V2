# Substituição do Bitrix24 por sistema próprio

> **Estado em 2026-12-27:** os passos 1 e 2 estão **feitos**. Ver §5. O levantamento
> original (§2) é de 2026-12-24 (`73c9d60e66`) e fica abaixo como histórico do que
> existia antes da remoção.

> Levantamento medido na `main` em 2026-12-24 (`73c9d60e66`). Toda afirmação aqui
> tem a fonte: comando, arquivo ou consulta que a produziu.

## 1. Por que substituir

> ⚠️ A tabela abaixo é o inventário **antes** da remoção. O que sobrou está em §5.

O Bitrix24 era o CRM externo. Toda negociação, funil e automação de venda passava por
ele, fora do nosso banco e do nosso controle de acesso. O objetivo é que o funil viva
em `crm_negocios`, dentro do Supabase, com RLS e RBAC próprios.

## 2. Inventário do que dependia do Bitrix24

Medido com `git grep -l -i bitrix` na main: **50 arquivos** em `src/`, **35** em
`supabase/` e **41** em `docs/` — 126 no total.

| Camada | Item | Situação |
| --- | --- | --- |
| Edge Function | `supabase/functions/bitrix24-sync/index.ts` | ativa |
| Edge Function (helper) | `supabase/functions/_shared/bitrixWebhookAuth.ts` | ativa |
| Migration | `20261028223000_bitrix_oauth_states.sql` | aplicada |
| Tabela | `bitrix24_field_mappings` | vazia |
| Tabela | `bitrix24_oauth_states` | vazia |
| Tabela | `bitrix24_oauth_tokens` | vazia |
| Tabela | `bitrix24_sync_history` | 500 linhas — **ver §4** |
| Página | `src/pages/Bitrix24ConfigPage.tsx` | rota de configuração |
| Página | `src/pages/CrmPipelinePage.tsx` | **é o substituto** |
| Componentes | `Bitrix24SyncHistory`, `Bitrix24SyncPanel`, `SyncSchedulePanel`, `Bitrix24MappingDialog`, `IntegrationHub` | UI de sync |
| Hooks | `useBitrix24Sync` | polling de status |
| Serviços | `integrationsService.ts`, `syncEndpoints.ts` | chamada da edge function |
| Env vars | `BITRIX`, `BITRIX_MAX_PAGES`, `BITRIX_PAGE_DELAY_MS`, `BITRIX_WEBHOOK_SECRET_HEADER`, `BITRIX_WEBHOOK_SECRET_QUERY` | secrets do Supabase |

## 3. O substituto

`src/features/crm/` — CRM nativo, integrado ponta a ponta:

- **Tabela** `crm_negocios` (migration `20261230140001_crm_negocios_substituto_bitrix24.sql`),
  com `estagio` travado por CHECK nos 6 estágios, `origem` (`nativo`/`importado_bitrix`)
  e `legado_bitrix_deal_id UNIQUE` para eventual importação futura.
- **Histórico** `crm_negocio_historico` — toda mudança de estágio é auditável, o que no
  Bitrix era automação de terceiro.
- **RLS**: 4 policies (`leitura`, `criacao`, `atualizacao`, `exclusao`) + GRANT na mesma
  migration.
- **Rota** `/crm` (`AppRoutes.tsx:307`), protegida por `allowedRoles={['coordinator','manager']}`.
  O `IntegrationHub` já aponta para ela.
- **Regras de negócio** em `crmService.ts`: transições de estágio validadas
  (`TRANSICOES_PERMITIDAS`), geração de OS com rollback se o vínculo falhar, bloqueio de
  edição/exclusão quando já existe OS, espelho `status ↔ estagio`.
- **Testes** `crmService.test.ts` — 6 casos cobrindo a trava do funil, a geração única de
  OS e o espelho de status. Passando localmente.

## 4. Os 500 registros de `bitrix24_sync_history`

`COUNT(*)` real = 500. Mas **não é histórico de negócio**:

- todos pertencem a **um único run**, em `2026-07-22 20:00:02 → 20:00:22` (20 segundos);
- `status = partial`;
- `jobs` com `order_number LIKE 'BTX-%'` = **0**;
- `crm_negocios` não existia até esta entrega.

Ou seja: **zero negócio real trafegou pelo Bitrix24**. É log de uma sincronização que
falhou em 20 segundos. Não há dado de negócio a migrar.

## 5. Ordem de execução (sem perda de funcionalidade)

A regra é: **o substituto entra primeiro, o Bitrix sai depois.**

1. ✅ **CRM nativo** (`#1002`) — tabela, RLS, rota, serviço, testes. Na main.
2. ✅ **Remover o código do Bitrix** — na main. Conferido em 27/12 com
   `git ls-tree -r --name-only origin/main supabase/functions/` (nenhuma pasta com
   "bitrix" na lista, e a `bitrix24-sync` é uma das 41 funções contadas pelo
   `quality:edge-contract`) e `git grep -il bitrix origin/main -- src/` (8 arquivos,
   todos **do substituto** ou **de teste que prova a remoção, ver §5.1).
3. ⏳ **Desligar os secrets** `BITRIX*` no Supabase — depende do passo 2 estar em
   produção. Só o dono faz, pela conta do Supabase. Nenhuma função lê esses secrets
   hoje: o grep em `supabase/functions/` não encontra "BITRIX".
4. ⏳ **Arquivar as 4 tabelas** `bitrix24_*` (mantidas para auditoria; nenhuma tem dado
   de negócio).

### 5.1 O que ainda cita "bitrix" na `main` (e por que fica)

| Arquivo | Por que fica |
| --- | --- |
| `src/features/crm/services/crmService.ts` | é o substituto; cita o Bitrix no comentário da regra |
| `src/pages/CrmPipelinePage.tsx` | rótulo `Importado do Bitrix24` para negócio legado |
| `src/components/integrations/IntegrationHub.tsx` | comentário: o hub aponta para `/crm` |
| `src/integrations/supabase/types.ts` | coluna `legado_bitrix_deal_id`, parte do schema |
| `src/test/syncAgendaSemBitrix24Migration.test.ts` | **prova** que `agendar_sync` não aceita mais `'bitrix24'` |
| `src/test/routePathMaps.test.ts` | prova que a rota `/bitrix` saiu do mapa |
| `src/test/agendarSyncCadastrosMigration.test.ts` | prova que `'erp'` substituiu `'bitrix24'` |
| `supabase/migrations/20261229120000_bx01_agenda_sem_bitrix24.sql` | tira `'bitrix24'` do CHECK e do `agendar_sync` |

### Por que a #1172 não vira PR própria

A `#1177` é a `#1172` mais um fix de 2 linhas no `IntegrationHub` (aponta para `/crm`
em vez de `/kanban`). É o mesmo trabalho, corrigido. A `#1172` foi arquivada na tag
`arquivo/2026-12-24/bitrix24-1172` (`bc55e1a532`) para nada se perder.

## 6. O que **não** pode acontecer

- Nenhuma funcionalidade nova pode ser construída dependendo do Bitrix24.
- Não remover a integração antes do passo 1 estar na main.
- Não apagar as tabelas `bitrix24_*` sem que alguém confirme que a auditoria não é mais
  necessária.