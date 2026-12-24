# PLANO-150 — Refinamento de Design — Fast Gravações V2

**150 etapas** (de 161 possíveis; as 11 de menor impacto estão em "Backlog além das 150").

Esta versão substitui a primeira, que declarava "TOTAL REAL: 89" e "nenhuma quebra de design". As duas afirmações estavam erradas: a primeira rodada não tinha aberto as telas internas. Nesta, as 51 telas internas foram renderizadas localmente com um servidor simulado (sem senha e sem tocar em produção), em 375, 1366 e 1920px, com e sem dados, e no tema claro a 1366px. Cada achado visual foi conferido por um segundo revisor, que tentou refutá-lo.

* **A ordem de execução é a ordem deste documento** (por onda). O número é só o identificador: as etapas E001–E089 são da primeira versão e mantêm o número; E090 em diante são novas.
* As capturas citadas não estão no repositório (são de uma sessão descartável). O caminho `dados/`, `vazio/`, `dadoslight/` indica o cenário; o número final é a largura em px.
* As mudanças propostas **não foram aplicadas nem testadas**: os valores de "Aceite" são a medida a conferir depois de cada etapa.
* Linhas citadas conferidas no commit `4f42d97`; procure pelo trecho de classe se a linha tiver andado.

## Índice por onda

| Onda | Etapas |
|---|---|
| 1 — Quebras de design | 39 |
| 2 — Fundação (escala e tokens no código) | 12 |
| 3 — Fontes e proporções globais | 3 |
| 4 — Componentes base | 10 |
| 5 — Telas das tarefas frequentes | 22 |
| 6 — Demais telas | 11 |
| 7 — Estados e retorno | 7 |
| 8 — Navegação e acessibilidade | 12 |
| 9 — Responsivo, textos e formatos | 29 |
| 10 — Blindagem | 5 |
| **Total** | **150** |

## Se só der para fazer 15 (nesta ordem)

E090, E091, E092, E093, E094, E095, E096, E097, E106, E107, E172, E164, E129, E001, E176.

---

## Onda 1 — Quebras de design

### E090 — Cards com respiro interno em dobro (48px de cada lado)
* Onda: 1 Quebras de design
* Tipo: Padronização
* Problema: `.glass-card` e as outras 4 classes de card trazem `p-6`, e `CardHeader`/`CardContent` somam outro `p-6`: 41 a 49px medidos por lado, em 333 cards. Em 375px um card de 311px fica com cerca de 213px úteis e os números são cortados. Telas: /, /calendar/daily, /kanban, /operator, /scanner, /kpis, /efficiency, /executive, /abc-costing, /ml-predictions, /operator-history, /operator-productivity, /spc, /gamification, /report-builder, /bi, /oee, /tpm, /manutencao-autonoma, /digital-twin, /machines, /machines/compare, /energy, /inventory, /traceability, /logistics, /assistant, /knowledge, /documents, /settings, /integrations/bitrix24, /mfa-enrollment, /master-api, /simulation.
* Usuário percebe: os cards param de desperdiçar espaço e os números cabem inteiros, principalmente no celular.
* Evidência: captura `dados/_calendar_daily_1366.png, 4 cards de indicadores; dados/_scanner_375.png, card da câmera; dados/__375_inteira.png, cards de números`; código `src/index.css:775`, `src/index.css:807`, `src/components/planning/PlanningEfficiencyDashboard.tsx:87`, `src/components/dashboard/StatsCard.tsx:97`, `src/components/qrcode/QRScanner.tsx:343`, `src/index.css:774`, `src/index.css:792`, `src/index.css:797`, `src/index.css:806`, `src/index.css:827`, `src/components/ui/card.tsx:99`, `src/pages/ExecutiveDashboard.tsx:267`, `src/pages/OEEDashboard.tsx:444`, `src/features/analytics/components/bi/BIHeader.tsx:30`.
* Mudança: 1) `src/index.css`: tirar `p-6` do `@apply` de `.glass-card`, `.card-base`, `.card-elevated`, `.card-interactive` e `.card-glass`, e criar em `@layer components` a regra `.glass-card, .card-base, .card-elevated, .card-interactive, .card-glass { @apply p-6; }` (assim qualquer `p-*` da tela vence, e elementos que não são `Card` mantêm 24px). 2) `card.tsx:7`: acrescentar `p-0` no início da base de `cardVariants`. 3) Acrescentar `p-6` nos `Card` sem `CardHeader`/`CardContent` nem espaço próprio: `TechnicalSheetEditor.tsx:138`, `TechnicalSheetViewer.tsx:166` e `:174`, `TechnicalKnowledgeBase.tsx:253`.
* Arquivos: `src/index.css`, `src/components/knowledge/TechnicalSheetEditor.tsx`, `src/components/knowledge/TechnicalSheetViewer.tsx`, `src/pages/TechnicalKnowledgeBase.tsx`, `src/components/ui/card.tsx`.
* Aceite: em 1366 e 375px a distância da borda do card ao texto é 24px (16px onde a tela pede `p-4`), não 48; comparar capturas de todas as rotas antes/depois e nenhum card fica com texto colado na borda.
* Impacto: A · Esforço: M · Risco: M
* Depende de: —
* Status: [ ]

### E091 — Título de card do tamanho do título da página (24px), ignorando o tamanho pedido
* Onda: 1 Quebras de design
* Tipo: Padronização
* Problema: `CardTitle` embute `text-title`, que fixa 24px (20px no celular) e vence `text-xs/sm/lg` pedidos pela tela: 271 usos com tamanho ignorado. O título do card empata com o h1 (24px) e com o número que ele descreve, quebra em 2–6 linhas e espreme o ícone. Telas: /, /alerts, /kanban, /pending, /scanner, /operator, /spc, /abc-costing, /ml-predictions, /bi, /operator-productivity, /operator-history, /oee, /report-builder, /efficiency, /executive, /tpm, /digital-twin, /energy, /traceability, /assistant, /inventory, /machines, /machines/compare, /documents, /security, /admin/monitoring, /admin/telemetria, /status, /master-api, /mfa-enrollment.
* Usuário percebe: fica claro o que é título da página, o que é título de quadro e o que é número.
* Evidência: captura `dados/_alerts_1366_inteira.png, "Jobs Atrasados" comparado ao título da página; dados/_kanban_1366_inteira.png, "Fluxo Principal"`; código `src/components/ui/card.tsx:117`, `src/index.css:669`, `src/components/alerts/AlertJobCard.tsx:56`, `src/components/alerts/AlertSpecialCards.tsx:22`, `src/pages/KanbanBoard.tsx:669`, `src/features/admin/components/BusinessConfigCard.tsx:167`, `src/components/ui/card.tsx:123`, `src/features/analytics/components/bi/FuturisticStatCard.tsx:58`, `src/components/dashboard/LeaderboardWidget.tsx:36`, `src/components/reports/ReportSourcePanel.tsx:128`, `src/index.css:671`, `src/components/digital-twin/CostSimulationCard.tsx:54`, `src/pages/EnergyDashboard.tsx:286`, `src/components/traceability/BlockchainIntegrityCard.tsx:25`.
* Mudança: `card.tsx:117`: `text-title text-2xl font-bold leading-none tracking-tight` → `font-display text-lg font-semibold leading-snug tracking-tight text-foreground [&>svg]:shrink-0`. Remover `text-title` das linhas `<CardTitle … text-title …>` (busca: `grep -rnE "<CardTitle[^>]*text-title" src`). `LeaderboardWidget.tsx:36`: `flex items-center justify-between` → `flex flex-wrap items-center justify-between gap-2`. `.text-title` do `index.css` e os h1 não mudam.
* Arquivos: `src/components/ui/card.tsx`, `src/index.css`, `src/components/dashboard/LeaderboardWidget.tsx`, `os 40 arquivos listados por: grep -rlE '<CardTitle[^>]*text-title' src`.
* Aceite: em 1366px o título de card sem tamanho próprio mede 18px, os que pedem `text-sm` medem 14px e o h1 continua ≥24px; `grep -rnE "<CardTitle[^>]*text-title" src` sem resultado.
* Impacto: A · Esforço: P · Risco: M
* Depende de: —
* Status: [ ]

### E092 — Barras de abas maiores que a tela no celular, com as últimas abas inalcançáveis
* Onda: 1 Quebras de design
* Tipo: Padronização
* Problema: A lista de abas não rola nem quebra: em 375px mede de 475 a 747px para 311–343px disponíveis, e as últimas abas ficam fora da tela. No `/tpm` as 10 abas viram 6 linhas (≈290px). Telas: /abc-costing, /ml-predictions, /tpm, /inventory, /energy, /integrations/bitrix24, /audit, /master-api, /admin/telemetria.
* Usuário percebe: todas as abas ficam acessíveis no celular, deslizando a barra.
* Evidência: captura `telas/dados/_abc-costing_375_inteira.png e _ml-predictions_375_inteira.png, barra de abas`; código `src/pages/ABCCostingDashboard.tsx:187`, `src/pages/MLPredictionsDashboard.tsx:197`, `src/components/ui/tabs.tsx:15`, `src/components/ui/tabs.tsx:32`, `src/pages/TPMDashboard.tsx:350`, `src/pages/InventoryPage.tsx:272`, `src/features/analytics/components/energy/EnergyChartTabs.tsx:32`, `src/pages/PackagingDashboard.tsx:282`, `src/pages/KPIDashboard.tsx:364`, `src/pages/Bitrix24ConfigPage.tsx:151`, `src/pages/AuditTrailPage.tsx:95`, `src/pages/MasterAPIPage.tsx:134`, `src/pages/AdminTelemetriaPage.tsx:320`.
* Mudança: `tabs.tsx:15`: `inline-flex h-12 items-center justify-center` → `inline-flex h-12 max-w-full items-center justify-start overflow-x-auto overflow-y-hidden scrollbar-hide` (classe já existe em `index.css`). `tabs.tsx:32`: acrescentar `shrink-0`. `TPMDashboard.tsx:350`: `glass-card p-1 flex-wrap h-auto` → `glass-card p-1 md:flex-wrap md:h-auto`.
* Arquivos: `src/pages/ABCCostingDashboard.tsx`, `src/pages/MLPredictionsDashboard.tsx`, `src/components/ui/tabs.tsx`, `src/pages/TPMDashboard.tsx`, `src/pages/PackagingDashboard.tsx`, `src/pages/KPIDashboard.tsx`.
* Aceite: em 375px a barra mede ≤343px, ocupa 1 linha e, rolada até o fim, a última aba fica inteira na tela; a página não ganha rolagem lateral.
* Impacto: A · Esforço: P · Risco: M
* Depende de: E090
* Status: [ ]

### E093 — Ícone dentro dos campos aparece como borrão
* Onda: 1 Quebras de design
* Tipo: Correção
* Problema: O `Input` tem desfoque de fundo e é pintado por cima do ícone de 16px: lupa e chave viram mancha em todas as telas com busca, inclusive no rastreio público do cliente. Telas: /bi, /operator-productivity, /machines, /inventory, /traceability, /logistics, /assistant, /knowledge, /documents, /archived-jobs, /notifications, /track.
* Usuário percebe: a lupa da busca volta a aparecer nítida.
* Evidência: captura `telas/dados/_operator-productivity_1366_inteira.png, 'Buscar operador ou máquina…'; _bi_1366_inteira.png, campo de busca dos filtros`; código `src/components/ui/input.tsx:14`, `src/pages/OperatorProductivityPage.tsx:189`, `src/features/analytics/components/bi/BIPeriodFilters.tsx:170`, `src/pages/InventoryPage.tsx:295`, `src/pages/MachinesPage.tsx:262`, `src/pages/NotificationsPage.tsx:224`, `src/pages/PublicTrackingPage.tsx:191`, `src/pages/PublicTrackingPage.tsx:207`.
* Mudança: `input.tsx:14`: `border border-input bg-background/80 backdrop-blur-sm` → `border border-input bg-background/80`.
* Arquivos: `src/components/ui/input.tsx`, `src/pages/OperatorProductivityPage.tsx`, `src/features/analytics/components/bi/BIPeriodFilters.tsx`.
* Aceite: `grep -c backdrop-blur src/components/ui/input.tsx` = 0 e, em 1366px, a lupa aparece nítida em `/machines`, `/notifications` e `/track`.
* Impacto: A · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

### E094 — Etiquetas quebram em duas linhas e o texto sai da pílula
* Onda: 1 Quebras de design
* Tipo: Padronização
* Problema: A etiqueta não impede quebra de linha: "ESTOQUE OK", "IA Ativa", "4 Insights" e "Turno Noite • 22:00–06:00" ocupam 2 linhas em pílulas de 16–20px de altura, até em 1920px. Telas: /, /kanban, /packaging/kiosk, /digital-twin, /inventory, /knowledge, /tpm, /traceability, /assistant, /manutencao-autonoma.
* Usuário percebe: as etiquetas ficam em uma linha só, legíveis.
* Evidência: captura `dados/__1366.png, faixa Gestão Automática de Buffer; dados/_kanban_375_inteira.png, IA Strategist Advisor; dados/__1920_inteira.png, Resumo do Turno; dados/_packaging_kiosk_375.png, topo`; código `src/components/dashboard/BufferPromotionStatus.tsx:27`, `src/components/kanban/KanbanAIAdvisor.tsx:77`, `src/components/kanban/KanbanAIAdvisor.tsx:78`, `src/components/kanban/KanbanAIAdvisor.tsx:85`, `src/components/shift/AutoShiftSummary.tsx:111`, `src/components/shift/AutoShiftSummary.tsx:123`, `src/components/shift/AutoShiftSummary.tsx:130`, `src/pages/PackagingKioskPage.tsx:86`, `src/pages/PackagingKioskPage.tsx:95`, `src/components/ui/badge.tsx:7`, `src/components/digital-twin/SupplyChainPanel.tsx:107`, `src/components/digital-twin/SupplyChainPanel.tsx:109`, `src/components/technical-assistant/TechnicalTelemetryPanel.tsx:75`, `src/pages/ArchivedJobsPage.tsx:145`.
* Mudança: `badge.tsx:7`: `inline-flex items-center rounded-full` → `inline-flex items-center whitespace-nowrap rounded-full`. BufferPromotionStatus:27 e KanbanAIAdvisor:85: acrescentar "shrink-0 whitespace-nowrap" na Badge. KanbanAIAdvisor:77 "flex items-center justify-between px-1" -> "flex flex-wrap items-center justify-between gap-2 px-1"; :78 "flex items-center gap-4" -> "flex flex-wrap items-center gap-x-4 gap-y-2". AutoShiftSummary: linha do cabeçalho "flex items-center justify-between" -> "flex flex-wrap items-center justify-between gap-2"; Badge "text-xs" -> "text-xs whitespace-nowrap"; grade "grid grid-cols-2 sm:grid-cols-4 gap-3" -> "grid grid-cols-2 2xl:grid-cols-4 gap-3". PackagingKioskPage:86 "flex items-center justify-between px-6 py-4" -> "flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-4"; :95 "text-base py-2 px-3" -> "text-base py-2 px-3 whitespace-nowrap". `SupplyChainPanel.tsx:107`: acrescentar `gap-2`; `:109`: `h-4 py-0` → `h-5 py-0 shrink-0`. `TechnicalTelemetryPanel.tsx:75`: `flex items-center justify-between` → `flex flex-wrap items-center justify-between gap-2`. Frases longas continuam quebrando com `whitespace-normal`: `ArchivedJobsPage.tsx:145` (mais `max-w-full`), `FactoryFloorMap.tsx:125`, `BlockchainIntegrityCard.tsx:69`.
* Arquivos: `src/components/dashboard/BufferPromotionStatus.tsx`, `src/components/kanban/KanbanAIAdvisor.tsx`, `src/components/shift/AutoShiftSummary.tsx`, `src/pages/PackagingKioskPage.tsx`, `src/components/ui/badge.tsx`, `src/components/digital-twin/SupplyChainPanel.tsx`, `src/components/technical-assistant/TechnicalTelemetryPanel.tsx`, `src/pages/ArchivedJobsPage.tsx`, `src/components/digital-twin/FactoryFloorMap.tsx`, `src/components/traceability/BlockchainIntegrityCard.tsx`.
* Aceite: em 375, 1366 e 1920px as etiquetas citadas ocupam 1 linha e nenhuma passa da borda do card.
* Impacto: A · Esforço: M · Risco: M
* Depende de: —
* Status: [ ]

### E095 — Etiqueta do gesto "voltar" sempre acesa por cima do menu
* Onda: 1 Quebras de design
* Tipo: Correção
* Problema: A etiqueta com o destino do "Voltar" (ex.: "Dashboard") só devia aparecer durante o gesto no celular, mas é desenhada sem condição de visibilidade: mede 87×26px em x=56, no meio da altura, e cobre um item do menu em 1366 e 1920px e o conteúdo em 375px.
* Usuário percebe: some a plaquinha "Dashboard" que tampa um item do menu o tempo todo.
* Evidência: captura `dados/_kanban_1366.png, x=56–143, y=371–397`; código `src/components/navigation/SwipeIndicator.tsx:102`, `src/components/navigation/SwipeIndicator.tsx:94`.
* Mudança: `{nomeDestino && (` → `{isVisible && nomeDestino && (` e remover o segundo rótulo `swipe-destino` (`{destino}`), que repete a mesma informação durante o gesto. Ajustar `SwipeIndicator.borda.test.tsx:37,46`, que hoje exige a etiqueta fora do gesto.
* Arquivos: `src/components/navigation/SwipeIndicator.tsx`, `src/components/navigation/SwipeIndicator.borda.test.tsx`.
* Aceite: sem gesto, `[data-testid=swipe-indicator-destino]` não existe na página em 375, 1366 e 1920px; `npx vitest run src/components/navigation` verde.
* Impacto: A · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

### E096 — Logo cortado no topo do menu lateral
* Onda: 1 Quebras de design
* Tipo: Correção
* Problema: O bloco do logo mede 168px e só tem 147px: "FAST GRAVAÇÕES", "Gestão de Gravação" e "Qualidade + Velocidade" perdem 21px na direita; as 3 linhas somam 61px dentro de uma barra de 64px, coladas no topo.
* Usuário percebe: o nome do sistema aparece inteiro no menu.
* Evidência: captura `dados/_kanban_1366.png, canto superior esquerdo (bloco vai a x=228, corte em x=207)`; código `src/components/layout/AppSidebar.tsx:204`, `src/components/ui/BrandLogo.tsx:18`.
* Mudança: no `<BrandLogo>` do cabeçalho do `AppSidebar`: `size={compacto ? "sm" : "md"}` → `size="sm"` e `showSubtitle={!compacto}` → `showSubtitle={false}`.
* Arquivos: `src/components/layout/AppSidebar.tsx`.
* Aceite: em 1366px a borda direita do bloco do logo ≤ 207px e `scrollWidth = clientWidth` no contêiner; as linhas ficam entre y=8 e y=56.
* Impacto: A · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

### E097 — Barra do topo: botões fixos cobrem a busca e o "Copiar link"
* Onda: 1 Quebras de design
* Tipo: Correção
* Problema: A barra fixa da direita (391px: x=959–1350) fica por cima dos controles do cabeçalho (x=598–1334) em 1366px — 375px sobrepostos; em 1920px cobre 220px do campo de busca. "Sistema Online" e o indicador de tempo real existem duas vezes, e a cópia do cabeçalho fica inteira escondida. "Copiar link" encolhe para 61px e corta o texto.
* Usuário percebe: a busca e o "Copiar link" ficam inteiros e clicáveis, sem botões uns sobre os outros.
* Evidência: captura `dados/_kanban_1366.png e vazio/_status_1366.png, faixa y=16–66`; código `src/components/layout/MainLayout.tsx:221`, `src/components/layout/MainLayout.tsx:246`, `src/components/layout/MainLayout.tsx:253`, `src/components/layout/MainLayout.tsx:307`, `src/components/navigation/CopyViewLinkButton.tsx:46`.
* Mudança: no `<header>` do `MainLayout`: acrescentar `md:pr-[400px]`; remover do cabeçalho o bloco "Sistema Online" e o `<RealtimeIndicator />` (continuam na barra fixa); `GlobalSearchBar className="hidden md:block w-full min-w-[14rem] max-w-sm"` → `"hidden 2xl:block w-full min-w-[14rem] max-w-sm"` (abaixo disso fica o botão "Buscar… ⌘K"); `CopyViewLinkButton`: `"gap-2 …"` → `"shrink-0 whitespace-nowrap gap-2 …"`.
* Arquivos: `src/components/layout/MainLayout.tsx`, `src/components/navigation/CopyViewLinkButton.tsx`.
* Aceite: em 1366 e 1920px nenhum filho do cabeçalho cruza o retângulo da barra fixa; "Copiar link" tem `scrollWidth = clientWidth`; testes de `src/components/layout` verdes.
* Impacto: A · Esforço: M · Risco: M
* Depende de: —
* Status: [ ]

### E098 — Embalagem: botões de filtro desalinhados
* Onda: 1 Quebras de design
* Tipo: Correção
* Problema: Três botões têm margem esquerda extra de 8px além do vão do grupo. Em 375px os dois primeiros começam em x=32 e os outros em x=40; em 1366px o espaço entre botões alterna entre 8 e 16px. Telas: /packaging.
* Usuário percebe: Os botões ficam tortos, uns mais para dentro que os outros.
* Evidência: captura `dados/_packaging_375_inteira.png, y≈490-660, "Exportar SLA vencido" e "Impressoras"`; código `src/pages/PackagingDashboard.tsx:172`, `src/pages/PackagingDashboard.tsx:203`, `src/pages/PackagingDashboard.tsx:257`, `src/pages/PackagingDashboard.tsx:267`.
* Mudança: Remover className="ml-2" dos três Button (linhas 203, 257 e 267); o gap-2 do grupo (172) já dá o espaço.
* Arquivos: `src/pages/PackagingDashboard.tsx`.
* Aceite: Em 375px todos os botões do grupo que iniciam linha começam em x=32; em 1366px o vão entre todos é 8px.
* Impacto: B · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

### E099 — Seletor de paginação corta "20 por página"
* Onda: 1 Quebras de design
* Tipo: Correção
* Problema: O seletor tem 110px fixos e mostra "20 por..." em 375 e 1366px. Telas: /pending.
* Usuário percebe: No rodapé da lista aparece "20 por..." cortado.
* Evidência: captura `dados/_pending_1366_inteira.png e dados/_pending_375_inteira.png, rodapé da lista`; código `src/components/ui/pagination-controls.tsx:51`.
* Mudança: "h-8 w-[110px]" -> "h-8 w-[148px]".
* Arquivos: `src/components/ui/pagination-controls.tsx`.
* Aceite: Em 375 e 1366px o texto "100 por página" aparece inteiro no seletor.
* Impacto: B · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

### E100 — Ícone invisível deixa um buraco antes da data nos calendários
* Onda: 1 Quebras de design
* Tipo: Correção
* Problema: O título usa gradient-text (texto transparente com degradê) e o ícone dentro dele herda a cor transparente: some e deixa ≈28-40px vazios antes de "quinta-feira, 24...", "Semana 52" e "dezembro de 2026". Telas: /calendar/daily, /calendar/weekly, /calendar/monthly.
* Usuário percebe: A data parece deslocada para a direita, sem motivo.
* Evidência: captura `dados/_calendar_monthly_1366.png, dados/_calendar_weekly_1366.png e dados/_calendar_daily_1366_inteira.png, início do título do card`; código `src/pages/DailyCalendar.tsx:388`, `src/pages/DailyCalendar.tsx:415`, `src/pages/WeeklyCalendar.tsx:471`, `src/pages/MonthlyCalendar.tsx:172`.
* Mudança: Nos quatro ícones: "w-4 h-4 sm:w-5 sm:h-5 shrink-0" -> "w-4 h-4 sm:w-5 sm:h-5 shrink-0 text-primary".
* Arquivos: `src/pages/DailyCalendar.tsx`, `src/pages/WeeklyCalendar.tsx`, `src/pages/MonthlyCalendar.tsx`.
* Aceite: Em 1366px o ícone laranja aparece antes da data nas 3 telas.
* Impacto: M · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

### E101 — Kanban: filtros mostram só "Todas..." e a troca de visão cai sozinha na linha de baixo
* Onda: 1 Quebras de design
* Tipo: Ajuste
* Problema: Em 1366px os seletores de 140-160px cortam "Todas técnicas", "Todas prioridades" e "Sem swimlanes" em "Todas...", "Todas..." e "Sem...", enquanto sobra espaço no divisor flexível do meio. Os dois botões de visualização vão sozinhos para a segunda linha. Telas: /kanban.
* Usuário percebe: Os filtros dizem todos "Todas..." e não sei qual é qual.
* Evidência: captura `dados/_kanban_1366_inteira.png, barra de filtros acima de "Fluxo Principal"`; código `src/components/kanban/KanbanFiltersBar.tsx:87`, `src/components/kanban/KanbanFiltersBar.tsx:106`, `src/components/kanban/KanbanFiltersBar.tsx:148`, `src/components/kanban/KanbanFiltersBar.tsx:150`, `src/components/kanban/KanbanFiltersBar.tsx:173`, `src/components/kanban/KanbanFiltersBar.tsx:185`.
* Mudança: Técnica (87) w-[160px] -> w-[190px]; prioridade (106) w-[140px] -> w-[180px]; swimlanes (173) w-[140px] -> w-[180px]. Remover o divisor <div className="flex-1" /> (148). Mover Swimlanes + troca de visão (171-204) para antes do grupo de ações, dentro de <div className="flex items-center gap-2">. Grupo de ações (150): "flex items-center gap-2" -> "ml-auto flex items-center gap-2".
* Arquivos: `src/components/kanban/KanbanFiltersBar.tsx`.
* Aceite: Em 1366px os 4 seletores mostram o texto inteiro e a troca de visão fica na mesma linha do seletor de swimlanes; npx vitest run src/components/kanban/KanbanFiltersBar.test.tsx verde.
* Impacto: M · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

### E102 — /executive: selo e datas cortados no quadro 'Pendências'
* Onda: 1 Quebras de design
* Tipo: Correção
* Problema: Em 1366 o quadro tem 228px. O selo '5 EM ABERTO' quebra em 2 linhas e sai da faixa do título, as datas aparecem partidas e cortadas ('24 / 03') e o ícone do título encolhe para cerca de 6px. Telas: /executive.
* Usuário percebe: As datas das pendências aparecem pela metade e o selo de quantidade sai do quadro.
* Evidência: captura `telas/dados/_executive_1366_inteira.png, primeiro quadro abaixo dos filtros`; código `src/components/autonomous/AutonomousEventLog.tsx:110`, `src/components/autonomous/AutonomousEventLog.tsx:115`, `src/components/autonomous/AutonomousEventLog.tsx:145`, `src/components/autonomous/AutonomousEventLog.tsx:149`.
* Mudança: Linha 110: 'flex items-center justify-between' -> 'flex flex-wrap items-center justify-between gap-2'. Linha 115: acrescentar 'shrink-0 whitespace-nowrap'. Linha 145: 'flex justify-between items-center mb-1' -> 'flex flex-wrap justify-between items-center gap-1 mb-1'. Linha 149: acrescentar 'whitespace-nowrap'.
* Arquivos: `src/components/autonomous/AutonomousEventLog.tsx`.
* Aceite: Em 1366, as datas ficam em 1 linha com scrollWidth <= clientWidth e o selo fica dentro da faixa do título.
* Impacto: M · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

### E103 — /bi: botão 'Calcular cenário' e selo '+50%' saem do quadro
* Onda: 1 Quebras de design
* Tipo: Correção
* Problema: As linhas não quebram: o botão do simulador é cortado em 1366 ('CALCULAR CENÁ') e o selo '+50%' passa da borda da caixa 'Economia potencial', porque valor de 18px e selo dividem meia coluna de um quadro de 317px. Telas: /bi.
* Usuário percebe: O nome do botão aparece pela metade e um selo vaza para fora da caixa.
* Evidência: captura `telas/dados/_bi_1366_inteira.png, rodapé de 'Core Inteligência' e caixa 'Economia potencial'`; código `src/features/analytics/components/bi/BIAIInsights.tsx:311`, `src/features/analytics/components/bi/BIAIInsights.tsx:322`, `src/features/analytics/components/bi/BIPredictiveROI.tsx:62`.
* Mudança: BIAIInsights.tsx:311: 'flex items-center justify-between gap-3' -> 'flex flex-wrap items-center justify-between gap-3'; no Button (322) acrescentar 'shrink-0'. BIPredictiveROI.tsx:62: 'flex items-center gap-2' -> 'flex flex-wrap items-center gap-2'.
* Arquivos: `src/features/analytics/components/bi/BIAIInsights.tsx`, `src/features/analytics/components/bi/BIPredictiveROI.tsx`.
* Aceite: Em 1366 e 375, o retângulo do botão e o do selo ficam dentro do retângulo do quadro pai.
* Impacto: M · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

### E104 — /oee: etiqueta 'World Class' cortada na borda do gráfico
* Onda: 1 Quebras de design
* Tipo: Correção
* Problema: A etiqueta da linha de referência fica à direita do gráfico, que reserva só 30px de margem: aparece 'World…' cortado. Além disso está em inglês. Telas: /oee.
* Usuário percebe: O nome da linha de meta do gráfico aparece pela metade.
* Evidência: captura `telas/dados/_oee_1366_inteira.png, gráfico de tendência, extremidade direita da linha tracejada`; código `src/features/analytics/components/oee/OEETrendChart.tsx:112`, `src/features/analytics/components/oee/OEETrendChart.tsx:155`, `src/features/analytics/components/oee/OEETrendChart.tsx:159`.
* Mudança: No label da ReferenceLine: value 'World Class' -> 'Classe mundial' e position 'right' -> 'insideTopRight'. A margem do gráfico fica como está.
* Arquivos: `src/features/analytics/components/oee/OEETrendChart.tsx`.
* Aceite: Em 375 e 1366, 'Classe mundial' aparece inteiro dentro da área do gráfico.
* Impacto: M · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

### E105 — Botão mais baixo ou desalinhado do campo ao lado
* Onda: 1 Quebras de design
* Tipo: Padronização
* Problema: Campo com 44px ao lado de botão com 40px: 'Nova chave' (422-466 x 422-462) e 'Salvar' do preço (4px de diferença na base). Em 'Cadastrar flag' o botão fica 8px acima do campo (2085-2117 x 2093-2125). Telas: /master-api, /settings, /admin/monitoring.
* Usuário percebe: O botão não fica na mesma linha do campo.
* Evidência: captura `telas/dados/_settings_1920_inteira.png, cartão 'Preço por peça'; telas/vazio/_admin_monitoring_1366_inteira.png, 'Cadastrar flag' (y~2100)`; código `src/features/admin/components/integrations/ErpApiKeysPanel.tsx:101`, `src/components/settings/PricePerPieceCard.tsx:63-74`, `src/features/admin/components/FeatureFlagsPanel.tsx:53`, `src/features/admin/components/FeatureFlagsPanel.tsx:80`.
* Mudança: ErpApiKeysPanel:101 e o Button de PricePerPieceCard (63-74): acrescentar className 'h-11'. FeatureFlagsPanel:53: 'flex flex-col sm:flex-row gap-2' para 'flex flex-col gap-2 sm:flex-row sm:items-end'; 80: 'sm:mt-5 h-8' para 'h-8'.
* Arquivos: `src/features/admin/components/integrations/ErpApiKeysPanel.tsx`, `src/components/settings/PricePerPieceCard.tsx`, `src/features/admin/components/FeatureFlagsPanel.tsx`.
* Aceite: Em 1366, topo e base do botão iguais aos do campo vizinho (0px de diferença) nos 3 lugares.
* Impacto: M · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

