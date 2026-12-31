import { describe, it, expect, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

vi.mock('react-router-dom', () => ({
  useLocation: () => ({ pathname: '/kanban' }),
  Link: ({ to, children }: { to: string; children: React.ReactNode }) => <a href={to}>{children}</a>,
}));

vi.mock('@/features/auth', () => ({
  SessionProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  useAuth: () => ({ user: { id: 'u-1', email: 't@t.com' } }),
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

vi.mock('../navigation/GlobalSearchBar', () => ({ GlobalSearchBar: () => <div data-testid="global-search-bar" /> }));
vi.mock('../navigation/Breadcrumbs', () => ({ Breadcrumbs: () => null }));
vi.mock('../navigation/BackButton', () => ({ BackButton: () => null }));
vi.mock('../navigation/SwipeIndicator', () => ({ SwipeIndicator: () => null }));
vi.mock('../navigation/TopProgressBar', () => ({ TopProgressBar: () => null }));
vi.mock('../navigation/MobileNavigation', () => ({ MobileNavigation: () => null }));
vi.mock('../navigation/MobileQuickActions', () => ({ MobileQuickActions: () => null }));
vi.mock('../dashboard/RealtimeIndicator', () => ({ RealtimeIndicator: () => null }));
vi.mock('./OperatorMachinesIndicator', () => ({ OperatorMachinesIndicator: () => null }));
vi.mock('./QuickFavoritesBar', () => ({ QuickFavoritesBar: () => null }));
vi.mock('../offline/OfflineReadyIndicator', () => ({ OfflineReadyIndicator: () => null }));
vi.mock('../onboarding/SystemOnboarding', () => ({ SystemOnboarding: () => null }));

import { MainLayout } from './MainLayout';

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });

// Regressao de producao: o botao flutuante do assistente derrubava o
// SectionErrorBoundary "Assistente" em toda tela (TypeError: Cannot read
// properties of undefined (reading 'get')). O layout nao pode exibir o aviso
// de erro de secao quando o usuario esta autenticado e o resto da tela esta ok.
describe('MainLayout — botao do assistente nao derruba o layout', () => {
  it('monta o botão flutuante sem acionar o fallback de erro da seção', async () => {
    render(
      <QueryClientProvider client={queryClient}>
        <MainLayout>
          <div>conteúdo</div>
        </MainLayout>
      </QueryClientProvider>,
    );

    // O AssistantButton e lazy(): no run frio da suite completa o chunk leva
    // mais de 1s para resolver. Prazo explicito evita flake por tempo de import.
    await waitFor(
      () => {
        expect(screen.getByRole('button', { name: /assistente ia/i })).toBeTruthy();
      },
      { timeout: 15000 },
    );
    expect(screen.queryByText(/erro em assistente/i)).toBeNull();
    expect(screen.queryByText(/erro ao carregar/i)).toBeNull();
  });
});
