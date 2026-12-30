# Auditoria — código órfão em `src/` (2026-12-17)

> Relatório de execução. Pergunta: o que existe em `src/` que foi criado ou extraído e **nada consome**
> (o padrão `cadastros-nav-items`: o módulo existe e ninguém o importa)?
> Commit-base: `9c5026e07a9d3c4284944730b340690227587aec`. Inventário de trabalho (fora do git):
> `.orfaos/inventario.json`.

## Resposta curta

**Dois arquivos**, os dois do mesmo resgate em massa (#594). Os dois foram ligados nesta auditoria:
[#903](https://github.com/adm01-debug/Fast_Gravacoes_V2/pull/903) e
[#904](https://github.com/adm01-debug/Fast_Gravacoes_V2/pull/904). Não há módulo `cadastros-nav-items`
no repo (`grep -rn "cadastros-nav-items\|cadastrosNavItems" src/` → 0 ocorrências): ou já foi resolvido,
ou o nome era ilustrativo.

## Como foi medido

Entrada única: `src/main.tsx` (`index.html:111`). Grafo de importação construído resolvendo o alias
`@/` → `src/` (`tsconfig.app.json` `paths` + `vite.config.ts:55`), `import`/`export … from`, import
lateral e `import()` dinâmico. `import.meta.glob`: nenhum em `src/`. Barrels (`index.ts`) medidos em
passe separado, e cada arquivo alcançável só por re-export de barrel foi reconferido símbolo a símbolo.

| número | valor |
|---|---|
| arquivos `.ts/.tsx/.js` em `src/` | 1645 |
| idem, sem `.d.ts` | 1641 |
| arquivos de teste | 553 |
| alcançáveis a partir de `src/main.tsx` | 1093 |
| **não alcançáveis, fora de teste** | **9** |
| categoria A — feature perdida | 2 |
| categoria B — duplicata/substituído | 0 |
| categoria C — morto | 0 |
| categoria D — intencional | 7 |

Duas armadilhas que inflaram o número bruto antes da reconferência:

1. **Barrel**: 79 arquivos só eram alcançáveis por `export … from` em `index.ts`. Reconferidos um a um
   por símbolo: todos têm consumidor real.
2. **`lazy` com `import()` + `.then(m => ({ default: m.X }))`**: 7 componentes pareciam sem importador
   porque o nome não aparece em cláusula `import`. Exemplo: `OEEGaugeCard` em
   `src/features/analytics/components/oee/OEEOverviewTab.tsx:21`.

Conferência cruzada com o produtor de contexto do próprio repo (branch `contexto`, mesmo HEAD):
`docs/contexto/codigo/componentes.json` → `orfaos: 0`; `docs/contexto/codigo/hooks.json` → os **mesmos
dois** hooks com `usado_por: 0`.

## Os órfãos

| arquivo | cat. | evidência | destino |
|---|---|---|---|
| `src/features/production/hooks/useFleetTelemetry.ts` | A | `usado_por: 0` em `hooks.json`; criado em `e69f984e9` (#594); a docstring `:32-34` nomeia o destino | **#903** — ligado em `TechnicalTelemetryPanel` |
| `src/hooks/usePagination.ts` | A | `usado_por: 0`; único import era o do próprio teste; criado em `e69f984e9` (#594) | **#904** — ligado em `OperatorHistoryPage` |
| `src/test/assertNonNull.ts` | D | utilitário de teste | relatório |
| `src/test/realtimeMock.ts` | D | utilitário de teste | relatório |
| `src/test/setup.ts` | D | `setupFiles` do vitest | relatório |
| `src/test/deno-modules.d.ts` | D | declaração de tipos | relatório |
| `src/types/recharts-lib.d.ts` | D | declaração de tipos | relatório |
| `src/vite-env.d.ts` | D | declaração de tipos do Vite | relatório |
| `src/web-serial.d.ts` | D | declaração de tipos Web Serial | relatório |

### A1 · `useFleetTelemetry` → painel do assistente técnico

O hook lê `public.machine_health_metrics` (última métrica de cada máquina, gravada pelo cron
`refresh-machine-health-metrics`, job 35, `10 4 * * *`, ativo). A própria docstring diz onde ele deveria
estar: *"O painel lateral antes desenhava `Math.random()` a cada 3s — um grafico bonito que nao media
nada"*. Esse painel é `TechnicalTelemetryPanel` (`src/pages/TechnicalAssistantPage.tsx:281`), que tinha
`generateMockData()` e um `setInterval(..., 3000)` sorteando temperatura, pressão, velocidade e
eficiência.

Ressalva registrada na PR: `docs/contexto/supabase/stats.md` mostra `public.machine_health_metrics`
com **0 linhas**, então em produção o painel exibe o estado vazio ("Nenhuma métrica calculada").

A causa não é falta de OS finalizada: no snapshot de produção de 2026-12-17T09:01:48Z, `public.jobs`
tem ~800 linhas, mas **`public.machines` tem 0 linhas**. O `refresh_machine_health_metrics` agrega por
máquina, então sem máquina cadastrada não há linha para gravar — e é por isso que o job 35 fecha
`succeeded` todo dia (últimas execuções 15, 16 e 17/12, `cron-runs.md`) com a tabela vazia. Enquanto
`machines` estiver vazia, o painel mostra o estado vazio, que é o comportamento correto.

Esses valores são aproximados por natureza (o arquivo avisa) e vêm do snapshot gerado pelo próprio
repo (`scripts/supabase_snapshot/snapshot.py`), **não de uma consulta feita por esta auditoria** — não
há MCP do projeto `uoujzvpecohinketylud` na sessão de nuvem que a fez.

### A2 · `usePagination` → histórico de ações

O par vivo do hook já diz o motivo de existir (`src/components/ui/pagination-controls.tsx:21-23`):
*"sem rodape a lista renderizava a base inteira de uma vez"*. As duas telas que usam
`PaginationControls` hoje paginam **no banco** (`usePaginatedJobs`, `usePaginatedArchivedJobs`); nenhuma
precisava do hook client-side. `OperatorHistoryPage` precisava: monta `actions` inteiro no cliente e
mandava todas as entradas para o DOM. A tela não tinha nenhum teste antes da #904.

## Achados vizinhos (fora do escopo `src/`, nada alterado)

- **`supabase/functions/validate-login-ip`** — `docs/contexto/codigo/edge-functions.json` marca
  `orfa: true`. `supabase/functions/check-login-lockout/index.ts:33` diz que a allowlist dela "agora
  [é] enforcada no gate real", o que sugere função substituída, não perdida. Decidir entre remover e
  religar é do dono.
- **Rotas sem entrada de menu** — `npm run quality:navigation` passa com 0 problemas: as 13 rotas sem
  menu estão declaradas em `ROTAS_SEM_MENU` (`scripts/check-navigation.mjs:33-47`), cada uma com o
  caminho por onde é alcançada.

## O que este relatório não prova

- Contagem exata de linhas de `machine_health_metrics` e de `machines` em produção: os números
  vêm do snapshot, que avisa serem aproximados. Nenhuma consulta foi feita por esta auditoria.
- Render das duas telas em produção com request real: a raiz e os próprios `/assets/*.js` de
  `fast-gravacoes-v2.vercel.app` respondem `HTTP 403` (*Vercel Security Checkpoint*), e
  `uoujzvpecohinketylud.supabase.co` responde `HTTP 401 No API key found in request` — a chave
  publicável não está no repo nem no bundle construído aqui. Falta usuário/credencial de E2E.
- Componente que é importado e montado mas cujo *caminho de UI* nunca é alcançável (aba escondida,
  condição sempre falsa). A medição aqui é de grafo de importação, não de alcançabilidade em tempo de
  execução.
