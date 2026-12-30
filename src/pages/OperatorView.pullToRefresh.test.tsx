import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
import React from 'react';
import { TooltipProvider } from '@/components/ui/tooltip';

const { refetchAllMock } = vi.hoisted(() => ({ refetchAllMock: vi.fn() }));

const productionState: Record<string, unknown> = {};

vi.mock('react-router-dom', () => ({
  useNavigate: () => vi.fn(),
  // A.18.124: o painel passou a ler ?modal= da URL (useJobDeepLink).
  useSearchParams: () => [new URLSearchParams(), vi.fn()],
  // O botao do modo kiosk navega por <Link to="/kiosk">.
  Link: ({ to, children, ...rest }: { to: string; children: React.ReactNode }) => (
    <a href={to} {...rest}>{children}</a>
  ),
}));

vi.mock('@/components/layout/MainLayout', () => ({
  MainLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

vi.mock('@/features/production', () => ({
  useOperatorDashboardData: () => productionState,
}));

vi.mock('@/features/jobs', () => ({
  useUpdateJobStatus: () => ({ mutateAsync: vi.fn() }),
  useJobNavigation: () => ({}),
}));

vi.mock('@/features/notifications', () => ({ notifyStatusChange: vi.fn() }));

vi.mock('@/features/auth', () => ({ useAuth: () => ({ user: { id: 'u1' } }) }));

vi.mock('@/contexts/OfflineSyncContext', () => ({
  useOfflineSyncContext: () => ({ isOnline: true, cacheData: vi.fn(), updateJobOffline: vi.fn() }),
}));

// Filhos pesados trocados por marcadores: o teste olha o invólucro da tela,
// não o conteúdo de cada cartão.
vi.mock('@/components/jobs/JobDetailsModal', () => ({ JobDetailsModal: () => null }));
vi.mock('@/components/operator/ProductionRegistrationModal', () => ({ ProductionRegistrationModal: () => null }));
vi.mock('@/components/operator/PreProductionChecklistModal', () => ({ PreProductionChecklistModal: () => null }));
vi.mock('@/components/operator/ShiftSummaryCard', () => ({ ShiftSummaryCard: () => <div>resumo-turno</div> }));
vi.mock('@/components/operator/OperatorQuickHistory', () => ({ OperatorQuickHistory: () => <div>historico</div> }));
vi.mock('@/components/offline/OfflineSyncIndicator', () => ({ OfflineSyncIndicator: () => null }));
vi.mock('@/components/voice/VoiceCommands', () => ({ VoiceButton: () => null }));

import OperatorView from './OperatorView';

function setProduction(overrides: Record<string, unknown> = {}) {
  Object.keys(productionState).forEach((k) => delete productionState[k]);
  Object.assign(productionState, {
    jobs: [],
    machines: [{ id: 'mach-1', name: 'Tampografica 02' }],
    isLoading: false,
    error: null,
    refetchAll: refetchAllMock,
    getTechniqueById: () => undefined,
    getMachineById: () => undefined,
    assignedMachineIds: ['mach-1'],
    ...overrides,
  });
}

function renderPage() {
  return render(
    <TooltipProvider>
      <OperatorView />
    </TooltipProvider>
  );
}

// jsdom nao constroi TouchEvent com lista de toques: o evento e montado a mao.
function fireTouch(target: HTMLElement, type: string, clientY?: number) {
  const event = new Event(type, { bubbles: true, cancelable: true });
  if (clientY !== undefined) {
    Object.defineProperty(event, 'touches', { value: [{ clientY }] });
  }
  act(() => {
    target.dispatchEvent(event);
  });
}

function pull(target: HTMLElement, from: number, to: number) {
  fireTouch(target, 'touchstart', from);
  fireTouch(target, 'touchmove', to);
  fireTouch(target, 'touchend');
}

describe('OperatorView — puxe para atualizar e contêiner responsivo', () => {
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
    // Em desktop o MobilePullToRefresh repassa os filhos; o teste simula toque.
    Object.defineProperty(window, 'ontouchstart', { value: {}, configurable: true });
  });

  beforeEach(() => {
    refetchAllMock.mockClear();
    localStorage.clear();
    setProduction();
  });

  it('envolve a tela no contêiner responsivo com largura máxima', () => {
    const { container } = renderPage();

    const responsive = container.querySelector('.max-w-screen-2xl');
    expect(responsive).not.toBeNull();
    expect(responsive?.className).toContain('mx-auto');
    expect(screen.getByText('Visão do Operador')).toBeInTheDocument();
  });

  // O PullToRefresh ja aplica `relative overflow-y-auto overscroll-y-contain`:
  // qualquer altura passada por fora o transforma num segundo contêiner de
  // rolagem dentro do scroll da página (rolagem dupla no celular).
  it('nao impoe altura ao contêiner de puxar, para nao criar rolagem dupla', () => {
    const { container } = renderPage();

    const puller = container.querySelector('.overscroll-y-contain') as HTMLElement | null;
    expect(puller).not.toBeNull();
    expect(puller?.className).not.toMatch(/\bh-full\b|\bh-screen\b|\bmax-h-|\bh-\[/);
  });

  it('o gesto de puxar no topo dispara refetchAll', async () => {
    const { container } = renderPage();

    const puller = container.querySelector('.overscroll-y-contain') as HTMLElement | null;
    expect(puller).not.toBeNull();

    pull(puller as HTMLElement, 10, 400);

    await waitFor(() => expect(refetchAllMock).toHaveBeenCalledTimes(1));
  });

  it('um arrasto curto não dispara atualização', async () => {
    const { container } = renderPage();
    const target = container.querySelector('.overscroll-y-contain') as HTMLElement;

    pull(target, 10, 40);

    await new Promise((r) => setTimeout(r, 20));
    expect(refetchAllMock).not.toHaveBeenCalled();
  });
});
