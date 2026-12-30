# API dos hooks — Fast Gravações V2

- **Atualizado em:** 2026-12-08
- **Fonte:** os 78 hooks de `src/hooks/` (extraído do próprio código; a assinatura abaixo é a real).
- **Página que aponta para cá:** `src/components/design-system/HooksExamplesSection.tsx` (link "Documentação completa").

## Convenções

- **Dados vêm do banco, nunca de mock.** Hook que lê tabela usa TanStack Query
  (`useQuery`/`useQueries`) com a chave de `src/lib/queryConfig.ts`; nada de
  `setTimeout` ou estado local simulando resposta.
- **Perfil manda no recorte.** `useAuth()` dá `user`, `role`, `isOperator`,
  `isManager`, `isCoordinator`, `isAdmin`. Painel de operador só mostra as
  máquinas atribuídas a ele (`useOperatorDashboardData`).
- **Erro é dito em português.** Quem chama trata `appError`/`error` e mostra
  mensagem com causa (`categorizeError`/`showErrorToast` em `src/lib/errorHandling.ts`).
- **Nada fixo de tela** dentro do hook: formatação e texto ficam no componente.

## Hooks de domínio usados nos exemplos

| Hook | Assinatura real | Onde vive |
|---|---|---|
| `useSchedulingData` | `useSchedulingData()` → `{ jobs, techniques, machines, stats, isLoading, error, refetch }` | `src/features/jobs/hooks/useSchedulingData.ts` |
| `useKPIs` | `useKPIs(period?: KPIPeriod, customTargets?: Partial<KPITargets>)` → `{ data, periodJobs, ... }` | `src/features/analytics/hooks/useKPIs.ts` |
| `useLoadBalancing` | `useLoadBalancing(targetDate?: Date)` | `src/features/analytics/hooks/useLoadBalancing.ts` |
| `useOEE` | `useOEE(daysBack?: number, comparisonDaysBack?: number, filters?: { machineId?, startDate?, endDate?, techniqueId?, shift? })` | `src/features/production/hooks/useOEE.ts` |
| `useBottleneckPrediction` | `useBottleneckPrediction()` | `src/features/analytics/hooks/useBottleneckPrediction.ts` |
| `useMLPredictions` | `useMLPredictions()` | `src/features/analytics/hooks/useMLPredictions.ts` |
| `useOperators` | `useOperators(options?: { enabled?: boolean })` | `src/features/production/hooks/useOperators.ts` |
| `useTPMData` | `useTPMData()` | `src/features/maintenance/hooks/useTPMData.ts` |
| `useOperatorDashboardData` | `useOperatorDashboardData(dateRange?: DateRange)` → `{ jobs, machines, stats, isLoading }` | `src/features/production/hooks/useOperatorDashboardData.ts` |

## Hooks compartilhados (78 exportados)

### `src/hooks/use-back-navigation.ts`

- `({ fallbackTo, origin = 'button', }: UseBackNavigationOptions = {})` — A.18.25/A.18.26/A.18.27: a sequência de "Voltar" (sentinela de diálogo → confirmação de formulário sujo → histórico interno ou pai lógico da rota → telemetria) vivia copiada à mão em BackButton, MainLayout, Breadcrumbs, MobileHeader e nos atalhos de teclado. Uma cópia sem a sentinela ou sem o `confirmIfDirty` fazia o Voltar perder a edição; outra contava saída de deep-link antes da confirmação. Aqui fica a única implementação.

### `src/hooks/use-deeplink-focus.ts`

- `( const location = useLocation(); useEffect(() => { const focus = new URLSearchParams(location.search).get('focus'); if (!focus) return; // A lista pode demorar para carregar (lazy + fetch) — retenta por ~3s.` — Deep-link com foco: quando a URL traz `?focus=<id>`, rola até o elemento com `data-focus-id="<id>"` e aplica um destaque temporário. Usado para notificações que apontam para um item específico de uma lista.

### `src/hooks/use-device.tsx`