### E106 — Dashboard corta os cards na borda direita (ScrollArea alarga o conteúdo)
* Onda: 1 Quebras de design
* Tipo: Correção
* Problema: Em 1366px a coluna direita inteira (Ações Rápidas, Resumo do Turno, Estoque, Buffer, Alertas, Feed, Previsão de Gargalos) é cortada em x≈1334: 2 dos 4 atalhos e 1 dos 4 números do turno ficam pela metade. Em 375px todos os cards da Visão Geral são cortados em x≈359. O Viewport do Radix cria um div interno com display:table, que cresce além da largura visível, e o overflow-hidden corta. Telas: /.
* Usuário percebe: Os cards da direita aparecem cortados, com botões e números pela metade.
* Evidência: captura `dados/__1366_inteira.png, coluna direita de y≈620 até o fim; dados/__375_inteira.png, borda direita dos cards`; código `src/components/ui/scroll-area.tsx:24`, `src/pages/Index.tsx:398`, `src/pages/Index.tsx:403`, `src/pages/Index.tsx:415`.
* Mudança: scroll-area.tsx, className do Viewport: "h-full w-full rounded-[inherit]" -> "h-full w-full rounded-[inherit] [&>div]:!block". Index.tsx:403 "lg:col-span-8 space-y-6" -> "min-w-0 lg:col-span-8 space-y-6"; Index.tsx:415 "lg:col-span-4 space-y-6" -> "min-w-0 lg:col-span-4 space-y-6".
* Arquivos: `src/components/ui/scroll-area.tsx`, `src/pages/Index.tsx`.
* Aceite: Em 1366px e 375px, na aba Visão Geral, o scrollWidth do viewport do ScrollArea é igual ao clientWidth e a borda direita de cada card fica visível. Conferir em /calendar/weekly a 375px que a rolagem horizontal da grade continua funcionando.
* Impacto: A · Esforço: P · Risco: M
* Depende de: —
* Status: [ ]

### E107 — Kiosk: botão "Sair do Kiosk" e seletor de máquina ficam em cima do título
* Onda: 1 Quebras de design
* Tipo: Correção
* Problema: A barra fixa (x 16-396, y 16-64) cobre o título "Todas as Máquinas" (x 32-330, y 36-72): botão e título ficam ilegíveis em 375, 1366 e 1920. Em 375px o cabeçalho também não quebra linha: o nome do operador ocupa 5 linhas e o botão de tela cheia sai pela direita. Telas: /kiosk.
* Usuário percebe: No quiosque o botão de sair fica por cima do nome da máquina e não dá para ler nenhum dos dois.
* Evidência: captura `dados/_kiosk_1366.png, canto superior esquerdo; dados/_kiosk_375.png, topo`; código `src/pages/KioskPage.tsx:240`, `src/components/kiosk/KioskMode.tsx:145`, `src/components/kiosk/KioskMode.tsx:147`.
* Mudança: KioskPage.tsx:240 "fixed top-4 left-4 z-50 flex items-center gap-3" -> "relative z-50 flex flex-wrap items-center gap-3 px-4 pt-4 md:px-8" (a barra passa a ocupar espaço acima do cabeçalho). KioskMode.tsx:145 "min-h-screen bg-background p-4 md:p-8" -> "min-h-[calc(100dvh-4rem)] bg-background p-4 md:px-8 md:py-6". KioskMode.tsx:147 "flex items-center justify-between mb-6" -> "flex flex-wrap items-center justify-between gap-4 mb-6".
* Arquivos: `src/pages/KioskPage.tsx`, `src/components/kiosk/KioskMode.tsx`.
* Aceite: Em 375, 1366 e 1920px o retângulo do botão "Sair do Kiosk" não cruza o do h1 (base do botão <= topo do h1) e os 3 botões da direita ficam dentro da tela em 375px.
* Impacto: A · Esforço: P · Risco: M
* Depende de: —
* Status: [ ]

### E108 — Embalagem no celular: 2ª e 3ª linhas de abas escondidas atrás da lista
* Onda: 1 Quebras de design
* Tipo: Correção
* Problema: Em 375px as 6 abas viram grade de 2 colunas x 3 linhas, mas a barra tem altura fixa de 48px (h-12 do componente). "Triagem", "Concluídos hoje", "Qualidade" e "Regras" ficam cobertas pelo primeiro card (y≈1070). Telas: /packaging.
* Usuário percebe: No celular só vejo duas abas; as outras ficam escondidas atrás do primeiro pedido.
* Evidência: captura `dados/_packaging_375_inteira.png, y≈1010-1090`; código `src/pages/PackagingDashboard.tsx:282`, `src/components/ui/tabs.tsx:16`.
* Mudança: "grid grid-cols-2 md:grid-cols-6 w-full" -> "grid h-auto grid-cols-2 md:grid-cols-6 gap-1 w-full".
* Arquivos: `src/pages/PackagingDashboard.tsx`.
* Aceite: Em 375px as 6 abas estão visíveis e clicáveis e o topo do primeiro card fica abaixo da base da barra de abas.
* Impacto: A · Esforço: P · Risco: B
* Depende de: E092
* Status: [ ]

### E109 — Cabeçalho do Dashboard espremido: título em 4 linhas, período e Exportar cortados
* Onda: 1 Quebras de design
* Tipo: Correção
* Problema: Em 1366px o grupo de botões da direita não quebra linha e espreme o título em 4 linhas (≈200px de altura). Mesmo assim, o período aparece cortado ("24/12/2...") e o botão mostra "Exporta". Telas: /.
* Usuário percebe: O topo do painel ocupa um quarto da tela e o período e o botão Exportar aparecem cortados.
* Evidência: captura `dados/__1366.png, topo; dados/__375.png, topo`; código `src/pages/Index.tsx:218`, `src/pages/Index.tsx:219`, `src/pages/Index.tsx:236`, `src/components/ui/date-range-picker.tsx:27`, `src/components/dashboard/DashboardExport.tsx:97`, `src/components/layout/MainLayout.tsx:292`.
* Mudança: Index.tsx:218 "flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-5 px-1 shrink-0" -> "flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3 mb-5 px-1 shrink-0 md:pt-12" (md:pt-12 reserva o espaço da barra fixa do topo). Index.tsx:219 "flex items-center gap-3" -> "flex min-w-0 items-center gap-3". Index.tsx:236 "flex items-center gap-2" -> "flex flex-wrap items-center gap-2 xl:justify-end". date-range-picker.tsx:27 "grid gap-2" -> "grid gap-2 shrink-0". DashboardExport.tsx:97 acrescentar "shrink-0". Aplicar junto com a redução do h1 para text-2xl.
* Arquivos: `src/pages/Index.tsx`, `src/components/ui/date-range-picker.tsx`, `src/components/dashboard/DashboardExport.tsx`.
* Aceite: Em 1366px o cabeçalho mede no máximo 140px (48px são a reserva da barra fixa), com o período "dd/MM/aa - dd/MM/aa" e "Exportar" inteiros; em 1366 e 1920px nenhum botão do cabeçalho cruza a barra fixa do topo (topo dos botões >= 66px); em 375px o título ocupa no máximo 2 linhas.
* Impacto: A · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

### E110 — Dois botões "+" um em cima do outro no celular
* Onda: 1 Quebras de design
* Tipo: Correção
* Problema: Em 375px o botão laranja do calendário (bottom-24 right-5, 56px) aparece atrás do botão flutuante global (bottom-20 right-4, 56px), com ≈16px de sobra. O menu do botão global já tem "Novo Job", que leva ao mesmo lugar. Telas: /calendar/daily, /calendar/weekly, /calendar/monthly.
* Usuário percebe: No calendário do celular há um quadrado laranja escapando atrás do botão de mais.
* Evidência: captura `dados/_calendar_daily_375.png, canto inferior direito, y≈660-730`; código `src/components/calendar/MobileFAB.tsx:21`, `src/components/calendar/MobileFAB.tsx:23`, `src/components/navigation/MobileQuickActions.tsx:130`, `src/components/navigation/MobileQuickActions.tsx:22`.
* Mudança: MobileFAB.tsx: 'lg:hidden fixed bottom-24 right-5 z-40' -> 'hidden md:flex lg:hidden fixed bottom-24 right-5 z-40', e na linha 23 tirar a palavra 'flex' de 'flex items-center justify-center shadow-2xl shadow-primary/30'. O botão do calendário fica só no tablet (768-1023px), onde o global não aparece.
* Arquivos: `src/components/calendar/MobileFAB.tsx`.
* Aceite: Em 375px há um único botão flutuante visível nas 3 telas; em 800px o botão do calendário aparece.
* Impacto: A · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

### E111 — Alertas: nomes dos 9 contadores vazam dos cards
* Onda: 1 Quebras de design
* Tipo: Correção
* Problema: Em 1366px os 9 contadores ficam em linha com ≈100px cada; com o ícone ao lado, sobram ≈25px para o texto e "Atrasados" e "Integridade" vazam até ≈40px para fora. Em 375px (3 colunas) "Desbalanc.", "Integridade" e "Retrabalho" também passam da borda. Telas: /alerts.
* Usuário percebe: Os nomes dos contadores saem para fora das caixinhas ou aparecem cortados.
* Evidência: captura `dados/_alerts_1366.png e dados/_alerts_375.png, faixa de contadores no topo`; código `src/components/alerts/AlertStatsGrid.tsx:37`, `src/components/alerts/AlertStatsGrid.tsx:40`, `src/components/alerts/AlertStatsGrid.tsx:41`.
* Mudança: Linha 37: "grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-9 gap-2 sm:gap-4" -> "grid grid-cols-3 xl:grid-cols-9 gap-2 sm:gap-3". Linha 40: "p-3 sm:p-4 flex items-center gap-2 sm:gap-3" -> "p-3 flex flex-col items-center gap-1.5 text-center" (ícone em cima, número e nome embaixo). Linha 41: "p-2 sm:p-3 rounded-xl" -> "p-2 rounded-xl".
* Arquivos: `src/components/alerts/AlertStatsGrid.tsx`.
* Aceite: Em 375, 1366 e 1920px, para cada contador, a largura do nome é menor ou igual à largura interna do card (scrollWidth <= clientWidth).
* Impacto: A · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

### E112 — /executive no celular: quadros 'Pendências' e 'Insights' somem
* Onda: 1 Quebras de design
* Tipo: Correção
* Problema: A grade tem altura fixa de 420px também no celular, onde os 3 quadros empilham. Em 375 o de Pendências fica com altura 0 (não aparece), o do OEE ocupa cerca de 409px e o de Insights fica coberto pelos cartões de indicador: só se vê um fio de borda acima de 'Produção total'. Telas: /executive.
* Usuário percebe: No celular, a lista de pendências e as análises do painel executivo simplesmente não aparecem.
* Evidência: captura `telas/dados/_executive_375_inteira.png, entre os filtros e o cartão 'Produção total' (borda dupla em cerca de y=1260)`; código `src/features/analytics/components/executive/ExecutiveNorthStar.tsx:22`, `src/features/analytics/components/executive/ExecutiveNorthStar.tsx:23`, `src/features/analytics/components/executive/ExecutiveNorthStar.tsx:85`.
* Mudança: Linha 22: 'grid grid-cols-1 lg:grid-cols-4 gap-6 h-[420px]' -> 'grid grid-cols-1 lg:grid-cols-4 gap-6 lg:h-[420px]'. Linha 23: 'lg:col-span-1 h-full overflow-hidden' -> 'lg:col-span-1 h-[420px] lg:h-full overflow-hidden'.
* Arquivos: `src/features/analytics/components/executive/ExecutiveNorthStar.tsx`.
* Aceite: Em 375, os 3 quadros têm altura > 200px e nenhum retângulo se sobrepõe à grade de indicadores seguinte.
* Impacto: A · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

### E113 — /report-builder: nome do modelo salvo some atrás dos botões
* Onda: 1 Quebras de design
* Tipo: Correção
* Problema: Em 1366 o nome dos modelos salvos fica com 6px visíveis (de 57, 65 e 133px), porque três botões de 28px fixos e a seta dividem a linha com o texto; os ícones aparecem por cima das letras. Telas: /report-builder.
* Usuário percebe: Não dá para ler o nome dos modelos salvos.
* Evidência: captura `telas/dados/_report-builder_1366_inteira.png, quadro de modelos salvos na coluna esquerda`; código `src/components/reports/ReportSourcePanel.tsx:341`, `src/components/reports/ReportSourcePanel.tsx:344`, `src/components/reports/ReportSourcePanel.tsx:360`.
* Mudança: No contêiner da linha do modelo (pai do botão da linha 341), acrescentar 'flex-wrap'; no botão, trocar 'flex-1 min-w-0' por 'basis-full min-w-0', para o nome ocupar a linha inteira e os três botões descerem; no primeiro botão de ação (360), acrescentar 'ml-auto'.
* Arquivos: `src/components/reports/ReportSourcePanel.tsx`.
* Aceite: Em 1366 e 375, o nome do modelo tem clientWidth >= 150px e não há sobreposição com os botões.
* Impacto: A · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

### E114 — /operator-productivity: números do cartão do operador uns sobre os outros
* Onda: 1 Quebras de design
* Tipo: Correção
* Problema: As métricas ficam numa coluna à direita do avatar de 56px. Em 1366, com 3 cartões por linha, 'Concluídos: 0' passa por cima do ícone de 'Peças', 'Veloc.: 0.0/h' sai do bloco, e 'VS TIME' e 'RECORDE' quebram espremidos. Telas: /operator-productivity.
* Usuário percebe: Os números de cada operador se misturam e ficam difíceis de ler.
* Evidência: captura `telas/dados/_operator-productivity_1366_inteira.png, cartões de operador no fim da tela`; código `src/components/operators/OperatorProductivityCard.tsx:121`, `src/components/operators/OperatorProductivityCard.tsx:140`, `src/pages/OperatorProductivityPage.tsx:220`.
* Mudança: OperatorProductivityPage.tsx:220: 'grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4' -> 'grid grid-cols-1 lg:grid-cols-2 2xl:grid-cols-3 gap-4'. OperatorProductivityCard: na div do rodapé da eficiência, 'flex justify-between mt-2' -> 'flex flex-wrap justify-between gap-x-3 gap-y-1 mt-2'; na div das métricas, 'grid grid-cols-2 gap-3 text-sm' -> 'grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-2 text-sm'.
* Arquivos: `src/pages/OperatorProductivityPage.tsx`, `src/components/operators/OperatorProductivityCard.tsx`.
* Aceite: Em 1366 e 375, os retângulos das 4 métricas não se cruzam e ficam dentro do cartão.
* Impacto: A · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

### E115 — 'Ver dados em tabela' sobreposto ou colado na borda do gráfico
* Onda: 1 Quebras de design
* Tipo: Correção
* Problema: O gráfico ocupa 100% de uma caixa de altura fixa (200 ou 300px) e a linha 'Ver dados em tabela' vem depois, dentro da mesma caixa, então transborda. Em 375, em /kpis, ela fica por baixo de 'Insight da semana'; em /operator-productivity a 1366 fica a cerca de 8px da borda do cartão. Telas: /kpis, /operator-productivity.
* Usuário percebe: O link para ver os dados em tabela fica escondido ou espremido embaixo do gráfico.
* Evidência: captura `telas/dados/_kpis_375_inteira.png, 'Projeção de Performance'; _operator-productivity_1366_inteira.png, base dos gráficos`; código `src/features/analytics/components/bi/executive/KPIOverviewTab.tsx:483`, `src/features/analytics/components/bi/executive/KPIOverviewTab.tsx:484`, `src/components/operators/EfficiencyChart.tsx:43`, `src/components/operators/EvolutionChart.tsx:130`, `src/components/operators/EvolutionChart.tsx:132`, `src/components/operators/ProductionRadarChart.tsx:25`.
* Mudança: KPIOverviewTab: linha 483 'lg:col-span-2 h-[200px]' -> 'lg:col-span-2'; linha 484 height="100%" -> height={200}. EfficiencyChart, EvolutionChart e ProductionRadarChart: remover 'h-[300px]' do CardContent que contém o gráfico e usar height={300} no ResponsiveContainer (manter h-[300px] nos estados de carregamento). EvolutionChart:132 (estado vazio): 'h-full' -> 'h-[300px]'.
* Arquivos: `src/features/analytics/components/bi/executive/KPIOverviewTab.tsx`, `src/components/operators/EfficiencyChart.tsx`, `src/components/operators/EvolutionChart.tsx`, `src/components/operators/ProductionRadarChart.tsx`.
* Aceite: Em 375 e 1366, o bloco 'Ver dados em tabela' fica 100% dentro do cartão, com pelo menos 24px até a borda, e ao abrir o cartão cresce sem cobrir nada.
* Impacto: A · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

### E116 — /oee: 'Agendar intervenção' cortado nos quadros do plano de ação
* Onda: 1 Quebras de design
* Tipo: Correção
* Problema: O plano de ação ocupa metade da tela e ainda se divide em 3 colunas: em 1366 cada quadro tem cerca de 150px. O botão é cortado e o ícone de 40px fica amassado ao lado do selo de impacto. Telas: /oee.
* Usuário percebe: O botão de agendar aparece com o texto cortado.
* Evidência: captura `telas/dados/_oee_1366_inteira.png, 'Plano de Ação de Excelência'`; código `src/features/analytics/components/oee/OEERecommendations.tsx:79`, `src/features/analytics/components/oee/OEERecommendations.tsx:85`.
* Mudança: Linha 79: 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4' -> 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-1 2xl:grid-cols-3 gap-4'. Linha 85: 'h-10 w-10 rounded-xl' -> 'h-10 w-10 shrink-0 rounded-xl'.
* Arquivos: `src/features/analytics/components/oee/OEERecommendations.tsx`.
* Aceite: Em 1366, o texto 'Agendar Intervenção' aparece inteiro nos 3 quadros e os ícones medem 40x40px.
* Impacto: A · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

### E117 — /abc-costing: valores em reais se atropelam nos Pools de Custo
* Onda: 1 Quebras de design
* Tipo: Correção
* Problema: Os dois totais usam text-display (30px no celular, 36px no computador) em meia coluna: em 375 'R$ 18.750,00' e 'R$ 18.517,50' se sobrepõem e saem do quadro; em 1366 são maiores que o título da página (24px). Nas linhas de cada pool, em 375, o valor e o lápis passam da borda. Telas: /abc-costing.
* Usuário percebe: No celular, os valores em reais ficam uns por cima dos outros e o botão de editar sai do quadro.
* Evidência: captura `telas/dados/_abc-costing_375_inteira.png e _abc-costing_1366_inteira.png, quadro 'Pools de Custo'`; código `src/components/abc/ABCCostPoolsCard.tsx:88`, `src/components/abc/ABCCostPoolsCard.tsx:91`, `src/components/abc/ABCCostPoolsCard.tsx:97`, `src/components/abc/ABCCostPoolsCard.tsx:115`.
* Mudança: Linha 88: 'grid grid-cols-2 gap-4 mb-6' -> 'grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6'. Linha 91: 'text-display' -> 'text-xl font-bold tabular-nums'. Linha 97: 'text-display text-primary' -> 'text-xl font-bold tabular-nums text-primary'. Linha 115: 'flex items-center justify-between mb-2' -> 'flex flex-wrap items-center justify-between gap-2 mb-2'.
* Arquivos: `src/components/abc/ABCCostPoolsCard.tsx`.
* Aceite: Em 375, os dois totais não se cruzam e nada passa da borda do quadro; em 1366, os totais medem 20px.
* Impacto: A · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

### E118 — Rastreabilidade: linhas da tabela fora das colunas e sobrepostas no celular
* Onda: 1 Quebras de design
* Tipo: Correção
* Problema: As linhas são posicionadas de forma absoluta e cada uma calcula a própria largura. Em 1920px o cabeçalho Status está em x=1014 e as etiquetas em x=592 a 801; Ações em x=1863 e os ícones em x=883 a 1169, diferentes em cada linha. Em 375px a altura fixa de 64px faz os nomes de um lote ficarem por cima do lote seguinte. Telas: /traceability.
* Usuário percebe: Os dados não ficam embaixo do título da coluna e, no celular, um texto escreve em cima do outro.
* Evidência: captura `_traceability_1920.png, tabela (y 716-1040); _traceability_375_inteira.png, tabela no fim`; código `src/pages/TraceabilityPage.tsx:178`, `src/pages/TraceabilityPage.tsx:485`, `src/pages/TraceabilityPage.tsx:496`, `src/pages/TraceabilityPage.tsx:502`, `src/pages/TraceabilityPage.tsx:503`.
* Mudança: Trocar o posicionamento absoluto por linhas espaçadoras. Linha 496: remover o `style` do TableBody; antes do map inserir `<tr aria-hidden style={{ height: itens[0]?.start ?? 0 }} />` e depois dele `<tr aria-hidden style={{ height: rowVirtualizer.getTotalSize() - (itens.at(-1)?.end ?? 0) }} />`, com `const itens = rowVirtualizer.getVirtualItems()`. Linha 502: `absolute w-full border-b` -> `border-b`. Linhas 503-506: remover transform e height e usar `ref={rowVirtualizer.measureElement}` com `data-index={virtualRow.index}`. Linha 485: acrescentar `className="min-w-[760px]"` no Table.
* Arquivos: `src/pages/TraceabilityPage.tsx`.
* Aceite: Em 1366px e 1920px a célula de Status começa na mesma posição do cabeçalho Status (até 2px) em todas as linhas; em 375px nenhuma linha se sobrepõe e a tabela rola na horizontal.
* Impacto: A · Esforço: M · Risco: M
* Depende de: —
* Status: [ ]

### E119 — /gamification: selo 'NÍVEL N' quebrado e cortado no ranking
* Onda: 1 Quebras de design
* Tipo: Ajuste
* Problema: O selo tem altura fixa de 20px (h-5) e pode encolher ao lado do nome: em 375 e também em 1366 o texto quebra em 2 linhas e a segunda é cortada. Telas: /gamification.
* Usuário percebe: O selo de nível aparece com o texto partido.
* Evidência: captura `telas/dados/_gamification_375_inteira.png, 'Ranking Completo'`; código `src/pages/GamificationPage.tsx:458`.
* Mudança: Acrescentar 'shrink-0 whitespace-nowrap' às classes do Badge.
* Arquivos: `src/pages/GamificationPage.tsx`.
* Aceite: Em 375 e 1366, todos os selos de nível ficam em 1 linha, com scrollHeight <= clientHeight.
* Impacto: M · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

### E120 — OS arquivadas: informações desalinhadas de um cartão para outro
* Onda: 1 Quebras de design
* Tipo: Ajuste
* Problema: O bloco de datas e quantidades começa em posição diferente em cada cartão (x = 727, 673, 755, 662 e 681 em 1366px), porque depende do tamanho do nome do cliente e do produto. "Agendada", "Produzido" e "Fim da produção" quebram em alguns e em outros não. No rodapé, a escolha de quantidade corta em "20 por..." (110px). Telas: /archived-jobs.
* Usuário percebe: Não dá para correr o olho e comparar uma OS com a outra.
* Evidência: captura `_archived-jobs_1366.png, coluna "Agendada" (y 329, 479, 628); _archived-jobs_1366_inteira.png, rodapé`; código `src/pages/ArchivedJobsPage.tsx:141`, `src/pages/ArchivedJobsPage.tsx:161`, `src/components/ui/pagination-controls.tsx:51`.
* Mudança: ArchivedJobsPage.tsx:141: `flex flex-col md:flex-row md:items-center md:justify-between gap-4` -> `grid gap-4 xl:grid-cols-[minmax(0,1fr)_30rem_8rem] xl:items-center`. Linha 161: `grid grid-cols-2 sm:grid-cols-3 gap-x-6` -> `grid grid-cols-2 sm:grid-cols-3 gap-x-4`. Linha 175: acrescentar `justify-self-start xl:justify-self-end`. pagination-controls.tsx:51: `h-8 w-[110px]` -> `h-8 w-[150px]`.
* Arquivos: `src/pages/ArchivedJobsPage.tsx`, `src/components/ui/pagination-controls.tsx`.
* Aceite: Em 1366px "Agendada" começa na mesma posição horizontal em todos os cartões (até 1px) e o seletor mostra "20 por página" inteiro; em 1024px o cartão fica empilhado, com nome e cliente legíveis.
* Impacto: M · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

### E121 — TPM: linhas dos alertas e cabeçalho do calendário não quebram e saem cortados
* Onda: 1 Quebras de design
* Tipo: Correção
* Problema: Em 1366px os botões "Iniciar" e "Dispensar" passam da borda do alerta e a data ao lado de "Risco não classificado" some para fora do card. Em 375px o mês aparece como "dezembro 202", o botão de próximo mês fica fora do card e as manutenções no dia viram etiquetas de 15px ("Rit", "Jo", "Ar"). Telas: /tpm.
* Usuário percebe: Botões e datas aparecem cortados, e no celular não dá para avançar o mês.
* Evidência: captura `_tpm_1366_inteira.png, coluna direita; _tpm_375_inteira.png, cabeçalho e dias do calendário`; código `src/features/maintenance/components/TPMAlertsPanel.tsx:70`, `src/features/maintenance/components/TPMAlertsPanel.tsx:92`, `src/features/maintenance/components/TPMParameterAlerts.tsx:185`, `src/features/maintenance/components/TPMCalendar.tsx:47`, `src/features/maintenance/components/TPMCalendar.tsx:112`, `src/features/maintenance/components/TPMCalendar.tsx:116`.
* Mudança: TPMAlertsPanel.tsx:70: `flex items-center gap-2 mb-1` -> `flex flex-wrap items-center gap-2 mb-1`; :92: `flex gap-2 mt-3 ml-11` -> `flex flex-wrap gap-2 mt-3`. TPMParameterAlerts.tsx:185: `flex items-center gap-2 mb-1` -> `flex flex-wrap items-center gap-2 mb-1`. TPMCalendar.tsx:47: `flex items-center justify-between` -> `flex flex-wrap items-center justify-between gap-3`. TPMCalendar.tsx:112: acrescentar `aria-label={schedule.name}` ao botão; :116: `w-full justify-start truncate text-[10px] px-1 py-0 h-5` -> `w-full justify-start truncate text-[0px] sm:text-[10px] px-1 py-0 h-2 sm:h-5` (barra colorida no celular, nome a partir de 640px).
* Arquivos: `src/features/maintenance/components/TPMAlertsPanel.tsx`, `src/features/maintenance/components/TPMParameterAlerts.tsx`, `src/features/maintenance/components/TPMCalendar.tsx`.
* Aceite: Em 1366px nenhum botão ou data ultrapassa a borda do alerta; em 375px o texto "dezembro 2026" e as duas setas ficam inteiros dentro do card.
* Impacto: A · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

### E122 — Estoque: cartão do material com dois botões iguais e etiquetas saindo da borda
* Onda: 1 Quebras de design
* Tipo: Correção
* Problema: Cada cartão tem 3 botões e dois deles são "Entrada", com a mesma função, ambos cortados por falta de largura. "ESTOQUE BAIXO" passa da borda direita e é cortada em todos os cartões visíveis em 1366px. A caixa de seleção fica solta no canto (x 365, y 665) acima e à esquerda do conteúdo (etiqueta em y 683). Telas: /inventory.
* Usuário percebe: Há dois botões Entrada iguais e a etiqueta de estoque baixo aparece cortada.
* Evidência: captura `_inventory_1366.png, topo dos cartões (y 660-700); _inventory_1366_inteira.png, rodapé dos cartões`; código `src/features/inventory/components/inventory-page/InventoryCard.tsx:121`, `src/features/inventory/components/inventory-page/InventoryCard.tsx:129`, `src/features/inventory/components/inventory-page/InventoryCard.tsx:134`, `src/features/inventory/components/inventory-page/InventoryCard.tsx:145`, `src/features/inventory/components/inventory-page/InventoryCard.tsx:226`, `src/features/inventory/components/inventory-page/InventoryCard.tsx:293`.
* Mudança: Remover o bloco DialogTrigger das linhas 226-232 (o botão da linha 294 já abre a mesma janela) e o import de DialogTrigger. Linha 121: `absolute top-3 left-3` -> `absolute top-7 left-6`. Linha 129: `flex justify-between items-start pl-7` -> `flex flex-wrap justify-between items-start gap-1 pl-7`; linha 134: `flex gap-1` -> `flex flex-wrap gap-1`. Linha 145: `flex justify-between items-center mt-2` -> `flex justify-between items-start gap-2 mt-2`; linha 147: acrescentar `shrink-0`.
* Arquivos: `src/features/inventory/components/inventory-page/InventoryCard.tsx`.
* Aceite: Em 1366px cada cartão mostra só "Entrada" e "Saída" inteiros, nenhuma etiqueta ultrapassa a borda e a caixa de seleção alinha com a primeira etiqueta (diferença de até 2px).
* Impacto: A · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

### E123 — Assistente Técnico: campo de mensagem com 10px e cortado na primeira tela
* Onda: 1 Quebras de design
* Tipo: Correção
* Problema: Em 1366x768 o texto do campo tem cerca de 10px de largura (a dica aparece na vertical: "S / o / l"), espremido entre "SECURE LINK", dois ícones e o botão Executar. O campo começa em y=694 e o painel corta em y=758; as opções abaixo dele não aparecem. No topo, "Conversas" encosta no botão "Nova". Em 1920px "SECURE LINK" fica desalinhado 10px da dica. Telas: /assistant.
* Usuário percebe: Não há espaço para escrever a pergunta em um notebook comum.
* Evidência: captura `_assistant_1366.png, rodapé central (x 650-1004, y 694-758) e topo da lista (x 475, y 243)`; código `src/components/technical-assistant/ChatArea.tsx:436`, `src/components/technical-assistant/ChatArea.tsx:445`, `src/components/technical-assistant/ChatArea.tsx:499`, `src/components/technical-assistant/ChatArea.tsx:505`, `src/components/technical-assistant/ChatArea.tsx:309`, `src/pages/TechnicalAssistantPage.tsx:258`.
* Mudança: ChatArea.tsx:436-439: remover o rótulo decorativo "Secure Link"; :445: `pl-24 pr-24` -> `pl-4 pr-24`; :444: dica -> `Digite sua pergunta técnica...`; :499: `hidden sm:inline` -> `hidden 2xl:inline`, com `aria-label="Enviar mensagem"` no botão da linha 489. :505: `flex items-center justify-between px-3` -> `flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-3`; :506: `gap-5` -> `flex-wrap gap-x-4 gap-y-1`. :274: acrescentar `min-h-0`; :309: acrescentar `min-h-0`; TechnicalAssistantPage.tsx:258: acrescentar `min-h-0`. O respiro entre "Conversas" e "Nova" vem da correção do título de card.
* Arquivos: `src/components/technical-assistant/ChatArea.tsx`, `src/pages/TechnicalAssistantPage.tsx`.
* Aceite: Em 1366x768 a área de digitação tem ao menos 180px livres, a dica cabe em até 2 linhas, e o campo e a linha de opções aparecem inteiros sem rolar.
* Impacto: A · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

