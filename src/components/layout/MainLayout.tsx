import { ReactNode, Suspense, useEffect, useState } from 'react';
import { lazyWithRetry } from '@/lib/lazyWithRetry';
import { useLocation, Link } from 'react-router-dom';
import { Bell } from 'lucide-react';
import { AppSidebar } from './AppSidebar';
import { ThemeToggle } from './ThemeToggle';
import { OfflineStatusBanner } from '../offline/OfflineStatusBanner';
import { UpdateAvailableBanner } from '../pwa/UpdateAvailableBanner';
import { SkipLinks, MainContent } from '../accessibility';
import { NetworkStatusIndicator, NetworkStatusIcon, useNetworkStatus } from '@/hooks/useNetworkStatus';
import { SessionProvider, useAuth } from '@/features/auth';
import { FadeTransition } from '@/components/loading';
import { AnimatePresence, motion } from 'framer-motion';
import { SectionErrorBoundary } from '../ui/section-error-boundary';
import { usePageTitle } from '@/hooks/usePageTitle';
import { useNotifications } from '@/features/notifications';
import { useSincronizacaoEntreAbas } from '@/hooks/useSincronizacaoEntreAbas';
import { InAppNotificationBell } from '@/features/notifications/components/InAppNotificationBell';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';

// Lazy-load non-critical layout components
const AssistantButton = lazyWithRetry(() => import('../assistant/AssistantButton').then(m => ({ default: m.AssistantButton })));
const NotificationIntegrator = lazyWithRetry(() => import('@/features/notifications').then(m => ({ default: m.NotificationIntegrator })));
const RealtimeIndicator = lazyWithRetry(() => import('../dashboard/RealtimeIndicator').then(m => ({ default: m.RealtimeIndicator })));
const OperatorMachinesIndicator = lazyWithRetry(() => import('./OperatorMachinesIndicator').then(m => ({ default: m.OperatorMachinesIndicator })));
const QuickFavoritesBar = lazyWithRetry(() => import('./QuickFavoritesBar').then(m => ({ default: m.QuickFavoritesBar })));
const OfflineReadyIndicator = lazyWithRetry(() => import('../offline/OfflineReadyIndicator').then(m => ({ default: m.OfflineReadyIndicator })));
const MobileNavigation = lazyWithRetry(() => import('../navigation/MobileNavigation').then(m => ({ default: m.MobileNavigation })));
const MobileQuickActions = lazyWithRetry(() => import('../navigation/MobileQuickActions').then(m => ({ default: m.MobileQuickActions })));

const SystemOnboarding = lazyWithRetry(() => import('../onboarding/SystemOnboarding').then(m => ({ default: m.SystemOnboarding })));
const Breadcrumbs = lazyWithRetry(() => import('../navigation/Breadcrumbs').then(m => ({ default: m.Breadcrumbs })));
const GlobalSearchBar = lazyWithRetry(() => import('../navigation/GlobalSearchBar').then(m => ({ default: m.GlobalSearchBar })));
const BackButton = lazyWithRetry(() => import('../navigation/BackButton').then(m => ({ default: m.BackButton })));
const SwipeIndicator = lazyWithRetry(() => import('../navigation/SwipeIndicator').then(m => ({ default: m.SwipeIndicator })));
const TopProgressBar = lazyWithRetry(() => import('../navigation/TopProgressBar').then(m => ({ default: m.TopProgressBar })));



import { useDevice } from '@/hooks/use-device';
import { deveRenderizarBarraMobile } from '@/components/navigation/mobileNavVisibility';
import { cn } from '@/lib/utils';
import { useNavigationHotkeys } from '@/hooks/use-navigation-hotkeys';
import { useSwipeGesture } from '@/hooks/use-swipe-gesture';
import { useGestoVoltarPreferencia } from '@/hooks/useGestoVoltarPreferencia';
import { useBackNavigation } from '@/hooks/use-back-navigation';
import { routeLabel, segmentLabel } from '@/lib/routeLabels';
import { useDeepLinkFocus } from '@/hooks/use-deeplink-focus';
import { CommandPaletteTriggerAdvanced } from '@/components/navigation/CommandPaletteAdvanced';
import { CopyViewLinkButton } from '@/components/navigation/CopyViewLinkButton';
import { useTrackLastVisited } from '@/hooks/useLastVisitedRoute';



interface MainLayoutProps {
  children: ReactNode;
}

/** Inline fallback for lazy layout widgets — renders nothing */
const EmptyFallback = null;