- `( const [device, setDevice] = React.useState<DeviceInfo>(getDeviceInfo); React.useEffect(() => { let rafId: number | null = null; let throttleTimer: ReturnType<typeof setTimeout> | null = null; const update = () =>`
- `( const { isMobile } = useDevice(); return isMobile; } export function useIsTablet(): boolean { const { isTablet } = useDevice(); return isTablet;` — Convenience hooks
- `( const { isTablet } = useDevice(); return isTablet; } export function useIsDesktop(): boolean { const { isDesktop } = useDevice(); return isDesktop;`
- `( const { isDesktop } = useDevice(); return isDesktop; } export function useIsTouch(): boolean { const { isTouch } = useDevice(); return isTouch;`
- `( const { isTouch } = useDevice(); return isTouch; } export function useOrientation(): 'portrait' | 'landscape' { const { orientation } = useDevice(); return orientation;`
- `( const { orientation } = useDevice(); return orientation; } export function usePrefersReducedMotion(): boolean { const { prefersReducedMotion } = useDevice(); return prefersReducedMotion;`
- `( const { prefersReducedMotion } = useDevice(); return prefersReducedMotion; }`

### `src/hooks/use-dirty-state-guard.ts`

- `(isDirty: boolean, message = 'Você tem alterações não salvas. Tem certeza que deseja sair?' useEffect(() => { const handleBeforeUnload = (event: BeforeUnloadEvent) => { if (isDirty)` — Hook to warn user before leaving page if they have unsaved changes.

### `src/hooks/use-filter-params.ts`

- `useFilterParams()` — A.18.47: varios filtros da mesma tela na URL, com um unico "limpar". Cada lista tinha um `useUrlState` por filtro e um `clearFilters` que chamava os setters em sequencia — tres escritas na URL, tres entradas de historico e um render por filtro. Aqui os padroes do filtro sao declarados uma vez, a leitura devolve o conjunto e o `limpar` remove tudo de uma vez.

### `src/hooks/use-focus-trap.tsx`

- `useFocusTrap()`

### `src/hooks/use-haptic-feedback.tsx`

- `(options: HapticOptions = {} // A.18.111: a vibração respeita a preferência do usuário gravada em // `user-preferences` (o mesmo opt-out do som). `options.enabled` continua // vencendo quando o chamador quer desligar só naquele ponto. const { enabled: overrideEnabled } = options; const [preferenciaLigada, setPreferenciaLigada] = React.useState(() => isHapticEnabled()); React.useEffect(() =>`

### `src/hooks/use-highlight-after-close.ts`

- `(isOpen: boolean, focusId: string | null | undefined const estavaAberto = useRef(isOpen); useEffect(() => { const fechou = estavaAberto.current && !isOpen; estavaAberto.current = isOpen; if (!fechou || !focusId) return;` — A.18.138: quando o detalhe fecha, o item de origem volta a receber foco e ganha o destaque de deep-link. Antes o modal fechava sem indicar em qual linha da lista a pessoa estava.

### `src/hooks/use-modal-param.ts`

- `( name: string ): [boolean, (open: boolean, extraParams?: Record<string, string>) => void] { const [searchParams, setSearchParams] = useSearchParams(); const location = useLocation(); const navigate = useNavigate(); const isOpen = searchParams.get('modal') === name; const pushedByHook = (location.state as ModalLocationState)?.[MODAL_PUSHED_STATE] === name;` — Torna um modal compartilhável via URL: `?modal=<name>` abre o modal e a URL pode ser copiada/enviada. Aberto pela UI, o modal ganha uma entrada própria no histórico (PUSH) e fechar consome essa entrada. Deep-links são normalizados para o mesmo formato (entrada sem modal + PUSH com modal), então Voltar sempre fecha o modal antes de sair da página.

### `src/hooks/use-navigation-hotkeys.ts`

- `( const navigate = useNavigate(); const location = useLocation(); const { trigger } = useHapticFeedback(); const { voltar } = useBackNavigation({ origin: 'hotkey' }); const { confirmIfDirty } = useDirtyGuard(); const queryClient = useQueryClient(); // A.18.109: atalhos desligados nas preferências não disparam nada.`

### `src/hooks/use-operation-guard.ts`