### E124 — Abas da Central de Notificações sobrepõem a lista e ficam sem nome no celular
* Onda: 1 Quebras de design
* Tipo: Correção
* Problema: Em 375 as 6 abas ocupam 2 linhas, mas a barra tem altura fixa de 48px: a segunda linha (y~970) cai em cima da primeira notificação (começa em y~961). As abas mostram só ícone e número, e 2 delas têm o mesmo sino. Em 1366 o ícone de 'Manutenção' some e o de 'Predições' encolhe. Telas: /notifications.
* Usuário percebe: No celular os botões de filtro ficam por cima da primeira notificação e não dizem o que são.
* Evidência: captura `telas/dados/_notifications_375_inteira.png, y~900-980; telas/dados/_notifications_1366.png, barra de abas`; código `src/pages/NotificationsPage.tsx:234-240`, `src/pages/NotificationsPage.tsx:197`, `src/components/ui/tabs.tsx:15`.
* Mudança: Linha 234: 'grid w-full grid-cols-3 sm:grid-cols-6' para 'grid h-auto w-full grid-cols-2 gap-1 sm:grid-cols-3 xl:grid-cols-6'. Linhas 235-240: TabsTrigger de 'gap-2' para 'gap-1.5 px-2 text-xs sm:text-sm'; ícones de 'h-4 w-4' para 'h-4 w-4 shrink-0'; rótulo de 'hidden sm:inline' para sem classe (sempre visível); Badge de 'ml-1' para 'shrink-0'. Linha 197: 'p-4 sm:p-6 lg:p-8 space-y-6' para 'space-y-6' (mesma troca da etapa E184; sem ela 'Manutenção' não cabe em 375).
* Arquivos: `src/pages/NotificationsPage.tsx`.
* Aceite: Em 375, base da barra de abas <= topo da primeira notificação, os 6 nomes visíveis e nenhum conteúdo passando da borda da própria aba; em 1366, os 6 ícones com 16px de largura.
* Impacto: A · Esforço: P · Risco: B
* Depende de: E092
* Status: [ ]

### E125 — Verificação em duas etapas: cartão dentro de cartão e botão 'Desativar' fora da tela
* Onda: 1 Quebras de design
* Tipo: Correção
* Problema: Há um cartão dentro de outro, com dois títulos do mesmo tamanho (24px em 1366). Em 375 as margens somadas empurram o botão 'Desativar' para fora da tela e o ícone de escudo encolhe. Telas: /mfa-enrollment.
* Usuário percebe: No celular o botão de desativar some do lado direito.
* Evidência: captura `telas/dados/_mfa-enrollment_375.png, fim do cartão interno; _mfa-enrollment_1366.png, dois títulos seguidos`; código `src/pages/MfaEnrollmentPage.tsx:14-31`, `src/components/settings/TwoFactorSetup.tsx:220`, `src/components/settings/TwoFactorSetup.tsx:231-245`.
* Mudança: MfaEnrollmentPage 14-31: trocar o Card externo por <div className="space-y-6"> com <h1 className="font-display text-2xl font-semibold tracking-tight"> e <p className="text-sm text-muted-foreground"> (mesmos textos), seguido de <TwoFactorSetup />. TwoFactorSetup:231: 'flex items-center justify-between' para 'flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between'; 234: acrescentar 'shrink-0' no ShieldCheck.
* Arquivos: `src/pages/MfaEnrollmentPage.tsx`, `src/components/settings/TwoFactorSetup.tsx`.
* Aceite: Em 375, borda direita do botão 'Desativar' <= 359px; um único cartão na tela; título da página (24px) maior que o do cartão.
* Impacto: A · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

### E126 — Monitoramento: 'Ver dados em tabela' vaza para fora do cartão do gráfico
* Onda: 1 Quebras de design
* Tipo: Correção
* Problema: O gráfico ocupa 100% de uma área com altura fixa de 288px e o bloco 'Ver dados em tabela' vem depois: ele passa ~16px da base do cartão (cartão termina em y=1855, bloco em y=1871). A legenda está em 16px contra 11px dos eixos. Telas: /admin/monitoring.
* Usuário percebe: A faixa 'Ver dados em tabela' atravessa a borda do cartão.
* Evidência: captura `telas/vazio/_admin_monitoring_1366_inteira.png, base do cartão 'Timeline por hora' (y~1855)`; código `src/pages/SystemMonitoringPage.tsx:283`, `src/pages/SystemMonitoringPage.tsx:289`, `src/pages/SystemMonitoringPage.tsx:302`, `src/pages/SystemMonitoringPage.tsx:310`.
* Mudança: 283: <CardContent className="h-72"> para <CardContent>. Envolver o gráfico (289) e o estado de carregamento em <div className="h-72">, deixando o <details> (310) fora dessa div. 302: <Legend /> para <Legend wrapperStyle={{ fontSize: 12 }} />.
* Arquivos: `src/pages/SystemMonitoringPage.tsx`.
* Aceite: Em 1366 e 375, base do bloco 'Ver dados em tabela' <= base do cartão - 24px, fechado e aberto; legenda com 12px.
* Impacto: A · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

### E127 — API Mestre: exemplo de código e tabela de chaves presos em caixas pequenas
* Onda: 1 Quebras de design
* Tipo: Ajuste
* Problema: O exemplo tem 23 linhas e a caixa de 192px mostra 8; em 375 as linhas são cortadas do lado sem rolagem. A tabela de chaves tem 280px fixos, corta a 4a linha e, em 375, esconde 'Último uso' e a coluna do botão 'Revogar'. Telas: /master-api.
* Usuário percebe: No celular não dá para ver o botão de revogar a chave.
* Evidência: captura `telas/dados/_master-api_1366_inteira.png, cartão do exemplo de código e tabela de chaves; _master-api_375_inteira.png, mesmos blocos`; código `src/pages/MasterAPIPage.tsx:203`, `src/pages/MasterAPIPage.tsx:230`, `src/features/admin/components/integrations/ErpApiKeysPanel.tsx:147`, `src/features/admin/components/integrations/ErpApiKeysPanel.tsx:203`.
* Mudança: MasterAPIPage 203 e 230: <ScrollArea className="h-48 font-mono text-[11px] p-6 leading-relaxed"> para <div role="region" aria-label="Exemplo de requisição" tabIndex={0} className="overflow-x-auto p-6 font-mono text-xs leading-relaxed">, com o mesmo comentário eslint-disable de src/components/ui/table.tsx, e fechar com </div>. ErpApiKeysPanel 147 e 203: <ScrollArea className="h-[280px] rounded-md border"> para <div className="max-h-[420px] overflow-auto rounded-md border">. Remover o import de ScrollArea nos dois arquivos.
* Arquivos: `src/pages/MasterAPIPage.tsx`, `src/features/admin/components/integrations/ErpApiKeysPanel.tsx`.
* Aceite: Em 1366, as 23 linhas do exemplo visíveis sem rolagem vertical interna; em 375, o exemplo e a tabela rolam de lado, e a tabela até mostrar 'Revogar' inteiro.
* Impacto: A · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

### E128 — Tabelas longas com o cabeçalho desalinhado das linhas
* Onda: 1 Quebras de design
* Tipo: Correção
* Problema: Em 1366 na Telemetria, o título da coluna e o conteúdo começam em posições diferentes: Operação 484px x 397px, Objeto 728px x 478px, Duração 1067px x 628px; a coluna Status (1200px) fica sem nada embaixo. No Monitoramento: Evento 670px x 441px e Usuário 985px x 536px. O começo da coluna ainda muda de uma linha para outra. Em 1920 repete e metade direita da tabela fica vazia. Telas: /admin/telemetria, /admin/monitoring.
* Usuário percebe: Os valores da tabela não ficam embaixo do título da coluna certa.
* Evidência: captura `telas/dados/_admin_telemetria_1366_inteira.png e _admin_telemetria_1920_inteira.png, cartão 'Histórico de Execução (SQL)' no fim da tela; telas/dados/_admin_monitoring_1366_inteira.png, tabela da aba 'Falhas RLS'`; código `src/hooks/useVirtualRows.ts:46-60`, `src/pages/AdminTelemetriaPage.tsx:417-419`, `src/pages/SystemMonitoringPage.tsx:368-370`, `src/pages/SystemMonitoringPage.tsx:409-411`, `src/pages/SystemMonitoringPage.tsx:451-453`, `src/pages/SystemMonitoringPage.tsx:492-494`.
* Mudança: Causa: rowStyle aplica position:absolute no <tr>, que sai da grade da tabela. No hook, devolver também paddingTop = rows[0]?.start ?? 0 e paddingBottom = virtualizer.getTotalSize() - (última linha start+size), ambos 0 quando usarTodas. Nas tabelas, remover style={...BodyStyle} do <tbody> e style={...RowStyle(row)} do <tr> e pôr, antes e depois das linhas, <tr aria-hidden><td colSpan={n} style={{height: paddingTop|paddingBottom, padding: 0, border: 0}} /></tr> só quando > 0. Manter bodyStyle/rowStyle para as listas feitas com <div> (AdminTelemetriaPage 477-480 e 576-579). Mesma troca nas tabelas BINormalView.tsx:412-414, OEEMachineTable.tsx:249-258 e SPCDashboard.tsx:453-455, que usam o mesmo hook (não vistas neste lote).
* Arquivos: `src/hooks/useVirtualRows.ts`, `src/hooks/useVirtualRows.test.ts`, `src/pages/AdminTelemetriaPage.tsx`, `src/pages/SystemMonitoringPage.tsx`, `src/features/analytics/components/bi/BINormalView.tsx`, `src/features/analytics/components/oee/OEEMachineTable.tsx`, `src/pages/SPCDashboard.tsx`.
* Aceite: Em 1366 e 1920, para cada coluna, |x do <th> - x do <td>| = 0px em todas as linhas (getBoundingClientRect); npx vitest run src/hooks/useVirtualRows.test.ts passa; com 300 linhas a rolagem chega à última.
* Impacto: A · Esforço: M · Risco: M
* Depende de: —
* Status: [ ]

## Onda 2 — Fundação (escala e tokens no código)

### E010 — Criar paleta de gráfico nomeada (cores categóricas de chart)
* Onda: 2 Fundação
* Tipo: Padronização
* Problema: ~80 combinações de cor crua (`cyan`, `purple`, `rose`, `teal` etc.) usadas como séries de gráfico, sem nome/papel.
* Usuário percebe: gráficos continuam coloridos, mas a paleta fica previsível e documentada (mesma cor = mesma categoria em todo o sistema).
* Evidência: 89 combinações cor+tom distintas no total (`AUDITORIA.md` item 6); subconjunto usado em componentes de gráfico (`features/analytics/components/**`).
* Mudança: declarar `--chart-1`…`--chart-6` (ou quantas séries forem necessárias) em `src/index.css` e mapear em `tailwind.config.ts`; migrar os componentes de gráfico para usar os tokens nomeados.
* Arquivos: `src/index.css`, `tailwind.config.ts`, `src/features/analytics/components/**/*.tsx`.
* Aceite: `--chart-*` declarado em `src/index.css`; ao menos 1 componente de gráfico migrado como prova de conceito.
* Impacto: M · Esforço: G · Risco: M
* Depende de: —
* Status: [ ]

### E011 — Reduzir raio de borda para 4 papéis
* Onda: 2 Fundação
* Tipo: Padronização
* Problema: 9 valores de `rounded-*` + 2 arbitrários em uso; meta é 4.
* Usuário percebe: cantos de card/modal/botão mais consistentes entre telas.
* Evidência: `rounded-sm`(31) `rounded-none`(9) `rounded-2xl`(56) `rounded-3xl`(7) `rounded-[2px]`(2) `rounded-[11px]`(1) — candidatos a migrar.
* Mudança: `rounded-sm`→`rounded-md`; `rounded-2xl`→`rounded-xl`; `rounded-3xl`→`rounded-2xl` só se for elemento de destaque de vitrine, senão `rounded-xl`; arbitrários → papel mais próximo.
* Arquivos: padrão de busca `rounded-(sm|2xl|3xl)\b|rounded-\[`.
* Aceite: `grep -rE "rounded-(sm|3xl)\b|rounded-\[" src --include="*.tsx" | wc -l` retorna 0.
* Impacto: B · Esforço: M · Risco: B
* Depende de: —
* Status: [ ]

### E014 — Forçar duração de transição entre 150–250ms nas interações comuns
* Onda: 2 Fundação
* Tipo: Padronização
* Problema: `duration-500`(47), `duration-700`(1) e `duration-1000`(14) usados em hover/abrir-fechar, acima da meta de 150–250ms.
* Usuário percebe: hover e transições de UI respondem mais rápido, sem parecer "pesado".
* Evidência: `grep -roE "duration-(500|700|1000)" src --include="*.tsx" | sort | uniq -c`.
* Mudança: `duration-500`/`duration-700` → `duration-300`; `duration-1000` revisar um a um — manter só se for animação de destaque deliberada (documentar a exceção no arquivo).
* Arquivos: padrão de busca `duration-(500|700|1000)`.
* Aceite: `grep -rE "duration-(500|700)\b" src --include="*.tsx" | wc -l` retorna 0; ocorrências restantes de `duration-1000` têm comentário de exceção.
* Impacto: B · Esforço: M · Risco: B
* Depende de: —
* Status: [ ]

### E002 — Confirmar e tratar o uso real da fonte Inter
* Onda: 2 Fundação
* Tipo: Correção
* Problema: `Inter` (7 pesos) é carregada no `index.html` mas não está em `fontFamily` de `tailwind.config.ts` (só `Outfit`/`JetBrains Mono`).
* Usuário percebe: carregamento de página mais leve se a fonte for órfã (menos uma requisição e 7 variações de peso).
* Evidência: `index.html:63` (link do Google Fonts) × `tailwind.config.ts:33-37` (fontFamily sem `Inter`).
* Mudança: se não houver uso real (buscar `font-\['?Inter` e `fontFamily:.*Inter` em todo `src`), remover `Inter` do link do `index.html`; se houver uso, declarar `inter` em `tailwind.config.ts` como família nomeada.
* Arquivos: `index.html`, `tailwind.config.ts`; busca `grep -rn "Inter" src`.
* Aceite: `grep -rn "Inter" index.html tailwind.config.ts src` mostra uso consistente (ou a família declarada, ou removida do link).
* Impacto: M · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

### E006 — Consolidar cor de alerta em token `warning`
* Onda: 2 Fundação
* Tipo: Padronização
* Problema: `bg-yellow-*`/`bg-amber-*`, `text-yellow-*`/`text-amber-*` usados em vez de `warning`.
* Usuário percebe: alertas (manutenção vencendo, estoque baixo) com uma cor âmbar única e reconhecível.
* Evidência: `bg-yellow-500`(32) `text-yellow-500`(31) `text-orange-400`(37, avaliar se é alerta ou ação) `text-yellow-400`(22) `border-yellow-500`(20) `border-amber-500`(12).
* Mudança: `*-yellow-*`/`*-amber-*` → `*-warning`.
* Arquivos: padrão de busca `(bg|text|border)-(yellow|amber)-[0-9]{2,3}`.
* Aceite: `grep -rE "(bg|text|border)-(yellow|amber)-[0-9]{2,3}" src --include="*.tsx" | wc -l` retorna 0.
* Impacto: M · Esforço: M · Risco: B
* Depende de: —
* Status: [ ]

### E007 — Consolidar cor informativa em token `info`
* Onda: 2 Fundação
* Tipo: Padronização
* Problema: `bg-blue-*`, `text-blue-*`, `border-blue-*` usados em vez de `info`.
* Usuário percebe: indicadores informativos (status "em andamento", dica) com uma cor azul única.
* Evidência: `bg-blue-500`(78) `text-blue-500`(61) `text-blue-400`(40) `border-blue-500`(44).
* Mudança: `*-blue-*` → `*-info` (quando não for cor de gráfico categórico — ver E010).
* Arquivos: padrão de busca `(bg|text|border)-blue-[0-9]{2,3}`, excluindo arquivos de gráfico listados em E010.
* Aceite: `grep -rE "(bg|text|border)-blue-[0-9]{2,3}" src --include="*.tsx" | grep -v -f backlog-graficos.txt | wc -l` retorna 0.
* Impacto: M · Esforço: M · Risco: B
* Depende de: E010
* Status: [ ]

### E008 — Remover hex/rgb cru dentro de `.tsx` (fora de etiquetas de impressão)
* Onda: 2 Fundação
* Tipo: Padronização
* Problema: 227 cores hexadecimais cruas em `.tsx`, deveriam ser 0 — tudo via token/CSS var.
* Usuário percebe: cores consistentes entre tema claro e escuro (hex cru não respeita o tema).
* Evidência: top arquivos `AuthPage.tsx`(14) `SPCControlChart.tsx`(9) `ExecutiveChartsRow1.tsx`(9) `OperatorPerformanceTab.tsx`(9) `KPIOverviewTab.tsx`(7) `JobCostsTab.tsx`(7) `VirtualSensorPanel.tsx`(6) `celebration.tsx`(6).
* Mudança: hex → `hsl(var(--token))` ou classe Tailwind semântica equivalente.
* Arquivos: padrão de busca `#[0-9a-fA-F]{3,8}` em `src/**/*.tsx`, excluindo `LotLabelPrint.tsx` e `PackagingThermalLabel.tsx` (impressão térmica exige cor fixa).
* Aceite: `grep -rE "#[0-9a-fA-F]{3,8}" src --include="*.tsx" | grep -v "LotLabelPrint\|PackagingThermalLabel" | wc -l` retorna 0.
* Impacto: M · Esforço: G · Risco: B
* Depende de: —
* Status: [ ]

### E012 — Reduzir sombra para 3 papéis + 1 exceção de marca documentada
* Onda: 2 Fundação
* Tipo: Padronização
* Problema: 17 valores de `shadow-*`, 6 com cor crua embutida.
* Usuário percebe: elevação visual mais previsível; hover de card não "pisca" cores diferentes tela a tela.
* Evidência: `shadow-amber-500/5` (`PendingJobsView.tsx:213`), `shadow-blue-500/10` (`TechnicalTelemetryPanel.tsx:132,147`), `shadow-red-500/20` (`SafetyAlert.tsx:37`), `shadow-black/5` (`ThemeToggle.tsx:105`, `LanguageSwitcher.tsx:28`), `shadow-emerald-500/10`/`shadow-amber-500/10`/`shadow-rose-500/10` (`BIAIInsights.tsx:236-238`).
* Mudança: remover cor da sombra, manter só `shadow-{sm,md,lg}`; a distinção de "tipo" (alerta/sucesso/erro) fica na cor da borda/fundo do elemento, já tokenizada.
* Arquivos: os 7 listados acima.
* Aceite: `grep -rE "shadow-(black|amber|rose|red|orange|emerald|blue)" src --include="*.tsx" | wc -l` retorna 0.
* Impacto: M · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

### E001 — Banir texto abaixo de 12px do token de tamanho
* Onda: 2 Fundação
* Tipo: Padronização
* Problema: 1.277 textos em `text-[10px]`/`text-[11px]`, abaixo do piso de legibilidade de 12px.
* Usuário percebe: texto de painel de trabalho (Kanban, manutenção, rastreabilidade) deixa de ficar espremido e ilegível.
* Evidência: `grep -roE "text-\[(10|11)px\]" src --include="*.tsx" | wc -l` → 1.277; top arquivos em `AUDITORIA.md` Fase 1, item 1.
* Mudança: `text-[10px]` e `text-[11px]` → `text-xs` (12px), conforme PADRAO-ALVO.
* Arquivos: padrão de busca `text-\[(10|11)px\]` em `src/**/*.tsx` (257 arquivos).
* Aceite: `grep -rE "text-\[(10|11)px\]" src --include="*.tsx" | wc -l` retorna 0.
* Impacto: A · Esforço: G · Risco: B
* Depende de: —
* Status: [ ]

### E004 — Consolidar cor de sucesso em token semântico
* Onda: 2 Fundação
* Tipo: Padronização
* Problema: tons de verde cru (`bg-green-*`, `text-green-*`, `border-green-*`) usados em vez do token `success`.
* Usuário percebe: nada muda visualmente se o token `success` já tiver o mesmo tom; ganha consistência entre tema claro/escuro.
* Evidência: `text-green-500`(82) `bg-green-500`(75) `text-green-400`(66) `border-green-500`(46) `bg-green-600`? (ver `AUDITORIA.md` Fase 1, item 6) — soma > 250 ocorrências.
* Mudança: `bg-green-500`→`bg-success`, `text-green-500`→`text-success`, `border-green-500`→`border-success` (e tons -400/-600 para a variante `/90`, `/10` etc. do token).
* Arquivos: padrão de busca `(bg|text|border)-green-[0-9]{2,3}`.
* Aceite: `grep -rE "(bg|text|border)-green-[0-9]{2,3}" src --include="*.tsx" | wc -l` retorna 0.
* Impacto: A · Esforço: M · Risco: B
* Depende de: —
* Status: [ ]

### E005 — Consolidar cor de erro/destrutivo em token semântico
* Onda: 2 Fundação
* Tipo: Padronização
* Problema: tons de vermelho cru (`bg-red-*`, `text-red-*`, `border-red-*`) usados em vez de `destructive`.
* Usuário percebe: mensagens de erro e indicadores de falha com uma única cor de vermelho em todo o sistema.
* Evidência: `bg-red-500`(65) `text-red-500`(62) `text-red-400`(55) `border-red-500`(48).
* Mudança: `*-red-*` → `*-destructive` (ou `/opacity` do token conforme tom).
* Arquivos: padrão de busca `(bg|text|border)-red-[0-9]{2,3}`.
* Aceite: `grep -rE "(bg|text|border)-red-[0-9]{2,3}" src --include="*.tsx" | wc -l` retorna 0.
* Impacto: A · Esforço: M · Risco: B
* Depende de: —
* Status: [ ]

### E013 — Criar escala nomeada de z-index e migrar os 15+ valores soltos
* Onda: 2 Fundação
* Tipo: Padronização
* Problema: 8 componentes distintos reinventam `z-[100]`/`z-[9999]` para sobreposições diferentes, sem escala documentada — risco real de um overlay tampar outro.
* Usuário percebe: toasts, barra de progresso, menu de atalhos e indicador de swipe param de competir por camada.
* Evidência: `TopProgressBar.tsx:66` (`z-[9999]`), `ThemeToggle.tsx:27` (`z-[9999]`), `KeyboardShortcuts.tsx:262`, `SwipeIndicator.tsx:82`, `CelebrationMoment.tsx:147`, `FeedbackProvider.tsx:59`, `OnboardingTour.tsx:101`, `DraggableWidget.tsx:43,49` (todos `z-[100]`/`z-[110]`), `Breadcrumbs.tsx:170` (`z-[70]`), `KioskIdleOverlay.tsx:12` (`z-[80]`), `AppSidebar.tsx:127` (`z-[45]`), `accessibility/index.tsx:24` (`z-[200]`).
* Mudança: aplicar a escala nomeada do PADRAO-ALVO (`z-dropdown`=10 … `z-progressbar`=60) via classe utilitária ou `z-[var(--z-x)]`.
* Arquivos: os 12 listados acima.
* Aceite: `grep -rE "z-\[[0-9]+\]" src --include="*.tsx" | wc -l` retorna 0 (todos migrados para token nomeado).
* Impacto: A · Esforço: M · Risco: M
* Depende de: —
* Status: [ ]

## Onda 3 — Fontes e proporções globais

### E129 — Nome do sistema no lugar do título da tela, em até 48px
* Onda: 3 Fontes e proporções globais
* Tipo: Padronização
* Problema: 11 telas usam "FAST GRAVAÇÕES - GESTÃO DE GRAVAÇÃO" como título em vez do nome da tela, em 24 a 48px (4 linhas em `/oee` a 1366px). A pessoa não sabe em que tela está, e o leitor de tela anuncia a mesma frase em todas.
* Usuário percebe: cada tela passa a dizer o próprio nome, em tamanho normal.
* Evidência: captura `dados/_oee_1366.png, x=312–711, y=185–378`; código `src/pages/Index.tsx:222`, `src/pages/OEEDashboard.tsx:371`, `src/pages/ExecutiveDashboard.tsx:238`, `src/pages/ABCCostingDashboard.tsx:105`, `src/pages/DailyCalendar.tsx:325`, `src/pages/MLPredictionsDashboard.tsx:94`, `src/pages/ReportBuilderPage.tsx:344`, `src/pages/TPMDashboard.tsx:234`, `src/pages/AuditTrailPage.tsx:78`, `src/pages/TechnicalKnowledgeBase.tsx:168`, `src/pages/OperatorsPage.tsx:162`.
* Mudança: trocar o texto do título pelo rótulo que já existe em `src/lib/routeLabels.ts`: `/`→Dashboard, `/oee`→OEE, `/executive`→Dashboard Executivo, `/abc-costing`→Custeio ABC, `/calendar/daily`→Calendário Diário, `/ml-predictions`→Predições ML, `/report-builder`→Construtor de Relatórios, `/tpm`→TPM, `/audit`→Auditoria, `/knowledge`→Base de Conhecimento, `/operators`→Operadores. Classe do h1 em todas: `text-2xl font-bold tracking-tight` (24px). Remover o subtítulo "QUALIDADE + VELOCIDADE" dessas páginas; a marca fica no menu, no login e nos relatórios impressos.
* Arquivos: `src/pages/Index.tsx`, `src/pages/OEEDashboard.tsx`, `src/pages/ExecutiveDashboard.tsx`, `src/pages/ABCCostingDashboard.tsx`, `src/pages/DailyCalendar.tsx`, `src/pages/MLPredictionsDashboard.tsx`, `src/pages/ReportBuilderPage.tsx`, `src/pages/TPMDashboard.tsx`, `src/pages/AuditTrailPage.tsx`, `src/pages/TechnicalKnowledgeBase.tsx`, `src/pages/OperatorsPage.tsx`.
* Aceite: em 1366px o h1 de cada uma dessas telas é igual a `routeLabels` e mede 24px.
* Impacto: A · Esforço: M · Risco: B
* Depende de: —
* Status: [ ]

### E130 — Margem lateral somada duas vezes: cada tela começa num ponto diferente
* Onda: 3 Fontes e proporções globais
* Tipo: Padronização
* Problema: O `MainLayout` já aplica a margem e 21 páginas somam outra: em 1366px o conteúdo começa em x=288, 312 ou 320; em 375px a largura útil varia de 279 a 343px. Telas: /kpis, /executive, /report-builder, /gamification, /efficiency, /oee, /bi, /spc, /abc-costing, /operator-productivity, /operator-history, /ml-predictions, /tpm, /digital-twin, /inventory, /energy, /logistics, /archived-jobs, /knowledge, /notifications, /security, /audit, /master-api, /simulation, /admin/monitoring, /design-system.
* Usuário percebe: as telas param de "pular" para o lado ao trocar de página, e sobra mais espaço no celular.
* Evidência: captura `telas/dados/_oee_375_inteira.png x _spc_375_inteira.png, borda esquerda; _kpis_1366_inteira.png x _abc-costing_1366_inteira.png`; código `src/pages/KPIDashboard.tsx:204`, `src/pages/ExecutiveDashboard.tsx:226`, `src/pages/ReportBuilderPage.tsx:330`, `src/pages/GamificationPage.tsx:110`, `src/pages/EfficiencyDashboard.tsx:111`, `src/pages/OEEDashboard.tsx:361`, `src/pages/BIDashboard.tsx:323`, `src/components/layout/MainLayout.tsx:212`, `src/pages/TPMDashboard.tsx:231`, `src/pages/DigitalTwin.tsx:62`, `src/pages/InventoryPage.tsx:224`, `src/pages/EnergyDashboard.tsx:185`, `src/pages/LogisticsPage.tsx:183`, `src/pages/ArchivedJobsPage.tsx:83`.
* Mudança: Usar só a margem do layout. Remover 'p-4 sm:p-6 lg:p-8' (KPI, Executive, ReportBuilder, Gamification), 'p-4 sm:p-6' (Efficiency) e 'p-6' (OEE e BI) da div raiz nas linhas citadas, mantendo o espaçamento vertical e as animações. Remover `p-4 sm:p-6 lg:p-8` das linhas citadas (manter space-y-* e a animação) e `p-4 sm:p-6` de TechnicalKnowledgeBase.tsx:161. Fazer o mesmo nos estados de carregamento e erro: TPMDashboard.tsx:200 e :217, DigitalTwin.tsx:48, LogisticsPage.tsx:169, TechnicalKnowledgeBase.tsx:147 e `p-6` em EnergyDashboard.tsx:163. Tirar a margem própria e manter o resto: NotificationsPage 197 'p-4 sm:p-6 lg:p-8 space-y-6' para 'space-y-6'; SecurityDashboard 76 'container mx-auto py-6 space-y-6' para 'space-y-6'; AuditTrailPage 68 para 'space-y-8 animate-fade-in'; MasterAPIPage 63 e SimulationDashboard 71 para 'space-y-6 animate-fade-in'; SystemMonitoringPage 141 'container mx-auto p-6' para sem classe e 155 'container mx-auto p-6 space-y-6' para 'space-y-6'; DesignSystemPage 69 'p-6 space-y-8 max-w-7xl mx-auto' para 'space-y-8 max-w-7xl mx-auto'.
* Arquivos: `src/pages/KPIDashboard.tsx`, `src/pages/ExecutiveDashboard.tsx`, `src/pages/ReportBuilderPage.tsx`, `src/pages/GamificationPage.tsx`, `src/pages/EfficiencyDashboard.tsx`, `src/pages/OEEDashboard.tsx`, `src/pages/BIDashboard.tsx`, `src/pages/TPMDashboard.tsx`, `src/pages/DigitalTwin.tsx`, `src/pages/InventoryPage.tsx`, `src/pages/EnergyDashboard.tsx`, `src/pages/LogisticsPage.tsx`, `src/pages/ArchivedJobsPage.tsx`, `src/pages/TechnicalKnowledgeBase.tsx`, `src/pages/NotificationsPage.tsx`, `src/pages/SecurityDashboard.tsx`, `src/pages/AuditTrailPage.tsx`, `src/pages/MasterAPIPage.tsx`, `src/pages/SimulationDashboard.tsx`, `src/pages/SystemMonitoringPage.tsx`, `src/pages/DesignSystemPage.tsx`.
* Aceite: em 1366px o primeiro bloco começa em x=288 e em 375px o conteúdo mede 343px em todas as telas internas (fora quiosque).
* Impacto: A · Esforço: M · Risco: M
* Depende de: —
* Status: [ ]

