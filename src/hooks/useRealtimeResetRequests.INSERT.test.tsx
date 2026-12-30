import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { ReactNode } from 'react';

// A.10.14 / A.10.63 — a tabela esta no supabase_realtime com REPLICA IDENTITY
// FULL: UPDATE (aprovar/rejeitar) e DELETE chegam no mesmo canal. O aviso do
// gestor so vale para a criacao da solicitacao.

const toastInfo = vi.fn();
vi.mock('sonner', () => ({ toast: { info: (...a: unknown[]) => toastInfo(...a) } }));
vi.mock('@/features/auth', () => ({ useAuth: () => ({ isCoordinator: true, isManager: false, user: { id: 'u1' } }) }));
vi.mock('@/contexts/DirtyFormContext', () => ({ useDirtyGuard: () => ({ confirmIfDirty: (fn: () => void) => fn() }) }));
const navigate = vi.fn();
vi.mock('react-router-dom', async (orig) => ({ ...(await orig<typeof import('react-router-dom')>()), useNavigate: () => navigate }));

const captured: { specs: unknown; onChange: (p: unknown) => void } = { specs: null, onChange: () => {} };
vi.mock('@/lib/realtimeChannel', () => ({
  useRealtimeChannel: (_name: unknown, specs: unknown, onChange: (p: unknown) => void) => {
    captured.specs = specs;
    captured.onChange = onChange;
  },
}));

import { useRealtimeResetRequests } from './useRealtimeResetRequests';

const wrapper = ({ children }: { children: ReactNode }) => <MemoryRouter>{children}</MemoryRouter>;

describe('useRealtimeResetRequests (A.10.14/A.10.63)', () => {
  beforeEach(() => { toastInfo.mockClear(); });

  it('assina somente INSERT em password_reset_requests', () => {
    renderHook(() => useRealtimeResetRequests(), { wrapper });
    expect(captured.specs).toEqual([{ table: 'password_reset_requests', event: 'INSERT' }]);
  });

  it('avisa quando a solicitacao e criada', () => {
    renderHook(() => useRealtimeResetRequests(), { wrapper });
    captured.onChange({ eventType: 'INSERT', new: { user_email: 'a@b.c', requested_by_name: 'Ana', status: 'pending' } });
    expect(toastInfo).toHaveBeenCalledTimes(1);
    expect(toastInfo.mock.calls[0][0]).toBe('Nova solicitação de reset de senha');
  });
});