- `(emAndamento: boolean, mensagem = MENSAGEM_PADRAO useDirtyStateGuard(emAndamento, mensagem); useEffect(() => { if (!emAndamento) return; const onClickCapture = (event: MouseEvent) => { if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;` — A.18.136: scanner e quiosque gravam em segundo plano (resolver QR, aplicar acao, marcar tarefa). Trocar de tela ou fechar a aba no meio deixava o registro incompleto e a fila desatualizada, sem nenhum aviso. Este guard segura a saida enquanto a operacao esta em andamento. O beforeunload cobre fechar/recarregar a aba; cliques em links internos sao interceptados aqui porque o app usa <Routes> simples (sem data router, sem useBlocker). O botao Voltar do navegador nao pode ser cancelado.

### `src/hooks/use-overflowing.ts`

- `useOverflowing()` — Detecta se um conteiner rolavel transborda, para expor `tabIndex={0}` apenas quando ha rolagem. Regiao rolavel sem descendente focavel viola a regra axe `scrollable-region-focusable`; fixar tabIndex sempre cria parada de Tab extra em conteudo que cabe na tela.

### `src/hooks/use-pull-to-refresh.tsx`

- `usePullToRefresh()`

### `src/hooks/use-scan-feedback.ts`

- `( const haptic = useHapticFeedback(); const feedback = useFeedback(); const scanAccepted = useCallback((title: string, message?: string) => { haptic.trigger('success'); feedback.showSuccess(title, message); }, [haptic, feedback]);` — Retorno de um scan para quem esta de pe, com o celular na mao e sem olhar a tela: vibracao diferente por resultado + toast do FeedbackProvider. A.8.28/A.8.58: o `FeedbackProvider` estava montado desde o inicio e nenhuma tela usava; e o `useHapticFeedback` tinha 10 chamadores soltos, cada um escolhendo o proprio padrao. Aqui os dois passam a ter um consumidor real e um padrao unico: sucesso vibra curto, falha vibra longo, leitura em curso quase nao vibra. Em ambiente sem `navigator.vibrate` (desktop) so o toast aparece.

### `src/hooks/use-scroll-direction.tsx`

- `({ threshold = 10, initialVisible = true, }: UseScrollDirectionOptions = {})` — Hook to detect scroll direction for hiding/showing UI elements Returns whether UI should be visible based on scroll direction

### `src/hooks/use-smart-back.ts`

- `(fallbackTo = '/' const navigate = useNavigate(); const location = useLocation(); const navType = useNavigationType(); const canGoBack = useSyncExternalStore(subscribeNavHistory, getCanGoBack, getCanGoBack); useEffect(() =>` — Voltar seguro: navega no histórico apenas quando existe uma entrada interna anterior (registrada em navHistory — `location.key !== 'default'` falha quando um redirect `replace`, como o do ProtectedRoute, cria key nova numa primeira entrada que não tem predecessor interno). `window.history.length > 1` conta entradas de outros sites/abas e pode expulsar o usuário em deep-links.

### `src/hooks/use-swipe-gesture.tsx`

- `useSwipeGesture()`

### `src/hooks/use-tab-param.ts`

- `useTabParam()` — A.18.44: guarda a aba aberta em `?tab=`, para o link enviado por outra pessoa abrir direto na aba certa e o Voltar devolver a aba anterior em vez da pagina inteira. Trocar de aba usa replace: cada clique no menu de abas nao deve criar uma entrada nova no historico.

### `src/hooks/use-toast.ts`

- `( return React.useMemo( () => ({ toast, dismiss: (id?: string | number) => sonnerToast.dismiss(id), toasts: [] as never[], }), [],`

### `src/hooks/useABCCosts.ts`

- `( // Data fetching const { activities, costPools, activityRates, jobCosts, jobs,`

### `src/hooks/useAlertCount.ts`