### E017 — Padronizar largura de container de página para 2 papéis
* Onda: 3 Fontes e proporções globais
* Tipo: Padronização
* Problema: 10 valores de `max-w-*` distintos em containers de página, sem padrão único.
* Usuário percebe: formulários e telas de detalhe com a mesma largura máxima em todo o sistema — nem "engolido" na tela grande, nem apertado.
* Evidência: `max-w-md`(13) `max-w-2xl`(8) `max-w-lg`(3) `max-w-3xl`(3) `max-w-xs`(2) `max-w-7xl`(2) `max-w-xl`(1) `max-w-sm`(1) `max-w-screen-2xl`(1) `max-w-4xl`(1), todos em `src/pages/*.tsx`.
* Mudança: telas de formulário/leitura única → `max-w-2xl`; telas de lista/painel → `max-w-7xl`, conforme PADRAO-ALVO.
* Arquivos: `src/pages/*.tsx` — padrão de busca `max-w-(md|lg|3xl|xs|xl|sm|screen-2xl|4xl)` nesse diretório.
* Aceite: confirmação visual por amostra de 5 páginas (NÃO VERIFICADO até haver acesso autenticado — ver backlog) antes do merge final; `grep` confirma só 2 valores em `src/pages/*.tsx`.
* Impacto: M · Esforço: M · Risco: M
* Depende de: —
* Status: [ ]

## Onda 4 — Componentes base

### E131 — Espaço em dobro entre o ícone e o texto dos botões
* Onda: 4 Componentes base
* Tipo: Padronização
* Problema: O botão já separa ícone e texto em 8px e 329 ícones ainda trazem `mr-1`/`mr-2`: 12–16px, ao lado de botões com 8px. Telas: /tpm, /energy, /traceability, /assistant, /machines, /documents, /master-api, /audit, /simulation, /admin/monitoring, /admin/telemetria.
* Usuário percebe: Em alguns botões o ícone parece descolado do texto.
* Evidência: captura `_traceability_1920.png, "Novo Lote" (x 1823, y 201) e "Verificar cadeia"; _assistant_1366.png, "Iniciar Nova Conversa"`; código `src/components/ui/button.tsx:11`, `src/pages/TraceabilityPage.tsx:398`, `src/pages/EnergyDashboard.tsx:205`, `src/pages/EnergyDashboard.tsx:251`, `src/features/admin/components/integrations/ErpApiKeysPanel.tsx:103`, `src/features/admin/components/audit/AuditChainStatus.tsx:61`, `src/pages/SimulationDashboard.tsx:103`, `src/features/admin/components/FeatureFlagsPanel.tsx:84`, `src/pages/AdminTelemetriaPage.tsx:313`.
* Mudança: `button.tsx:11`: `[&_svg]:shrink-0` → `[&_svg]:shrink-0 [&_svg]:mr-0`.
* Arquivos: `src/components/ui/button.tsx`.
* Aceite: em 1366px a distância ícone–texto é 8px em "Novo Lote", "Nova chave", "Limpar" e "Verificar".
* Impacto: M · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

### E132 — Ícones ao lado de títulos encolhem até quase sumir
* Onda: 4 Componentes base
* Tipo: Correção
* Problema: Os ícones ficam em linha flex sem shrink-0. Em 1366, ícones de 16px caem para cerca de 6px em /oee e /executive, somem em /report-builder, e a bolinha numerada '1' fica achatada. Em 375, os ícones dos 5 indicadores de /operator-history têm tamanhos diferentes entre si. Telas: /kpis, /efficiency, /oee, /report-builder, /spc, /ml-predictions, /operator-history, /executive.
* Usuário percebe: Os ícones dos títulos aparecem minúsculos, amassados ou nem aparecem.
* Evidência: captura `telas/dados/_oee_1366_inteira.png (títulos dos studios); _executive_1366_inteira.png ('Pendências', 'North Star'); _operator-history_375_inteira.png (indicadores)`; código `src/components/ui/card.tsx:123`, `src/pages/SPCDashboard.tsx:196`, `src/pages/MLPredictionsDashboard.tsx:93`, `src/pages/ReportBuilderPage.tsx:343`, `src/pages/OperatorHistoryPage.tsx:198`, `src/pages/OperatorHistoryPage.tsx:242`.
* Mudança: card.tsx, CardTitle: acrescentar '[&>svg]:shrink-0 [&>span.rounded-full]:shrink-0' às classes base. Nos ícones das outras linhas citadas, acrescentar 'shrink-0' (ex.: 'h-8 w-8 text-primary' -> 'h-8 w-8 shrink-0 text-primary').
* Arquivos: `src/components/ui/card.tsx`, `src/pages/SPCDashboard.tsx`, `src/pages/MLPredictionsDashboard.tsx`, `src/pages/ReportBuilderPage.tsx`, `src/pages/OperatorHistoryPage.tsx`.
* Aceite: Em 1366 e 375, todo svg com h-4 w-4 em título mede 16x16px e os 5 ícones de /operator-history medem 20x20px.
* Impacto: M · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

### E133 — Seletores com texto cortado, centralizado, e seta encolhida
* Onda: 4 Componentes base
* Tipo: Padronização
* Problema: O texto cortado em 1 linha fica centralizado e a seta de 16px encolhe quando falta espaço: 'Todos os…' (/bi 375), 'TODAS…' (/executive 1366 e 375), 'CSV (Excel, Google…' (/report-builder), '20 por…' (/operator-history). Seletores que cabem ficam à esquerda, então a mesma barra mistura os dois alinhamentos. Telas: /bi, /oee, /executive, /report-builder, /operator-history.
* Usuário percebe: Nos filtros, uns textos ficam no meio e outros à esquerda, com setas de tamanhos diferentes.
* Evidência: captura `telas/dados/_executive_1366_inteira.png, filtros: 'TODAS…' no meio e 'ESTE MÊS' à esquerda; _bi_375_inteira.png, filtros`; código `src/components/ui/select.tsx:23`, `src/components/ui/select.tsx:32`.
* Mudança: Na classe base do SelectTrigger, '[&>span]:line-clamp-1' -> '[&>span]:line-clamp-1 [&>span]:min-w-0 [&>span]:text-left' e acrescentar 'gap-2'. No ChevronDown, 'h-4 w-4 opacity-50' -> 'h-4 w-4 shrink-0 opacity-50'.
* Arquivos: `src/components/ui/select.tsx`.
* Aceite: Em 1366 e 375, o texto de todo seletor começa a 16px da borda esquerda e a seta mede 16x16px.
* Impacto: M · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

### E021 — Remover as 7 variantes órfãs do `Button`
* Onda: 4 Componentes base
* Tipo: Padronização
* Problema: `Button` declara 17 variantes; 7 (`gradient-subtle`, `gradient-intense`, `gradient-secondary`, `gradient-success`, `glow`, `premium`, `subtle`) têm zero uso real fora do próprio arquivo e da vitrine do design system.
* Usuário percebe: nenhuma mudança visual (as variantes não são usadas); ganha-se manutenção e clareza de qual botão usar.
* Evidência: `src/components/ui/button.tsx:44-113`; `grep -rl 'variant="(gradient-subtle|gradient-intense|gradient-secondary|gradient-success|glow|premium|subtle)"' src --include="*.tsx" | grep -v "components/ui/button.tsx\|design-system"` retorna 0 arquivos.
* Mudança: remover as 7 variantes do objeto `variants.variant` em `button.tsx`; remover as seções correspondentes do catálogo (`ButtonsSection.tsx`) ou marcá-las como "descontinuado".
* Arquivos: `src/components/ui/button.tsx`, `src/components/design-system/sections/ButtonsSection.tsx`.
* Aceite: `grep -c "gradient-subtle\|gradient-intense\|gradient-secondary\|gradient-success\|premium:" src/components/ui/button.tsx` retorna 0; `npm run typecheck` e `npm run build` passam.
* Impacto: A · Esforço: M · Risco: M
* Depende de: —
* Status: [ ]

### E015 — Padronizar alturas de controle para 3 papéis
* Onda: 4 Componentes base
* Tipo: Padronização
* Problema: 7 alturas de controle em uso (`h-7` a `h-14`, 28–56px), sem hierarquia declarada.
* Usuário percebe: campo e botão na mesma linha sempre com a mesma altura; menos "degrau" visual entre controles próximos.
* Evidência: `h-7`(120) `h-9`(103) `h-14`(26) — candidatos a migrar; `h-8`(320) `h-10`(163) `h-11`(34)/`h-12`(206) ficam como os 3 papéis (pequeno/padrão/grande).
* Mudança: `h-7`→`h-8`; `h-9`→`h-10`; `h-14`→`h-12`.
* Arquivos: padrão de busca `\bh-(7|9|14)\b` em componentes de controle (botão, input, select — excluir onde `h-N` é altura de ícone/avatar, não de controle).
* Aceite: revisão manual por amostra de 10 arquivos confirma migração sem quebra visual; `grep` do padrão em componentes de formulário/botão retorna 0.
* Impacto: M · Esforço: G · Risco: M
* Depende de: E021
* Status: [ ]

### E023 — Unificar `outline` e `secondary` como único "botão secundário"
* Onda: 4 Componentes base
* Tipo: Padronização
* Problema: `outline` e `secondary` são visualmente parecidos e ambos competem pelo papel de "ação secundária" — hierarquia do PADRAO-ALVO pede 1 papel por nível.
* Usuário percebe: menos ambiguidade entre dois botões "quase iguais" na mesma tela.
* Evidência: `src/components/ui/button.tsx` — `outline`("border-2 border-border bg-transparent...") e `secondary`("bg-muted text-foreground border border-border...") declarados lado a lado.
* Mudança: escolher `secondary` como canônico (mais usado em formulário), redirecionar os usos de `outline` que forem "ação secundária" (manter `outline` só onde for literalmente um botão de contorno sem fundo, ex. filtro).
* Arquivos: `src/components/ui/button.tsx`; levantar usos de `variant="outline"` para decidir caso a caso.
* Aceite: decisão registrada em comentário no arquivo; nenhuma tela com os dois lado a lado para a mesma hierarquia (amostra manual).
* Impacto: M · Esforço: M · Risco: M
* Depende de: E021
* Status: [ ]

### E025 — Aplicar escala de sombra (E012) aos componentes `ui/`
* Onda: 4 Componentes base
* Tipo: Padronização
* Problema: `dialog.tsx`, `popover.tsx`, `dropdown-menu.tsx` podem ter sombras fora dos 3 papéis definidos em E012.
* Usuário percebe: elevação de modal/menu consistente em todo o sistema (efeito cascata).
* Evidência: `grep -n "shadow-" src/components/ui/{dialog,popover,dropdown-menu,card}.tsx`.
* Mudança: migrar para `shadow-{sm,md,lg}` conforme o papel do componente (popover=sm, card=md, modal=lg).
* Arquivos: `src/components/ui/dialog.tsx`, `popover.tsx`, `dropdown-menu.tsx`, `card.tsx`.
* Aceite: `grep -rE "shadow-(black|amber|rose|red|orange|emerald|blue)" src/components/ui/*.tsx | wc -l` retorna 0.
* Impacto: M · Esforço: P · Risco: B
* Depende de: E012
* Status: [ ]

### E028 — Criar util central de formatação pt-BR (data/número) para reuso
* Onda: 4 Componentes base
* Tipo: Padronização
* Problema: formatação de data/número está espalhada (24 chamadas já fixam `'pt-BR'`, 19 não fixam) em vez de um util único — base para as correções pontuais da Onda 9.
* Usuário percebe: nenhuma mudança imediata; garante que a correção pontual (E077 e E078) não precise ser refeita arquivo a arquivo no futuro.
* Evidência: `AUDITORIA.md` Fase 1, item 14 (24 com `pt-BR` explícito, 19 sem).
* Mudança: criar/consolidar `src/lib/formatters.ts` (ou local já existente) com `formatDateBR`, `formatNumberBR`, `formatCurrencyBR`.
* Arquivos: `src/lib/` (criar ou localizar util existente — verificar antes de duplicar).
* Aceite: util exportado e com teste unitário cobrindo os 3 formatos.
* Impacto: M · Esforço: M · Risco: B
* Depende de: —
* Status: [ ]

### E024 — Aplicar escala de raio (E011) aos componentes `ui/`
* Onda: 4 Componentes base
* Tipo: Padronização
* Problema: primitivas compartilhadas (`card.tsx`, `dialog.tsx`, `input.tsx`, `popover.tsx` etc.) podem usar os valores de raio fora dos 4 papéis definidos em E011.
* Usuário percebe: cantos consistentes em todo modal/campo/card do sistema de uma vez (efeito cascata).
* Evidência: `grep -n "rounded-" src/components/ui/{card,dialog,input,popover,select}.tsx`.
* Mudança: migrar os valores encontrados para os 4 papéis do PADRAO-ALVO.
* Arquivos: `src/components/ui/card.tsx`, `dialog.tsx`, `input.tsx`, `popover.tsx`, `select.tsx`.
* Aceite: `grep -rE "rounded-(sm|3xl)\b" src/components/ui/*.tsx | wc -l` retorna 0.
* Impacto: A · Esforço: P · Risco: B
* Depende de: E011
* Status: [ ]

### E026 — Padronizar alturas de `Button`/`Input`/`Select` nos 3 papéis (E015)
* Onda: 4 Componentes base
* Tipo: Padronização
* Problema: `button.tsx` declara tamanhos (`size: { default: h-10, sm: h-9, lg: h-11 ... }`) que não batem 1:1 com os 3 papéis do PADRAO-ALVO (32/40/44-48px).
* Usuário percebe: campo e botão lado a lado sempre com a mesma altura.
* Evidência: `src/components/ui/button.tsx` (bloco `size:`).
* Mudança: `sm`→`h-8`(32px), `default`→`h-10`(40px), `lg`→`h-12`(48px); conferir `input.tsx`/`select.tsx` usam as mesmas 3 alturas.
* Arquivos: `src/components/ui/button.tsx`, `input.tsx`, `select.tsx`.
* Aceite: as 3 alturas (`h-8`, `h-10`, `h-12`) idênticas entre `Button`, `Input` e `Select` (comparação manual).
* Impacto: A · Esforço: M · Risco: M
* Depende de: —
* Status: [ ]

## Onda 5 — Telas das tarefas frequentes

### E134 — Quinto card de número sozinho na última linha no celular
* Onda: 5 Telas das tarefas frequentes
* Tipo: Ajuste
* Problema: Com 5 cards em 2 colunas, o último ocupa meia linha e deixa ≈150x98px vazios ao lado em 375px ("Peças rejeitadas" em Embalagem, "Setup Salvo (IA)" em Pendentes). Em 1366px "Setup Salvo (IA)" quebra em 2 linhas e desalinha os ícones da fileira. Telas: /packaging, /pending.
* Usuário percebe: No celular sobra um quadrinho solto com um vazio do lado.
* Evidência: captura `dados/_packaging_375_inteira.png, card "Peças rejeitadas" em y≈885-980; dados/_pending_375_inteira.png, 5º card; dados/_pending_1366.png, faixa de cards`; código `src/features/packaging/components/PackagingStatsCards.tsx:32`, `src/components/planning/PendingQueueStats.tsx:50`, `src/components/planning/PendingQueueStats.tsx:59`.
* Mudança: PackagingStatsCards.tsx:32: acrescentar "[&>*:last-child]:col-span-2 md:[&>*:last-child]:col-span-1" à grade. PendingQueueStats.tsx:50: acrescentar as mesmas classes. PendingQueueStats.tsx:59: "text-xs sm:text-sm text-muted-foreground" -> "text-xs text-muted-foreground".
* Arquivos: `src/features/packaging/components/PackagingStatsCards.tsx`, `src/components/planning/PendingQueueStats.tsx`.
* Aceite: Em 375px o 5º card tem a largura total da grade; em 1366px os 5 rótulos de /pending ficam em 1 linha.
* Impacto: B · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

### E135 — Auditoria: ícone solto sem função no cabeçalho
* Onda: 5 Telas das tarefas frequentes
* Tipo: Ajuste
* Problema: Uma impressão digital de 20px a 30% de opacidade fica sozinha ao lado do cartão de verificação, sem rótulo nem ação, e empurra o cartão para longe da margem direita. Telas: /audit.
* Usuário percebe: Há um desenho apagado ao lado do botão Verificar que não serve para nada.
* Evidência: captura `telas/dados/_audit_1366.png, canto superior direito do cabeçalho`; código `src/pages/AuditTrailPage.tsx:90`.
* Mudança: Remover a linha 90 (<Fingerprint className="h-5 w-5 text-muted-foreground/30" />) e a importação, se não houver outro uso no arquivo.
* Arquivos: `src/pages/AuditTrailPage.tsx`.
* Aceite: Em 1366, a borda direita do cartão de verificação coincide com a borda direita do conteúdo (0px de diferença).
* Impacto: B · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

### E136 — Kiosk vazio: mensagem colada no topo e metade da tela sem nada
* Onda: 5 Telas das tarefas frequentes
* Tipo: Ajuste
* Problema: Sem job, o ícone e o texto "Nenhum job disponível" ficam entre y≈170 e y≈300; em 768px de altura sobram ≈470px vazios embaixo. Telas: /kiosk.
* Usuário percebe: Quando não há trabalho, a mensagem fica solta lá em cima e o resto da tela fica preto.
* Evidência: captura `vazio/_kiosk_1366.png e dados/_kiosk_1366.png, abaixo da mensagem "Aguardando novos jobs para produção"`; código `src/components/kiosk/KioskMode.tsx:447`.
* Mudança: KioskMode.tsx:447: "text-center py-12" -> "flex min-h-[60vh] md:min-h-[70vh] flex-col items-center justify-center text-center". Aplicar junto com o ajuste da barra do Kiosk (KioskPage.tsx:240 e KioskMode.tsx:145 e 147).
* Arquivos: `src/components/kiosk/KioskMode.tsx`.
* Aceite: Em 1366x768, sem jobs, a distância da mensagem ao cabeçalho e ao rodapé da área difere no máximo 60px.
* Impacto: M · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

### E137 — Quadros de "Logística Inteligente" com altura fixa deixam ≈300px vazios
* Onda: 5 Telas das tarefas frequentes
* Tipo: Ajuste
* Problema: Os três quadros lado a lado têm 293, 475 e 526px. "Balanceamento de Carga" mostra um item e ≈300px vazios, porque a lista tem altura fixa de 320px mesmo com pouco conteúdo; os outros dois também usam alturas fixas (280 e 380px). Telas: /.
* Usuário percebe: Os três quadros ficam desencontrados e o do meio é quase todo vazio.
* Evidência: captura `dados/__1366_inteira.png, y≈3040-3560; dados/__1920_inteira.png, y≈2800-3320`; código `src/components/dashboard/SmartSequencingWidget.tsx:136`, `src/components/dashboard/LoadBalancingWidget.tsx:215`, `src/components/dashboard/BottleneckWidget.tsx:187`.
* Mudança: Nos três ScrollArea trocar "h-[280px] pr-2", "h-[320px] pr-2" e "h-[380px] pr-2" por "pr-2 [&>[data-radix-scroll-area-viewport]]:max-h-[320px]" (altura do conteúdo, com teto igual de 320px).
* Arquivos: `src/components/dashboard/SmartSequencingWidget.tsx`, `src/components/dashboard/LoadBalancingWidget.tsx`, `src/components/dashboard/BottleneckWidget.tsx`.
* Aceite: Em 1366px, com 1 técnica, o card "Balanceamento de Carga" tem no máximo 40px vazios abaixo do último item; com lista longa, a rolagem começa em 320px.
* Impacto: M · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

### E138 — Calendários diário e semanal com área morta abaixo da última máquina
* Onda: 5 Telas das tarefas frequentes
* Tipo: Ajuste
* Problema: A grade tem altura fixa de "tela menos 320px" mesmo com poucas máquinas. Com 5 máquinas o conteúdo mede ≈380px, mas a grade ocupa 448px em 1366x768 e 760px em 1920x1080: sobram ≈60-70px e ≈370-380px de card vazio abaixo da última linha. Telas: /calendar/daily, /calendar/weekly.
* Usuário percebe: O calendário termina e continua um bloco preto vazio embaixo.
* Evidência: captura `dados/_calendar_weekly_1920.png, abaixo da última máquina (as versões _inteira exageram o vazio, pois a janela foi esticada)`; código `src/components/calendar/CalendarTimeline.tsx:310`, `src/pages/WeeklyCalendar.tsx:486`.
* Mudança: CalendarTimeline.tsx:310: "h-[calc(100vh-320px)]" -> "max-h-[calc(100vh-320px)]". WeeklyCalendar.tsx:486: "w-full h-[calc(100vh-320px)]" -> "w-full [&>[data-radix-scroll-area-viewport]]:max-h-[calc(100vh-320px)]".
* Arquivos: `src/components/calendar/CalendarTimeline.tsx`, `src/pages/WeeklyCalendar.tsx`.
* Aceite: Em 1920px, com 5 máquinas, a distância entre a última linha e a base do card é no máximo 16px; com muitas máquinas a grade rola por dentro e as linhas virtualizadas continuam aparecendo.
* Impacto: M · Esforço: P · Risco: M
* Depende de: —
* Status: [ ]

### E139 — Alertas: dois cards sozinhos na linha deixam buracos na grade
* Onda: 5 Telas das tarefas frequentes
* Tipo: Ajuste
* Problema: São 9 cards em 2 colunas: "Desbalanceamento de Carga" fica sozinho com ≈487x150px vazios ao lado, e "Parâmetros de negócio" fica sozinho com ≈487x550px vazios ao lado. Telas: /alerts.
* Usuário percebe: A tela de alertas tem quadros enormes quase vazios e espaços sem nada ao lado.
* Evidência: captura `dados/_alerts_1366_inteira.png, "Desbalanceamento de Carga" e "Parâmetros de negócio"`; código `src/pages/AlertsDashboard.tsx:181`, `src/components/alerts/AlertSpecialCards.tsx:194`, `src/features/admin/components/BusinessConfigCard.tsx:127`, `src/features/admin/components/BusinessConfigCard.tsx:144`, `src/features/admin/components/BusinessConfigCard.tsx:164`, `src/features/admin/components/BusinessConfigCard.tsx:186`.
* Mudança: AlertSpecialCards.tsx:194 "bg-card/50 backdrop-blur-sm border-border/50" -> "bg-card/50 backdrop-blur-sm border-border/50 lg:col-span-2". BusinessConfigCard.tsx:127, 144 e 164: <Card> -> <Card className="lg:col-span-2">. BusinessConfigCard.tsx:186 "grid grid-cols-1 sm:grid-cols-2 gap-3" -> "grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3". AlertsDashboard.tsx não muda.
* Arquivos: `src/components/alerts/AlertSpecialCards.tsx`, `src/features/admin/components/BusinessConfigCard.tsx`.
* Aceite: Em 1366px "Desbalanceamento de Carga" e "Parâmetros de negócio" ocupam a largura total da grade, sem espaço vazio ao lado.
* Impacto: M · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

### E140 — Scanner: título repetido e botão de iniciar escondido atrás do menu no celular
* Onda: 5 Telas das tarefas frequentes
* Tipo: Ajuste
* Problema: "Scanner de Produção" aparece como título da página e, ≈190px abaixo, como título do card. Em 375x812 a área da câmera é quadrada e joga "Iniciar Scanner" para baixo da barra de navegação inferior (y>747). Em 1366px o card tem 448px e as abas 624px, desalinhados. Telas: /scanner.
* Usuário percebe: No celular preciso rolar para achar o botão que inicia o scanner, e o título aparece duas vezes.
* Evidência: captura `dados/_scanner_375.png, y=339 e y=532 e rodapé; dados/_scanner_1366.png, abas e card`; código `src/components/qrcode/QRScanner.tsx:344`, `src/components/qrcode/QRScanner.tsx:127`, `src/components/qrcode/QRScanner.tsx:422`, `src/pages/QRScannerPage.tsx:74`.
* Mudança: QRScanner.tsx:344: texto "Scanner de Produção" -> "Leitura do código". QRScannerPage.tsx:74: "grid w-full grid-cols-3 mb-4" -> "grid w-full max-w-md mx-auto grid-cols-3 mb-4". Manter aspect-square em QRScanner.tsx:422 (a câmera é 1:1 com moldura de 250x250). Depende da retirada da trilha e do botão repetidos no topo, da remoção do p-6 de .glass-card e do CardTitle menor.
* Arquivos: `src/components/qrcode/QRScanner.tsx`, `src/pages/QRScannerPage.tsx`.
* Aceite: Em 375x812, sem rolar, a base do botão "Iniciar Scanner" fica acima do menu inferior (y <= 740); "Scanner de Produção" aparece uma única vez no conteúdo; em 1366px abas e card têm a mesma largura (448px).
* Impacto: M · Esforço: P · Risco: M
* Depende de: —
* Status: [ ]

### E141 — /bi: cartões de indicador com alturas diferentes
* Onda: 5 Telas das tarefas frequentes
* Tipo: Ajuste
* Problema: O motion.div estica na grade, mas o Card dentro dele não: em 1366 o último cartão mede 220px e os outros 252px; em 1920 o terceiro mede 220px e os demais 188px. Telas: /bi.
* Usuário percebe: Os quadros da mesma linha terminam em alturas diferentes.
* Evidência: captura `telas/dados/_bi_1366_inteira.png e _bi_1920_inteira.png, 5 cartões do topo`; código `src/features/analytics/components/bi/FuturisticStatCard.tsx:44`, `src/features/analytics/components/bi/FuturisticStatCard.tsx:51`.
* Mudança: Linha 44: <motion.div> ganha className="h-full". Linha 51: acrescentar 'h-full' ao início das classes do Card.
* Arquivos: `src/features/analytics/components/bi/FuturisticStatCard.tsx`.
* Aceite: Em 1366 e 1920, os 5 cartões têm a mesma offsetHeight.
* Impacto: M · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

### E142 — /kpis: cartões da mesma linha com alturas diferentes
* Onda: 5 Telas das tarefas frequentes
* Tipo: Ajuste
* Problema: Em 1366 o terceiro cartão mede 195px e os vizinhos 255 e 265px: os cartões não acompanham a altura da linha. Telas: /kpis.
* Usuário percebe: Os quadros da primeira linha terminam em alturas diferentes.
* Evidência: captura `telas/dados/_kpis_1366_inteira.png, indicadores do topo`; código `src/features/analytics/components/bi/executive/KPIOverviewTab.tsx:102`, `src/features/analytics/components/bi/executive/KPIOverviewTab.tsx:111`, `src/features/analytics/components/bi/executive/KPIOverviewTab.tsx:209`.
* Mudança: Linha 102: acrescentar 'items-stretch [&>*]:h-full' à grade. Nos 4 Cards 'glass-card hover-scale …' dos indicadores, acrescentar 'h-full'.
* Arquivos: `src/features/analytics/components/bi/executive/KPIOverviewTab.tsx`.
* Aceite: Em 1366, os cartões da mesma linha têm offsetHeight igual (diferença <= 1px).
* Impacto: M · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

### E143 — /oee: um único insight ocupa 1/3 e deixa 2/3 da linha vazios
* Onda: 5 Telas das tarefas frequentes
* Tipo: Ajuste
* Problema: A lista de insights usa sempre 3 colunas a partir de 768px. Com 1 insight, em 1366 e 1920 ficam 2 colunas vazias ao lado do quadro. Telas: /oee.
* Usuário percebe: Fica um espaço vazio grande ao lado do aviso.
* Evidência: captura `telas/dados/_oee_1366_inteira.png e _oee_1920_inteira.png, bloco de insights acima das abas`; código `src/features/analytics/components/oee/HyperInsights.tsx:119`.
* Mudança: 'grid grid-cols-1 md:grid-cols-3 gap-4' -> 'grid grid-cols-[repeat(auto-fit,minmax(min(100%,280px),1fr))] gap-4'.
* Arquivos: `src/features/analytics/components/oee/HyperInsights.tsx`.
* Aceite: Em 1366 com 1 insight, o quadro ocupa a largura toda; com 3, ficam 3 colunas iguais.
* Impacto: M · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

### E144 — Máquinas: um quadro de largura inteira para cada máquina
* Onda: 5 Telas das tarefas frequentes
* Tipo: Ajuste
* Problema: Cada técnica abre um quadro de tela cheia com cerca de 296-310px de altura, mesmo com 1 máquina. Em 1920px o cartão ocupa 490px e sobram cerca de 1010px vazios à direita; em 1366px sobram cerca de 690px. Com 5 técnicas a lista passa de 2000px. Telas: /machines.
* Usuário percebe: É preciso rolar muito para ver poucas máquinas, com quase tudo vazio ao lado.
* Evidência: captura `_machines_1920.png, quadros "Laser" e "Tampografia" (x 827-1887)`; código `src/components/machines/MachinesByTechniqueList.tsx:39`, `src/components/machines/MachinesByTechniqueList.tsx:73`, `src/pages/MachinesPage.tsx:287`.
* Mudança: MachinesPage.tsx:287: `space-y-6 outline-none` -> `data-[state=active]:grid grid-cols-1 lg:grid-cols-2 gap-6 outline-none`. MachinesByTechniqueList.tsx:39 (motion.div do grupo): acrescentar `className={techMachines.length > 1 ? 'lg:col-span-2' : ''}`; no bloco de lista vazia (linha 30): `py-20 text-center` -> `py-20 text-center lg:col-span-2`. Linha 73: `grid gap-4 md:grid-cols-2 lg:grid-cols-3` só quando houver mais de 1 máquina; com 1, usar `grid gap-4`.
* Arquivos: `src/pages/MachinesPage.tsx`, `src/components/machines/MachinesByTechniqueList.tsx`.
* Aceite: Em 1366px e 1920px, dois grupos de 1 máquina ficam lado a lado e o cartão ocupa toda a largura do grupo; grupos com 2 ou mais máquinas seguem em linha inteira.
* Impacto: M · Esforço: P · Risco: M
* Depende de: —
* Status: [ ]

### E145 — Rastreabilidade: faixa vazia embaixo dos indicadores
* Onda: 5 Telas das tarefas frequentes
* Tipo: Ajuste
* Problema: Os 5 indicadores têm cerca de 94px de altura ao lado do card de integridade com cerca de 320px: sobram 226px vazios em 1920px e cerca de 294px em 1366px, onde os indicadores ainda ficam estreitos demais e "Em Quarentena" e "+1 expirados" passam da borda. Em 375px os 5 indicadores empilhados somam cerca de 535px. Telas: /traceability.
* Usuário percebe: Sobra um buraco no meio da tela e a tabela fica lá embaixo.
* Evidência: captura `_traceability_1920.png, y 345-595; _traceability_1366.png, indicadores`; código `src/pages/TraceabilityPage.tsx:406`, `src/pages/TraceabilityPage.tsx:407`, `src/pages/TraceabilityPage.tsx:410`, `src/components/traceability/TraceabilityStatsCards.tsx:46`, `src/components/traceability/BlockchainIntegrityCard.tsx:23`, `src/components/traceability/BlockchainIntegrityCard.tsx:76`.
* Mudança: TraceabilityPage.tsx:406: `grid grid-cols-1 lg:grid-cols-4 gap-6` -> `space-y-4`, removendo as classes `lg:col-span-3` e `lg:col-span-1`. TraceabilityStatsCards.tsx:46: `grid gap-4 md:grid-cols-2 lg:grid-cols-5` -> `grid gap-4 grid-cols-2 lg:grid-cols-5`; linhas 89 e 129: acrescentar `flex-wrap`; linha 81: acrescentar `col-span-2 lg:col-span-1` ao Card Expirando. BlockchainIntegrityCard.tsx:23: acrescentar `lg:flex lg:items-center lg:justify-between`; :31: `space-y-4` -> `space-y-4 lg:pt-6 lg:max-w-md`; :76: `w-full` -> `w-full lg:w-auto`.
* Arquivos: `src/pages/TraceabilityPage.tsx`, `src/components/traceability/TraceabilityStatsCards.tsx`, `src/components/traceability/BlockchainIntegrityCard.tsx`.
* Aceite: Em 1366px os 5 indicadores ocupam a largura toda sem texto fora do card, a integridade vira faixa de até 150px antes de verificar e a tabela sobe ao menos 60px.
* Impacto: M · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

