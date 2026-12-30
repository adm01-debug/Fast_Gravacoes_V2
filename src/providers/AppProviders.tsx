import { ReactNode, type ComponentType } from "react";
import { HelmetProvider } from "react-helmet-async";
import { MotionConfig } from "framer-motion";
import { ProviderComposer } from "./ProviderComposer";
import { ThemeProvider } from "next-themes";
import { BrowserRouter } from "react-router-dom";
import { QueryClientProvider } from "@tanstack/react-query";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider } from "@/features/auth";
import { ReauthProvider } from "@/contexts/ReauthContext";
import { EfficiencyNotificationProvider } from "@/features/notifications/components/EfficiencyNotificationProvider";
import { RealtimeNotificationsProvider } from "@/features/notifications/components/RealtimeNotificationsProvider";
import { OfflineSyncProvider } from "@/contexts/OfflineSyncContext";
import { ProductDesignProvider } from "@/components/design-system/ProductDesignProvider";
import { CelebrationProvider } from "@/components/ui/celebration";
import { FeedbackProvider } from "@/components/feedback/FeedbackProvider";
import { NetworkStatusProvider } from "@/hooks/useNetworkStatus";
// OfflineProvider removed (redundant)
import { ErrorBoundary } from "@/components/ui/error-boundary";
import { NavigationListener } from "@/components/navigation/NavigationListener";
import { Suspense } from "react";
import { lazyWithRetry } from "@/lib/lazyWithRetry";

// Montado aqui (não no MainLayout) para cobrir também rotas públicas e
// páginas sem layout — o guard é só DOM/history, não depende do layout.
const DialogHistoryGuard = lazyWithRetry(() => import("@/components/navigation/DialogHistoryGuard").then(m => ({ default: m.DialogHistoryGuard })));
import { InAppNotificationWatcher } from "@/features/notifications/components/InAppNotificationWatcher";
import { SmartAlertsWatcher } from "@/features/notifications/components/SmartAlertsWatcher";
import { BIAlertsWatcher } from "@/features/analytics/components/bi/BIAlertsWatcher";

import { BreadcrumbProvider } from "@/contexts/BreadcrumbContext";
import { ConfirmationProvider } from "@/contexts/ConfirmationContext";
import { FeatureFlagsProvider } from "@/contexts/FeatureFlagsContext";
import { NotificationsProvider } from "@/contexts/NotificationsContext";
import { ThemeContextProvider } from "@/contexts/ThemeContext";
import { UserPreferencesProvider } from "@/contexts/UserPreferencesContext";
import { HighContrastObserver } from "@/components/settings/HighContrastObserver";
import { WebSocketProvider } from "@/contexts/WebSocketContext";
import { TransitionConfigProvider } from "@/contexts/TransitionConfigContext";
import { DirtyGuardProvider } from "@/contexts/DirtyFormContext";
import { useAuth } from "@/features/auth";

import { createQueryClient } from "@/lib/queryConfig";

const queryClient = createQueryClient();

function ProductDesignFeatureProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  // Só depende de `user`, não de `isLoading`: `isLoading` também cobre o
  // fetch (rede) de profile/role em AuthProvider.fetchUserData, que o
  // CommandPaletteAdvanced não usa (nem ele nem CommandPaletteCommands
  // consultam `role`/`profile` — só `signOut`). Gatear nele atrasava a
  // montagem da paleta em vários segundos após um hard refresh (Cmd+K
  // silenciosamente não fazia nada nesse intervalo), e era a causa raiz de
  // accessibility.spec.ts:44/77 falharem: page.goto('/') remonta o
  // AuthProvider do zero, e a suíte só aguarda 1s antes do Cmd+K — tempo
  // insuficiente para a viagem de rede de profile+role, mas suficiente para
  // a sessão ser restaurada (o que já habilita `user`).
  const isAuthenticated = Boolean(user?.id);

  return (
    <ProductDesignProvider
      enableOnboarding
      enableCommandPalette={isAuthenticated}
      enableKeyboardShortcuts
      enableToastWithUndo
    >
      {children}
    </ProductDesignProvider>
  );
}

// A ordem é significativa — não é alfabética nem estética:
//   AuthProvider   fornece user; tudo que consulta papel depende dele.
//   ReauthProvider vem logo depois porque reaproveita a sessão do Auth.
//   OfflineSync precisa vir antes de Notification/WebSocket: as filas de
//                  escrita offline são o que evita perda de produção no kiosk.
//   NetworkStatus  é lido por OfflineSync e pelos indicadores de layout.
//   WebSocket      expõe o status do socket de tempo real ao kiosk.
//   Notifications  e os providers de UX ficam por último: consomem os demais.
const APP_PROVIDERS: ComponentType<{ children: ReactNode }>[] = [
  ThemeContextProvider,
  TransitionConfigProvider,
  TooltipProvider,
  UserPreferencesProvider,
  FeatureFlagsProvider,
  BreadcrumbProvider,
  ConfirmationProvider,
  NotificationsProvider,
  AuthProvider,
  ReauthProvider,
  OfflineSyncProvider,
  NetworkStatusProvider,
  WebSocketProvider,
  EfficiencyNotificationProvider,
  RealtimeNotificationsProvider,
  ProductDesignFeatureProvider,
  CelebrationProvider,
  FeedbackProvider,
];

function ComposedProviders({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider attribute="class" defaultTheme="dark" enableSystem disableTransitionOnChange>
      {/* A.18.56: respeita "reduzir movimento" do sistema operacional em todas
          as animacoes framer-motion, sem desligar animacao por componente. */}
      <MotionConfig reducedMotion="user">
        <ProviderComposer providers={APP_PROVIDERS}>
          {children}
        </ProviderComposer>
      </MotionConfig>
    </ThemeProvider>
  );
}

function Observers() {
  const { user } = useAuth();
  // Só depende de `user`, não de `isLoading` (mesmo raciocínio de
  // ProductDesignFeatureProvider acima): nenhum dos 3 watchers consome
  // role/profile, só `user?.id` — gatear em isLoading atrasaria a
  // montagem deles em segundos após um hard refresh sem necessidade.
  const isAuthenticated = Boolean(user?.id);

  return (
    <>
      <NavigationListener />
      <Suspense fallback={null}>
        <DialogHistoryGuard />
      </Suspense>
      {isAuthenticated && (
        <>
          <InAppNotificationWatcher />
          <SmartAlertsWatcher />
          <BIAlertsWatcher />
        </>
      )}
    </>
  );
}

export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <HelmetProvider>
      <ErrorBoundary>
        <QueryClientProvider client={queryClient}>
          <BrowserRouter>
            <DirtyGuardProvider>
              <ComposedProviders>
                <HighContrastObserver />
                <Observers />
                {children}
              </ComposedProviders>
            </DirtyGuardProvider>
          </BrowserRouter>
        </QueryClientProvider>
      </ErrorBoundary>
    </HelmetProvider>
  );
}
