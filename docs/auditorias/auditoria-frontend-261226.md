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
- **Validação de entrada das Edge Functions.** Os 29 endpoints que leem corpo ou query
  têm schema Zod; os 10 crons e o `webhook-dispatch` não têm superfície de entrada. Toda
  falha de validação sai em `422` no mesmo formato, com a v1 sob `x-contract-version: 1`.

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

### 4. Sem título por rota em 79 das 97 páginas

`usePageTitle` existe (`src/hooks/usePageTitle.ts`) mas só 18 dos 97 arquivos de
`src/pages/` o chamam. Nas outras o `<title>` fica no texto estático do `index.html:33`
("FAST GRAVAÇÕES | Qualidade + Velocidade") — então aba, histórico do navegador e
anúncio do leitor de tela dizem a mesma coisa em qualquer tela. Para quem navega por
teclado e leitor de tela, trocar de página não anuncia onde chegou.

**Correção:** `usePageTitle` nas páginas que faltam, com o nome que já está no menu
(`src/components/layout/sidebar/sidebarNavConfig.ts`) — é uma linha por página, e o
anúncio para leitor de tela já tem teste (`src/test/anuncioLeitorDeTela.test.tsx`).

**Risco se não mexer:** acessibilidade de navegação, não estética. Não é SEO: o
`robots.txt` bloqueia tudo fora de Googlebot/Bingbot/Twitterbot/facebookexternalhit, e o
sistema é interno — página indexada não é o objetivo aqui.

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

### 8. Aviso (toast) cortado 16px em toda tela de celular — MEDIDO

`src/components/ui/sonner.tsx:54` monta o Toaster com `position="top-right"`, e o sonner
usa `--width: 356px` com deslocamento de 24px. Medido no Chromium em `/auth`:

| Viewport | `ol[data-sonner-toaster]` | Tela | Cortado |
| --- | --- | --- | --- |
| 320px | `x: 16`, `right: 336` | 320 | **16px** |
| 390px | `x: 16`, `right: 406` | 390 | **16px** |
| 768px | dentro da tela | 768 | 0 |

O corte é à direita, que é exatamente onde fica o botão "Close toast" (`closeButton` está
ligado, `sonner.tsx:56`). Em celular o operador vê o aviso sem conseguir fechá-lo, e o
final da mensagem fica fora da tela. Como o toast é o canal de erro de boa parte dos
fluxos ("falha ao registrar produção", "sem conexão"), a mensagem que mais importa é a que
chega cortada.

**Correção:** `mobileOffset` e largura por media query no próprio `<Sonner>`; uma linha.

### 8b. Caixas de seleção abaixo do mínimo de toque — MEDIDO

WCAG 2.2 AA, critério 2.5.8, exige alvo de 24×24 px. Medido no navegador, na tela de
login, com `getBoundingClientRect`:

| Elemento | Medido | Origem | Alcance |
| --- | --- | --- | --- |
| `Checkbox` | **16×16** | `src/components/ui/checkbox.tsx:14` (`h-4 w-4`) | 24 arquivos |
| `RadioGroupItem` | **16×16** | `src/components/ui/radio-group.tsx:23` (`h-4 w-4`) | toda a aplicação |
| Botão de fechar aviso | **20×20** | sonner | todo aviso |
| `Switch` | 24×44 | `src/components/ui/switch.tsx:12` (`h-6 w-11`) | **passa** |

São os padrões do shadcn, nunca ajustados. O `Switch` passa; a caixa de seleção e o rádio
não. Em chão de fábrica, com luva, 16px é alvo que erra.

**Correção:** `h-5 w-5` no componente base, ou área de toque de 24px com `before:`
mantendo o desenho de 16px. Um arquivo cada, vale para a aplicação inteira.

### 8c. Larguras fixas: alarme falso meu, corrigido

A versão anterior deste relatório dizia "171 larguras fixas em pixels, NÃO VERIFICADO se
quebram em 320px". **Verifiquei, e não quebram.** O número vinha de um `grep` ingênuo, que
contava `max-w-`, `min-w-` e classes com prefixo responsivo como se fossem largura fixa.

Das 33 ocorrências de 360px para cima, conferidas uma a uma:

- as de `min-w-` estão todas dentro de contêiner com rolagem — `CalendarTimeline.tsx:347`
  (`overflow-auto`), `WeeklyCalendar.tsx:487` (`ScrollArea`), `OEEMachineTable.tsx:193`
  (`overflow-auto` + `role="region"` + `sm:min-w-full`), `RecentJobsTable.tsx:142`
  (`overflow-x-auto`), `FactoryHeatmap.tsx:91` (`overflow-auto` e `tabIndex` quando
  transborda, para rolar pelo teclado);
- as dos diálogos são `sm:max-w-[...]`, ou seja, **máximo** a partir de `sm`; abaixo disso
  herdam `w-full max-w-lg` do `DialogContent` (`src/components/ui/dialog.tsx:56`);
- as duas de `AuthPage.tsx` são `w-[600px]` dentro de `hidden lg:flex` (desenho decorativo)
  e `lg:w-[540px]`.

Medição que fecha o assunto, no Chromium: em 320, 390 e 768px, `/auth` tem
`scrollWidth == clientWidth` e **zero** elementos de layout fora da tela (os dois únicos
achados são o toaster do item 8, que é `fixed` e não gera rolagem). Quem escreveu essas
telas cuidou de tela pequena.

O que continua faltando é verificação automática: **nenhum teste de viewport** em
`src/test/` (nada com `respons`, `mobile` ou `viewport` no nome). O Playwright já está
instalado e o `test:e2e` já roda — falta o teste que trava a regressão nas telas
autenticadas, que não consegui medir por exigirem sessão.

**NÃO VERIFICADO:** as 97 telas atrás de login. Medi `/auth` de verdade; as demais exigem
sessão no Supabase de produção, que é só leitura para mim.

### 9. Estado de erro tratado em 14 das 97 páginas

Em `src/pages/*.tsx`: 71 arquivos tratam `isLoading`, 57 têm estado vazio ("Nenhum…"),
mas só **14** tratam erro (`isError` ou `error &&`). O TanStack Query devolve erro em
toda query; onde ninguém o lê, a tela fica no skeleton ou mostra lista vazia como se não
houvesse dados — o operador não distingue "não há nada" de "falhou ao carregar".

**Correção:** o mesmo componente de erro usado nas 14, aplicado às telas de dado crítico
primeiro (fila, calendário, OEE).

**Risco:** operador conclui que não há OS pendente quando na verdade a consulta falhou.
É o pior dos três estados para errar nesse sistema.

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
- **SPA sem renderização no servidor.** Não há `ssr` nem `prerender` no `vite.config.ts`
  nem nos scripts. Para este sistema isso é escolha coerente (acesso autenticado, nada a
  indexar), mas significa que o primeiro paint depende do JS baixar — o que torna os itens
  1 a 3 desta lista mais caros do que pareceriam num site renderizado no servidor.
- **`dangerouslySetInnerHTML` no SVG do mermaid.** `TechnicalArtifacts.tsx:70` injeta SVG
  que o mermaid gerou a partir de texto vindo da resposta do modelo. A A.16.56 tratou o
  caminho, mas **NÃO VERIFICADO** se o texto do modelo pode chegar ao SVG sem sanitização
  — é o único dos três `dangerouslySetInnerHTML` cuja entrada não é 100% local.