### E146 — Configurações: cartão 'Preço por peça' com mais da metade vazia
* Onda: 5 Telas das tarefas frequentes
* Tipo: Ajuste
* Problema: O cartão é esticado até a altura de 'Turnos de produção' e fica com ~260px sem nada abaixo do campo (1366 e 1920). Telas: /settings.
* Usuário percebe: O cartão do preço tem um campo pequeno e um grande vazio embaixo.
* Evidência: captura `telas/dados/_settings_1920_inteira.png, cartão 'Preço por peça', y~1640-1900`; código `src/components/settings/SettingsGeneralTab.tsx:224`, `src/components/settings/SettingsGeneralTab.tsx:229-246`.
* Mudança: Linha 224: 'grid gap-4 md:grid-cols-2' para 'grid grid-cols-1 items-start gap-4 lg:grid-cols-2'. Primeira coluna: <ShiftScheduleCard />. Segunda coluna: <div className="space-y-4"> com <PricePerPieceCard /> e, abaixo, os cartões 'Banco de dados' e 'Autenticação' movidos da grade 229-246, que deixa de existir.
* Arquivos: `src/components/settings/SettingsGeneralTab.tsx`.
* Aceite: Em 1366, distância entre o último texto do cartão 'Preço por peça' e a base do cartão <= 32px; a página fica pelo menos 100px mais curta.
* Impacto: M · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

### E147 — Limites de gargalo: 90% aparece antes de 75% nas barras
* Onda: 5 Telas das tarefas frequentes
* Tipo: Correção
* Problema: Cada barra usa uma escala diferente (50 a 85 e 80 a 100). Resultado em 1920: 75% fica a 71% da barra e 90% a 50%. O limite crítico parece menor que o aviso. O botão diz 'Salvar Thresholds'. Telas: /settings.
* Usuário percebe: A barra de 90% está mais curta que a de 75%.
* Evidência: captura `telas/dados/_settings_1920_inteira.png, cartão 'Configuração de Risco de Gargalo'`; código `src/components/settings/SettingsGeneralTab.tsx:183-191`, `src/components/settings/SettingsGeneralTab.tsx:203-211`, `src/components/settings/SettingsGeneralTab.tsx:219`, `src/components/settings/SettingsStatusTabs.test.tsx:125`.
* Mudança: As duas barras com min={50} max={100}. Aviso: onValueChange={([val]) => setWarningEditado(Math.min(val, criticalValue - 5))}. Crítico: onValueChange={([val]) => setCriticalEditado(Math.max(val, warningValue + 5))}. Texto 'Salvar Thresholds' para 'Salvar limites', também no teste SettingsStatusTabs.test.tsx:125.
* Arquivos: `src/components/settings/SettingsGeneralTab.tsx`, `src/components/settings/SettingsStatusTabs.test.tsx`.
* Aceite: Com 75% e 90%, os marcadores ficam a 50% e 80% da barra (tolerância 1%); arrastar o aviso acima do crítico para em crítico - 5; npx vitest run src/components/settings/SettingsStatusTabs.test.tsx passa.
* Impacto: M · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

### E148 — Títulos de página com 4 tamanhos diferentes e "Turno" maior que a própria página
* Onda: 5 Telas das tarefas frequentes
* Tipo: Padronização
* Problema: O padrão das telas (PageHeader) é 24px, mas o Dashboard usa 48px, o Operador 36px e a Passagem de Turno 30px. Na Passagem de Turno o h2 "Turno ..." de cada item não define tamanho e herda ≈32px da regra global: maior que o título da página (30px). Telas: /, /operator, /shift-handover.
* Usuário percebe: Cada tela tem um título de um tamanho, e na passagem de turno o nome do turno é maior que o título da tela.
* Evidência: captura `dados/_shift-handover_1366.png, título da página e itens "Turno"; dados/_operator_1366.png, título; dados/__1366.png, título`; código `src/pages/Index.tsx:221`, `src/pages/OperatorView.tsx:170`, `src/pages/ShiftHandoverPage.tsx:136`, `src/pages/ShiftHandoverPage.tsx:348`, `src/index.css:630`, `src/components/layout/PageHeader.tsx:32`.
* Mudança: Index.tsx:221 "text-display-lg tracking-tighter" -> "text-2xl font-bold tracking-tight". OperatorView.tsx:170 "text-display" -> "text-2xl font-bold tracking-tight". ShiftHandoverPage.tsx:136 "text-2xl md:text-3xl font-bold flex items-center gap-2" -> "text-2xl font-bold flex items-center gap-2". ShiftHandoverPage.tsx, h2 do item: "font-semibold" -> "text-base font-semibold".
* Arquivos: `src/pages/Index.tsx`, `src/pages/OperatorView.tsx`, `src/pages/ShiftHandoverPage.tsx`.
* Aceite: Em 1366px o h1 de /, /operator e /shift-handover mede 24px e o h2 "Turno ..." mede 16px.
* Impacto: A · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

### E149 — Dashboard com um buraco de ≈1.500px na coluna esquerda
* Onda: 5 Telas das tarefas frequentes
* Tipo: Ajuste
* Problema: A coluna esquerda (66% da largura) tem só 2 quadros e termina em y≈1395; a direita (33%) empilha 7 e vai até y≈2980. Em 1366px sobra uma área preta de ≈750x1.585px; em 1920px, ≈1.470px de altura. Telas: /.
* Usuário percebe: No meio do painel há uma área preta enorme antes da próxima seção.
* Evidência: captura `dados/__1366_inteira.png, lado esquerdo de y≈1395 a 2980; dados/__1920_inteira.png, lado esquerdo de y≈1265 a 2735`; código `src/pages/Index.tsx:401`, `src/pages/Index.tsx:403`, `src/pages/Index.tsx:415`, `src/pages/Index.tsx:422`, `src/pages/Index.tsx:434`.
* Mudança: Index.tsx:401 "grid grid-cols-1 lg:grid-cols-12 gap-6" -> "grid grid-cols-1 lg:grid-cols-12 lg:grid-rows-[auto_1fr] gap-6". Index.tsx:415 (coluna direita) acrescentar "lg:row-span-2". Tirar <InventoryAlertsWidget /> (422) e o bloco SectionErrorBoundary/Suspense com <ActivityFeedWidget /> (434-436) da coluna direita e colocá-los, nessa ordem, num terceiro filho da grade, logo depois do fechamento da coluna direita: <div className="min-w-0 lg:col-span-8 grid grid-cols-1 xl:grid-cols-2 gap-6 items-start [&>*:only-child]:col-span-full">. InventoryAlertsWidget passa a ter o próprio SectionErrorBoundary/Suspense, com fallback <WidgetSkeleton className="h-40" />.
* Arquivos: `src/pages/Index.tsx`.
* Aceite: Em 1366 e 1920px a diferença entre o fim da coluna direita e o fim do último quadro à esquerda é de no máximo 300px; em 375px "Ações Rápidas" continua antes de "Atenção ao Estoque" e "Feed em Tempo Real".
* Impacto: A · Esforço: P · Risco: M
* Depende de: —
* Status: [ ]

### E150 — 5 indicadores em grade de 4 colunas: um card sozinho e a agenda empurrada para baixo
* Onda: 5 Telas das tarefas frequentes
* Tipo: Ajuste
* Problema: O 5º card (OEE Real) cai sozinho na segunda linha, com um buraco ao lado de ≈760x265px em 1366 e ≈1.176x265px em 1920. A agenda do dia só começa em y≈797 e o quadro do Kanban em y≈1.480. Em 375px são 5 cards empilhados, ≈1.100px antes da agenda. Telas: /calendar/daily, /kanban.
* Usuário percebe: Tenho que rolar bastante para chegar na agenda, e sobra um card perdido numa linha vazia.
* Evidência: captura `dados/_calendar_daily_1366_inteira.png, card OEE na segunda linha; dados/_kanban_1920_inteira.png, mesma faixa`; código `src/components/planning/PlanningEfficiencyDashboard.tsx:85`, `src/components/planning/PlanningEfficiencyDashboard.tsx:102`, `src/components/planning/PlanningEfficiencyDashboard.tsx:183`, `src/components/planning/PlanningEfficiencyDashboard.tsx:221`, `src/components/planning/PlanningEfficiencyDashboard.tsx:268`, `src/components/planning/PlanningEfficiencyDashboard.tsx:333`.
* Mudança: Linha 85: "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6" -> "grid grid-cols-2 xl:grid-cols-5 gap-3 sm:gap-4 mb-6". Linha 221: "glass-card overflow-hidden group border-blue-500/20" -> "glass-card overflow-hidden group border-blue-500/20 col-span-2 xl:col-span-1". Linhas 268 e 333: "md:col-span-2 lg:col-span-4" -> "col-span-2 xl:col-span-5". Linhas 102, 129, 151, 183 e 229: "flex items-end gap-2 mb-3" -> "flex flex-wrap items-end gap-x-2 mb-3". Depende da remoção do p-6 de .glass-card.
* Arquivos: `src/components/planning/PlanningEfficiencyDashboard.tsx`.
* Aceite: Em 1366 e 1920px os 5 cards ficam na mesma linha, com a mesma coordenada y; em 375px os 5 cards somam no máximo 650px de altura (sem contar o botão de histórico) e nenhum texto é cortado.
* Impacto: A · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

### E151 — /executive: título espremido em 5 linhas e 550px vazios ao lado
* Onda: 5 Telas das tarefas frequentes
* Tipo: Correção
* Problema: Em 1366 (conteúdo de 982px) o cabeçalho vira linha no xl e os filtros (cerca de 754px) deixam só 208px para o título, que quebra em 5 linhas de 36px. Resultado: cabeçalho de cerca de 365px de altura, com a área à direita do título vazia (cerca de 750x250px). Telas: /executive.
* Usuário percebe: O topo da tela fica alto e quase todo vazio, com o título espremido num canto.
* Evidência: captura `telas/dados/_executive_1366_inteira.png, topo`; código `src/pages/ExecutiveDashboard.tsx:230`, `src/pages/ExecutiveDashboard.tsx:256`, `src/pages/ExecutiveDashboard.tsx:257`, `src/pages/ExecutiveDashboard.tsx:265`.
* Mudança: Linha 230: 'flex flex-col xl:flex-row justify-between items-start xl:items-end' -> 'flex flex-col 2xl:flex-row justify-between items-start 2xl:items-end'. Linha 256: 'w-full xl:w-auto' -> 'w-full 2xl:w-auto'. Linha 257: 'flex-1 xl:flex-none' -> 'flex-none'. Linha 265: 'flex flex-wrap gap-2 w-full xl:w-auto' -> 'flex flex-wrap gap-2 w-auto', para o microfone ficar na mesma linha dos filtros em 1366.
* Arquivos: `src/pages/ExecutiveDashboard.tsx`.
* Aceite: Em 1366, o h1 ocupa no máximo 2 linhas e o cabeçalho tem no máximo 220px de altura.
* Impacto: A · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

### E152 — /bi: bloco 'Core Inteligência' repetido e dois buracos na grade
* Onda: 5 Telas das tarefas frequentes
* Tipo: Correção
* Problema: O mesmo BIAIInsights é desenhado 2 vezes (linhas 423 e 489). Na primeira ele divide uma grade de 3 colunas com a tabela de perdas e o ROI: em 1366 sobram cerca de 437px vazios sob 'Métricas de Perda', e 'Projeção ROI IA' cai sozinha na linha de baixo com 317px de largura e cerca de 680px vazios ao lado. Nessa coluna estreita o botão aparece como 'CALCULAR CENÁ'. Telas: /bi.
* Usuário percebe: O mesmo quadro aparece duas vezes e há grandes espaços em branco no meio da tela.
* Evidência: captura `telas/dados/_bi_1366_inteira.png, a partir de 'Métricas de Perda' até o fim; _bi_1920_inteira.png, mesmo trecho`; código `src/features/analytics/components/bi/FuturisticBI.tsx:414`, `src/features/analytics/components/bi/FuturisticBI.tsx:422`, `src/features/analytics/components/bi/FuturisticBI.tsx:425`, `src/features/analytics/components/bi/FuturisticBI.tsx:489`.
* Mudança: Remover as linhas 422-424 (primeira ocorrência, com seu Suspense). O BIPredictiveROI da linha 425 sobe para a 3ª coluna, ao lado da tabela, e o BIAIInsights fica só na linha 489, em largura total.
* Arquivos: `src/features/analytics/components/bi/FuturisticBI.tsx`.
* Aceite: Em 1366, o texto 'Core Inteligência' aparece 1 vez e 'Projeção ROI IA' tem o mesmo offsetTop da tabela de perdas.
* Impacto: A · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

### E153 — /operator-productivity: dois terços da linha vazios quando não há metas
* Onda: 5 Telas das tarefas frequentes
* Tipo: Correção
* Problema: O bloco lg:col-span-2 é sempre desenhado, mas o conteúdo só existe com metas ativas. Sem metas, em 1366 sobra uma área de 713x443px vazia à esquerda de 'Leitura da equipe'. Telas: /operator-productivity.
* Usuário percebe: Há um grande espaço em branco ao lado do quadro de leitura da equipe.
* Evidência: captura `telas/dados/_operator-productivity_1366_inteira.png, linha logo abaixo dos 4 indicadores`; código `src/pages/OperatorProductivityPage.tsx:148`, `src/pages/OperatorProductivityPage.tsx:149`, `src/pages/OperatorProductivityPage.tsx:157`.
* Mudança: Linha 149: renderizar a div 'lg:col-span-2 space-y-6' só quando activeGoals.length > 0 (mover a condição da linha 150 para fora da div). Linha 157: className={activeGoals.length > 0 ? 'lg:col-span-1' : 'lg:col-span-3'}.
* Arquivos: `src/pages/OperatorProductivityPage.tsx`.
* Aceite: Em 1366 sem metas, 'Leitura da equipe' ocupa a largura total do conteúdo; com metas, segue 2/3 + 1/3.
* Impacto: A · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

### E154 — Segurança: metade da tela vazia ao lado da Visão Geral
* Onda: 5 Telas das tarefas frequentes
* Tipo: Ajuste
* Problema: O cartão 'Visão Geral de Segurança' ocupa só metade da largura e o cartão de alertas vai para a linha de baixo. O buraco mede ~503x632px em 1366 e ~656x632px em 1920. Telas: /security.
* Usuário percebe: Há um grande espaço preto vazio no meio da tela.
* Evidência: captura `telas/dados/_security_1920_inteira.png, à direita de 'Visão Geral de Segurança'`; código `src/pages/SecurityDashboard.tsx:240-245`, `src/features/admin/components/security/SecurityAlertsPanel.tsx:131`.
* Mudança: Linha 240: 'grid gap-6 md:grid-cols-2' para 'grid grid-cols-1 gap-6 lg:grid-cols-2'. Remover o <div className="md:col-span-2"> (242-244), deixando <SecurityAlertsPanel /> como segunda coluna. SecurityAlertsPanel:131: 'h-[400px] pr-4' para 'h-[400px] lg:h-[500px] pr-4'.
* Arquivos: `src/pages/SecurityDashboard.tsx`, `src/features/admin/components/security/SecurityAlertsPanel.tsx`.
* Aceite: Em 1366 e 1920, os dois cartões têm o mesmo topo e a mesma base (diferença 0px); a página fica ~500px mais curta.
* Impacto: A · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

### E155 — /report-builder: coluna esquerda estreita demais e grande área morta à direita
* Onda: 5 Telas das tarefas frequentes
* Tipo: Ajuste
* Problema: Em 1366 os 7 quadros de opções ficam numa coluna de 228px com cerca de 3000px de altura, enquanto a direita termina por volta de 1068px: cerca de 1580px de área vazia com 730px de largura. Na coluna estreita os textos saem do quadro ('Operadores', 'Manutenção', 'SALVAR TEMPLATE', período '24/11/26 - 24/'). Telas: /report-builder.
* Usuário percebe: Metade da tela fica vazia enquanto as opções se apertam numa tira fina à esquerda.
* Evidência: captura `telas/dados/_report-builder_1366_inteira.png, de y=1068 até o fim`; código `src/pages/ReportBuilderPage.tsx:358`, `src/pages/ReportBuilderPage.tsx:384`, `src/pages/ReportBuilderPage.tsx:399`, `src/components/reports/ReportConfigPanel.tsx:31`.
* Mudança: ReportBuilderPage: grade 'grid grid-cols-1 lg:grid-cols-4 gap-6' -> 'grid grid-cols-1 lg:grid-cols-[320px_minmax(0,1fr)] gap-6'. Envolver <ReportConfigPanel/> e <ReadyReportsPanel/> em <div className="min-w-0 space-y-6"> como segunda coluna, tirando o ReadyReportsPanel de baixo da grade. ReportConfigPanel.tsx:31: 'lg:col-span-3 space-y-6' -> 'space-y-6'.
* Arquivos: `src/pages/ReportBuilderPage.tsx`, `src/components/reports/ReportConfigPanel.tsx`.
* Aceite: Em 1366, a coluna esquerda mede 320px, nenhum texto dela passa da borda do quadro e o painel de relatórios prontos começa logo abaixo da pré-visualização.
* Impacto: A · Esforço: M · Risco: M
* Depende de: —
* Status: [ ]

## Onda 6 — Demais telas

### E156 — /ml-predictions: 'Sobre o Modelo' maior que tudo e cabeçalho de 'Distribuição de Risco' espremido
* Onda: 6 Demais telas
* Tipo: Ajuste
* Problema: O título 'Sobre o Modelo' não define tamanho e herda o h2 global: cerca de 30px, contra 24px do h1 e dos quadros vizinhos. Em 'Distribuição de Risco', o texto de tendência fica numa coluna de cerca de 60px e quebra em 5 linhas. Telas: /ml-predictions.
* Usuário percebe: Um título secundário é maior que o título da tela, e um texto ao lado fica espremido em 5 linhas.
* Evidência: captura `telas/dados/_ml-predictions_1366_inteira.png, coluna direita`; código `src/pages/MLPredictionsDashboard.tsx:312`, `src/components/ml/MLRiskDistributionChart.tsx:59`.
* Mudança: MLPredictionsDashboard.tsx:312: 'font-medium mb-3 flex items-center gap-2' -> 'text-lg font-semibold mb-3 flex items-center gap-2'. MLRiskDistributionChart.tsx:59: 'flex items-center justify-between text-lg text-title' -> 'flex flex-col items-start gap-1 text-lg text-title'.
* Arquivos: `src/pages/MLPredictionsDashboard.tsx`, `src/components/ml/MLRiskDistributionChart.tsx`.
* Aceite: Em 1366, 'Sobre o Modelo' mede 18px e a tendência ocupa no máximo 2 linhas.
* Impacto: M · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

### E157 — TPM: vazio de cerca de 520px embaixo do calendário
* Onda: 6 Demais telas
* Tipo: Ajuste
* Problema: Em 1366px o calendário termina por volta de y=1290 e a coluna direita, com dois painéis empilhados, vai até cerca de y=1816: cerca de 524px vazios em dois terços da largura. Telas: /tpm.
* Usuário percebe: Sobra um buraco grande embaixo do calendário enquanto os alertas ficam apertados ao lado.
* Evidência: captura `_tpm_1366_inteira.png, área à esquerda abaixo do calendário`; código `src/pages/TPMDashboard.tsx:400`, `src/pages/TPMDashboard.tsx:401`, `src/pages/TPMDashboard.tsx:407`, `src/pages/TPMDashboard.tsx:413`, `src/pages/TPMDashboard.tsx:415`.
* Mudança: TPMDashboard.tsx: tirar `<TPMParameterAlerts />` da linha 413 (coluna direita) e colocá-lo logo após o `</div>` que fecha a grade (linha 415), ainda dentro do `TabsContent value="calendar"`, que já tem `space-y-6`. O painel ocupa a largura toda abaixo do calendário. A linha 401 (`lg:col-span-2`) não muda; a coluna direita fica só com TPMAlertsPanel.
* Arquivos: `src/pages/TPMDashboard.tsx`.
* Aceite: Em 1366px, com 5 alertas em cada painel, a diferença de altura entre o calendário e a coluna de alertas é menor que 200px e "Desvios de Regulagem Técnica" ocupa a largura toda abaixo dos dois.
* Impacto: M · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

### E158 — Bitrix24: lista de campos espalhada e status com textos colados
* Onda: 6 Demais telas
* Tipo: Ajuste
* Problema: Em 1366 cada um dos 10 campos ocupa uma linha inteira de 116px de altura usando ~210px de ~948px, e uma seta decorativa aponta para o vazio (em 375 ela vira um ponto). No 'Mapeamento de Status', nome e valor ficam a ~330px um do outro em 1366 e se encostam em 375 ('EXECUTINGProdução'). Telas: /integrations/bitrix24.
* Usuário percebe: A lista é longa e quase toda vazia, e no celular os nomes dos status se misturam.
* Evidência: captura `telas/dados/_integrations_bitrix24_1366_inteira.png, lista de mapeamentos e bloco 'Mapeamento de Status'; _integrations_bitrix24_375_inteira.png, mesmo bloco`; código `src/pages/Bitrix24ConfigPage.tsx:168`, `src/pages/Bitrix24ConfigPage.tsx:184`, `src/components/integrations/Bitrix24SyncPanel.tsx:223-240`.
* Mudança: Bitrix24ConfigPage:168: 'space-y-4' para 'grid grid-cols-1 gap-3 lg:grid-cols-2'; 184: remover o <ArrowRight /> (a importação fica, é usada nas linhas 197 e 199). Bitrix24SyncPanel:223: 'grid grid-cols-2 gap-2 text-xs' para 'grid grid-cols-1 gap-2 text-xs sm:grid-cols-2 lg:grid-cols-4'; nos 4 itens (224-239): 'flex items-center justify-between p-2' para 'flex items-center justify-between gap-2 p-2'.
* Arquivos: `src/pages/Bitrix24ConfigPage.tsx`, `src/components/integrations/Bitrix24SyncPanel.tsx`.
* Aceite: Em 1366, a lista de 10 campos ocupa 5 linhas (altura cai de ~1300px para ~640px); em 375, distância entre nome e valor do status >= 8px.
* Impacto: M · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

### E159 — /efficiency: cartão 'Gargalos Críticos' empilhado sob outro e quinta coluna vazia
* Onda: 6 Demais telas
* Tipo: Correção
* Problema: O KPITooltip de 'Gargalos Críticos' abre na linha 152 e só fecha na 157, envolvendo o de 'Ocupação média'. A grade de 5 colunas recebe 4 filhos: coluna 5 vazia (cerca de 187px em 1366 e 298px em 1920) e cerca de 130px de altura extra morta sob os outros cartões. Em 375 os dois cartões ficam colados, sem espaço. Telas: /efficiency.
* Usuário percebe: Um dos indicadores caiu embaixo de outro e ficou um buraco à direita da linha.
* Evidência: captura `telas/dados/_efficiency_1366_inteira.png e _efficiency_1920_inteira.png, linha de indicadores do topo`; código `src/pages/EfficiencyDashboard.tsx:145`, `src/pages/EfficiencyDashboard.tsx:152`, `src/pages/EfficiencyDashboard.tsx:153`, `src/pages/EfficiencyDashboard.tsx:156`.
* Mudança: Mover a linha 152 (abertura <KPITooltip title="Gargalos Críticos" …>) para logo antes da linha 156 (o Card de gargalos), depois do </KPITooltip> da linha 155. Ficam 5 KPITooltip irmãos, na ordem Setup, Balanceadas, Ocupação média, Gargalos, OEE. Na grade da linha 145, no último item em 2 colunas, nada muda.
* Arquivos: `src/pages/EfficiencyDashboard.tsx`.
* Aceite: Em 1366 a grade tem 5 filhos com o mesmo offsetTop e o último termina na borda direita do conteúdo.
* Impacto: A · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

### E160 — Gêmeo Digital: três quartos da tela vazios ao lado de uma coluna estreita
* Onda: 6 Demais telas
* Tipo: Ajuste
* Problema: A coluna principal (3/4) termina nos 3 indicadores e a lateral empilha 3 painéis. Vazio de mais de 1600px em 1366px e de mais de 800px em 1920px. Na lateral de 227px (1366px) os textos saem cortados: "VER 5 ALERTA(S) NO TPM", "APLICAR PREMISSAS ESTIMADAS" e os campos de percentual. Telas: /digital-twin.
* Usuário percebe: A maior parte da tela fica preta e vazia, e os painéis úteis ficam espremidos na lateral.
* Evidência: captura `_digital-twin_1920_inteira.png, de y 1105 até o fim, à esquerda; _digital-twin_1366_inteira.png, coluna direita`; código `src/pages/DigitalTwin.tsx:105`, `src/pages/DigitalTwin.tsx:106`, `src/pages/DigitalTwin.tsx:176`, `src/pages/DigitalTwin.tsx:178`, `src/pages/DigitalTwin.tsx:179`, `src/pages/DigitalTwin.tsx:191`.
* Mudança: DigitalTwin.tsx: tirar `<MaintenanceAlertsPanel />` (178) e o bloco `<div ref={simulationRef}><CostSimulationCard /></div>` (179-181) da coluna direita e colocá-los depois do `</div>` que fecha a grade de 4 colunas (linha 191), em `<div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">`. A coluna direita fica só com SupplyChainPanel, ao lado do mapa e dos indicadores.
* Arquivos: `src/pages/DigitalTwin.tsx`.
* Aceite: Em 1366px os dois painéis ficam lado a lado, em largura total, sob o mapa e os indicadores; nenhuma das colunas tem faixa vazia maior que 200px; "Ver 5 alerta(s) no TPM" aparece inteiro.
* Impacto: A · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

### E161 — Energia: quinto indicador sozinho e card com quase 900px vazios
* Onda: 6 Demais telas
* Tipo: Ajuste
* Problema: São 5 indicadores em grade de 4: "Pegada de Carbono" fica só na segunda linha com 3 vagas vazias (cerca de 1160px em 1920px, 750px em 1366px). "Eficiência Sustentável" estica até a altura da coluna vizinha: em 1366px o conteúdo acaba em cerca de y=1220 e o card em y=2147; em 1920px sobram cerca de 890px. Telas: /energy.
* Usuário percebe: Há um quadro gigante quase todo vazio e um indicador perdido numa linha só dele.
* Evidência: captura `_energy_1920_inteira.png, linha do card Pegada de Carbono e card Eficiência Sustentável`; código `src/pages/EnergyDashboard.tsx:275`, `src/pages/EnergyDashboard.tsx:276`, `src/pages/EnergyDashboard.tsx:280`, `src/pages/EnergyDashboard.tsx:283`, `src/pages/EnergyDashboard.tsx:319`, `src/features/analytics/components/energy/AIEnergyAdvisor.tsx:113`.
* Mudança: Linha 275: `grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4` -> `grid grid-cols-1 md:grid-cols-2 lg:grid-cols-6 2xl:grid-cols-5 gap-4`. Cards das linhas 276-278: acrescentar `lg:col-span-2 2xl:col-span-1`; 279: `lg:col-span-3 2xl:col-span-1`; 280: `md:col-span-2 lg:col-span-3 2xl:col-span-1`. Nas 5 linhas, no ícone `w-12 h-12` acrescentar `shrink-0` e no contêiner `justify-between` acrescentar `gap-3`. Remover `<EnergyAlertsPanel />` de AIEnergyAdvisor.tsx:113 e renderizá-lo em EnergyDashboard.tsx em linha inteira, logo após o fechamento da grade da linha 283.
* Arquivos: `src/pages/EnergyDashboard.tsx`, `src/features/analytics/components/energy/AIEnergyAdvisor.tsx`.
* Aceite: Em 1366px os indicadores formam 3+2 sem vaga vazia e em 1920px 5 em linha; "Eficiência Sustentável" tem menos de 120px vazios abaixo do conteúdo; ícones medem 48x48px.
* Impacto: A · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

### E162 — Instalar app: benefícios com letra maior que o título da página
* Onda: 6 Demais telas
* Tipo: Correção
* Problema: Em 1366, 'Funciona Offline' e 'Acesso Rápido' têm 32px, contra 30px do título da página e 24px do título da seção. O h2 sem tamanho herda o padrão clamp até 32px; a mesma falta existe em outros 7 pontos do código. Telas: /install.
* Usuário percebe: Os itens secundários gritam mais que o título da página.
* Evidência: captura `shots/_install_1366x768.png, dois cartões na base (y~690)`; código `src/pages/InstallAppPage.tsx:275`, `src/pages/InstallAppPage.tsx:295`, `src/index.css:630-633`.
* Mudança: 275 e 295: 'font-medium text-foreground' para 'text-base font-medium text-foreground'. Mesma inclusão de 'text-base' nos h2 sem tamanho de celebration.tsx:148, LotComponentsTab.tsx:155, LotMovementsTab.tsx:40, LotInspectionsTab.tsx:168, LogisticsPage.tsx:366, MLPredictionsDashboard.tsx:312 e ShiftHandoverPage.tsx:348 (não vistos neste lote; mesma causa).
* Arquivos: `src/pages/InstallAppPage.tsx`, `src/components/ui/celebration.tsx`, `src/components/traceability/LotComponentsTab.tsx`, `src/components/traceability/LotMovementsTab.tsx`, `src/components/traceability/LotInspectionsTab.tsx`, `src/pages/LogisticsPage.tsx`, `src/pages/MLPredictionsDashboard.tsx`, `src/pages/ShiftHandoverPage.tsx`.
* Aceite: Em 1366, font-size computado de 'Funciona Offline' e 'Acesso Rápido' = 16px.
* Impacto: A · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

### E060 — Catálogo do design system — remover/sinalizar exemplos das 7 variantes de `Button` removidas
* Onda: 6 Demais telas
* Tipo: Correção
* Problema: `src/components/design-system/sections/ButtonsSection.tsx` exibe as 7 variantes órfãs como se fossem opções válidas de uso (`ButtonsSection.tsx:153,167`), o que foi a origem do levantamento em E021.
* Usuário percebe: quem consulta o catálogo do design system para escolher um botão não vê mais opções inexistentes/descontinuadas.
* Evidência: `src/components/design-system/sections/ButtonsSection.tsx:153,167` e outras linhas com as 7 variantes.
* Mudança: remover os exemplos das variantes removidas em E021 (ou substituir por nota "descontinuado").
* Arquivos: `src/components/design-system/sections/ButtonsSection.tsx`.
* Aceite: `grep -cE "gradient-subtle|gradient-intense|gradient-secondary|gradient-success|\"premium\"|\"glow\"|\"subtle\"" src/components/design-system/sections/ButtonsSection.tsx` retorna 0.
* Impacto: B · Esforço: P · Risco: B
* Depende de: E021
* Status: [ ]

