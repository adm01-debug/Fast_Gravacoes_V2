## Causa

O `IntegrationHub` era o **único** ponto de entrada do CRM que ainda apontava para
`/kanban` (dashboard legado). A navegação lateral, os rótulos de rota e o
pré-carregamento já estavam migrados para o CRM próprio:

- `src/components/layout/sidebar/sidebarNavConfig.ts:40` → `/crm`
- `src/lib/routeLabels.ts:57` → `CRM / Negócios`
- `src/lib/prefetchRoutes.ts:36` → `/crm`
- `src/routes/AppRoutes.tsx:307` → `<Route path="/crm" ... CrmPipelinePage />`

Resultado prático: quem clicava em "Abrir CRM" no hub caía no Kanban, não no CRM.
Um caminho para dois sistemas diferentes.

## Correção

`src/components/integrations/IntegrationHub.tsx`

- L125-126: comentário `(negócios/kanban)` / `/kanban` → `(negócios)` / `/crm`
- L132: `<Link to="/kanban">Abrir CRM</Link>` → `<Link to="/crm">Abrir CRM</Link>`

## O que foi verificado

| Verificação | Resultado |
|---|---|
| `npm run lint` | exit 0, zero erros/warnings |
| `npm run typecheck` | exit 0, zero erros (app + node) |
| `npx vitest run src/test/routePathMaps.test.ts` | 6/6 passed, 4,02s |
| `git diff --stat` | 1 file changed, 2 insertions(+), 2 deletions(-) |
| `git diff --name-status` | um único `M` — zero `A`/`D`/`R` |
| Sobreposição com PRs abertas | `grep -c 'integrations/IntegrationHub'` → 0 em #1364, #1365, #1366 |

Nenhuma edge function ou migration é tocada: `supabase/functions/bitrix24-sync` e
`supabase/functions/_shared/bitrixWebhookAuth.ts` não existem na `main` — este é o
último ponto de divergência do front na substituição do Bitrix24 (passo 2 do
`docs/substituicao-bitrix24.md`).
