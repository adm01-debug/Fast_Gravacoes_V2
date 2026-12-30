import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';
import ResetPasswordPage from './ResetPasswordPage';

const getSession = vi.fn();

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    auth: {
      getSession: () => getSession(),
      setSession: vi.fn(),
      updateUser: vi.fn().mockResolvedValue({ error: null }),
      signOut: vi.fn().mockResolvedValue({ error: null }),
    },
  },
}));

vi.mock('react-router-dom', () => ({ useNavigate: () => vi.fn() }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string, d?: string) => d ?? k }) }));
vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn(), info: vi.fn() } }));
vi.mock('@/components/accessibility', () => ({ SkipLinks: () => null }));
vi.mock('@/hooks/useDebounce', () => ({ useDebounce: (v: unknown) => v }));

describe('ResetPasswordPage (A.15.43)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getSession.mockResolvedValue({ data: { session: { access_token: 'tok' } } });
  });

  it('mostra a forca da senha enquanto a nova senha e digitada', async () => {
    render(<ResetPasswordPage />);

    const campo = await screen.findByLabelText('Nova senha');
    expect(screen.queryByText(/For.a da senha/)).toBeNull();

    fireEvent.change(campo, { target: { value: 'Abcdef12' } });

    expect(await screen.findByText(/For.a da senha/)).toBeInTheDocument();
  });
});
