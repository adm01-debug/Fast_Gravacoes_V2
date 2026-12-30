# Auditoria front-end — 26/12/2026

Levantamento feito lendo o código desta `main` e rodando build, testes e guards nesta
sessão. Cada item cita a evidência; o que não foi medido está marcado **NÃO VERIFICADO**
com o motivo. Ordem = impacto, não gravidade teórica.

## O que já está resolvido (não repetir o diagnóstico)

Vale registrar para não voltar como "problema" em auditoria futura:

- **Rotas com code splitting e retry.** Todas as páginas entram por
  `lazyWithRetry` (`src/routes/AppRoutes.tsx:64-79`), com `Suspense` e skeleton por rota
  — não há import eager de página.
- **`any` sob trava.** `npm run quality:any` → 2 no cliente e 47 no servidor, ambos
  no baseline; o guard quebra o commit se subir.
- **Código morto sob trava.** `npm run quality:unused` → 0, baseline 0.
- **`console.*` praticamente eliminado.** 2 ocorrências fora do `logger` em 1.730
  arquivos de `src/`.
- **`<img>` sem `alt`: nenhum.** Contraste tem teste próprio que quebra `npm test`
  (`docs/agentes/acessibilidade.md`).
- **Validação de entrada das Edge Functions.** 29 dos 29 endpoints que leem corpo ou
  query têm schema; os 10 crons e o `webhook-dispatch` não têm superfície de entrada.
  Único vazio: `technical-assistant` (abaixo).

## Problemas críticos

### 1. `elk` (1,51 MB) e `cytoscape` (443 kB) entram pelo mermaid, por uma tela só

`dist/assets/elk-O5DQBFGD-CMsWcu0k.js` tem **1.514,98 kB** e
`cytoscape.esm-BURTUo0V.js` **442,73 kB** (saída do `npm run build`, 26/12). Nenhum dos dois está no `package.json`: vêm como dependência
transitiva do `mermaid` (`mermaid/package.json` lista `elkjs`, `cytoscape`,
`cytoscape-cose-bilkent` e `cytoscape-fcose`), que é usado apenas em
`src/components/technical-assistant/{ChatMessage,TechnicalArtifacts}.tsx`. O
`vite.config.ts:126` já tira o mermaid do `manualChunks` de propósito, então eles só
baixam quando a tela abre — mas quem abre o assistente técnico leva ~2 MB de JS para
desenhar um diagrama.

**Correção:** trocar o renderizador de diagrama por um que não arraste layout engine
(`mermaid` com `securityLevel` e layout `dagre` em vez de `elk`), ou renderizar o
diagrama no servidor e devolver SVG. O `elk` só é carregado se algum diagrama pedir
layout `elk`; conferir se algum `graph` gerado pelo assistente o pede.

**Risco se não mexer:** tela lenta em 3G/celular de chão de fábrica, que é o público
do sistema.

### 2. `lib-excel` (1,03 MB) e `lib-pdf` (418 kB) em telas de relatório

`dist/assets/lib-excel-O9-Ci_8A.js` **1.034,18 kB**. Usado por
`src/components/reports/{ReportSourcePanel,ReadyReportsPanel}.tsx` e por
`src/components/documents/`. Já existe caminho servidor (`excel-export`,
`pdf-generator`) com aviso de "exportar mais no servidor" acima de 10.000 linhas.

**Correção:** inverter o padrão — exportação sempre pelo servidor, e só carregar a
biblioteca no cliente quando o usuário escolher "baixar agora". Hoje a biblioteca entra
ao abrir a tela, mesmo sem exportar nada.

### 3. `DesignSystemPage` (311 kB) é rota de produção

`src/routes/AppRoutes.tsx:236` registra `/design-system` atrás de `ProtectedPage`, e o
chunk pesa **311,29 kB**. É uma página de catálogo de componentes — material de
desenvolvimento servido em produção.

**Correção:** condicionar a rota a `import.meta.env.DEV`, ou movê-la para um app
separado. Diff de 3 linhas.

### 4. `technical-assistant` é a única Edge Function que lê corpo sem validar

`supabase/functions/technical-assistant/index.ts` lê `req.json()` e não tem schema —
é o único vazio do inventário de 40 functions. **Não corrigido nesta sessão de
propósito:** a PR [#1199](https://github.com/adm01-debug/Fast_Gravacoes_V2/pull/1199), de outro
agente, está aberta e toca exatamente esse arquivo (conferido via `github_graphql` em
26/12), e a regra 3 do Fluxo Git manda parar e avisar.

**Correção:** depois que a #1199 fechar, schema Zod + `parseOrError`, como os outros 28.

## Melhorias

### 5. 204 `useEffect` em `src/`

204 ocorrências de `useEffect(() => {` nos componentes. Não é defeito por si — mas é a
superfície onde nascem re-render em loop e busca duplicada. Não auditei um a um:
**NÃO VERIFICADO** quantos têm dependência faltando ou sobrando: o `eslint` do repo
carrega `eslint-plugin-react-hooks` mas só liga `rules-of-hooks` como erro
(`eslint.config.js:28`) — `exhaustive-deps` não está configurado, então ninguém mede.

**Correção sugerida:** ligar a regra como *warning* com baseline, no mesmo molde do
`check-any-baseline.mjs`, para parar de crescer antes de corrigir o que existe.

### 6. Arquivos grandes concentram risco

`src/components/settings/UserManagement.tsx` (909 linhas),
`src/components/jobs/JobDetailsModal.tsx` (861), `src/hooks/useOfflineSync.ts` (854),
`src/pages/OEEDashboard.tsx` (800), `src/pages/PendingQueue.tsx` (765). São as telas
mais usadas e as mais difíceis de alterar com segurança.

**Correção:** quando uma delas for tocada por outro motivo, extrair o pedaço alterado —
não vale uma refatoração própria.

### 7. `dangerouslySetInnerHTML` em 3 pontos de produção

`src/components/ui/chart.tsx:70` (CSS de tema, conteúdo próprio),
`src/components/technical-assistant/TechnicalArtifacts.tsx:70` (SVG do mermaid, já
tratado na A.16.56) e `src/features/inventory/components/inventory-page/BatchQRLabelModal.tsx`
(SVG de QR serializado). Os três são de conteúdo gerado localmente, não de entrada do
usuário — por isso não estão em "críticos". **NÃO VERIFICADO:** se o SVG do mermaid
pode conter texto vindo da resposta do modelo sem passar por sanitização.

## Riscos

- **315 chunks em `dist/assets` (15 MB no total).** Nenhum budget de performance no CI:
  um chunk novo de 1 MB entra sem ninguém notar. O `chunkSizeWarningLimit: 1000`
  (`vite.config.ts:68`) só avisa no log do build, não reprova.
- **A CI não roda parte dos testes que existem.** O job `deno-tests` usa glob raso
  (`supabase/functions/_shared/*.test.ts` e `supabase/functions/*/index.test.ts`), então
  `_shared/promo-tarefas/*.test.ts`, `policy.test.ts` e `validate_contract.test.ts` nunca
  rodam lá — mais de 100 testes existentes que ninguém verifica a cada PR.
- **Falha herdada na `main`:** 3 casos de `scripts/autofix.test.mjs` reprovam no runner
  e passam 33/33 localmente, travando a CI de toda PR nova.
