import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

// A.18.110: o menu do botão flutuante tinha rótulo, mas não fechava com Escape
// nem devolvia o foco para quem abriu.

const navigate = vi.fn();
vi.mock('react-router-dom', async () => {
  const real = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return { ...real, useNavigate: () => navigate };
});
vi.mock('@/hooks/use-device', () => ({ useDevice: () => ({ isMobile: true, prefersReducedMotion: true }) }));
vi.mock('@/features/auth', () => ({ useAuth: () => ({ role: 'coordinator' }) }));
vi.mock('@/hooks/use-haptic-feedback', () => ({ useHapticFeedback: () => ({ trigger: vi.fn() }) }));
vi.mock('@/contexts/DirtyFormContext', () => ({ useDirtyGuard: () => ({ confirmIfDirty: (fn: () => void) => fn() }) }));

import { MobileQuickActions } from './MobileQuickActions';

const abrir = () => {
  const fab = screen.getByRole('button', { name: 'Ações rápidas' });
  fireEvent.click(fab);
  return fab;
};

describe('MobileQuickActions — teclado (A.18.110)', () => {
  beforeEach(() => navigate.mockClear());

  it('Escape fecha o menu e devolve o foco ao botão', () => {
    render(<MemoryRouter><MobileQuickActions /></MemoryRouter>);
    const fab = abrir();
    expect(screen.getByRole('button', { name: 'Fechar menu' })).toBeTruthy();
    act(() => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    expect(screen.queryByRole('button', { name: 'Fechar menu' })).toBeNull();
    expect(document.activeElement).toBe(fab);
  });

  it('ao abrir, o foco vai para a primeira ação', () => {
    render(<MemoryRouter><MobileQuickActions /></MemoryRouter>);
    abrir();
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Novo Job');
  });

  it('anuncia o menu que controla (aria-controls)', () => {
    render(<MemoryRouter><MobileQuickActions /></MemoryRouter>);
    abrir();
    const fab = screen.getByRole('button', { name: 'Fechar menu' });
    expect(fab.getAttribute('aria-controls')).toBe('mobile-quick-actions-menu');
    expect(document.getElementById('mobile-quick-actions-menu')).toBeTruthy();
  });
});