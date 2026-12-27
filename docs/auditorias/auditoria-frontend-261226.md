# Auditoria front-end — 26/12/2026

Levantamento feito lendo o código desta `main` e rodando build, testes e guards nesta
sessão. Cada item cita a evidência; o que não foi medido está marcado **NÃO VERIFICADO**
<<<<<<< HEAD
=======

> **Correção de contagem (a maior deste relatório).** As versões anteriores falavam em "97
> páginas". **São 56.** O 97 vinha de `ls src/pages/*.tsx`, que conta junto os **40 arquivos
> `*.test.tsx`** que moram na mesma pasta. Confere com as 56 páginas de rota do
> `AppRoutes.tsx` (57 ocorrências de `lazyWithRetry`, sendo uma o `import`). Todo número
> derivado daquele `ls` estava contaminado e foi recalculado sobre as 56 reais: título por
> rota 18 (não "18 de 97"), `isLoading` 41 (eu dizia 71), estado vazio 45 (eu dizia 57),
> estado de erro 16 (eu dizia 14). **Consequência boa:** a medição de 8f/8k cobriu as 56 de
> 56 páginas de rota — 53 montaram, 3 exigem parâmetro de rota —, e não "56 de 97" como o
> próprio relatório deixava entender.
>>>>>>> cd36c6d0bf (feat(contratos): formato unico de erro 422 com schemas zod e auditoria de UI medida)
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

<<<<<<< HEAD
### 4. Sem título por rota em 79 das 97 páginas

`usePageTitle` existe (`src/hooks/usePageTitle.ts`) mas só 18 dos 97 arquivos de
`src/pages/` o chamam. Nas outras o `<title>` fica no texto estático do `index.html:33`
=======
### 4. Sem título por rota em 38 das 56 páginas

`usePageTitle` existe (`src/hooks/usePageTitle.ts`) mas só **18 das 56** páginas de rota o
chamam. Nas outras o `<title>` fica no texto estático do `index.html:33`
>>>>>>> cd36c6d0bf (feat(contratos): formato unico de erro 422 com schemas zod e auditoria de UI medida)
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

<<<<<<< HEAD
### 8. 171 larguras fixas em pixels e 51 tabelas — responsividade em 320px não é testada

171 ocorrências de `min-w-[NNNpx]` / `w-[NNNpx]` em `src/**/*.tsx` (ex.:
`src/components/jobs/JobTechnicalSheetLink.tsx:76` com `min-w-[220px]`) e 51 arquivos com
`<table>`. Os breakpoints estão em uso de verdade — 794 `sm:`, 453 `md:`, 334 `lg:` — e o
`viewport` está correto (`index.html:5`), então o layout **foi** pensado para telas
pequenas. O que não existe é verificação: **nenhum teste de responsividade** em
`src/test/` (nada com `respons`, `mobile` ou `viewport` no nome).

**Correção:** um teste de viewport estreito nas 5 telas mais usadas do chão de fábrica
(`PendingQueue`, `DailyCalendar`, `OEEDashboard`, `JobDetailsModal`, `UserManagement`),
verificando que nenhum elemento estoura 320px. O Playwright já está instalado e o
`test:e2e` já roda.

**NÃO VERIFICADO:** se alguma dessas 171 larguras de fato quebra em 320px — para afirmar
isso eu teria que abrir cada tela nesse viewport, e não abri.

### 9. Estado de erro tratado em 14 das 97 páginas

Em `src/pages/*.tsx`: 71 arquivos tratam `isLoading`, 57 têm estado vazio ("Nenhum…"),
mas só **14** tratam erro (`isError` ou `error &&`). O TanStack Query devolve erro em
toda query; onde ninguém o lê, a tela fica no skeleton ou mostra lista vazia como se não
houvesse dados — o operador não distingue "não há nada" de "falhou ao carregar".

**Correção:** o mesmo componente de erro usado nas 14, aplicado às telas de dado crítico
=======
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

