import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import React from 'react';

// A.19.4: no celular nao existe hover; o toque tem de aquecer a rota.
const { prefetchRoute } = vi.hoisted(() => ({ prefetchRoute: vi.fn() }));

vi.mock('@/lib/prefetch', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/prefetch')>();
  return { ...real, prefetchRoute, prefetchRoutes: vi.fn() };
});
vi.mock('@/hooks/use-device', () => ({
  useDevice: () => ({ isMobile: true, isTablet: false, prefersReducedMotion: true }),
}));
vi.mock('@/features/auth', () => ({
  useAuth: () => ({ role: 'coordinator' }),
}));
vi.mock('@/hooks/useAlertCount', () => ({ useAlertCount: () => 0 }));
vi.mock('@/features/notifications', () => ({ useNotifications: () => ({ unreadCount: 0 }) }));
vi.mock('@/hooks/use-haptic-feedback', () => ({ useHapticFeedback: () => ({ trigger: vi.fn() }) }));
vi.mock('@/hooks/use-back-navigation', () => ({ useBackNavigation: () => ({ voltar: vi.fn() }) }));
vi.mock('@/contexts/DirtyFormContext', () => ({ useDirtyGuard: () => ({ confirmIfDirty: () => true }) }));
vi.mock('@/hooks/use-scroll-direction', () => ({ useScrollDirection: () => ({ isVisible: true }) }));
vi.mock('@/lib/soundFeedback', () => ({ SoundFeedback: { navForward: vi.fn() } }));

import { MobileNavigation } from './MobileNavigation';

describe('barra inferior mobile — prefetch no toque (A.19.4)', () => {
  beforeEach(() => prefetchRoute.mockClear());

  it('aquece a rota de destino no pointerdown do item', () => {
    render(<MemoryRouter><MobileNavigation /></MemoryRouter>);
    const item = screen.getByRole('button', { name: /Agenda/i });
    fireEvent.pointerDown(item);
    expect(prefetchRoute).toHaveBeenCalledWith('/calendar/daily');
  });

  it('nao aquece no clique puro, so no toque', () => {
    render(<MemoryRouter><MobileNavigation /></MemoryRouter>);
    fireEvent.click(screen.getByRole('button', { name: /Kanban/i }));
    expect(prefetchRoute).not.toHaveBeenCalled();
  });
});