### E061 — Catálogo do design system — corrigir `text-8xl` nas telas de erro de exemplo
* Onda: 6 Demais telas
* Tipo: Ajuste
* Problema: `HttpErrorStates.tsx` usa `text-8xl` (96px) em 6 lugares como exemplo de tela de erro (404/500/403/503) — maior tamanho de texto do catálogo, sem necessidade (é decorativo, igual ao 404 real que já usa `text-[100px]/text-[160px]` com opacidade baixa).
* Usuário percebe: nenhuma mudança real de uso (é só o catálogo); documentação do design system deixa de sugerir um tamanho fora de qualquer papel nomeado.
* Evidência: `src/components/design-system/sections/error-states/HttpErrorStates.tsx:21,37,53,69,85,90`.
* Mudança: alinhar ao padrão real usado em `NotFound.tsx` (`text-[100px] md:text-[160px]` com opacidade baixa) ou documentar como exceção de ilustração de erro.
* Arquivos: `src/components/design-system/sections/error-states/HttpErrorStates.tsx`.
* Aceite: tamanho do catálogo bate com o padrão real de `NotFound.tsx`.
* Impacto: B · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

### E049 — `/auth` — unificar hex cru de marca em variável CSS
* Onda: 6 Demais telas
* Tipo: Padronização
* Problema: 14 ocorrências de hex cru na tela de login (vitrine), a maior concentração de hex do sistema.
* Usuário percebe: nenhuma mudança visual (mesma cor), ganha consistência de manutenção na tela mais vista do sistema.
* Evidência: `src/pages/AuthPage.tsx` (14 ocorrências de hex).
* Mudança: migrar hex para `hsl(var(--token))` ou classe Tailwind equivalente.
* Arquivos: `src/pages/AuthPage.tsx`.
* Aceite: `grep -cE "#[0-9a-fA-F]{3,8}" src/pages/AuthPage.tsx` retorna 0.
* Impacto: M · Esforço: M · Risco: M
* Depende de: E008
* Status: [ ]

### E059 — 404 — trocar CTA em gradiente por botão primário padrão
* Onda: 6 Demais telas
* Tipo: Padronização
* Problema: a tela 404 usa um botão "Ir para Dashboard" em gradiente laranja→roxo (`variant="gradient"`), diferente do botão de ação primária usado em todo o resto do sistema (`default`, laranja sólido) — confirmado na captura de tela.
* Usuário percebe: a tela de erro usa o mesmo botão de ação primária do resto do sistema, não um estilo à parte.
* Evidência: captura `/rota-inexistente-xyz` 1366×768 (ver `AUDITORIA.md`); `src/pages/NotFound.tsx` (botão "Ir para Dashboard").
* Mudança: `variant="gradient"` → `variant="default"` no CTA de "Ir para Dashboard".
* Arquivos: `src/pages/NotFound.tsx`.
* Aceite: captura de tela pós-mudança mostra botão laranja sólido, igual ao "Entrar" de `/auth`.
* Impacto: M · Esforço: P · Risco: B
* Depende de: E021
* Status: [ ]

## Onda 7 — Estados e retorno

### E163 — /executive: quadro 'Top Operadores' em branco quando não há dados
* Onda: 7 Estados e retorno
* Tipo: Correção
* Problema: A lista não tem estado vazio: o quadro de 311x517px em 1366 mostra só o título. Em 375 sobra um cartão de 133px só com o título. Telas: /executive.
* Usuário percebe: Aparece um quadro vazio, sem dizer se não há dados ou se deu erro.
* Evidência: captura `telas/dados/_executive_1366_inteira.png, última linha, quadro do meio; _executive_375_inteira.png, 'Top Operadores'`; código `src/features/analytics/components/executive/ExecutiveChartsRow2.tsx:91`, `src/features/analytics/components/executive/ExecutiveChartsRow2.tsx:95`.
* Mudança: Dentro do CardContent do quadro, quando kpis.topOperators.length === 0, renderizar <p className="py-8 text-center text-sm text-muted-foreground">Nenhum operador com produção no período.</p> no lugar da lista.
* Arquivos: `src/features/analytics/components/executive/ExecutiveChartsRow2.tsx`.
* Aceite: Com topOperators vazio, o quadro exibe a frase; com dados, a lista fica igual à atual.
* Impacto: M · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

### E164 — Aba ativa do Dashboard ilegível (texto escuro em fundo escuro) e abas cortadas no celular
* Onda: 7 Estados e retorno
* Tipo: Correção
* Problema: "Visão Geral" ativa aparece quase apagada: a tela pede fundo laranja e texto escuro, mas o componente base tem uma regra só para o escuro (dark:data-[state=active]:bg-background/90) que mantém o fundo preto. Sobra texto escuro sobre preto. Em 375px as últimas abas (Chat, Jobs) saem da tela sem rolagem. Telas: /.
* Usuário percebe: Não dá para ler o nome da aba em que estou, e no celular algumas abas somem.
* Evidência: captura `dados/__1366_inteira.png, primeira aba em y≈575; dados/__375_inteira.png, barra de abas`; código `src/pages/Index.tsx:358`, `src/pages/Index.tsx:359`, `src/pages/Index.tsx:389`, `src/components/ui/tabs.tsx:40`.
* Mudança: Nas 8 TabsTrigger (Index.tsx linhas 359, 364, 369, 373, 377, 381, 385 e 389) remover "data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-md", deixando "gap-2 rounded-lg transition-all duration-200". TabsList (358): "w-full justify-start glass p-1 h-auto shrink-0 rounded-xl gap-1" -> "w-full justify-start overflow-x-auto scrollbar-hide glass p-1 h-auto shrink-0 rounded-xl gap-1".
* Arquivos: `src/pages/Index.tsx`.
* Aceite: No escuro, contraste do texto da aba ativa >= 4,5:1; em 375px a barra rola até a aba Jobs (scrollWidth > clientWidth com overflow-x auto).
* Impacto: A · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

### E165 — Gêmeo Digital: seta verde para cima ao lado de "Abaixo da Meta"
* Onda: 7 Estados e retorno
* Tipo: Correção
* Problema: O indicador Eficiência Global mostra 0.0% com texto "Abaixo da Meta" em verde e ícone de alta. Cor e ícone são fixos para os três estados, inclusive "Sem leitura". Telas: /digital-twin.
* Usuário percebe: O resultado ruim aparece pintado como se fosse bom.
* Evidência: captura `_digital-twin_1920_inteira.png, segundo indicador (x 803, y 1049)`; código `src/pages/DigitalTwin.tsx:153`, `src/pages/DigitalTwin.tsx:154`.
* Mudança: Linha 153: classe fixa `text-success` -> condicional: `oee === null ? 'text-muted-foreground' : oee > 90 ? 'text-success' : 'text-warning'`. Linha 154: `<TrendingUp />` só quando oee > 90; caso contrário `<TrendingDown className="h-3 w-3" />` (importar de lucide-react) e nenhum ícone quando null; texto `Sem leitura de ocupacao` -> `Sem leitura de ocupação`.
* Arquivos: `src/pages/DigitalTwin.tsx`.
* Aceite: Com OEE até 90%, texto amarelo e seta para baixo; acima de 90%, verde e seta para cima; sem leitura, cinza e sem seta.
* Impacto: M · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

### E166 — Comparar máquinas: exportar sem texto no celular e tela muda com uma só máquina
* Onda: 7 Estados e retorno
* Tipo: Correção
* Problema: Em 375px os botões de PDF e CSV viram dois ícones idênticos, sem texto nem nome acessível. A comparação só aparece com 2 ou mais máquinas, mas a orientação some ao escolher a primeira: com 1 selecionada não há nada abaixo, nem instrução. O título "Benchmarking Industrial" não bate com o menu, que diz Comparação de Máquinas. Telas: /machines/compare.
* Usuário percebe: Dois botões iguais sem saber qual é qual, e a tela parece travada depois de escolher uma máquina.
* Evidência: captura `_machines_compare_375.png, botões sob o título; _machines_compare_1366.png, área vazia abaixo da seleção`; código `src/pages/MachineComparisonPage.tsx:161`, `src/pages/MachineComparisonPage.tsx:177`, `src/pages/MachineComparisonPage.tsx:187`, `src/pages/MachineComparisonPage.tsx:224`, `src/pages/MachineComparisonPage.tsx:225`.
* Mudança: Linhas 177 e 187: remover `className="hidden sm:inline"` (texto PDF/CSV sempre visível). Linha 224: `selectedIds.length === 0` -> `selectedIds.length < 2`; linha 225: texto -> `Selecione pelo menos 2 máquinas para comparar ({selectedIds.length} de 2).`. Linha 161: `Benchmarking Industrial` -> `Comparação de Máquinas`.
* Arquivos: `src/pages/MachineComparisonPage.tsx`.
* Aceite: Em 375px leem-se "PDF" e "CSV"; com 0 e com 1 máquina escolhida a orientação aparece com o contador; com 2 ela some e a comparação surge.
* Impacto: M · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

### E167 — API Mestre: dois cartões parecem clicáveis e não fazem nada
* Onda: 7 Estados e retorno
* Tipo: Correção
* Problema: 2 cartões ('Webhooks de Eventos' e 'Data Warehouse Sync') têm cursor de mão e borda que acende, mas nenhuma ação ligada. Telas: /master-api.
* Usuário percebe: Clico no cartão e nada acontece.
* Evidência: captura `telas/dados/_master-api_1366.png, os dois cartões abaixo do cabeçalho`; código `src/pages/MasterAPIPage.tsx:95`, `src/pages/MasterAPIPage.tsx:108`.
* Mudança: Nas duas linhas: 'glass-card hover:border-primary/40 transition-all cursor-pointer' para 'glass-card'.
* Arquivos: `src/pages/MasterAPIPage.tsx`.
* Aceite: grep -c 'cursor-pointer' nas linhas 95 e 108 = 0; cursor computado dos dois cartões = auto.
* Impacto: M · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

### E064 — Adicionar `aria-label` ao botão de remover item do formulário de checklist
* Onda: 7 Estados e retorno
* Tipo: Correção
* Problema: botão só-ícone de remover item (lixeira) sem `aria-label`.
* Usuário percebe: leitor de tela anuncia "remover item do checklist", não só "botão".
* Evidência: `src/components/shift/checklist-templates/TemplateForm.tsx:86`.
* Mudança: adicionar `aria-label="Remover item"` ao `<Button>`.
* Arquivos: `src/components/shift/checklist-templates/TemplateForm.tsx`.
* Aceite: `grep -A1 "handleRemoveItem(index)" src/components/shift/checklist-templates/TemplateForm.tsx` mostra `aria-label` na mesma tag.
* Impacto: M · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

### E067 — Ampliar cobertura de `EmptyState` nas telas de lista sem tratamento de vazio
* Onda: 7 Estados e retorno
* Tipo: Correção
* Problema: 34 de ~98 arquivos de página não têm referência a `EmptyState`/texto de "nenhum resultado" (heurística textual) — lista vazia pode não orientar o próximo passo.
* Usuário percebe: ao abrir uma lista vazia (ex. nenhum job pendente, nenhum alerta), a tela diz o que fazer em seguida em vez de ficar em branco.
* Evidência: `for f in src/pages/*.tsx; do grep -qiE "EmptyState|nenhum|sem resultados|não há|vazio" "$f" || echo "$f"; done` (34 arquivos).
* Mudança: aplicar `src/components/ui/empty-state.tsx` nas telas de lista/tabela da lista acima que de fato carregam dados (filtrar as que não são lista — formulários e detalhes não precisam de `EmptyState`).
* Arquivos: saída do comando acima, filtrada manualmente para telas de tipo lista/tabela (ver Fase 0 da auditoria).
* Aceite: as telas de lista/tabela identificadas (coordenador/gestor) mostram chamada a `EmptyState` ou equivalente.
* Impacto: M · Esforço: G · Risco: M
* Depende de: —
* Status: [ ]

## Onda 8 — Navegação e acessibilidade

### E168 — Trilha de navegação repetida duas vezes na mesma tela
* Onda: 8 Navegação e acessibilidade
* Tipo: Padronização
* Problema: A barra do topo já mostra Voltar + trilha e cerca de 27 telas desenham outra igual ≈120px abaixo, gastando 50–60px antes do título (no celular o título só começa em y≈300). Telas: /calendar/daily, /calendar/weekly, /calendar/monthly, /scanner, /shift-handover, /efficiency, /spc, /executive, /report-builder, /abc-costing, /operator-productivity, /operator-history, /gamification, /ml-predictions, /manutencao-autonoma, /digital-twin, /machines/compare, /energy, /traceability, /logistics, /knowledge, /documents, /integrations/bitrix24, /settings, /security, /audit, /master-api.
* Usuário percebe: cada tela mostra o caminho uma vez só e o conteúdo sobe.
* Evidência: captura `dados/_calendar_daily_1366.png, y=39 e y=159; dados/_scanner_375.png, y≈70, 243 e 293; dados/_shift-handover_375.png, y≈70 e 241`; código `src/pages/DailyCalendar.tsx:312`, `src/pages/WeeklyCalendar.tsx:410`, `src/pages/MonthlyCalendar.tsx:138`, `src/pages/QRScannerPage.tsx:47`, `src/pages/QRScannerPage.tsx:62`, `src/pages/ShiftHandoverPage.tsx:131`, `src/components/layout/MainLayout.tsx:221`, `src/components/layout/MainLayout.tsx:229`, `src/pages/EfficiencyDashboard.tsx:112`, `src/pages/SPCDashboard.tsx:192`, `src/pages/ExecutiveDashboard.tsx:227`, `src/pages/ReportBuilderPage.tsx:331`, `src/pages/ABCCostingDashboard.tsx:98`, `src/pages/OperatorProductivityPage.tsx:108`.
* Mudança: manter só a trilha do `MainLayout.tsx:229`. `PageHeader.tsx:24`: `showBreadcrumbs = true` → `false`. Remover `<Breadcrumbs />` e o import que sobrar de todas as páginas em `src/pages` (busca: `grep -rln "<Breadcrumbs" src/pages`). Scanner (`QRScannerPage.tsx:47-61`): remover o botão Voltar/Painel próprio e adaptar os 2 testes dele. `MainLayout.tsx:221`: `mb-8` → `mb-2` e `pb-6` → `pb-4`.
* Arquivos: `src/pages/DailyCalendar.tsx`, `src/pages/WeeklyCalendar.tsx`, `src/pages/MonthlyCalendar.tsx`, `src/pages/QRScannerPage.tsx`, `src/pages/QRScannerPage.test.tsx`, `src/pages/ShiftHandoverPage.tsx`, `src/components/layout/MainLayout.tsx`, `src/pages/EfficiencyDashboard.tsx`, `src/pages/SPCDashboard.tsx`, `src/pages/ExecutiveDashboard.tsx`, `src/pages/ReportBuilderPage.tsx`, `src/pages/ABCCostingDashboard.tsx`, `src/pages/OperatorProductivityPage.tsx`, `src/pages/OperatorHistoryPage.tsx`, `src/pages/GamificationPage.tsx`, `src/pages/MLPredictionsDashboard.tsx`, `src/components/layout/PageHeader.tsx`, `src/pages/DigitalTwin.tsx`, `src/pages/MachineComparisonPage.tsx`, `src/pages/EnergyDashboard.tsx`, `src/pages/TraceabilityPage.tsx`, `src/pages/LogisticsPage.tsx`, `src/pages/TechnicalKnowledgeBase.tsx`, `src/pages/DocumentsPage.tsx`, `src/pages/Bitrix24ConfigPage.tsx`, `src/pages/SettingsPage.tsx`, `src/pages/SecurityDashboard.tsx`, `src/pages/AuditTrailPage.tsx`, `src/pages/MasterAPIPage.tsx`.
* Aceite: `grep -rln "<Breadcrumbs" src/pages` vazio; em toda tela interna existe 1 único `nav[aria-label="Trilha de navegação"]`; em 1366px o conteúdo começa até 50px abaixo da linha do topo.
* Impacto: A · Esforço: M · Risco: B
* Depende de: —
* Status: [ ]

### E169 — Ícone 'OEE Global' invisível e bloco 'Agendados' sem cor
* Onda: 8 Navegação e acessibilidade
* Tipo: Ajuste
* Problema: /efficiency: o ícone usa text-accent sobre bg-accent/10, que no tema escuro quase não se distingue do cartão; os outros 4 indicadores têm ícone colorido. /kpis: dos 4 blocos do resumo do dia, 'Agendados' é o único com fundo neutro (bg-muted/20), quase sem contorno, e a grade parece ter 3 blocos. Telas: /efficiency, /kpis.
* Usuário percebe: Um ícone parece faltar e um dos quatro blocos parece solto, sem quadro.
* Evidência: captura `telas/dados/_efficiency_1366_inteira.png, indicador 'OEE Global'; _kpis_1366_inteira.png, resumo das últimas 24h`; código `src/pages/EfficiencyDashboard.tsx:159`, `src/features/analytics/components/bi/executive/KPIOverviewTab.tsx:445`.
* Mudança: EfficiencyDashboard.tsx:159: 'bg-accent/10' -> 'bg-primary/10' e 'text-accent' -> 'text-primary' no BarChart3. KPIOverviewTab.tsx:445: 'bg-muted/20' -> 'bg-muted/60'.
* Arquivos: `src/pages/EfficiencyDashboard.tsx`, `src/features/analytics/components/bi/executive/KPIOverviewTab.tsx`.
* Aceite: Em 1366 no tema escuro, o ícone tem contraste >= 3:1 com o fundo e os 4 blocos de /kpis têm área visível distinta do cartão.
* Impacto: B · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

### E170 — Dois títulos principais (h1) em toda tela
* Onda: 8 Navegação e acessibilidade
* Tipo: Correção
* Problema: O logo do menu é um `<h1>`: 46 das 51 telas têm dois h1, e o leitor de tela anuncia "FAST GRAVAÇÕES" como título de todas.
* Usuário percebe: quem usa leitor de tela ouve o nome da tela, não o do sistema.
* Evidência: captura `medidas em 1366px: h1 "FAST GRAVAÇÕES" 14px + h1 da página`; código `src/components/ui/BrandLogo.tsx:45`.
* Mudança: `BrandLogo.tsx:45`: `<h1 …>` → `<span …>` (mesmas classes, com `block`), fechando com `</span>`.
* Arquivos: `src/components/ui/BrandLogo.tsx`.
* Aceite: `document.querySelectorAll("h1").length === 1` em `/kanban`, `/oee` e `/status`.
* Impacto: M · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

### E171 — Tema claro: nome do sistema e itens do menu com contraste baixo
* Onda: 8 Navegação e acessibilidade
* Tipo: Correção
* Problema: A medição automática (axe, 1366px) achou 956 falhas de contraste no tema claro contra 10 no escuro. As principais são do menu: itens em `sidebar-foreground/70` com 4,40:1 (mínimo 4,5) e "Gestão de Gravação" em `text-zinc-400` com 2,56:1; o nome "FAST GRAVAÇÕES" é `text-white` sobre menu branco.
* Usuário percebe: no tema claro o menu e o nome do sistema ficam legíveis.
* Evidência: captura `dadoslight/_kanban_1366.png, menu lateral`; código `src/components/ui/BrandLogo.tsx:45`, `src/components/ui/BrandLogo.tsx:48`.
* Mudança: `BrandLogo.tsx`: `text-white` → `text-sidebar-foreground` e `text-zinc-400` → `text-sidebar-foreground/80`; em `src/components/layout` trocar `text-sidebar-foreground/70` e `/50` por `/80` (busca: `grep -rnE "text-sidebar-foreground/(50|60|70)" src/components/layout`).
* Arquivos: `src/components/ui/BrandLogo.tsx`, `src/components/layout/AppSidebar.tsx`, `src/components/layout/sidebar/`.
* Aceite: axe `color-contrast` no tema claro a 1366px: 0 falhas dentro de `aside` em `/kanban` e `/`.
* Impacto: A · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

### E172 — Status "Na Fila" invisível no tema escuro
* Onda: 8 Navegação e acessibilidade
* Tipo: Correção
* Problema: O token --status-queue no escuro é 220 10% 13%, praticamente igual ao fundo do card (220 10% 10%). O bloco do job na fila, o ponto da legenda "Na Fila", a etiqueta da agenda no celular e o ícone de "Pendentes" em Embalagem somem. Telas: /calendar/daily, /calendar/weekly, /calendar/monthly, /packaging.
* Usuário percebe: Trabalhos que estão na fila quase não aparecem no calendário e a legenda deles parece vazia.
* Evidência: captura `dados/_calendar_daily_1366_inteira.png, bloco do job na linha do tempo e legenda; dados/_packaging_375_inteira.png, ícone do card "Pendentes"`; código `src/index.css:339`, `src/components/calendar/types.ts:4`, `src/components/calendar/types.ts:18`, `src/components/calendar/AgendaView.tsx:26`, `src/features/packaging/components/PackagingStatsCards.tsx:24`.
* Mudança: types.ts:4 'bg-status-queue/20 border-status-queue text-status-queue' -> 'bg-status-queue-foreground/15 border-status-queue-foreground text-status-queue-foreground'. types.ts:18 'bg-status-queue/80 border-status-queue' -> 'bg-status-queue-foreground/50 border-status-queue-foreground'. AgendaView.tsx:26 color 'text-status-queue' -> 'text-status-queue-foreground' e bgColor 'bg-status-queue/15' -> 'bg-status-queue-foreground/15'. PackagingStatsCards.tsx:24 tone 'text-status-queue' -> 'text-status-queue-foreground'. Os tokens do index.css não mudam.
* Arquivos: `src/components/calendar/types.ts`, `src/components/calendar/AgendaView.tsx`, `src/features/packaging/components/PackagingStatsCards.tsx`.
* Aceite: grep -rnE "(text|border|bg)-status-queue([^-]|$)" src --include=*.ts --include=*.tsx não retorna uso como texto, borda ou fundo de status; no escuro a borda do bloco e do ponto "Na Fila" e o texto têm contraste >= 3:1 com o card; npm test verde.
* Impacto: A · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

### E173 — /kpis no celular: segunda linha de abas escondida sob o primeiro cartão
* Onda: 8 Navegação e acessibilidade
* Tipo: Correção
* Problema: A barra usa grid-cols-2 (4 abas em 2 linhas) mas herda h-12 (48px) do componente. Em 375, 'Operadores' e 'Alertas & Desvios' saem da barra e ficam por baixo do cartão 'Taxa de Conclusão'. Telas: /kpis.
* Usuário percebe: No celular, duas das quatro abas ficam escondidas atrás do primeiro quadro.
* Evidência: captura `telas/dados/_kpis_375_inteira.png, abas acima de 'Taxa de Conclusão'`; código `src/pages/KPIDashboard.tsx:364`, `src/components/ui/tabs.tsx:15`.
* Mudança: KPIDashboard.tsx:364: 'grid w-full grid-cols-2 lg:grid-cols-4 mb-6' -> 'grid h-auto w-full grid-cols-2 lg:grid-cols-4 mb-6'.
* Arquivos: `src/pages/KPIDashboard.tsx`.
* Aceite: Em 375, a barra tem cerca de 88px ou mais e as 4 abas ficam dentro dela, sem cruzar o primeiro cartão.
* Impacto: A · Esforço: P · Risco: B
* Depende de: E092
* Status: [ ]

### E174 — Segurança: 13 abas só com ícone no celular e aba solta no computador
* Onda: 8 Navegação e acessibilidade
* Tipo: Ajuste
* Problema: Em 375 são 13 abas só com ícone, em 3 linhas, sem nome (e com ícones repetidos: cadeado, escudo, chave). Em 1920 sobra uma aba sozinha ('RLS') centralizada na segunda linha, com ~45px de altura a mais. Telas: /security.
* Usuário percebe: No celular é preciso adivinhar o que cada ícone abre.
* Evidência: captura `telas/dados/_security_375_inteira.png, bloco de ícones após os cartões; _security_1920_inteira.png, y~520`; código `src/pages/SecurityDashboard.tsx:184`, `src/pages/SecurityDashboard.tsx:187-235`.
* Mudança: Linha 184: de 'flex flex-wrap h-auto w-full gap-1' para 'flex h-auto w-full justify-start gap-1 overflow-x-auto scrollbar-thin md:flex-wrap md:overflow-visible'. Nas 13 abas (187-235): rótulo de 'hidden md:inline' para sem classe e TabsTrigger com 'shrink-0'.
* Arquivos: `src/pages/SecurityDashboard.tsx`.
* Aceite: Em 375, 13 nomes no DOM visíveis (offsetWidth > 0), barra em 1 linha e altura <= 60px; em 1920, a segunda linha começa alinhada à esquerda.
* Impacto: A · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

### E175 — Ações só aparecem ao passar o mouse: somem no celular e roubam espaço
* Onda: 8 Navegação e acessibilidade
* Tipo: Correção
* Problema: No cartão de máquina o botão de configurações fica invisível mas reserva 36px, e em 1366px o código aparece truncado (131px visíveis de 156px) e "OEE --" quebra em 2 linhas. Detalhes e QR da máquina, visualizar/baixar/aprovar/excluir documento e renomear/excluir conversa também só surgem com o mouse em cima; no toque ficam invisíveis. Telas: /machines, /documents, /assistant.
* Usuário percebe: No tablet ou celular parece que não existe opção para configurar, baixar ou aprovar.
* Evidência: captura `_machines_1366_inteira.png, cartões (código com reticências); _documents_375_inteira.png, itens sem nenhuma ação visível`; código `src/components/machines/MachineCard.tsx:89`, `src/components/machines/MachineCard.tsx:72`, `src/components/machines/MachineCard.tsx:76`, `src/components/machines/MachinesByTechniqueList.tsx:98`, `src/components/machines/MachinesByTechniqueList.tsx:110`, `src/components/documents/DocumentsList.tsx:276`, `src/components/technical-assistant/ConversationSidebar.tsx:152`.
* Mudança: Trocar `opacity-0 group-hover:opacity-100` por `[@media(hover:hover)]:opacity-0 group-hover:opacity-100 group-focus-within:opacity-100` em MachineCard.tsx:89, DocumentsList.tsx:276 e ConversationSidebar.tsx:152. Em DocumentsList.tsx:276, também `flex items-center gap-1` -> `flex flex-wrap items-center gap-1`. Em MachinesByTechniqueList.tsx:98 e :110 usar o mesmo e trocar `absolute top-2 right-20` -> `absolute bottom-2 right-10` e `absolute top-2 right-12` -> `absolute bottom-2 right-2`. MachineCard.tsx:89: `h-9 w-9` -> `h-7 w-7`; :82: `ml-4` -> `ml-2`; :72 e :76: `<span>` -> `<span className="whitespace-nowrap">`; :69: `flex items-center gap-3` -> `flex flex-wrap items-center gap-x-3 gap-y-1`.
* Arquivos: `src/components/machines/MachineCard.tsx`, `src/components/machines/MachinesByTechniqueList.tsx`, `src/components/documents/DocumentsList.tsx`, `src/components/technical-assistant/ConversationSidebar.tsx`.
* Aceite: Com emulação de toque em 375px as ações ficam visíveis nas 3 telas e não cobrem o ícone de estado; em 1366px o código de 17 caracteres aparece inteiro e "OEE --" fica em 1 linha.
* Impacto: A · Esforço: M · Risco: M
* Depende de: —
* Status: [ ]

### E176 — Seletores e botões sem nome para leitor de tela
* Onda: 8 Navegação e acessibilidade
* Tipo: Correção
* Problema: axe `button-name` a 1366px: 72 controles sem nome em 17 telas — principalmente seletores (`Select`) cujo rótulo é só visual: `/notifications` 17, `/bi` 10, `/knowledge` 8, `/traceability` 7, `/abc-costing` 5.
* Usuário percebe: leitor de tela passa a dizer o que cada seletor filtra.
* Evidência: captura `medição axe por rota em 1366px`; código `src/components/ui/select.tsx:13`, `src/pages/NotificationsPage.tsx:224`.
* Mudança: em cada `<SelectTrigger>` sem rótulo associado, acrescentar `aria-label` com o texto do rótulo visível ao lado (ou do placeholder, ex.: "Filtrar por técnica"); em cada `<Button size="icon">` sem nome, `aria-label` com a ação. Fazer na ordem das telas acima. Substitui a E065.
* Arquivos: `src/pages/`, `src/features/`, src/components/ (busca: `grep -rn "<SelectTrigger" src --include=*.tsx | grep -v aria-label`).
* Aceite: axe `button-name` = 0 nas 51 telas a 1366px.
* Impacto: A · Esforço: G · Risco: B
* Depende de: —
* Status: [ ]

### E177 — /gamification: abas 'Loja' e 'Histórico' fora da tela
* Onda: 8 Navegação e acessibilidade
* Tipo: Correção
* Problema: Cabeçalho com título, saldo e uma linha de ações sem quebra, com 5 abas. Em 1366 a aba 'Histórico' passa do limite direito da tela; em 375 a barra é cortada depois de 'Semana', deixando Mês, Loja e Histórico inacessíveis (a página não rola na horizontal). O título quebra em 2 linhas. Telas: /gamification.
* Usuário percebe: No celular não dá para abrir a loja nem o histórico, e no computador a última aba sai da tela.
* Evidência: captura `telas/dados/_gamification_1366_inteira.png, canto superior direito; _gamification_375_inteira.png, abaixo do saldo`; código `src/pages/GamificationPage.tsx:114`, `src/pages/GamificationPage.tsx:140`, `src/pages/GamificationPage.tsx:163`, `src/pages/GamificationPage.tsx:171`.
* Mudança: Linha 114: 'flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4' -> 'flex flex-col sm:flex-row sm:flex-wrap justify-between items-start sm:items-center gap-4'. Linha 140: 'flex items-center gap-3' -> 'flex flex-wrap items-center gap-3 w-full 2xl:w-auto'. Linha 163: <Tabs> ganha className="max-w-full overflow-x-auto".
* Arquivos: `src/pages/GamificationPage.tsx`.
* Aceite: Em 1366, a borda direita da aba 'Histórico' é <= 1342px; em 375, a barra rola dentro da largura da tela e as 5 abas podem ser tocadas.
* Impacto: A · Esforço: P · Risco: B
* Depende de: E092
* Status: [ ]

### E178 — Telemetria: número de consultas lentas quase invisível
* Onda: 8 Navegação e acessibilidade
* Tipo: Correção
* Problema: O número do cartão 'Lentas (>3s)' usa a cor feita para texto sobre fundo amarelo (marrom escuro, 10% de luminosidade) em cima do cartão escuro. Dos 4 números, é o único que não se lê. Telas: /admin/telemetria.
* Usuário percebe: O cartão de consultas lentas parece não ter número.
* Evidência: captura `telas/dados/_admin_telemetria_1920_inteira.png e _admin_telemetria_1366.png, segundo cartão do topo`; código `src/pages/AdminTelemetriaPage.tsx:354`, `src/index.css:299`.
* Mudança: Linha 354: 'text-warning-foreground' para 'text-warning-foreground dark:text-warning' (mantém o tema claro como está).
* Arquivos: `src/pages/AdminTelemetriaPage.tsx`.
* Aceite: No tema escuro, contraste do número com o cartão >= 3:1; no tema claro, a cor do número não muda.
* Impacto: A · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