export function MainLayout({ children }: MainLayoutProps) {
  const { isMobile, isTablet } = useDevice();
  const location = useLocation();
  const { unreadCount } = useNotifications();

  // A.10.13: o sino, os alertas de manutencao e o SLA de embalagem mostram
  // numeros que mudam em outra aba; aqui a tela avisa quais escopos exibe para
  // receber o aviso e descartar o cache velho.
  useSincronizacaoEntreAbas([
    'notifications',
    'maintenance-alerts-history',
    'ml-predictions-history',
    'push-notifications-history',
    'packaging-overdue',
  ]);
  const { user } = useAuth();
  const { isOnline } = useNetworkStatus();
  // A.18.26: mesma sequencia do BackButton (sentinela -> formulario sujo ->
  // historico/pai logico -> telemetria), agora numa implementacao so.
  const { voltar, canGoBack, destino: destinoDoVoltar } = useBackNavigation({ origin: 'swipe' });
  // A.18.61: o indicador do gesto mostra o nome da tela para onde o Voltar leva.
  // O historico do navegador nao expoe a entrada anterior; guardamos o ultimo
  // caminho visitado nesta sessao e, quando nao ha um (reload direto), usamos o
  // pai logico da rota — o mesmo destino do fallback do Voltar.
  // Ajuste durante o render (padrao React), como em InventoryPage.
  const [caminhoAnterior, setCaminhoAnterior] = useState<string | null>(null);
  const [caminhoAtual, setCaminhoAtual] = useState(location.pathname);
  if (caminhoAtual !== location.pathname) {
    setCaminhoAnterior(caminhoAtual);
    setCaminhoAtual(location.pathname);
  }
  const rotaDestinoDoGesto = canGoBack && caminhoAnterior ? caminhoAnterior : destinoDoVoltar;
  const rotuloDestinoDoGesto = routeLabel(rotaDestinoDoGesto)
    ?? segmentLabel(rotaDestinoDoGesto.split('/').filter(Boolean)[0] ?? '');


  // A.18.130: guarda a tela atual para o card "continuar onde parei".
  useTrackLastVisited(user?.id);

  // Dynamic page title for SEO
  usePageTitle();

  // Navigation global hotkeys
  useNavigationHotkeys();

  // Deep-link com foco (?focus=<id> → scroll + destaque no item)
  useDeepLinkFocus();

  // Acessibilidade: ao trocar de rota, move o foco para o h1 da página
  // para leitores de tela anunciarem o novo contexto. Retenta por ~2s:
  // em navegação fria para página lazy o destino (e o h1) monta depois
  // do primeiro timer — sem retry o foco ficaria fora da página nova.
  useEffect(() => {
    let timer = 0;
    let attempts = 0;
    const tryFocusHeading = () => {
      // Não rouba o foco se o usuário já está interagindo (input, dialog…)
      const active = document.activeElement as HTMLElement | null;
      if (active && active !== document.body && active.tagName !== 'MAIN' && active.id !== 'main-content-scroll') {
        // Foco em dialog aberto: nunca rouba.
        if (active.closest('[role="dialog"], [role="alertdialog"]')) return;
        // Foco dentro do <main> pode ser um controle da ROTA QUE SAI —
        // transições duram até ~800ms, mais que o delay inicial de 400ms:
        // ela vai desmontar e devolver o foco ao body, então retenta em
        // vez de desistir. Se for interação real na página nova, o retry
        // simplesmente não move o foco (sem roubo).
        const container = document.querySelector<HTMLElement>('#main-content-scroll');
        if (container?.contains(active)) {
          attempts += 1;
          if (attempts < 10) timer = window.setTimeout(tryFocusHeading, 200);
          return;
        }
        // Foco no chrome persistente (sidebar/header): é o controle que
        // disparou a navegação — segue para anunciar a página nova no h1.
      }
      const heading = document.querySelector<HTMLElement>('#main-content-scroll h1');
      if (heading) {
        heading.setAttribute('tabindex', '-1');
        heading.focus({ preventScroll: true });
        return;
      }
      attempts += 1;
      if (attempts < 10) timer = window.setTimeout(tryFocusHeading, 200);
    };
    timer = window.setTimeout(tryFocusHeading, 400);
    return () => window.clearTimeout(timer);
  }, [location.pathname]);

  // A.18b.7: o gesto e preferencia do dispositivo (ligado por padrao).
  const gestoVoltarAtivo = useGestoVoltarPreferencia();

  // Swipe to back on mobile
  const { ref: swipeRef, direction: swipeDirection, distance: swipeDistance, swiping: swipingBack } = useSwipeGesture({
    onSwipeRight: () => {
      if (isMobile && location.pathname !== '/' && location.pathname !== '/auth') {
        // Sentinela ativa = dialog aberto — Back fecha o dialog, não
        // deve pedir confirmação de descarte do formulário atrás dele.
        voltar();
      }
    },
    threshold: 80,
    preventScroll: false,
    // A.18.153: so a borda esquerda inicia o "Voltar" por gesto.
    edgeWidth: 32,
    disabled: !gestoVoltarAtivo,
  });




  return (
    <SessionProvider>
      <div className="flex h-dvh w-full bg-background overflow-hidden">
        {/* Skip Links for Accessibility */}
        <SkipLinks />
        <Suspense fallback={null}>
          <TopProgressBar />
        </Suspense>

        {/* Sidebar - hidden on mobile, shown on tablet+ */}
        <AppSidebar />

        <main
          ref={swipeRef as React.RefObject<HTMLDivElement>}
          className={cn(
            "flex-1 flex flex-col overflow-y-auto overflow-x-hidden relative",
            "h-full scrollbar-thin outline-none"
          )}
          id="main-content-scroll"
        >

          <AnimatePresence initial={false}>
            <motion.div
              key="offline-status"
              initial={false}
              animate={{ height: 'auto' }}
              exit={{ height: 0 }}
              transition={{ duration: 0.2, ease: 'easeOut' }}
              className="overflow-hidden"
            >
              {/* A.18b.75: o aviso de offline entra/sai com fade em vez de pular o conteudo. */}
              <FadeTransition show>
                <OfflineStatusBanner />
              </FadeTransition>
            </motion.div>
          </AnimatePresence>
          <UpdateAvailableBanner />
          <Suspense fallback={null}>
            <SwipeIndicator
              swiping={swipingBack}
              direction={swipeDirection}
              distance={swipeDistance}
              destinationLabel={rotuloDestinoDoGesto}
            />
          </Suspense>

          {/* Content with proper padding and safe-area insets */}
          <MainContent className={cn(
            "pt-12 md:pt-4",
            // A.18.116: a barra inferior rende no celular E no tablet
            // (deveRenderizarBarraMobile, ate 1023px). Com `md:pb-4` o respiro
            // sumia em 768-1023px e a barra fixa cobria o fim do conteudo.
            "pb-24 lg:pb-4",
            "px-4 sm:px-6 lg:px-8",
            "min-h-0",
            "transition-all duration-300"
          )}>


            {/* Render direct children as PageTransition is handled in AppRoutes for better SPA experience */}
          {/* Global Navigation Header - Only show when not on home page or auth pages */}
          {!['/', '/auth', '/reset-password', '/install', '/track'].includes(location.pathname) && (
            <header className="print-hidden flex flex-col gap-4 mb-8 sm:flex-row sm:items-center sm:justify-between sm:gap-6 no-export border-b border-border/10 pb-6">
            <div className="flex items-center gap-4">
              <Suspense fallback={null}>
                <BackButton className="shadow-sm" />
              </Suspense>

              <div className="flex flex-col gap-1">
                <Suspense fallback={<div className="h-6 bg-muted/40 animate-pulse rounded-md w-48" />}>
                  <Breadcrumbs />
                </Suspense>
              </div>
            </div>

            {/* Busca global no celular: a barra desktop some abaixo de md. */}
            <div className="md:hidden">
              <SectionErrorBoundary section="Busca global" compact>
                <Suspense fallback={EmptyFallback}>
                  <GlobalSearchBar compact />
                </Suspense>
              </SectionErrorBoundary>
            </div>

            <div className="hidden sm:flex items-center gap-4">
              <Suspense fallback={null}>
                <CommandPaletteTriggerAdvanced />
              </Suspense>
              <CopyViewLinkButton />
              <SectionErrorBoundary section="Busca global" compact>
                <Suspense fallback={EmptyFallback}>
                  <GlobalSearchBar className="hidden md:block w-full min-w-[14rem] max-w-sm" />
                </Suspense>
              </SectionErrorBoundary>
              <div className="flex items-center gap-2 text-xs font-medium text-foreground/70 bg-muted/30 px-3 py-1.5 rounded-full border border-border/40 shadow-inner">
                <NetworkStatusIcon />
                {isOnline ? 'Sistema Online' : 'Sem Conexão'}
              </div>
              <Suspense fallback={null}>
                <RealtimeIndicator />
              </Suspense>
            </div>
          </header>

              )}

            {children}

          {/* Mobile/Tablet top bar */}
          <div className="print-hidden fixed top-2 right-3 z-40 flex md:hidden items-center gap-1.5 safe-area-top" role="toolbar" aria-label="Ações rápidas mobile">
            <Suspense fallback={EmptyFallback}>
              <NetworkStatusIndicator />
            </Suspense>
            <Suspense fallback={EmptyFallback}>
              <OfflineReadyIndicator />
            </Suspense>
            <ThemeToggle />

            {/* Etapa 274 (UI-24): asChild deixa um unico <a> e um unico aria-label. */}
            <Button asChild variant="ghost" size="icon" className="relative min-h-11 min-w-11">
              <Link to="/notifications" aria-label={`Notificações${unreadCount > 0 ? ` (${unreadCount} não lidas)` : ''}`}>
                <Bell className="h-5 w-5" />
                {unreadCount > 0 && (
                  <Badge variant="destructive" className="absolute -top-0.5 -right-0.5 h-5 min-w-[20px] px-1 rounded-full flex items-center justify-center text-[11px] font-bold border-2 border-background">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </Badge>
                  )}
              </Link>
            </Button>
            <InAppNotificationBell compactBadge />
          </div>

          {/* Desktop top bar */}
          <div className="print-hidden fixed top-4 right-4 z-40 hidden md:flex items-center gap-2" role="toolbar" aria-label="Ações rápidas">
            <SectionErrorBoundary section="Favoritos" compact>
              <Suspense fallback={EmptyFallback}>
                <QuickFavoritesBar />
              </Suspense>
            </SectionErrorBoundary>
            <SectionErrorBoundary section="Máquinas" compact>
              <Suspense fallback={EmptyFallback}>
                <OperatorMachinesIndicator />
              </Suspense>
            </SectionErrorBoundary>
            <Suspense fallback={EmptyFallback}>
              <NetworkStatusIndicator />
            </Suspense>
            <Suspense fallback={EmptyFallback}>
              <OfflineReadyIndicator />
            </Suspense>
            <ThemeToggle />

            {/* Etapa 274 (UI-24): asChild deixa um unico <a> e um unico aria-label. */}
            <Button asChild variant="ghost" size="icon" className="relative h-11 w-11">
              <Link to="/notifications" aria-label={`Notificações${unreadCount > 0 ? ` (${unreadCount} não lidas)` : ''}`}>
                <Bell className="h-5 w-5" />
                {unreadCount > 0 && (
                  <Badge variant="destructive" className="absolute -top-1 -right-1 h-5 min-w-[20px] px-1 rounded-full flex items-center justify-center text-[11px] font-bold border-2 border-background">
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </Badge>
                )}
              </Link>
            </Button>

            <InAppNotificationBell />

            <SectionErrorBoundary section="Realtime" compact>
              <Suspense fallback={EmptyFallback}>
                <RealtimeIndicator />
              </Suspense>
            </SectionErrorBoundary>
          </div>



          </MainContent>

          {/* Mobile navigation spacer - mesma regra da barra (celular e tablet) */}
          {deveRenderizarBarraMobile({ isMobile, isTablet }) && (
            <div className="h-20 shrink-0" aria-hidden="true" />
          )}
        </main>

        {/* Mobile navigation */}
        <SectionErrorBoundary section="Navegação mobile" compact>
          <Suspense fallback={EmptyFallback}>
            <MobileNavigation />
          </Suspense>
        </SectionErrorBoundary>

        {/* Mobile FAB */}
        <SectionErrorBoundary section="Ações rápidas" compact>
          <Suspense fallback={EmptyFallback}>
            <MobileQuickActions />
          </Suspense>
        </SectionErrorBoundary>

        {/* Global components */}
        <SectionErrorBoundary section="Assistente" compact>
          <Suspense fallback={EmptyFallback}>
            <AssistantButton />
          </Suspense>
        </SectionErrorBoundary>
        <Suspense fallback={EmptyFallback}>
          <NotificationIntegrator />
        </Suspense>
        {/* CommandPaletteAdvanced é montado globalmente em ProductDesignProvider (gated por auth) */}
        <Suspense fallback={EmptyFallback}>
          <SystemOnboarding />
        </Suspense>
      </div>
    </SessionProvider>
  );
}