Medi também as primitivas isoladas (ver 8e): 5 dos 21 alvos ficam abaixo de 24px — a caixa,
os dois rádios e os dois links de trilha (`Breadcrumb`, 20px de altura) — e **16 dos 21**
ficam abaixo de 44px.

O repositório **já tem essa régua**: `src/components/ui/alvoDeToque.test.ts` trava o tamanho
`icon` do `Button` em 44×44, com a justificativa escrita no próprio teste ("usado em tablet
no chão de fábrica, com luva"). Ou seja, o time conhece o problema e resolveu para os ~160
botões; a caixa de seleção, o rádio e a trilha ficaram de fora da guarda. O `Switch`
(24×44) passa.

**Correção:** `h-5 w-5` no componente base (ou área de toque de 24px com `before:`
mantendo o desenho de 16px) e **estender `alvoDeToque.test.ts`** para cobrir `checkbox.tsx`
e `radio-group.tsx` — a guarda já existe, só não alcança esses dois.

### 8c. Larguras fixas: alarme falso meu, corrigido

A versão anterior deste relatório dizia "171 larguras fixas em pixels, NÃO VERIFICADO se
quebram em 320px". **Verifiquei, e não quebram.** O número vinha de um `grep` ingênuo, que
contava `max-w-`, `min-w-` e classes com prefixo responsivo como se fossem largura fixa.

Das 33 ocorrências de 360px para cima, conferidas uma a uma:

- as de `min-w-` estão todas dentro de contêiner com rolagem — `CalendarTimeline.tsx:347`
  (`overflow-auto`), `WeeklyCalendar.tsx:487` (`ScrollArea` — **e isto estava errado, ver 8j**), `OEEMachineTable.tsx:193`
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

### 8d. Segundo alarme falso meu: testes de responsividade existem

Eu também escrevi "nenhum teste de responsividade em `src/test/`". **Errado**: olhei só uma
pasta. Há 11 arquivos de teste que tratam de tela pequena, ao lado dos componentes —
`responsive-table.test.tsx` (coluna escondida no celular, cartão no lugar da tabela),
`src/test/apoioCelular.test.tsx`, `useMediaQuery.test.tsx`,
`OperatorView.pullToRefresh.test.tsx`, `scroll-area.test.tsx`,
`ScrollableRegionFocusGuard.test.tsx`, `VisualToasters.test.tsx`.

O que de fato não existe é medição de **geometria**: esses testes rodam em jsdom, que não
calcula layout, então verificam classe e estrutura, nunca `getBoundingClientRect`. A
medição em navegador deste relatório é a primeira do repositório.

### 8e. Primitivas medidas no navegador: nenhum conteúdo inalcançável

Montei um harness descartável (rota temporária, já removida — não está em nenhum commit)
com as primitivas que as 56 telas usam: `Button` nas 6 variantes e 4 tamanhos, `Input`,
`Textarea`, `Select`, `Checkbox`, `RadioGroup`, `Switch`, `Badge`, `Card`, `Alert`,
`Progress`, `Tabs`, `Breadcrumb` e uma `Table` de 8 colunas. Medido em 320, 390 e 768px:

| Viewport | Fora da viewport, mas com ancestral que rola | **Inalcançável** |
| --- | --- | --- |
| 320px | 15 | **0** |
| 390px | 13 | **0** |
| 768px | 1 | **0** |

A `Table` de 8 colunas mede 657px e fica 353px fora da tela em 320px — e isso **está
certo**: `src/components/ui/table.tsx:19` embrulha em `relative w-full overflow-auto` e,
via `use-overflowing`, acrescenta `tabIndex={0}` quando transborda, então rola também pelo
teclado. Verifiquei cada elemento fora da tela subindo a árvore atrás de um ancestral com
`overflow-x: auto|scroll` que de fato role; **nenhum** caiu em `overflow: hidden` ou ficou
sem ancestral rolável.

**Conclusão medida: não há perda de conteúdo em celular.** O que há é o item 8 (aviso
cortado, que escapa dessa lógica por ser `position: fixed`) e o 8b (alvo de toque).

**NÃO VERIFICADO (resolvido em 8k):** as telas montadas com dados. Medi `/auth` e as primitivas de
que todas são feitas; as telas em si exigem sessão no Supabase de produção, que é só
leitura para mim, e o host nem está liberado na rede deste contêiner.

### 8f. CRÍTICO — 10 abas inalcançáveis no celular, em 8 telas

Montei as 56 páginas de rota, uma a uma, num harness descartável (rota temporária e
`AuthContext` falso com papel `admin`; tudo removido, fora de qualquer commit) e medi em
320px. 53 montaram.

**A `TabsList` não rola e o `<main>` corta.** `src/components/ui/tabs.tsx:15` é
`inline-flex` sem `overflow-x` e sem quebra de linha; `src/components/layout/MainLayout.tsx:173`
é `overflow-y-auto overflow-x-hidden`. Resultado: quando os rótulos somam mais que a tela,
as abas da direita ficam **fora, sem rolagem e sem gesto que as alcance**. São 53
`<TabsList>` no projeto e **nenhuma** com `overflow` na linha.

Medido em 320px — 8 das 15 telas com abas:

| Tela | Largura da barra | Abas **inalcançáveis** | Cortadas |
| --- | --- | --- | --- |
| `ShiftHandoverPage` | 632px | **Histórico, Templates** | Ocorrências (104px) |
| `LogisticsPage` | 622px | **Auditoria, Transportadoras** | Análise de Custos (50px) |
| `AuditTrailPage` | 540px | **Arquivadas** | Importação (118px) |
| `InventoryPage` | 522px | **Histórico** | Curva ABC (116px) |
| `OperatorsPage` | 513px | **Ranking Global** | Matrix de Polivalência (55px) |
| `AdminTelemetriaPage` | 458px | **Logs de Erro** | Frontend Perf (10px) |
| `MasterAPIPage` | 449px | — | API Health & Logs (156px) |
| `SystemMonitoringPage` | 441px | **Logins falhos** | Queries lentas (41px) |

Não é estética: a passagem de turno no celular **não chega em "Histórico" nem "Templates"**,
e a logística não chega em "Transportadoras". A aba existe, responde a teclado, e o dedo
nunca a alcança.

**Correção — uma linha, vale para as 53 barras:** em `tabs.tsx:15`, trocar `inline-flex` por
`inline-flex max-w-full overflow-x-auto` (com `scrollbar-none` se quiser esconder a barra),
ou `flex-wrap` para quebrar em duas linhas. O projeto já tem o padrão pronto: o
`use-overflowing` acrescenta `tabIndex` quando transborda, como em `table.tsx:19`, e
resolveria o teclado junto.

### 8g. Outras telas com conteúdo cortado em 320px

Da mesma medição, 21 das 53 têm algum elemento-folha totalmente invisível. Separando o que é
**chrome** (não depende de dado) do que é **esqueleto de carregamento**:

- **Chrome, defeito real:** `NewJobPage` — o passo a passo perde "Nova OS · Etapa 1/3" (208px)
  e "Revisar e confirmar" (365px); `SystemMonitoringPage` — botão "Queries lentas" fora da
  tela; `DigitalTwin` — rótulos "Progresso da OP" e "Stress Térmico"; `ReportBuilderPage` —
  o contador "9 SELECIONADAS"; `MfaEnrollmentPage` — o estado "Desativado"; `OperatorView` —
  o título "Painel de …".
- **Esqueleto, NÃO CONCLUSIVO:** `ExecutiveDashboard`, `ABCCostingDashboard`,
  `OperatorProductivityPage` — os elementos largos eram `animate-pulse`, porque neste
  contêiner o host do Supabase nem está liberado na rede e nenhum dado carrega. Com dado real
  o layout pode ser outro; não afirmo.

**Ressalvas honestas desta medição:** rodou com as consultas falhando (sem sessão e sem rede
para o Supabase), então mede o layout do esqueleto e do estado de erro, não o da tela cheia
de dados; 3 das 56 não montaram (exigem parâmetro de rota); e o papel foi fixado em `admin`,
então telas que mudam por papel não foram vistas nas outras variações.

### 8h. CRÍTICO — 4 widgets globais sem fronteira de erro derrubam a aplicação inteira

Em `src/components/layout/MainLayout.tsx` a convenção existe e está aplicada pela metade:

| Widget | Linha | `SectionErrorBoundary` |
| --- | --- | --- |
| `RealtimeIndicator` | 325-329 | sim (`section="Realtime"`) |
| `MobileNavigation` | 343-347 | sim |
| `MobileQuickActions` | 350-354 | sim |
| `AssistantButton` | 357-361 | sim (`section="Assistente"`) |
| `NetworkStatusIndicator` | 303-305 | **não** |
| `OfflineReadyIndicator` | 306-308 | **não** |
| `NotificationIntegrator` | 362-364 | **não** |
| `SystemOnboarding` | 366-368 | **não** |

Os quatro de baixo têm `<Suspense>`, que cobre carregamento, **não erro**. Qualquer `throw`
dentro deles sobe até o `GlobalErrorBoundary` e troca a aplicação inteira pela tela "Algo deu
errado" — enquanto o `AssistantButton`, três linhas acima, degrada sozinho.

**Observei isso acontecer**, não deduzi: ao medir as telas com dados sintetizados, um campo de
data que o `NotificationIntegrator` não esperava gerou `TypeError: Cannot read properties of
undefined (reading 'split')` em `splitDateString` (`date-fns/parseISO`), e **a tela inteira
virou "Algo deu errado"**, com o painel, a navegação e o conteúdo junto.

**Correção:** envolver os quatro em `SectionErrorBoundary` como os vizinhos — o componente já
existe e já é usado no mesmo arquivo, com `compact`. Quatro blocos de duas linhas.

**NÃO VERIFICADO:** se esse `throw` acontece com os dados reais de produção. O gatilho que
usei veio das minhas linhas sintéticas. O que está provado é o **raio de alcance**: quando
acontece, leva tudo, e o vizinho de cima não levaria.

### 8i. O que não consegui medir, e por quê

Tentei medir as 56 telas **com dados**, interceptando o REST do Supabase no navegador e
sintetizando linhas a partir do próprio `select=` que o `supabase-js` manda. Não se sustenta,
e registro o fracasso em vez de apresentar o número:

| Resultado | Telas |
| --- | --- |
| Montaram com dados sintéticos | 4 de 56 |
| `Too many re-renders` (laço de renderização) | 25 |
| `Cannot read properties of undefined (reading 'split')` (data) | 23 |
| `Invalid time value` | 1 |

A causa é minha, não do produto: linhas genéricas não têm como casar com os esquemas de 90+
tabelas, e cada coluna ausente ou com tipo trocado quebra um `parseISO`, um `reduce` ou um
`useEffect`. **Não afirmo nada sobre esses 49 erros** — não são defeito comprovado, são
fixture errada. O único aproveitamento legítimo é o 8h: todos eles terminaram na tela "Algo
deu errado", o que expõe o raio de alcance das fronteiras que faltam.

Para medir de verdade com dados seria preciso um banco de teste com os esquemas reais. O
Supabase de produção (`uoujzvpecohinketylud`) é só leitura para mim e o host nem está
liberado na rede deste contêiner — então a medição com dados fica **em aberto**, e o que o
relatório afirma sobre as telas vale para o esqueleto e o estado de erro, como diz o 8g.

### 8j. CRÍTICO — `ScrollArea` nunca rola na horizontal, e ainda anula o scroll da `Table`

**Correção de uma afirmação minha.** No 8c eu disse que `WeeklyCalendar.tsx:487` estava
resolvido "porque está dentro de `ScrollArea`". **Não está.** Rastreei os ancestrais do
elemento "quinta" no navegador:

| Ancestral | `overflow-x` | `scrollWidth` | `clientWidth` |
| --- | --- | --- | --- |
| `div.min-w-[1000px]` | visible | 1000 | 1000 |
| **viewport do Radix** (`h-full w-full rounded-[inherit]`) | **hidden** | **1000** | **49** |

`src/components/ui/scroll-area.tsx:24` renderiza `<ScrollBar />` sem argumento, e o padrão do
componente é `orientation = "vertical"` (linha 34). O Radix só habilita o eixo que tem barra:
sem a horizontal, o viewport fica em `overflow-x: hidden`. São **62 `<ScrollArea>` no
projeto e nenhuma com `orientation="horizontal"`**.

**O agravante:** o viewport do Radix põe o filho em `display: table`, então o filho cresce até
a largura do conteúdo. Com isso o embrulho `overflow-auto` que a própria `Table` traz
(`table.tsx:19`) nunca enxerga transbordo e **nunca rola** — a `ScrollArea` desliga a proteção
que a `Table` tinha sozinha.

Dois casos medidos em 320px, com dados fiéis ao esquema:

| Tela | Perdido | Onde |
| --- | --- | --- |
| `WeeklyCalendar` | colunas **quarta** (196px), **quinta** (325px) e o resto da semana | `WeeklyCalendar.tsx:486` |
| `MasterAPIPage` | colunas **"Último uso"** (107px) e **"Ação"** (215px) da tabela de chaves do ERP | `ErpApiKeysPanel.tsx:147` |

A coluna "Ação" é onde fica o botão de revogar chave: no celular, **a ação não existe**.

**Correção — `scroll-area.tsx`, vale para as 62:** renderizar também
`<ScrollBar orientation="horizontal" />` (o Radix só desenha a barra do eixo que transborda),
ou passar a orientação por propriedade e ligá-la onde o conteúdo é largo. O `use-overflowing`
que já está no arquivo (linha 13) resolve o teclado junto.

### 8k. Medição com dados fiéis ao esquema: 27 de 53 telas perdem conteúdo

Refiz a medição com fixtures geradas a partir do **esquema real**: baixei
`docs/contexto/supabase/tables/public/*.md` da branch `contexto` (144 tabelas, 1.478 colunas) e
`types-enums.md`, e sintetizei cada linha pelo tipo Postgres de cada coluna, com as relações
embutidas que o `select=` pede. Isso resolveu o fracasso do 8i: de **4 telas** montadas, passou
a **53 de 56**, 13 com dado visível.

**27 das 53 têm pelo menos um elemento-folha totalmente invisível em 320px.** As de conteúdo
nomeável, que é o que importa:

| Tela | Perdido |
| --- | --- |
| `MasterAPIPage` | colunas "Último uso" e "Ação" (8j) |
| `WeeklyCalendar` | metade da semana (8j) |
| `BIDashboard` | coluna "Custo Est.", "PERDAS", "99.0% OK" |
| `OperatorsPage` | aba "Ranking Global" (8f) |
| `OperatorHistoryPage` | horário e técnica de cada registro do histórico |
| `GamificationPage` | botão de período "Mês" |
| `ShiftHandoverPage`, `LogisticsPage`, `AuditTrailPage`, `AdminTelemetriaPage` | abas (8f) |

O restante são ícones (`path`, `circle`, `rect` de SVG) fora da borda — cosmético.

**Ressalvas:** as fixtures acertam colunas e tipos, não o conteúdo de negócio (toda linha vem
com os mesmos valores), então contagem, ordenação e variedade de texto não foram exercitadas;
3 das 56 não montaram, por exigirem parâmetro de rota; papel fixo em `admin`. O que está
medido é **largura e alcance**, e para isso a largura do texto sintético é representativa.

## Correções, em código

Os cinco defeitos críticos deste relatório moram em quatro arquivos compartilhados. Abaixo o
diff exato de cada um, como pedido. Nenhum está aplicado: estão aqui para você aprovar.

### 8j → `src/components/ui/scroll-area.tsx:24` — devolve o eixo horizontal (62 usos)

O Radix só habilita o eixo que tem barra, e só desenha a barra do eixo que transborda — então
declarar as duas é seguro e não muda nada onde não há transbordo horizontal.

```diff
       </ScrollAreaPrimitive.Viewport>
-      <ScrollBar />
+      <ScrollBar orientation="vertical" />
+      <ScrollBar orientation="horizontal" />
       <ScrollAreaPrimitive.Corner />
```

A `ScrollBar` do arquivo já trata `orientation === "horizontal"` (linha 41), então não há nada
a acrescentar no estilo.

### 8f → `src/components/ui/tabs.tsx:15` — barra de abas rolável (53 usos)

```diff
     className={cn(
-      "inline-flex h-12 items-center justify-center rounded-xl p-1 text-muted-foreground transition-all duration-300",
+      "inline-flex h-12 items-center justify-center rounded-xl p-1 text-muted-foreground transition-all duration-300",
+      "max-w-full overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
       "bg-muted/60 backdrop-blur-md border border-border/20 shadow-inner",
```

`max-w-full` é o que faz a diferença: sem ele o `inline-flex` cresce até o conteúdo e o
`overflow-x-auto` nunca tem o que rolar. As duas últimas classes escondem a barra sem tirar a
rolagem — o gesto e a roda continuam funcionando.

### 8h → `src/components/layout/MainLayout.tsx:303-368` — fronteira nos 4 widgets globais

Mesmo padrão dos vizinhos (`section` + `compact`), um bloco por widget:

```diff
-        <Suspense fallback={EmptyFallback}>
-          <NotificationIntegrator />
-        </Suspense>
+        <SectionErrorBoundary section="Notificações" compact>
+          <Suspense fallback={EmptyFallback}>
+            <NotificationIntegrator />
+          </Suspense>
+        </SectionErrorBoundary>
```

Idem para `NetworkStatusIndicator` (303), `OfflineReadyIndicator` (306) e `SystemOnboarding`
(366). O `SectionErrorBoundary` já está importado no arquivo.

### 8b → `src/components/ui/checkbox.tsx:14` e `radio-group.tsx:23` — alvo de 24px

Mantém o desenho de 16px e amplia só a área de toque, para não mexer no layout de 24 telas:

```diff
     className={cn(
-      "peer h-4 w-4 shrink-0 rounded-sm border border-primary ring-offset-background ...",
+      "peer h-4 w-4 shrink-0 rounded-sm border border-primary ring-offset-background ...",
+      "relative before:absolute before:left-1/2 before:top-1/2 before:h-6 before:w-6",
+      "before:-translate-x-1/2 before:-translate-y-1/2 before:content-['']",
       className,
     )}
```

E estenda a régua que já existe, em vez de criar outra — `src/components/ui/alvoDeToque.test.ts`
hoje só cobre o `Button`:

```diff
-  it('a variante icon do Button tem pelo menos 44x44px', () => {
-    const fonte = readFileSync(join(process.cwd(), 'src/components/ui/button.tsx'), 'utf8');
+  it.each([
+    ['src/components/ui/button.tsx', 'icon: "h-', 44],
+    ['src/components/ui/checkbox.tsx', 'before:h-', 24],
+    ['src/components/ui/radio-group.tsx', 'before:h-', 24],
+  ])('%s respeita o minimo de alvo de toque', (arquivo, marca, minimo) => {
+    const fonte = readFileSync(join(process.cwd(), arquivo), 'utf8');
```

### 8 → `src/components/ui/sonner.tsx:54` — aviso dentro da tela no celular

```diff
       position="top-right"
+      mobileOffset={{ top: '8px', right: '8px', left: '8px' }}
       closeButton
```

O sonner aplica `mobileOffset` abaixo de 600px e passa a calcular a largura pela tela, em vez
dos 356px fixos. Se a versão do sonner do projeto não tiver essa propriedade, o equivalente é
`style={{ '--width': 'min(356px, calc(100vw - 32px))' }}` no mesmo componente.

### 9. Estado de erro tratado em 16 das 56 páginas

Em `src/pages/*.tsx`, descontados os 40 arquivos `*.test.tsx`: **41 das 56** tratam
`isLoading`, **45** têm estado vazio ("Nenhum…"), mas só **16** tratam erro (`isError` ou
`error &&`). O TanStack Query devolve erro em
toda query; onde ninguém o lê, a tela fica no skeleton ou mostra lista vazia como se não
houvesse dados — o operador não distingue "não há nada" de "falhou ao carregar".

**Correção:** o mesmo componente de erro usado nas 16, aplicado às telas de dado crítico
>>>>>>> cd36c6d0bf (feat(contratos): formato unico de erro 422 com schemas zod e auditoria de UI medida)
primeiro (fila, calendário, OEE).

**Risco:** operador conclui que não há OS pendente quando na verdade a consulta falhou.
É o pior dos três estados para errar nesse sistema.

<<<<<<< HEAD
=======
### 10. Nome acessível: 6 controles mudos em 2.821, e 18 que dependem do placeholder

Medi o nome acessível de **todo controle interativo visível das 53 telas** — 2.821 no total —
aplicando o algoritmo da especificação na ordem certa: `aria-labelledby`, `aria-label`,
`<label for>`, `<label>` como ancestral, conteúdo de texto, `alt` de imagem interna, `title`.

**Duas réguas erradas minhas antes desta, ambas descartadas.** A primeira não checava
`label[for]` para botões e acusou 19 controles; a segunda contou `placeholder` como ausência de
nome e acusou 24. O Chrome **usa o placeholder como nome** quando não há outro, então aquilo não
era mudez. Só o número abaixo vale.

**A. Sem nome nenhum: 6 controles, em 4 telas.** O grave:

| Onde | O quê |
| --- | --- |
| `TraceabilityPage.tsx:499` | caixa **"selecionar todos"** da tabela de lotes |
| `TraceabilityPage.tsx:519` | caixa de seleção **de cada lote** |
| `ShiftHandoverPage` | um campo de texto |
| `SimulationDashboard` | um campo numérico (`w-16`) |

As de rastreabilidade são as que importam: quem usa leitor de tela ouve "caixa de seleção, não
marcada" sem saber **qual lote**, e logo depois aciona uma operação em lote sobre o que
selecionou. Correção: `aria-label={`Selecionar lote ${lot.lot_code}`}` na linha 519 e
`aria-label="Selecionar todos os lotes"` na 499. A sexta ocorrência é na `DesignSystemPage`, que
é página de desenvolvimento.

**B. Nome só pelo placeholder: 18 campos em 16 telas.** Não é falha de 4.1.2 — o nome existe —
mas é frágil: o placeholder **some quando a pessoa começa a digitar**, então quem usa leitor de
tela perde a referência no meio do preenchimento, e quem tem dificuldade de memória de trabalho
também. Exemplo rastreado: `CalendarFilters.tsx:106`, o campo "Buscar OS, cliente, produto…".
Correção: `aria-label` com o mesmo texto do placeholder, que não custa layout nenhum.

**C. O que está certo, e vale registrar:** **2.815 de 2.821** controles têm nome (99,8%);
**zero** imagem sem `alt` nas 53 telas; **nenhuma** tela sem `h1`. Isto não é um projeto
descuidado em acessibilidade — é um projeto com seis buracos pontuais.

**Também medido, e são defeitos de estrutura, não de nome:** 6 telas pulam nível de título
(`Index` e `BIDashboard` h1→h3, `EnergyDashboard` h2→h4, `KioskPage` h1→h3,
`SystemMonitoringPage` h2→h5, `ArchivedJobsPage` h1→h3) e **48 das 53 têm mais de um `h1`** —
36 páginas trazem `<h1>` próprio e o cabeçalho da tela acrescenta outro. Para quem navega pela
lista de títulos do leitor de tela, o esboço do documento fica sem raiz única.

>>>>>>> cd36c6d0bf (feat(contratos): formato unico de erro 422 com schemas zod e auditoria de UI medida)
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