### E076 — Confirmar alvo de toque ≥44×44px nas telas de operador/kiosk
* Onda: 8 Navegação e acessibilidade
* Tipo: Correção
* Problema: telas usadas por toque (chão de fábrica — `/kiosk`, `/operator`, `/packaging/kiosk`, `/scanner`) exigem alvo ≥44×44px; alturas de controle hoje vão de 28 a 56px (ver E015), algumas abaixo do mínimo de toque.
* Usuário percebe: botões de kiosk/operador tocáveis com luva/dedo sem errar o alvo ao lado.
* Evidência: `h-7`(28px) e `h-8`(32px) usados possivelmente em telas de toque — levantar com `grep -n "h-[78]\b" src/pages/{KioskPage,OperatorView,PackagingKioskPage,QRScannerPage}.tsx` e componentes relacionados.
* Mudança: nas telas de toque, nenhum controle interativo abaixo de 44px (classe `h-11`/`h-12` conforme E015/E026).
* Arquivos: `src/pages/KioskPage.tsx`, `OperatorView.tsx`, `PackagingKioskPage.tsx`, `QRScannerPage.tsx`, `src/components/kiosk/**`, `src/components/operator/**`.
* Aceite: `grep -rnE "\bh-[78]\b" src/pages/{KioskPage,OperatorView,PackagingKioskPage,QRScannerPage}.tsx src/components/{kiosk,operator}/*.tsx` retorna 0 em elementos interativos (confirmação manual para excluir ícones/avatares).
* Impacto: A · Esforço: M · Risco: M
* Depende de: E015
* Status: [ ]

## Onda 9 — Responsivo, textos e formatos

### E179 — Alertas no celular: etiqueta da técnica passa por cima do status
* Onda: 9 Responsivo, textos e formatos
* Tipo: Correção
* Problema: Em 375px a linha com data, hora e técnica não quebra; a etiqueta da técnica ultrapassa a coluna e invade a área do status à direita. Telas: /alerts.
* Usuário percebe: No celular as etiquetas do alerta se atropelam.
* Evidência: captura `dados/_alerts_375_inteira.png, itens dentro de "Jobs Atrasados" e "Jobs Vencidos"`; código `src/components/alerts/AlertJobCard.tsx:81`, `src/components/alerts/AlertJobCard.tsx:90`.
* Mudança: Linha 81: "flex items-center justify-between" -> "flex items-center justify-between gap-2". Linha 90: "flex items-center gap-3 mt-2 text-xs text-muted-foreground" -> "flex flex-wrap items-center gap-x-3 gap-y-1 mt-2 text-xs text-muted-foreground".
* Arquivos: `src/components/alerts/AlertJobCard.tsx`.
* Aceite: Em 375px o retângulo da etiqueta da técnica não cruza o do status e nenhum passa da borda do item.
* Impacto: M · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

### E180 — Indicadores empilhados um por linha no celular
* Onda: 9 Responsivo, textos e formatos
* Tipo: Ajuste
* Problema: Em 375 cada indicador ocupa a linha inteira: 5 cartões de ~150px em Segurança (~750px) e ~154px em Monitoramento (~770px), 4 de ~110px em Telemetria (~440px). O conteúdo principal só começa na segunda tela. Telas: /security, /admin/monitoring, /admin/telemetria.
* Usuário percebe: No celular preciso rolar bastante para chegar ao que importa.
* Evidência: captura `telas/dados/_security_375_inteira.png, _admin_monitoring_375_inteira.png e _admin_telemetria_375_inteira.png, topo`; código `src/pages/SecurityDashboard.tsx:121`, `src/pages/SystemMonitoringPage.tsx:229`, `src/pages/AdminTelemetriaPage.tsx:336`.
* Mudança: SecurityDashboard:121 'grid gap-4 md:grid-cols-5' para 'grid grid-cols-2 gap-3 lg:grid-cols-5 lg:gap-4 [&>*:last-child]:col-span-2 lg:[&>*:last-child]:col-span-1'. SystemMonitoringPage:229 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4' para as mesmas classes. AdminTelemetriaPage:336 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4' para 'grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4' e, nos 4 CardContent, 'p-5 flex items-center gap-4' para 'p-4 flex items-center gap-3 sm:p-5 sm:gap-4'. Aplicar depois da correção do CardTitle, para os nomes caberem.
* Arquivos: `src/pages/SecurityDashboard.tsx`, `src/pages/SystemMonitoringPage.tsx`, `src/pages/AdminTelemetriaPage.tsx`.
* Aceite: Em 375, bloco de indicadores <= 480px em Segurança e Monitoramento e <= 260px em Telemetria, sem texto cortado.
* Impacto: M · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

### E181 — Título da tela diferente do nome no menu e em linguagem técnica
* Onda: 9 Responsivo, textos e formatos
* Tipo: Padronização
* Problema: 3 telas têm título que não corresponde ao menu: 'Cyber Resilience' com 'Zero Trust Architecture e Orquestração de Defesa Ativa IA' (menu: Segurança), 'Master API Hub' (menu: API Mestre) e 'Infraestrutura & Qualidade' com 'Observabilidade técnica em tempo real (Full Stack)' (menu: Telemetria). Em Segurança, a etiqueta 'K para buscar' repete o atalho já mostrado na busca do topo. Telas: /security, /master-api, /admin/telemetria.
* Usuário percebe: Clico em Segurança e abre uma tela com outro nome, em inglês.
* Evidência: captura `telas/dados/_security_1920_inteira.png, _master-api_1366.png e _admin_telemetria_1366.png, cabeçalho`; código `src/pages/SecurityDashboard.tsx:100`, `src/pages/SecurityDashboard.tsx:108`, `src/pages/SecurityDashboard.tsx:114-116`, `src/pages/MasterAPIPage.tsx:69`, `src/pages/AdminTelemetriaPage.tsx:250-251`, `src/pages/AdminTelemetriaPage.test.tsx:115`.
* Mudança: SecurityDashboard: 100 'Cyber Resilience' para 'Segurança'; 108 para 'Acessos, dispositivos, alertas e bloqueios do sistema'; remover a Badge 114-116 e a importação de Command. MasterAPIPage:69: 'Master API Hub' para 'API Mestre'. AdminTelemetriaPage:250: 'Infraestrutura & Qualidade' para 'Telemetria'; 251: 'Desempenho do banco, das telas e erros registrados'. AdminTelemetriaPage.test.tsx:115: trocar o texto esperado para 'Desempenho do banco, das telas e erros registrados'.
* Arquivos: `src/pages/SecurityDashboard.tsx`, `src/pages/MasterAPIPage.tsx`, `src/pages/AdminTelemetriaPage.tsx`, `src/pages/AdminTelemetriaPage.test.tsx`.
* Aceite: grep -n 'Cyber Resilience\|Master API Hub\|Infraestrutura & Qualidade' nos 3 arquivos de página não retorna nada; o título de cada tela é igual ao item do menu; npx vitest run src/pages/AdminTelemetriaPage.test.tsx passa.
* Impacto: M · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

### E182 — Rótulos em inglês misturados às telas em português
* Onda: 9 Responsivo, textos e formatos
* Tipo: Padronização
* Problema: Pelo menos 18 rótulos fixos em inglês visíveis nas capturas, além de 'MANUTENCAO' sem acento em /executive e de 'Backlog de Ordens' em /bi. Telas: /oee, /kpis, /executive, /bi, /abc-costing, /spc.
* Usuário percebe: Partes da tela aparecem em inglês no meio do português.
* Evidência: captura `telas/dados/_oee_1366_inteira.png (quadros dos studios); _bi_1366_inteira.png (legendas dos 5 cartões); _abc-costing_1366_inteira.png (consultor financeiro); _executive_1366_inteira.png ('North Star Metric')`; código `src/features/analytics/components/oee/StudioHealthMonitor.tsx:63`, `src/features/analytics/components/oee/StudioHealthMonitor.tsx:99`, `src/features/analytics/components/oee/StudioEfficiencyGrid.tsx:44`, `src/features/analytics/components/oee/OEEOverviewTab.tsx:125`, `src/features/analytics/components/oee/OEEHeatmap.tsx:148`, `src/features/analytics/components/bi/executive/KPIOverviewTab.tsx:296`, `src/features/analytics/components/executive/ExecutiveNorthStar.tsx:30`, `src/features/analytics/components/executive/ExecutiveNorthStar.tsx:81`, `src/components/autonomous/AutonomousEventLog.tsx:147`, `src/features/analytics/components/bi/FuturisticBI.tsx:200`, `src/features/analytics/components/bi/FuturisticBI.tsx:210`, `src/features/analytics/components/bi/FuturisticBI.tsx:231`, `src/features/analytics/components/bi/BIAIInsights.tsx:208`, `src/components/abc/AIFinancialAdvisor.tsx:80`, `src/components/abc/AIFinancialAdvisor.tsx:82`, `src/components/abc/AIFinancialAdvisor.tsx:110`, `src/pages/SPCDashboard.tsx:197`.
* Mudança: StudioHealthMonitor: 'Consumables / Wear' -> 'Consumíveis / desgaste'; 'Recommended maintenance in 48h' -> 'Manutenção recomendada em 48h'. StudioEfficiencyGrid: 'World Class'/'Excellent'/'In Progress' -> 'Classe mundial'/'Excelente'/'Em evolução'. OEEOverviewTab:125: exibir {({availability:'disponibilidade',performance:'performance',quality:'qualidade'} as Record<string,string>)[alert.type] ?? alert.type}. OEEHeatmap: 'Scroll horizontal para ver histórico completo' -> 'Role para o lado para ver o histórico completo'. KPIOverviewTab: 'LIVE TRACKING' -> 'TEMPO REAL'; '(AI Insights)' -> '(IA)'; 'PREDICTIVE' -> 'PREVISÃO'. ExecutiveNorthStar: 'North Star Metric' -> 'Indicador principal'; 'AI Operational Insights' -> 'Análises operacionais da IA'. AutonomousEventLog:147: {evento.tipo === 'manutencao' ? 'manutenção' : evento.tipo}. FuturisticBI: 'Backlog de Ordens' -> 'Ordens na fila'; 'Live Status' -> 'Em andamento agora'; 'Quality Yield' -> 'Perdas no período'. BIAIInsights: 'Neural Analytics 4.0' -> 'Análise por IA'. AIFinancialAdvisor: 'AI Financial Advisor' -> 'Consultor financeiro IA'; 'Live Data' -> 'Dados atuais'; 'Budget Utilization' -> 'Uso do orçamento'. SPC: 'Statistical Process Control (SPC)' -> 'Controle Estatístico de Processo (CEP)'.
* Arquivos: `src/features/analytics/components/oee/StudioHealthMonitor.tsx`, `src/features/analytics/components/oee/StudioEfficiencyGrid.tsx`, `src/features/analytics/components/oee/OEEOverviewTab.tsx`, `src/features/analytics/components/oee/OEEHeatmap.tsx`, `src/features/analytics/components/bi/executive/KPIOverviewTab.tsx`, `src/features/analytics/components/executive/ExecutiveNorthStar.tsx`, `src/components/autonomous/AutonomousEventLog.tsx`, `src/features/analytics/components/bi/FuturisticBI.tsx`, `src/features/analytics/components/bi/BIAIInsights.tsx`, `src/components/abc/AIFinancialAdvisor.tsx`, `src/pages/SPCDashboard.tsx`.
* Aceite: grep -rnE 'Recommended maintenance|Consumables / Wear|LIVE TRACKING|North Star Metric|AI Operational|Live Status|Quality Yield|Financial Advisor|Budget Utilization|Statistical Process Control' nos arquivos citados não retorna texto exibido (comentário e import não contam). Nenhum teste atual busca esses textos.
* Impacto: M · Esforço: M · Risco: B
* Depende de: —
* Status: [ ]

### E183 — Cards de números do Dashboard ilegíveis no celular ("JOBS N...", "0...")
* Onda: 9 Responsivo, textos e formatos
* Tipo: Correção
* Problema: Em 375px cada card tem ≈166px; tirando o respiro, o ícone de 48px e o vão de 16px, sobram 52px para um título que precisa de 76px. Os títulos viram "JOBS N..." e o subtítulo vira "0..." (33px para 77px). Telas: /.
* Usuário percebe: No celular não dá para saber o que cada número do painel significa.
* Evidência: captura `dados/__375_inteira.png, grade de 4 números`; código `src/components/dashboard/StatsCard.tsx:104`, `src/components/dashboard/StatsCard.tsx:106`, `src/components/dashboard/StatsCard.tsx:112`, `src/components/dashboard/StatsCard.tsx:115`.
* Mudança: Linha 104: "flex items-center gap-4 relative z-10" -> "flex items-center gap-2 sm:gap-4 relative z-10". Ícone: 'w-12 h-12 rounded-2xl ...' -> 'w-8 h-8 rounded-xl sm:w-12 sm:h-12 sm:rounded-2xl ...'. Título: "truncate uppercase" -> "line-clamp-2 sm:line-clamp-1 uppercase". Linha do valor: "flex items-baseline gap-2" -> "flex flex-wrap items-baseline gap-x-2". Depende da remoção do p-6 de .glass-card.
* Arquivos: `src/components/dashboard/StatsCard.tsx`.
* Aceite: Em 375px os 4 títulos (ex.: "Jobs na Fila", "Jobs em Produção") e os subtítulos aparecem inteiros.
* Impacto: A · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

### E184 — Passagem de Turno: abas cortadas e filtros soltos no celular
* Onda: 9 Responsivo, textos e formatos
* Tipo: Correção
* Problema: Em 375px a barra com 5 abas ultrapassa a borda direita e não rola: as últimas ficam inacessíveis. Os filtros têm 180px fixos, um por linha, com ≈80px vazios à direita. O card de filtros tem 16px em cima e 24px embaixo. Telas: /shift-handover.
* Usuário percebe: No celular não consigo chegar nas últimas abas e os filtros ficam pequenos e soltos.
* Evidência: captura `dados/_shift-handover_375_inteira.png, barra de abas e bloco "Filtros"`; código `src/pages/ShiftHandoverPage.tsx:229`, `src/pages/ShiftHandoverPage.tsx:258`, `src/pages/ShiftHandoverPage.tsx:268`, `src/pages/ShiftHandoverPage.tsx:271`, `src/pages/ShiftHandoverPage.tsx:282`.
* Mudança: Linha 229: <TabsList> -> <TabsList className="w-full justify-start overflow-x-auto scrollbar-hide sm:w-auto">. Linha 258: "pt-4" -> "p-4". Linha 268: "w-auto" -> "w-full sm:w-auto". Linhas 271 e 282: "w-[180px]" -> "w-full sm:w-[180px]" (a linha 442 tem a mesma classe e não muda).
* Arquivos: `src/pages/ShiftHandoverPage.tsx`.
* Aceite: Em 375px a barra de abas não passa da borda direita do conteúdo e rola até "Templates"; data e seletores ocupam a largura do card.
* Impacto: A · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

### E185 — /operator-productivity: códigos '\u00ed' aparecendo no texto
* Onda: 9 Responsivo, textos e formatos
* Tipo: Correção
* Problema: Três textos do quadro 'Leitura da equipe' trazem o código do acento em vez da letra: 'per\u00edodo selecionado', 'conclu\u00eddo no per\u00edodo, ent\u00e3o n\u00e3o h\u00e1' e 'Efici\u00eancia m\u00e9dia'. São 8 códigos no arquivo. Telas: /operator-productivity.
* Usuário percebe: Aparecem letras e números estranhos no meio das palavras com acento.
* Evidência: captura `telas/dados/_operator-productivity_1366_inteira.png, quadro 'Leitura da equipe'`; código `src/components/operators/AIWorkforceAdvisor.tsx:47`, `src/components/operators/AIWorkforceAdvisor.tsx:54`, `src/components/operators/AIWorkforceAdvisor.tsx:79`.
* Mudança: Linha 47: 'per\u00edodo' -> 'período'. Linha 54: 'Nenhum job concluído no período, então não há leitura para fazer. Escolha outro intervalo acima.'. Linha 79: 'Eficiência média: {pct(media)}'.
* Arquivos: `src/components/operators/AIWorkforceAdvisor.tsx`.
* Aceite: grep -n '\\u00' src/components/operators/AIWorkforceAdvisor.tsx não retorna nada nas linhas 47, 54 e 79; a tela mostra 'Eficiência média'.
* Impacto: A · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

### E186 — Cabeçalho não quebra no celular: botões e filtros cortados
* Onda: 9 Responsivo, textos e formatos
* Tipo: Correção
* Problema: Título e ações ficam na mesma linha em 375. /spc: título em 4 linhas e '+ Novo Parâmetro' fora da tela. /ml-predictions: 'Gerar Previsões' cortado. /operator-history: filtro de período mostra só 'Últi'. /operator-productivity: 'Exportar PDF' e 'Nova Meta' com cerca de 28px, exibindo 'por' e 'lova'. Telas: /spc, /ml-predictions, /operator-history, /operator-productivity.
* Usuário percebe: No celular, botões e filtros do topo ficam cortados ou fora da tela.
* Evidência: captura `telas/dados/_spc_375_inteira.png, _ml-predictions_375_inteira.png, _operator-history_375_inteira.png e _operator-productivity_375_inteira.png, topo`; código `src/pages/SPCDashboard.tsx:193`, `src/pages/SPCDashboard.tsx:201`, `src/pages/MLPredictionsDashboard.tsx:90`, `src/pages/OperatorHistoryPage.tsx:196`, `src/pages/OperatorHistoryPage.tsx:205`, `src/pages/OperatorProductivityPage.tsx:118`.
* Mudança: SPC:193, ML:90 e OperatorHistory:196: 'flex items-center justify-between' -> 'flex flex-col sm:flex-row sm:items-center justify-between gap-4'. SPC:201: 'flex gap-3' -> 'flex flex-wrap gap-3'. OperatorHistory:205: 'flex gap-2' -> 'flex flex-wrap gap-2'. OperatorProductivity:118: 'flex items-center gap-3' -> 'flex flex-wrap items-center gap-3'.
* Arquivos: `src/pages/SPCDashboard.tsx`, `src/pages/MLPredictionsDashboard.tsx`, `src/pages/OperatorHistoryPage.tsx`, `src/pages/OperatorProductivityPage.tsx`.
* Aceite: Em 375, a borda direita de todo botão e seletor do cabeçalho é <= 359px e os textos dos botões aparecem inteiros.
* Impacto: A · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

### E187 — Máquinas: indicadores com uma letra e filtro espremido no celular
* Onda: 9 Responsivo, textos e formatos
* Tipo: Correção
* Problema: Em 375px os nomes dos 4 indicadores têm 10px de largura (precisam de 72 a 95px) e viram "F.", "O.", "D.", "C."; o campo de filtro fica com 78px ("Filtr"); os cartões de máquina e "SELECIONAR GRUPO" são cortados à direita. Em 1366px e 1920px o texto do filtro também aparece cortado ("Filtrar por código ou"), porque o grupo tem limite de 448px. Telas: /machines.
* Usuário percebe: No celular não dá para saber o que cada número significa nem ler o que digita no filtro.
* Evidência: captura `_machines_375_inteira.png, indicadores e filtro; _machines_1920.png, filtro (x 1540, y 392)`; código `src/components/machines/MachineStatsCards.tsx:18`, `src/components/machines/MachineStatsCards.tsx:19`, `src/pages/MachinesPage.tsx:260`, `src/pages/MachinesPage.tsx:261`, `src/components/machines/MachinesByTechniqueList.tsx:48`.
* Mudança: MachineStatsCards.tsx linhas 18/32/46/62: `CardContent pt-6` -> `p-4 sm:p-6`; linhas 19/33/47/63: `flex items-center gap-4` -> `flex flex-col items-start gap-2 sm:flex-row sm:items-center sm:gap-4`. MachinesPage.tsx:260: `flex items-center gap-2 flex-1 md:max-w-md` -> `flex flex-wrap items-center gap-2 flex-1 md:max-w-xl`; :261: `relative flex-1` -> `relative flex-1 min-w-[240px]`. MachinesByTechniqueList.tsx:48: acrescentar `flex-wrap gap-2`. Depende da correção da margem em dobro dos cards.
* Arquivos: `src/components/machines/MachineStatsCards.tsx`, `src/pages/MachinesPage.tsx`, `src/components/machines/MachinesByTechniqueList.tsx`.
* Aceite: Em 375px leem-se por inteiro "Frota Total", "Operacionais", "Disponibilidade" e "Críticas", e o filtro tem ao menos 240px; em 1366px o texto "Filtrar por código ou nome..." aparece inteiro.
* Impacto: A · Esforço: P · Risco: B
* Depende de: E090
* Status: [ ]

### E188 — Documentos: itens cortados à direita e lista presa numa janela de 400px
* Onda: 9 Responsivo, textos e formatos
* Tipo: Correção
* Problema: Em 375px a etiqueta aparece como "Penden", tamanho e data saem da área visível e as ações ficam fora do cartão. A lista tem altura fixa de 400px com rolagem própria: o 5o item fica escondido mesmo com espaço livre na página em 1366px. Telas: /documents.
* Usuário percebe: No celular a situação do documento aparece cortada e parte da lista fica escondida.
* Evidência: captura `_documents_375_inteira.png, itens (y 606-998), borda direita x 310`; código `src/components/documents/DocumentsList.tsx:238`, `src/components/documents/DocumentsList.tsx:243`, `src/components/documents/DocumentsList.tsx:248`, `src/components/documents/DocumentsList.tsx:252`.
* Mudança: Linha 238: remover `<ScrollArea className="h-[400px]">` (e o fechamento), deixando só o `<div className="space-y-2">` e retirando o import se ficar sem uso. Linha 243: `flex items-center gap-4 p-4` -> `flex flex-wrap items-center gap-3 p-3 sm:flex-nowrap sm:gap-4 sm:p-4`. Linha 248: `flex items-center gap-2` -> `flex flex-wrap items-center gap-2`. Linha 252: `flex items-center gap-3` -> `flex flex-wrap items-center gap-x-3 gap-y-0`.
* Arquivos: `src/components/documents/DocumentsList.tsx`.
* Aceite: Em 375px leem-se por inteiro "Pendente", tamanho e data; em 1366px os 5 documentos aparecem sem rolagem interna.
* Impacto: A · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

### E189 — Configurações no celular: cartões de Turnos e Preço passam da borda da tela
* Onda: 9 Responsivo, textos e formatos
* Tipo: Correção
* Problema: Em 375 os cartões 'Turnos de produção' e 'Preço por peça' ultrapassam a borda direita. Início e Fim ficam um embaixo do outro com 112px de largura, deixando mais da metade da linha vazia. Telas: /settings.
* Usuário percebe: No celular os cartões de turno e preço aparecem cortados do lado direito.
* Evidência: captura `telas/dados/_settings_375_inteira.png, cartões 'Turnos de produção' e 'Preço por peça'`; código `src/components/settings/SettingsGeneralTab.tsx:224`, `src/components/settings/ShiftScheduleCard.tsx:86`, `src/components/settings/ShiftScheduleCard.tsx:97`, `src/components/settings/ShiftScheduleCard.tsx:107`, `src/components/settings/ShiftScheduleCard.tsx:114`.
* Mudança: SettingsGeneralTab:224: incluir 'grid-cols-1' (sem ele a coluna cresce com o conteúdo). ShiftScheduleCard:86: 'grid grid-cols-1 md:grid-cols-[1fr_auto_auto] items-end gap-3' para 'grid grid-cols-2 md:grid-cols-[1fr_auto_auto] items-end gap-3', com o bloco do nome do turno em 'col-span-2 md:col-span-1'. 97 e 107: 'w-28' para 'w-full md:w-28'. 114: 'flex gap-2' para 'flex flex-wrap gap-2'.
* Arquivos: `src/components/settings/SettingsGeneralTab.tsx`, `src/components/settings/ShiftScheduleCard.tsx`.
* Aceite: Em 375, borda direita dos dois cartões <= 359px; Início e Fim na mesma linha, com larguras iguais.
* Impacto: A · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

### E190 — /report-builder: nomes de coluna em inglês e datas em formato técnico
* Onda: 9 Responsivo, textos e formatos
* Tipo: Padronização
* Problema: As colunas são exibidas com o nome do banco sem o sublinhado: 'ORDER NUMBER', 'PRODUCED QUANTITY', 'LOST PIECES', 'CREATED AT'. São 9 opções em Ordens, repetidas no cabeçalho da prévia. As datas saem no formato técnico. Em 375 'PRODUCED QUANTITY' passa da borda e o selo '9 SELECIONADAS' sai do quadro. Telas: /report-builder.
* Usuário percebe: As opções do relatório aparecem em inglês e com data em formato de programador.
* Evidência: captura `telas/dados/_report-builder_1366_inteira.png, 'Configuração de Colunas' e tabela de prévia; _report-builder_375_inteira.png, mesmo quadro`; código `src/lib/reportBuilder.ts:14`, `src/components/reports/ReportConfigPanel.tsx:34`, `src/components/reports/ReportConfigPanel.tsx:69`, `src/components/reports/ReportConfigPanel.tsx:106`, `src/components/reports/ReportConfigPanel.tsx:115`.
* Mudança: Criar em src/lib/reportBuilder.ts COLUMN_LABELS: id 'Código interno', order_number 'Nº da OS', client 'Cliente', product 'Produto', status 'Situação', quantity 'Quantidade', produced_quantity 'Produzidas', lost_pieces 'Perdidas', created_at 'Criado em', code 'Código', name 'Nome', technique_id 'Técnica', is_active 'Ativa', full_name 'Nome completo', phone 'Telefone', avatar_url 'Foto', category 'Categoria', current_stock 'Estoque atual', unit 'Unidade', min_stock_level 'Estoque mínimo', machine_id 'Máquina', maintenance_type_id 'Tipo de manutenção', started_at 'Início', completed_at 'Conclusão'. Usar COLUMN_LABELS[col] ?? col.replace(/_/g, ' ') nas linhas 69 e 106 do ReportConfigPanel. Na linha 115, coluna terminada em '_at' com valor preenchido passa por format(parseISO(valor), 'dd/MM/yyyy HH:mm'); valor nulo mostra '-'. Linha 34: 'flex items-center justify-between' -> 'flex flex-wrap items-center justify-between gap-2'.
* Arquivos: `src/lib/reportBuilder.ts`, `src/components/reports/ReportConfigPanel.tsx`.
* Aceite: Em 1366 e 375, os quadros 'Configuração de Colunas' e 'Pré-visualização' não exibem 'ORDER NUMBER' nem data no formato 'AAAA-MM-DDT'; o selo de contagem fica dentro do quadro em 375. O painel 'Relatórios prontos' não entra neste critério.
* Impacto: A · Esforço: M · Risco: B
* Depende de: —
* Status: [ ]

### E191 — Botões cortados e textos colados no celular em cabeçalhos e linhas
* Onda: 9 Responsivo, textos e formatos
* Tipo: Correção
* Problema: Em 375, texto e botão disputam a mesma linha sem quebra: 'Novo Mapeamento' e 'Atualizar' cortados (Bitrix24), 'Verificar' cortado (Auditoria), 'Refazer tour' cortado e descrição a 0px da chave liga/desliga (Configurações), 'Abrir no OpenAPI' além do conteúdo (API) e botões 7d/30d/90d além da margem do cartão (Monitoramento). Telas: /integrations/bitrix24, /audit, /settings, /master-api, /admin/monitoring.
* Usuário percebe: No celular vários botões aparecem com o texto cortado.
* Evidência: captura `telas/dados/_integrations_bitrix24_375.png (topo), _audit_375.png (cartão da cadeia), _settings_375_inteira.png (linha 'Tour de boas-vindas'), _master-api_375_inteira.png (cartão de endpoints), _admin_monitoring_375_inteira.png (cartões 'Tendência' e 'Degradação')`; código `src/pages/Bitrix24ConfigPage.tsx:140`, `src/pages/Bitrix24ConfigPage.tsx:161`, `src/components/integrations/Bitrix24SyncPanel.tsx:116`, `src/features/admin/components/audit/AuditChainStatus.tsx:19-49`, `src/components/settings/SettingsGeneralTab.tsx:85-160`, `src/pages/MasterAPIPage.tsx:146-162`, `src/features/admin/components/monitoring/CronHealthHistoryCard.tsx:39-43`, `src/features/admin/components/monitoring/CronP95TrendCard.tsx:43-47`.
* Mudança: Cabeçalhos (Bitrix24ConfigPage 140 e 161, Bitrix24SyncPanel 116): 'flex items-center justify-between' para 'flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between'. AuditChainStatus: contêiner 'p-4 flex items-center justify-between gap-4' para 'p-4 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between' e botão 'shrink-0'. SettingsGeneralTab 85, 95, 103, 116, 131 e 146: acrescentar 'gap-4', bloco de texto 'min-w-0 flex-1', Switch/botão 'shrink-0'. MasterAPIPage 146, CronHealthHistoryCard 39 e CronP95TrendCard 43: 'flex flex-row items-center justify-between' para 'flex flex-row flex-wrap items-center justify-between gap-2'; grupo de períodos (43 e 47) 'flex gap-1' para 'flex shrink-0 gap-1'.
* Arquivos: `src/pages/Bitrix24ConfigPage.tsx`, `src/components/integrations/Bitrix24SyncPanel.tsx`, `src/features/admin/components/audit/AuditChainStatus.tsx`, `src/components/settings/SettingsGeneralTab.tsx`, `src/pages/MasterAPIPage.tsx`, `src/features/admin/components/monitoring/CronHealthHistoryCard.tsx`, `src/features/admin/components/monitoring/CronP95TrendCard.tsx`.
* Aceite: Em 375, scrollWidth = clientWidth em todos os botões citados e borda direita <= borda interna do cartão; distância texto-chave >= 16px em /settings.
* Impacto: A · Esforço: M · Risco: B
* Depende de: —
* Status: [ ]

### E192 — /spc no celular: descrição do alerta com uma palavra por linha
* Onda: 9 Responsivo, textos e formatos
* Tipo: Correção
* Problema: A tabela de alertas tem 5 colunas sem largura mínima: em 375 a coluna 'Descrição' fica com cerca de uma palavra por linha e cada alerta chega a cerca de 230px de altura. Telas: /spc.
* Usuário percebe: No celular, a descrição do alerta vira uma tira comprida e difícil de ler.
* Evidência: captura `telas/dados/_spc_375_inteira.png, tabela de alertas no fim`; código `src/pages/SPCDashboard.tsx:492`, `src/pages/SPCDashboard.tsx:498`.
* Mudança: Linha 498: <TableCell> -> <TableCell className="min-w-[240px]">. Linha 499 (data): acrescentar className="whitespace-nowrap". A tabela passa a rolar dentro do próprio quadro.
* Arquivos: `src/pages/SPCDashboard.tsx`.
* Aceite: Em 375, a coluna Descrição mede >= 240px, cada linha tem no máximo 120px e a página não ganha rolagem horizontal.
* Impacto: M · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

