# Navegação — rotas, casca e voltar

Ler quando: criar rota, mexer em menu, breadcrumb, busca global, "voltar", deep link ou telemetria de
navegação.

## Casca

- Rotas ficam TODAS em `src/routes/AppRoutes.tsx` (58 `path=`), com caminhos nomeados em
  `src/routes/routePaths.ts` (`ROUTE_PATHS`).
- `MainLayout` (`src/components/layout/MainLayout.tsx`) é a casca das rotas protegidas: sidebar
  (`AppSidebar`), header mobile, busca global, banners de offline/atualização, skip links e a
  sincronização de contadores entre abas (`useSincronizacaoEntreAbas`, `:66`).
- Três invólucros definem quem entra:
  - `PublicPage` — `/auth`, `/reset-password`, `/install`, `/track`, `/404`. Sem sessão.
  - `ProtectedPage` — exige sessão; `allowedRoles`/`requiredRoles` restringem por papel e as feature
    flags são checadas no `ProtectedRoute` (`useFeatureFlags`, `:171`). Papel sem permissão não vê a
    rota no menu nem entra pela URL.
  - Redirecionamentos fixos: `/abc` → `/abc-costing`, `/operators/productivity` →
    `/operator-productivity`.

Regra prática: rota nova nasce em `routePaths.ts` + `AppRoutes.tsx` + grupo do menu. Rota protegida sem
entrada no menu é funcionalidade escondida — só faça isso de propósito (ex.: `/mfa-enrollment`).

Isso não fica no acordo verbal: `scripts/check-navigation.mjs` (no `quality:gate`) compara as rotas
extraídas do `AppRoutes` com o menu montado e FALHA se uma rota protegida não tiver entrada. Quem
realmente não deve aparecer no menu entra na lista `ROTAS_SEM_MENU` do script, com motivo. Rode
`npm run quality:navigation` depois de mexer em rota ou menu.

## Menu e favoritos

- Grupos do menu em `src/components/layout/sidebar`; operador vê um subconjunto
  (`OPERADOR_GRUPOS`, `AppSidebar.tsx:91`).
- Favoritos e "usados recentemente" em `src/components/navigation/favoritesStorage.ts` e
  `QuickFavoritesBar`; a ordem dos comandos da paleta fica em `commandStorage.ts`.

## Voltar seguro

`useSmartBack` (`src/hooks/use-smart-back.ts`) só navega no histórico quando existe entrada INTERNA
anterior — registrada em `src/lib/navHistory.ts`. `window.history.length > 1` e
`location.key !== 'default'` não servem: contam entradas de outros sites e são recriados por redirect
`replace` do `ProtectedRoute`, o que expulsava o usuário do sistema em deep link. Quem tem "voltar"
(breadcrumb, botão de página, header mobile) usa esse hook, não `navigate(-1)`.

`ScrollRestoration`, `TopProgressBar` e `PageTransition` completam a casca; a transição respeita
"reduzir movimento" (ver `docs/agentes/acessibilidade.md`).

## Busca e paleta

- `GlobalSearchBar` + `GlobalSearch` (`src/components/navigation`): busca de páginas e entidades.
- `CommandPaletteAdvanced` + `CommandPaletteCommands`: comandos por papel, com filtros testados em
  `CommandPaletteCommands.filtros.test.ts`.
- Resultado de busca que aponta para entidade inexistente deve cair em 404 tratado, não em tela vazia.

## Telemetria de navegação

`src/lib/navTelemetry.ts` registra o que dói na navegação real: `trackNavBack` (voltou por histórico ou
fallback), `trackNav404` (chamado pelo `NotFound`), `trackFlowStep` (progresso de fluxo),
`detectarRageClick`, `medirTempoAtePrimeiraAcao`, `trackDeepLinkExit`. É daqui que sai a evidência para
decidir se um caminho precisa de atalho; não invente métrica nova sem olhar o que já existe.

## Testes que protegem a navegação

`routeHierarchy.test.ts` (hierarquia de breadcrumb), `MobileNavigation.voltar.test.tsx`,
`GlobalSearchBar.test.tsx`, `commandStorage.test.ts`, `favoritesStorage.test.ts` (todos em
`src/components/navigation/`) e `MainLayout.globalSearch.test.tsx` (`src/components/layout/`). Mudou rota
ou menu ⇒ rode ao menos esses + `npm run quality:navigation`.