- `( const { jobs } = useSchedulingData(); const alertCount = useMemo(() => { const now = new Date(); const currentTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`; const today = formatDateOnly(now);`

### `src/hooks/useAutoTheme.ts`

- `( const { setTheme, theme } = useTheme(); const [config, setConfigState] = useState<AutoThemeConfig>(() => { try { const stored = localStorage.getItem(AUTO_THEME_KEY); return stored ? { ...defaultConfig, ...JSON.parse(stored) } : defaultConfig; } catch { return defaultConfig;`

### `src/hooks/useBulkActions.ts`

- `useBulkActions()`

### `src/hooks/useCalendarFilters.ts`

- `(storageKey = 'calendar-filters-v1' const [filters, setFilters, clearFilters] = useLocalStorage<CalendarFilterState>( storageKey, EMPTY_FILTERS ); const updateFilter = useCallback( <K extends keyof CalendarFilterState>(key: K, value: CalendarFilterState[K]) =>` — Persistent advanced calendar filters with derived helpers. Persists per-user via localStorage key.

### `src/hooks/useCalendarHotkeys.ts`

- `({ selectedDate, onDateChange, onFocusSearch, onOpenFilters, onNewJob, onEscape, scope = 'daily',` — Global calendar keyboard shortcuts (E5). ←/→ day, Shift+←/→ week, T today, N new, F filters, / search, 1/2/3 views.

### `src/hooks/useCalendarPreferences.ts`

- `(scope = 'global' const [prefs, setPrefs] = useLocalStorage<CalendarPreferences>( `calendar-prefs-${scope}-v1`, DEFAULT_PREFS ); const setZoom = useCallback( (zoom: CalendarZoomLevel) => setPrefs((p) => ({ ...p, zoom })),` — Persistent calendar UI preferences (zoom, grouping, overlays, onboarding).

### `src/hooks/useClickOutside.ts`

- `useClickOutside()` — Fires a callback when a click occurs outside the referenced element.

### `src/hooks/useDashboardLayout.ts`

- `( const { user } = useAuth(); const [widgets, setWidgets] = useState<WidgetConfig[]>(DEFAULT_WIDGETS); const [isEditMode, setIsEditMode] = useState(false); const [isSaving, setIsSaving] = useState(false); // Load layout on mount or user change useEffect(() =>`

### `src/hooks/useDebounce.ts`

- `useDebounce()` — @param value - The value to debounce @param delay - Delay in milliseconds @returns The debounced value @example const [search, setSearch] = useState(''); const debouncedSearch = useDebounce(search, 300); useEffect(() => { // This will only run after 300ms of no changes fetchResults(debouncedSearch); }, [debouncedSearch]);
- `useDebouncedCallback()` — @param delay - Delay in milliseconds @param deps - Dependencies array (like useCallback) @returns Object with debounced callback, cancel, and flush functions @example const { debouncedCallback, cancel, flush } = useDebouncedCallback( (value) => saveToServer(value), 500, [saveToServer] ); // Use debouncedCallback in onChange handlers <input onChange={(e) => debouncedCallback(e.target.value)} />
- `useDebouncedState()` — useDebouncedState - State that debounces updates @param initialValue - Initial state value @param delay - Delay in milliseconds @returns [debouncedValue, setValue, immediateValue] @example const [debouncedSearch, setSearch, immediateSearch] = useDebouncedState('', 300);
- `useDebounceWithLoading()` — @param value - The value to debounce @param delay - Delay in milliseconds @returns Object with debounced value and loading state @example const { debouncedValue, isDebouncing } = useDebounceWithLoading(search, 300); return ( <> <input value={search} onChange={(e) => setSearch(e.target.value)} /> {isDebouncing && <Spinner />} </> );
- `( value: string, options: { delay?: number; minLength?: number; trimValue?: boolean; } = {} ):` — useSearchDebounce - Specialized debounce for search inputs Includes minimum character requirement and loading state @param value - The search value @param options - Configuration options @returns Object with debounced value, loading state, and validation @example const { debouncedValue, isSearching, isValid } = useSearchDebounce(search, { delay: 300, minLength: 3, });

### `src/hooks/useDeepLinkFlag.ts`

- `(param: string const ativo = new URLSearchParams(window.location.search).get(param) === '1'; useEffect(() => { if (!ativo) return; const params = new URLSearchParams(window.location.search); params.delete(param); const query = params.toString();` — A.18b.16: gatilhos de tela que a paleta de comandos precisa acionar por link (?editar=1, ?novo=1). Le da URL real e limpa o parametro depois de consumir, para recarregar/voltar nao reabrir o modo sozinho. Nao usa useSearchParams porque a leitura precisa funcionar tambem nas telas renderizadas fora de um Router (testes de componente).

### `src/hooks/useDeviceDetection.ts`

- `useDeviceDetection()`

### `src/hooks/useDocuments.ts`

- `useDocuments()`
- `useCreateDocumentVersion()` — Envia uma nova versao de um documento tecnico: a versao vigente vai para o historico (`document_versions`) e o documento passa a apontar para o arquivo novo, voltando para "pendente" de aprovacao.
- `useDocumentVersions()`

### `src/hooks/useFormDraft.ts`

- `useFormDraft()` — A.18.122: rascunho automatico para os formularios longos. Quem preenche varios campos e perde a conexao (ou fecha a aba sem querer) retoma de onde parou. O rascunho e por usuario; ao enviar, `clearDraft()` apaga.
- `usePersistFormDraft()`

### `src/hooks/useFuseSearch.ts`

- `useFuseSearch()` — Hook for fuzzy searching with Fuse.js
- `useFuseSearchWithDetails()` — Hook for fuzzy searching with detailed results (including score and matches)

### `src/hooks/useGamification.ts`

- `(period: 'daily' | 'weekly' | 'monthly' = 'weekly' // A.8.18/A.8.27/A.8.57: o CelebrationProvider estava montado e nenhuma // tela comemorava nada. Quando o ranking recalcula e o operador ganha uma // conquista nova, a tela vibra com confete + toast. A primeira carga apenas // registra o que ja existia — ninguem e parabenizado por conquista antiga. const celebration = useCelebration(); const seenAchievements = useRef<Set<string> | null>(null);`

### `src/hooks/useIdleTimeout.ts`

- `({ timeoutMs = 3 * 60 * 1000, enabled = true, onIdle, }: UseIdleTimeoutOptions = {})` — A.18.134: detecta inatividade (quiosque). O estado é derivado de `enabled`, então desligar o guard não deixa o overlay preso na tela.

### `src/hooks/useInfiniteScroll.ts`

- `useInfiniteScroll()`

### `src/hooks/useJobDeepLink.ts`

- `useJobDeepLink()` — A.18.125: `?modal=job&id=<uuid>` e' o endereco canonico do detalhe de uma OS. Quem abre o detalhe escreve esses dois parametros; quem fecha apaga os dois. Assim um link de alerta, de notificacao ou colado no chat reabre a mesma OS.

### `src/hooks/useKioskClaim.ts`

- `(machineKey: string, userName?: string const [tabId] = useState<string>(() => createTabId()); const [owner, setOwner] = useState<KioskClaimOwner | null>(null); const [ready, setReady] = useState(false); const releaseRef = useRef<(() => void) | null>(null); const userNameRef = useRef(userName); useEffect(() =>` — A.2.18 — controla qual aba é a dona da máquina do quiosque. A primeira aba assume; as outras só observam até alguém clicar em "Assumir aqui".

### `src/hooks/useLastVisitedRoute.ts`

- `(userId?: string | null const { pathname, search } = useLocation(); useEffect(() => { if (ROTAS_IGNORADAS.includes(pathname)) return; writeLastVisited(userId, `${pathname}${search}`); }, [pathname, search, userId]); }` — A.18.130: registra a última tela visitada (por usuário) para o card "Continuar onde parei" no Dashboard.
- `(userId?: string | null // Estado derivado: nada de setState em efeito para ler o armazenamento. // `cleared` força o card a sumir depois do descarte até a tela remontar. const [cleared, setCleared] = useState(false); const lastVisited = useMemo( () => (cleared ? null : readLastVisited(userId)), [userId, cleared], );` — Lê a última tela visitada e permite limpá-la (ex.: depois de retomar).

### `src/hooks/useLocalStorage.ts`

- `useLocalStorage()` — Persists state in localStorage with automatic JSON serialization and error handling.

### `src/hooks/useMachineSuggestion.ts`

- `(techniqueId: string | null const { jobs, machines } = useSchedulingData(); const suggestions = useMemo((): MachineSuggestion[] => { if (!techniqueId || !machines.length) return []; const techniqueMachines = machines.filter( m => m.technique_id === techniqueId && m.is_active` — Suggests the best available machine for a given technique based on: - Current occupancy (fewer active jobs = better) - Total scheduled load (less load = better) - Machine active status

### `src/hooks/useMediaQuery.ts`

- `(query: string const [matches, setMatches] = useState(() => { if (typeof window === 'undefined') return false; return window.matchMedia(query).matches; }); useEffect(() => { const mql = window.matchMedia(query);` — Subscribes to a CSS media query and returns whether it currently matches.

### `src/hooks/useMetricasDeRota.ts`

- `(pathname: string useEffect(() => { if (typeof performance === 'undefined') return; performance.mark(MARCA_INICIO); let medido = false; const fecharMedicao = () =>` — A.23.20/A.23.23 — métricas de interação por rota. - Marca o instante em que a rota apareceu e fecha a medição "tempo até a primeira ação" na primeira interação do usuário. - Alimenta o detector de rage click (A.23.23). Roda só no navegador; em teste (jsdom) `performance` existe, então a medição acontece de verdade em vez de ser simulada.

### `src/hooks/useNavFeedback.ts`

- `( const { trigger } = useHapticFeedback(); const avancar = useCallback(() => { trigger('light'); SoundFeedback.navForward(); }, [trigger]);` — A.18.73: todo controle que troca de tela devolve algo em menos de 100ms. O toque vibra (onde houver motor haptico) e o som do sentido da navegacao toca no `pointerdown` — antes de o navegador montar a proxima rota.

### `src/hooks/useNetworkStatus.tsx`

- `( const context = React.useContext(NetworkStatusContext); if (!context)`

### `src/hooks/useOfflineSync.ts`

- `( const [isOnline, setIsOnline] = useState(navigator.onLine); const [pendingActions, setPendingActions] = useState<PendingAction[]>(() => { try { const stored = localStorage.getItem(STORAGE_KEYS.PENDING_ACTIONS); return stored ? (JSON.parse(stored) as PendingAction[]) : []; } catch (error)`

### `src/hooks/usePageTitle.ts`

- `(customTitle?: string const location = useLocation(); // Etapa 199: o AccessibilityProvider ja estava montado em main.tsx e // renderizava as duas live regions, mas NENHUM arquivo chamava `announce` — // ou seja, o sistema nao anunciava nada para leitor de tela. Numa aplicacao // de pagina unica a troca de rota nao recarrega a pagina, entao o leitor nao // percebe que a tela mudou; so o <title> muda, e titulo nao e anunciado. // Este e o unico ponto global que roda a cada troca de rota e ja sabe o nome` — Sets document.title based on current route. Usage: call once in AppRoutes or in a layout component.

### `src/hooks/usePagination.ts`

- `usePagination()` — Paginacao client-side para listas que ja vieram inteiras da consulta. Devolve o corte (`pageItems`) e os controles do rodape. A pagina corrente e' guardada junto do `resetKey` e do tamanho de pagina que a originaram: trocar filtro ou tamanho de pagina volta para a primeira sem precisar de efeito, e quando a lista encolhe (exclusao) a pagina e' puxada para dentro do intervalo em vez de ficar presa numa pagina vazia.

### `src/hooks/useQuickFavorites.ts`

- `( const { user } = useAuth(); const queryClient = useQueryClient(); const [hasMigrated, setHasMigrated] = useState(false); const [isSyncing] = useState(false); // Fetch favorites from database // Etapa 102 (EST-06): a falha de leitura era criada como erro e descartada,`

### `src/hooks/useRealtimeResetRequests.tsx`

- `( const { isCoordinator, isManager, user } = useAuth(); const navigate = useNavigate(); const { confirmIfDirty } = useDirtyGuard(); useRealtimeChannel('password-reset-notifications', [{ table: 'password_reset_requests' }], (payload) => { if (!isCoordinator && !isManager) return; if (!user) return;`

### `src/hooks/useRoutePrefetch.ts`

- `( const location = useLocation(); useEffect(() => { return agendar(() => prefetchRoutes(CRITICAL_PATHS), 2000, 3000); }, []); useEffect(() =>` — Hook para prefetch de rotas criticas - Carrega rotas principais apos idle - Carrega rotas relacionadas baseado na navegacao
- `( return useCallback((routePath: string) => prefetchRoute(routePath), []); }` — Hook para prefetch on hover/focus Retorna funcao para prefetch manual de uma rota

### `src/hooks/useServiceWorkerUpdate.ts`

- `( updateReady: boolean; reload: () => void; } { const [updateReady, setUpdateReady] = useState(false); useEffect(() => { if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;` — Detecta que o service worker instalou uma versao nova. O `sw.js` faz `skipWaiting()` no install, entao a atualizacao fica pronta na hora, mas a aba aberta continua rodando o bundle antigo ate recarregar. Recarregar sozinho perderia formulario/ordem em andamento, por isso apenas avisamos.

### `src/hooks/useSincronizacaoEntreAbas.ts`

- `(escopos: EscopoDeDados[] const queryClient = useQueryClient(); const chave = escopos.join(','); useEffect(() => { const meus = chave.split(',') as EscopoDeDados[]; return assinarAtualizacoes((recebidos) => { const afetados = recebidos.filter((escopo) => meus.includes(escopo));` — A.10.13 — mantem os contadores (sino de notificacoes, alertas de manutencao, SLA de embalagem) iguais entre as abas abertas. Quem le a tela registra os escopos que exibe; quando outra aba publica uma mudanca, o cache local daquele escopo e descartado e a proxima leitura traz o numero novo.

### `src/hooks/useSmartDelayAlerts.ts`

- `( const { user } = useAuth(); const { jobs } = useSchedulingData(); const { add } = useNotificationsContext(); const alertedRef = useRef<Set<string>>(new Set()); // A.3.29: "Job Atrasado (minutos)" da tela de Configurações estava sem leitor. const delayedJobMinutes = useMemo(() =>` — Proactively detects jobs that are approaching or exceeding their estimated duration and alerts coordinators BEFORE the job becomes officially delayed. Checks every 2 minutes for: - Jobs in production exceeding 80% of estimated time (warning) - Jobs in production exceeding 100% of estimated time (critical - auto-marks as delayed)

### `src/hooks/useTechnicalConversations.ts`

- `useTechnicalConversations()`
- `useTechnicalMessages()`

### `src/hooks/useTechniqueCapacityAlerts.ts`

- `( const { user } = useAuth(); const { jobs, techniques, machines } = useSchedulingData(); const { add } = useNotificationsContext(); const alertedRef = useRef<Set<string>>(new Set()); const { getConfig, isLoading: configLoading } = useBusinessConfig(); // Capacidade diaria = jornada real de `business_config.operating_hours`.` — Hook that monitors technique capacity and alerts when a technique is reaching or exceeding its daily production capacity.

### `src/hooks/useThemeSound.ts`

- `( const [soundEnabled, setSoundEnabled] = useState(true); // Bumped quando outra aba/contexto altera prefs de som, para o estado // efetivo re-renderizar sem depender só de re-renders casuais. const [prefsVersion, setPrefsVersion] = useState(0); // Load preference from localStorage on mount useEffect(() =>`

### `src/hooks/useThrottle.ts`

- `useThrottle()` — Returns a throttled version of the callback that executes at most once per `delay` ms.

### `src/hooks/useUrlState.ts`

- `(chave: string, padrao = '' const [searchParams, setSearchParams] = useSearchParams(); const valor = searchParams.get(chave) ?? padrao; const setValor = useCallback( (novo: string) => { setSearchParams(` — A.18.49: estado de filtro que vive na URL. Antes cada lista guardava a busca em useState; recarregar a pagina (ou usar o Voltar do navegador) devolvia a lista inteira, e o link compartilhado com o coordenador abria sem o filtro. Aqui o valor mora em `?chave=`, com o mesmo comportamento do InventoryPage: `replace: true`, para digitar na busca nao encher o historico de uma entrada por letra.

### `src/hooks/useUserDevices.ts`

- `( const { user } = useAuth(); const queryClient = useQueryClient(); const { data: devices, isLoading, refetch } = useQuery({ queryKey: ['user-devices', user?.id], queryFn: async () => { if (!user?.id) return [];`

## Como adicionar um hook

1. Coloque em `src/hooks/` se serve a mais de uma feature; em
   `src/features/<dominio>/hooks/` se usa dado daquele domínio.
2. Nome começa com `use` e o arquivo em kebab-case (`use-minha-coisa.ts`).
3. Exporte pelo barrel da pasta quando existir (`src/hooks/index.ts`,
   `src/features/<dominio>/index.ts`).
4. Teste em `*.test.tsx` ao lado, cobrindo estado vazio, erro e sucesso.
5. Atualize este documento (`public/docs/HOOKS_API.md`) se o hook for público.
