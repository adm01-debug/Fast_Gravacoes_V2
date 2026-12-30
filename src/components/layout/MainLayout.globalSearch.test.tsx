import { describe, it, expect, vi, beforeAll } from 'vitest';
import { render, screen } from '@testing-library/react';
import React from 'react';

vi.mock('react-router-dom', () => ({
  useLocation: () => ({ pathname: '/kanban' }),
  Link: ({ to, children }: { to: string; children: React.ReactNode }) => <a href={to}>{children}</a>,
}));

vi.mock('@/features/auth', () => ({
  SessionProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  // A.18.130: o layout registra a ultima tela visitada por usuario.
  useAuth: () => ({ user: null }),
}));

vi.mock('@/features/notifications', () => ({
  useNotifications: () => ({ unreadCount: 0 }),
  NotificationIntegrator: () => null,
}));

vi.mock('./AppSidebar', () => ({ AppSidebar: () => null }));
vi.mock('./ThemeToggle', () => ({ ThemeToggle: () => null }));
vi.mock('../offline/OfflineStatusBanner', () => ({ OfflineStatusBanner: () => null }));
vi.mock('@/hooks/useNetworkStatus', () => ({
  NetworkStatusIndicator: () => null,
  NetworkStatusIcon: () => null,
  useNetworkStatus: () => ({ isOnline: true, isSlowConnection: false }),
}));
vi.mock('@/hooks/usePageTitle', () => ({ usePageTitle: vi.fn() }));
vi.mock('@/hooks/use-navigation-hotkeys', () => ({ useNavigationHotkeys: vi.fn() }));
vi.mock('@/hooks/use-swipe-gesture', () => ({ useSwipeGesture: () => ({ ref: { current: null } }) }));
vi.mock('@/hooks/use-smart-back', () => ({ useSmartBack: () => ({ canGoBack: false, goBack: vi.fn() }) }));
vi.mock('@/hooks/use-deeplink-focus', () => ({ useDeepLinkFocus: vi.fn() }));
vi.mock('@/contexts/DirtyFormContext', () => ({ useDirtyGuard: () => ({ confirmIfDirty: vi.fn() }) }));
vi.mock('@/components/navigation/DialogHistoryGuard', () => ({ hasActiveDialogSentinel: () => false }));
vi.mock('@/lib/navTelemetry', () => ({ trackNavBack: vi.fn() }));

// Filhos carregados por lazy: trocados por marcadores para que o Suspense
// resolva sem puxar meia aplicacao.
vi.mock('../navigation/GlobalSearchBar', () => ({ GlobalSearchBar: () => <div data-testid="global-search-bar" /> }));
vi.mock('../navigation/Breadcrumbs', () => ({ Breadcrumbs: () => null }));
vi.mock('../navigation/BackButton', () => ({ BackButton: () => null }));
vi.mock('../navigation/SwipeIndicator', () => ({ SwipeIndicator: () => null }));
vi.mock('../navigation/TopProgressBar', () => ({ TopProgressBar: () => null }));
vi.mock('../navigation/MobileNavigation', () => ({ MobileNavigation: () => null }));
vi.mock('../navigation/MobileQuickActions', () => ({ MobileQuickActions: () => null }));
vi.mock('../assistant/AssistantButton', () => ({ AssistantButton: () => null }));
vi.mock('../dashboard/RealtimeIndicator', () => ({ RealtimeIndicator: () => null }));
vi.mock('./OperatorMachinesIndicator', () => ({ OperatorMachinesIndicator: () => null }));
vi.mock('./QuickFavoritesBar', () => ({ QuickFavoritesBar: () => null }));
vi.mock('../offline/OfflineReadyIndicator', () => ({ OfflineReadyIndicator: () => null }));
vi.mock('../onboarding/SystemOnboarding', () => ({ SystemOnboarding: () => null }));

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MainLayout } from './MainLayout';

// A.10.13: o layout assina o canal entre abas via React Query, entao o teste
// precisa do provider como a aplicacao fornece.
const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });

describe('MainLayout — busca global no cabeçalho', () => {
  beforeAll(() => {
    if (!window.matchMedia) {
      window.matchMedia = ((query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: () => {},
        removeListener: () => {},
        addEventListener: () => {},
        removeEventListener: () => {},
        dispatchEvent: () => false,
      })) as unknown as typeof window.matchMedia;
    }
  });

  it('monta a barra de busca dentro do cabeçalho de navegação', async () => {
    render(
      <QueryClientProvider client={queryClient}>
        <MainLayout>
          <div>conteudo</div>
        </MainLayout>
      </QueryClientProvider>
    );

    // A busca existe em duas apresentações (celular e desktop), ambas no cabeçalho.
    const barras = await screen.findAllByTestId('global-search-bar');
    expect(barras.length).toBe(2);
    for (const bar of barras) {
      expect(bar.closest('header')).not.toBeNull();
    }
  });
});