### E193 — TPM: duas abas diferentes com o mesmo nome e números sem a cor do indicador
* Onda: 9 Responsivo, textos e formatos
* Tipo: Correção
* Problema: Entre as 10 abas há duas chamadas "Autônoma". E 4 dos 5 indicadores (Vence Hoje, Próximos 7 dias, Atrasadas, Concluídas) têm cor definida, mas saem brancos porque `text-title` vence a cor. Telas: /tpm.
* Usuário percebe: Duas abas têm o mesmo nome e não dá para saber qual abrir; os números perdem a cor de alerta.
* Evidência: captura `_tpm_1366_inteira.png, barra de abas e faixa de indicadores`; código `src/pages/TPMDashboard.tsx:356`, `src/pages/TPMDashboard.tsx:381`, `src/pages/TPMDashboard.tsx:283`, `src/pages/TPMDashboard.tsx:297`, `src/pages/TPMDashboard.tsx:311`, `src/pages/TPMDashboard.tsx:325`, `src/pages/TPMDashboard.tsx:339`.
* Mudança: Linha 381: texto `Autônoma` -> `Abnormalidades` (a aba da linha 356 mantém "Autônoma"). Linhas 283, 297, 311, 325 e 339: `text-2xl font-bold text-title` -> `text-2xl font-bold font-display`, mantendo a classe de cor já existente.
* Arquivos: `src/pages/TPMDashboard.tsx`.
* Aceite: Nenhum nome repetido na barra de abas; em 1366px "Vence Hoje" sai azul, "Próximos 7 dias" amarelo e "Concluídas" verde, todos com 24px.
* Impacto: M · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

### E194 — Energia: "A??es", legenda em inglês e nome de arquivo de código no texto
* Onda: 9 Responsivo, textos e formatos
* Tipo: Correção
* Problema: A tabela Metas Vigentes traz a coluna "A??es". A legenda do gráfico mostra a chave interna "consumption" e a segunda série ("cost") sai em cor quase igual ao fundo, invisível. O texto de Pegada de Carbono cita "useEnergy.ts" para o usuário. Telas: /energy.
* Usuário percebe: Aparecem palavras quebradas, em inglês e até nome de arquivo do sistema.
* Evidência: captura `_energy_1920_inteira.png: cabeçalho de Metas Vigentes à direita; legenda sob o gráfico; card Pegada de Carbono do Assistente`; código `src/pages/EnergyDashboard.tsx:382`, `src/pages/EnergyDashboard.tsx:244`, `src/features/analytics/components/energy/EnergyChartTabs.tsx:61`, `src/features/analytics/components/energy/EnergyChartTabs.tsx:64`, `src/features/analytics/components/energy/EnergyChartTabs.tsx:65`, `src/features/analytics/components/energy/AIEnergyAdvisor.tsx:51`.
* Mudança: EnergyDashboard.tsx:382: `A??es` -> `Ações`; :244: `Salvar Alteracoes` -> `Salvar Alterações`. EnergyChartTabs.tsx:64: acrescentar `name="Consumo (kWh)"`; :65: acrescentar `name="Custo (R$)"` e `stroke="hsl(var(--accent))"` -> `stroke="hsl(var(--success))"`; :51 e :52: `--accent` -> `--success`; :61: comparar `name === 'Consumo (kWh)'` nos dois pontos em que hoje compara `'consumption'`. AIEnergyAdvisor.tsx:51: remover `, useEnergy.ts`.
* Arquivos: `src/pages/EnergyDashboard.tsx`, `src/features/analytics/components/energy/EnergyChartTabs.tsx`, `src/features/analytics/components/energy/AIEnergyAdvisor.tsx`.
* Aceite: `grep -rnF 'A??es' src` e `grep -rn 'kg CO2/kWh, useEnergy.ts' src` sem resultado; a legenda mostra "Consumo (kWh)" e "Custo (R$)" legíveis em 1366px.
* Impacto: M · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

### E195 — Base de Conhecimento: filtros que só mostram "Todas..." e "Todos..."
* Onda: 9 Responsivo, textos e formatos
* Tipo: Ajuste
* Problema: Dois filtros dividem 222px e ficam com 107px cada: o texto corta em "Todas..." e "Todos...", sem dizer o que filtram. A lista abaixo começa em x=353 e os campos em x=361: 8px desalinhados. Telas: /knowledge.
* Usuário percebe: Não dá para saber para que serve cada filtro sem abrir.
* Evidência: captura `_knowledge_1366.png, x 361-583, y 512 e linha FAVORITOS (y 610)`; código `src/components/knowledge/KnowledgeSheetList.tsx:105`, `src/components/knowledge/KnowledgeSheetList.tsx:107`, `src/components/knowledge/KnowledgeSheetList.tsx:118`, `src/components/knowledge/KnowledgeSheetList.tsx:143`.
* Mudança: Linha 105: `flex gap-2` -> `grid grid-cols-1 gap-2`. Linhas 107 e 118: `flex-1` -> `w-full`. Linha 143: `h-full px-4 pb-4` -> `h-full px-6 pb-6`.
* Arquivos: `src/components/knowledge/KnowledgeSheetList.tsx`.
* Aceite: Em 1366px os três filtros mostram o texto completo e campos e itens da lista começam na mesma posição horizontal (até 1px).
* Impacto: M · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

### E196 — Telemetria: período escolhido aparece cortado ('Últimas...')
* Onda: 9 Responsivo, textos e formatos
* Tipo: Ajuste
* Problema: O seletor de período tem 140px e mostra só 'Últimas...', escondendo a quantidade de horas, mesmo em 1920 com espaço livre ao lado. Telas: /admin/telemetria.
* Usuário percebe: Não dá para saber qual período está selecionado sem abrir a lista.
* Evidência: captura `telas/dados/_admin_telemetria_1920_inteira.png, canto superior direito do cabeçalho`; código `src/pages/AdminTelemetriaPage.tsx:256`.
* Mudança: Linha 256: 'w-[140px] h-9' para 'w-[184px] h-9'.
* Arquivos: `src/pages/AdminTelemetriaPage.tsx`.
* Aceite: Em 1366, o texto do período aparece inteiro (scrollWidth <= clientWidth do span) para todas as opções.
* Impacto: M · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

### E197 — Monitoramento: datas do gráfico com o mês antes do dia
* Onda: 9 Responsivo, textos e formatos
* Tipo: Correção
* Problema: O eixo do gráfico mostra '12/23 04:00' (mês/dia), padrão americano, nas 9 marcas do eixo. Telas: /admin/monitoring.
* Usuário percebe: A data do gráfico está invertida.
* Evidência: captura `telas/vazio/_admin_monitoring_1366_inteira.png, eixo do cartão 'Timeline por hora'`; código `src/features/admin/hooks/useMonitoringData.ts:101`, `src/features/admin/hooks/useMonitoringData.ts:105`.
* Mudança: Nas linhas 101 e 105, "MM/dd HH:00" para "dd/MM HH:00" (as duas juntas, porque servem de chave de agrupamento).
* Arquivos: `src/features/admin/hooks/useMonitoringData.ts`.
* Aceite: grep -c '"MM/dd HH' src/features/admin/hooks/useMonitoringData.ts = 0; npx vitest run src/features/admin/hooks/useMonitoringData.test.ts passa; o eixo mostra '23/12 04:00'.
* Impacto: M · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

### E198 — /gamification no celular: 2º e 3º lugar do pódio cortados
* Onda: 9 Responsivo, textos e formatos
* Tipo: Correção
* Problema: As três colunas têm largura fixa: nomes de até 100 + 120 + 100px mais dois espaços de 16px somam 352px, para cerca de 213px úteis em 375. O excesso é cortado dos dois lados. Telas: /gamification.
* Usuário percebe: No celular, o segundo e o terceiro colocados aparecem pela metade.
* Evidência: captura `telas/dados/_gamification_375_inteira.png, quadro 'Pódio'`; código `src/pages/GamificationPage.tsx:366`, `src/pages/GamificationPage.tsx:374`, `src/pages/GamificationPage.tsx:393`, `src/pages/GamificationPage.tsx:411`.
* Mudança: Linha 366: 'gap-4 sm:gap-8' -> 'gap-2 sm:gap-8'. Linhas 374 e 411: 'max-w-[100px]' -> 'max-w-[72px] sm:max-w-[100px]'. Linha 393: 'max-w-[120px]' -> 'max-w-[84px] sm:max-w-[120px]'. Linhas 379 e 416: 'w-20 sm:w-24' -> 'w-[72px] sm:w-24'. Linha 398: 'w-24 sm:w-28' -> 'w-[84px] sm:w-28'. Total: 244px; cabe nos 261px que sobram depois de corrigido o recuo dobrado.
* Arquivos: `src/pages/GamificationPage.tsx`.
* Aceite: Em 375, os três pedestais ficam inteiros dentro do quadro. Depende do achado do recuo dobrado.
* Impacto: A · Esforço: P · Risco: B
* Depende de: E090
* Status: [ ]

### E199 — /operator-history no celular: textos da linha do tempo cortados e hora invisível
* Onda: 9 Responsivo, textos e formatos
* Tipo: Correção
* Problema: A área de rolagem cria um contêiner interno em formato de tabela que cresce com o conteúdo e ignora o corte com reticências. Em 375, produto, operador e detalhes são cortados à direita e o horário fica fora da área visível. Telas: /operator-history.
* Usuário percebe: No celular, não dá para ver a hora de cada ação e os textos somem à direita.
* Evidência: captura `telas/dados/_operator-history_375_inteira.png, linha do tempo`; código `src/pages/OperatorHistoryPage.tsx:261`, `src/pages/OperatorHistoryPage.tsx:281`, `src/pages/OperatorHistoryPage.tsx:282`, `src/pages/OperatorHistoryPage.tsx:285`.
* Mudança: Linha 261: 'h-[600px] pr-4' -> 'h-[600px] pr-4 [&>[data-radix-scroll-area-viewport]>div]:!block'. Linha 281: acrescentar 'min-w-0' à div 'flex items-center gap-2 mt-1'. Linha 282: acrescentar 'shrink-0' ao Badge.
* Arquivos: `src/pages/OperatorHistoryPage.tsx`.
* Aceite: Em 375, todo <time> da linha do tempo tem borda direita dentro do quadro e o viewport tem scrollWidth <= clientWidth.
* Impacto: A · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

### E200 — Energia: ações do topo e botão Resolver cortados no celular
* Onda: 9 Responsivo, textos e formatos
* Tipo: Correção
* Problema: Em 375px a fileira de botões do topo não quebra e "Nova Leitura" sai da tela; nos alertas o botão aparece como "Resol" e a mensagem fica com 78px. Em 1366px a etiqueta "K para buscar" quebra em 2 linhas. Telas: /energy.
* Usuário percebe: No celular não dá para registrar leitura nem resolver um alerta direito.
* Evidência: captura `_energy_375_inteira.png, topo e lista Alertas de Energia`; código `src/pages/EnergyDashboard.tsx:198`, `src/features/analytics/components/energy/EnergyAlertsPanel.tsx:66`, `src/features/analytics/components/energy/EnergyAlertsPanel.tsx:77`.
* Mudança: EnergyDashboard.tsx:198: `flex items-center gap-2` -> `flex flex-wrap items-center gap-2`. EnergyAlertsPanel.tsx:66: `flex items-center justify-between gap-3` -> `flex flex-col sm:flex-row sm:items-center justify-between gap-3`; :77: `text-sm font-medium truncate` -> `text-sm font-medium line-clamp-2`.
* Arquivos: `src/pages/EnergyDashboard.tsx`, `src/features/analytics/components/energy/EnergyAlertsPanel.tsx`.
* Aceite: Em 375px "Nova Leitura" e "Resolver" aparecem inteiros dentro da tela.
* Impacto: A · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

### E201 — Simulador no celular: botão 'Limpar' fora da tela e título em 4 linhas
* Onda: 9 Responsivo, textos e formatos
* Tipo: Correção
* Problema: Em 375 o título fica numa coluna de ~94px e quebra em 4 linhas; 'Iniciar Simulação' aparece cortado e 'Limpar' fica fora da tela. A página soma 32px de margem aos 16px do quadro, sobrando 279px úteis. Telas: /simulation.
* Usuário percebe: No celular não dá para usar o botão Limpar.
* Evidência: captura `telas/dados/_simulation_375.png, cabeçalho da página`; código `src/pages/SimulationDashboard.tsx:71`, `src/pages/SimulationDashboard.tsx:82`, `src/pages/SimulationDashboard.tsx:87`.
* Mudança: 71: 'p-8 space-y-6 animate-fade-in' para 'space-y-6 animate-fade-in'. 82: 'flex items-center justify-between' para 'flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between'. 87: 'flex items-center gap-4' para 'flex flex-wrap items-center gap-3'.
* Arquivos: `src/pages/SimulationDashboard.tsx`.
* Aceite: Em 375, borda direita de 'Iniciar Simulação' e 'Limpar' <= 359px e título em no máximo 2 linhas.
* Impacto: A · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

### E202 — Rastreio público no celular: título pequeno, texto dos campos cortado e botão antes do segundo campo
* Onda: 9 Responsivo, textos e formatos
* Tipo: Ajuste
* Problema: O título tem 20px no celular e 48px no computador, porque text-title vence o text-4xl pedido. Em 375 os textos de ajuda aparecem cortados ('Ex: ORD-17917269', 'Código de verificação (4 ca'). O botão 'Rastrear' fica no primeiro campo, antes do código que também precisa ser preenchido. Telas: /track.
* Usuário percebe: No celular não consigo ler o que digitar, e o botão aparece antes do fim do formulário.
* Evidência: captura `shots/_track_375x812.png, título e os dois campos; shots/_track_1920x1080.png, botão ao lado do primeiro campo`; código `src/pages/PublicTrackingPage.tsx:177`, `src/pages/PublicTrackingPage.tsx:194`, `src/pages/PublicTrackingPage.tsx:199`, `src/pages/PublicTrackingPage.tsx:204`, `src/pages/PublicTrackingPage.tsx:210`.
* Mudança: 177: 'text-4xl sm:text-5xl text-title font-black tracking-tighter mb-4' para 'font-display text-3xl sm:text-4xl font-bold tracking-tight text-foreground mb-4'. 194 e 210: 'text-lg' para 'text-base placeholder:text-sm'; 210: acrescentar também 'placeholder:tracking-normal'. Mover o Button (199-201) para dentro da segunda caixa (204), depois do campo do código; 204: 'relative mt-3 flex p-1.5 ...' para 'relative mt-3 flex flex-col gap-2 p-1.5 sm:flex-row sm:gap-0 ...'; Button: 'h-12 px-8 ...' para 'h-12 w-full px-8 sm:w-auto ...'.
* Arquivos: `src/pages/PublicTrackingPage.tsx`.
* Aceite: Em 375, título com 30px, os dois textos de ajuda inteiros e o botão abaixo do segundo campo com largura total; ordem do Tab: pedido, código, Rastrear.
* Impacto: A · Esforço: P · Risco: B
* Depende de: —
* Status: [ ]

### E203 — Gêmeo Digital: mapa corta as máquinas no celular e sobrepõe os nomes das áreas
* Onda: 9 Responsivo, textos e formatos
* Tipo: Correção
* Problema: O mapa tem proporção fixa 2.2:1: em 375px fica com cerca de 140px de altura e corta as máquinas pela metade, com os nomes das duas áreas um por cima do outro. Em 1366px os nomes se encostam; em 1920px ficam a 9px do topo dos cards e metade inferior do mapa (y 608 a 898) fica vazia com 5 máquinas. Em 375px o segundo interruptor (Stress Térmico) sai da tela. Telas: /digital-twin.
* Usuário percebe: No celular as máquinas aparecem cortadas e um dos botões de visualização some.
* Evidência: captura `_digital-twin_375_inteira.png, barra de modos e mapa; _digital-twin_1920_inteira.png, y 380-898`; código `src/components/digital-twin/FactoryFloorMap.tsx:108`, `src/components/digital-twin/FactoryFloorMap.tsx:113`, `src/components/digital-twin/FactoryFloorMap.tsx:131`, `src/components/digital-twin/FactoryFloorMap.tsx:154`, `src/components/digital-twin/FactoryFloorMap.tsx:160`.
* Mudança: Linha 108: `flex items-center gap-4` -> `flex flex-wrap items-center gap-4`; linha 113: `flex items-center gap-6` -> `flex flex-wrap items-center gap-x-6 gap-y-3`. Linha 131: `aspect-[2.2/1]` e `p-8` -> `min-h-[320px]` e `px-4 pb-6 pt-12 md:px-8`. Linha 154: `absolute top-4 left-[35%] ... flex` -> `absolute top-4 right-4 ... hidden md:flex`. Linha 160: `gap-6 h-full overflow-y-auto pr-2` -> `gap-4 md:gap-6`.
* Arquivos: `src/components/digital-twin/FactoryFloorMap.tsx`.
* Aceite: Em 375px as 5 máquinas aparecem inteiras, sem rolagem interna, e os dois interruptores ficam visíveis; em 1366px há ao menos 40px entre os nomes das áreas e o mapa com 1 linha de máquinas tem até 340px de altura.
* Impacto: A · Esforço: M · Risco: M
* Depende de: —
* Status: [ ]

### E204 — Assistente Técnico: conversa inutilizável no celular
* Onda: 9 Responsivo, textos e formatos
* Tipo: Correção
* Problema: Em 375px a lista de conversas ocupa 320px fixos e a área de conversa fica com cerca de 20px na borda direita: não dá para ler nem escrever. A fileira do topo não quebra e "Ocultar Telemetria" sai da tela. Telas: /assistant.
* Usuário percebe: No celular só aparece a lista; não é possível conversar com o assistente.
* Evidência: captura `_assistant_375.png, painel (x 18-337) e faixa à direita (x 338-358); botões em y 229`; código `src/components/technical-assistant/ConversationSidebar.tsx:43`, `src/pages/TechnicalAssistantPage.tsx:191`, `src/pages/TechnicalAssistantPage.tsx:227`, `src/pages/TechnicalAssistantPage.tsx:239`, `src/pages/TechnicalAssistantPage.tsx:258`.
* Mudança: ConversationSidebar.tsx:43: `w-80 flex flex-col` -> `w-full md:w-80 md:shrink-0 flex flex-col`. TechnicalAssistantPage.tsx:239: envolver ConversationSidebar em `<div className={cn('w-full md:w-auto md:flex', selectedConversationId ? 'hidden' : 'flex')}>`. Linha 258: `flex-1 flex flex-col min-w-0` -> `cn('flex-1 flex-col min-w-0 md:flex', selectedConversationId ? 'flex' : 'hidden')`, com um botão antes de ChatArea: `<Button variant="ghost" size="sm" className="md:hidden self-start" onClick={() => setSelectedConversationId(null)}><ArrowLeft className="h-4 w-4" />Conversas</Button>`. Linha 191: `flex items-center justify-between mb-2` -> `flex flex-wrap items-center justify-between gap-2 mb-2`. Linha 227 (botão de telemetria, painel que só existe a partir de 1280px): acrescentar `hidden xl:inline-flex`.
* Arquivos: `src/pages/TechnicalAssistantPage.tsx`, `src/components/technical-assistant/ConversationSidebar.tsx`.
* Aceite: Em 375px, tocar numa conversa abre o chat com 343px de largura e "Conversas" volta à lista; em 1366px os três painéis continuam lado a lado.
* Impacto: A · Esforço: M · Risco: M
* Depende de: —
* Status: [ ]

### E077 — Forçar `pt-BR` nas contagens de peças do operador
* Onda: 9 Responsivo, textos e formatos
* Tipo: Correção
* Problema: `toLocaleString()` sem locale explícito em 6 componentes do fluxo do operador — pode exibir separador de milhar incorreto se o navegador não estiver em pt-BR.
* Usuário percebe: contagem de peças produzidas sempre com separador de milhar brasileiro (`1.234`), nunca `1,234`.
* Evidência: `src/components/operator/OperatorReadyJobCard.tsx:45`, `OperatorQuickHistory.tsx:43`, `OperatorProductionCard.tsx:56`, `ProductionRegistrationModal.tsx:237,420`, `ShiftSummaryCard.tsx:76`.
* Mudança: `toLocaleString()` → `toLocaleString('pt-BR')` (ou usar o util de E028, se já pronto).
* Arquivos: os 5 listados acima.
* Aceite: `grep -L "pt-BR" $(grep -l "toLocaleString()" src/components/operator/*.tsx)` retorna vazio.
* Impacto: M · Esforço: P · Risco: B
* Depende de: E028
* Status: [ ]

### E078 — Forçar `pt-BR` nas métricas de operadores (produtividade/metas)
* Onda: 9 Responsivo, textos e formatos
* Tipo: Correção
* Problema: `toLocaleString()` sem locale em 5 componentes de métricas de operador.
* Usuário percebe: números de produtividade/metas sempre em formato brasileiro.
* Evidência: `src/components/operators/GoalsHistoryCard.tsx:170`, `OperatorGoalsCard.tsx:44`, `GoalAlertsWidget.tsx:38`, `OperatorProductivityCard.tsx:149`, `OperatorCardDetailed.tsx:94`.
* Mudança: `toLocaleString()` → `toLocaleString('pt-BR')`.
* Arquivos: os 5 listados acima.
* Aceite: `grep -L "pt-BR" $(grep -l "toLocaleString()" src/components/operators/*.tsx)` retorna vazio.
* Impacto: M · Esforço: P · Risco: B
* Depende de: E028
* Status: [ ]

### E083 — Levantar e unificar capitalização divergente de termos-chave (Job/Ordem, OS)
* Onda: 9 Responsivo, textos e formatos
* Tipo: Padronização
* Problema: regra de textos pede um termo por conceito; o sistema usa "job" (código) e termos em português na UI — não verificado se "Ordem de Produção"/"OS"/"Job" convivem como sinônimos visíveis ao usuário.
* Usuário percebe: um único nome para a mesma coisa em toda tela, menu e mensagem.
* Evidência: NÃO VERIFICADO (precisa de glossário comparativo; `grep -rin "ordem de produção\|\bOS\b\|\bjob\b" src/pages --include="*.tsx" -l` como ponto de partida).
* Mudança: levantar as strings visíveis ao usuário com os termos candidatos e decidir um único nome canônico.
* Arquivos: a definir pelo levantamento.
* Aceite: glossário de 1 termo por conceito registrado em `docs/auditoria-design/` como anexo, aplicado nas strings visíveis.
* Impacto: M · Esforço: G · Risco: M
* Depende de: —
* Status: [ ]

## Onda 10 — Blindagem

### E087 — Documentar a escala de z-index nomeada no catálogo do design system
* Onda: 10 Blindagem
* Tipo: Padronização
* Problema: a escala criada em E013 precisa de um lugar visível para quem for criar o próximo overlay não reinventar um número mágico.
* Usuário percebe: nenhuma mudança direta; evita que o problema de E013 volte em 6 meses.
* Evidência: `src/components/design-system/` já é o catálogo vivo do sistema (71 arquivos) — não tem seção de z-index hoje.
* Mudança: criar seção "Camadas (z-index)" no catálogo listando os 7 papéis nomeados de E013/PADRAO-ALVO.
* Arquivos: novo `src/components/design-system/sections/ZIndexSection.tsx` (ou equivalente), registrado no índice do catálogo.
* Aceite: seção visível em `/design-system` listando os 7 papéis.
* Impacto: M · Esforço: P · Risco: B
* Depende de: E013
* Status: [ ]

### E088 — Atualizar catálogo do design system com a escala de texto/cor/sombra/raio final
* Onda: 10 Blindagem
* Tipo: Padronização
* Problema: o catálogo (`/design-system`) hoje mostra alguns dos valores "antigos" (ex. as 7 variantes de botão removidas em E021, `text-8xl` em exemplos de erro) — precisa refletir o PADRAO-ALVO depois de todas as migrações.
* Usuário percebe: quem consulta o catálogo para construir uma tela nova vê só as opções válidas.
* Evidência: `src/components/design-system/sections/` (71 arquivos) — seções de tipografia, cor, sombra, raio, botão.
* Mudança: revisar cada seção afetada pelas ondas 2–6 e atualizar os exemplos para refletir só os tokens finais do PADRAO-ALVO.
* Arquivos: `src/components/design-system/sections/typography/**`, `.../colors/**` (ou equivalentes), `ButtonsSection.tsx` (já em E060).
* Aceite: nenhuma seção do catálogo exibe um valor removido pelas etapas anteriores (checagem manual, tela por tela do `/design-system`).
* Impacto: M · Esforço: G · Risco: B
* Depende de: E021, E060, E061, todas as etapas de consolidação de cor/sombra/raio
* Status: [ ]

### E085 — Regra de lint/CI barrando `text-[Npx]` abaixo de 12px
* Onda: 10 Blindagem
* Tipo: Padronização
* Problema: sem a regra de E001 aplicada, nada impede que um novo `text-[10px]` volte a ser adicionado amanhã.
* Usuário percebe: nenhuma mudança direta; garante que o ganho de E001 não regrida.
* Evidência: `eslint.config.js`/`.eslintrc` atual não tem regra customizada para isso (confirmar).
* Mudança: adicionar regra ESLint (via `eslint-plugin-tailwindcss` ou regex customizada em `scripts/check-*-baseline.mjs`, no mesmo padrão de `scripts/check-any-baseline.mjs`) que falha o build se `text-\[(\d{1,2})px\]` com valor < 12 for adicionado.
* Arquivos: `eslint.config.js` ou novo `scripts/check-text-size-baseline.mjs` + hook em `npm run quality:gate`.
* Aceite: `npm run lint` (ou o novo script) falha ao introduzir `text-[9px]` de teste; passa limpo no estado atual (pós E001).
* Impacto: A · Esforço: M · Risco: B
* Depende de: E001
* Status: [ ]

### E086 — Regra de lint/CI barrando cor crua do Tailwind fora de arquivos de gráfico
* Onda: 10 Blindagem
* Tipo: Padronização
* Problema: sem blindagem, as migrações de E004–E008 podem regredir arquivo a arquivo com o tempo.
* Usuário percebe: nenhuma mudança direta; mantém a consistência de cor conquistada.
* Evidência: mesmo padrão de `scripts/check-any-baseline.mjs` (baseline + ratchet) já existe no projeto para `any`/não-usado — reaproveitável para cor.
* Mudança: script `scripts/check-color-baseline.mjs` com lista de exceção (arquivos de gráfico/etiqueta de impressão) e baseline zero para o resto; adicionar a `npm run quality:gate`.
* Arquivos: novo `scripts/check-color-baseline.mjs`, `package.json` (script `quality:gate`).
* Aceite: `node scripts/check-color-baseline.mjs` roda limpo no estado pós-migração e falha se uma cor crua nova for introduzida fora da lista de exceção.
* Impacto: A · Esforço: G · Risco: M
* Depende de: E004, E005, E006, E007, E008
* Status: [ ]

### E089 — Rodar `npm run quality:gate` completo após as ondas 2–9 e registrar resultado
* Onda: 10 Blindagem
* Tipo: Correção
* Problema: migrações em massa (regex/grep aplicadas a dezenas de arquivos) têm risco real de quebrar `typecheck`/`lint`/testes existentes se algo for migrado errado.
* Usuário percebe: nenhuma mudança direta; é a garantia de que nada quebrou.
* Evidência: `package.json` → `quality:gate` = `lint && typecheck && quality:any && quality:unused && test && test:scripts`.
* Mudança: nenhuma mudança de código — só execução e registro.
* Arquivos: —.
* Aceite: `npm run quality:gate` sai com código 0; saída colada no corpo do PR final de cada onda.
* Impacto: A · Esforço: P · Risco: B
* Depende de: todas as etapas de código das ondas 2–9 aplicadas até o momento do gate
* Status: [ ]

---

## Etapas da primeira versão retiradas

Repetiam, arquivo por arquivo, um padrão que já tem etapa própria (o briefing proíbe fatiar para inflar), ou foram substituídas por uma etapa nova com medida:

* E029, E030, E031, E032, E033, E034, E035, E036, E037, E038, E039, E040, E041, E042, E043, E044, E045, E046, E047, E048 → cobertas por E001 (texto <12px) e E004–E008 (cor).
* E051, E052, E053, E054, E055, E056, E057, E058 → cobertas por E004–E007 (cor).
* E062, E063 → cobertas por E008/E010 (hex).
* E065 → cobertas por nova etapa de nomes para leitor de tela (axe).
* E075 → cobertas por nova etapa de h1 duplicado.

## Verificações pendentes (não são etapas)

Pediam apenas para "confirmar" algo, sem defeito encontrado. Viram etapa só se a conferência achar problema:

* Confirmar necessidade de hex cru em etiquetas de impressão (era E009).
* Confirmar cobertura de `tabular-nums` em colunas numéricas de tabela (era E020).
* Confirmar `aria-label` em todo botão só-ícone das primitivas `ui/` (era E027).
* Confirmar estado de carregando em toda tela de painel (KPI/OEE/BI) (era E068).
* Confirmar texto de erro específico (não genérico) nos formulários de cadastro (era E069).
* Confirmar que toda ação destrutiva cita o item no `AlertDialog` (era E070).
* Confirmar foco visível após fechar modal (retorno de foco) (era E072).
* Confirmar que URL reflete aba/filtro ativo nas telas com abas (era E073).
* Confirmar que "voltar" preserva filtro e rolagem nas listas (era E074).
* Confirmar que os 3 usos de `Intl.NumberFormat` fixam `'pt-BR'` (era E081).
* Confirmar máscara de CNPJ/CPF/CEP/telefone nos formulários que capturam esses dados (era E082).
* Confirmar `R$`/formato de moeda em todos os valores monetários exibidos (era E084).

## Backlog além das 150

* Ampliar `prefers-reduced-motion` nas animações de duração maior (≥500ms) (era E071).
* Instalar app: passo a passo só de Android no computador e ícone repetido.
* Reduzir pesos de fonte em uso de 5 para 4 (era E003).
* Padronizar padding de card para 3 papéis (era E016).
* Cortar o teto de número de destaque em telas de trabalho para 32px (era E018).
* Confirmar e isolar `text-6xl` decorativo (watermark) como exceção de marca (era E019).
* Documentar `gradient` e `glass` como exceção única de marca (ou migrar) (era E022).
* `/auth` — igualar peso visual entre "Entrar" e "Entrar com Google" (era E050).
* Adicionar `alt` à imagem sem texto alternativo (era E066).
* Forçar `pt-BR` nas quantidades de job (planejamento/kanban) (era E079).
* Forçar `pt-BR` nos demais pontos (ABC costing, chart genérico) (era E080).
* `/operators` e `/logistics` com conteúdo: não carregaram com o dado simulado (data inválida); `/logistics` só foi vista vazia e `/operators` não foi vista.
* Abas internas, janelas de cadastro e menus abertos: as capturas mostram só a primeira aba de cada tela.
* `/new-job` e as rotas com parâmetro (ex.: detalhe de OS): não capturadas.
* Conteúdo extremo real (nome de 80 caracteres, centenas de linhas) e aparelho físico do chão de fábrica.
* `hover`/`focus`/`active`/`disabled` item a item em todos os componentes.

## Propostas além do refinamento

* **Padronizar nomenclatura de negócio "Job" vs "Ordem de Produção" na UI** — depende de decisão de produto sobre qual termo o time já usa verbalmente; afeta textos em dezenas de telas (maior que ajuste de design, é decisão de vocabulário do negócio).
* **Modo "painel de TV" dedicado para monitor grande fixo na fábrica** (KPIs/OEE em loop automático, sem interação) — hoje as telas de KPI são pensadas para uso interativo; um modo somente-leitura em loop é uma tela nova, fora do escopo de "refinar, não refazer".
* **Reduzir para 1 única variante de "botão secundário"** entre `outline` e `secondary` em todo o código de telas (E023 documenta a decisão; a migração de centenas de usos de `variant="outline"` tela a tela é maior que uma etapa e foi deixada como proposta de acompanhamento pós-plano).
