import { describe, expect, it, vi, beforeEach } from 'vitest';
import { renderHook } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import React from 'react';

const chamadas = vi.hoisted(() => [] as Array<{ nome: string; specs: Array<Record<string, unknown>>; cb: (p: unknown) => void }>);
const toastInfo = vi.hoisted(() => vi.fn());

vi.mock('@/lib/realtimeChannel', () => ({
  useRealtimeChannel: (nome: string, specs: Array<Record<string, unknown>>, cb: (p: unknown) => void) => {
    chamadas.push({ nome, specs, cb });
  },
}));
vi.mock('@/features/auth', () => ({
  useAuth: () => ({ isCoordinator: true, isManager: false, user: { id: 'u1' } }),
}));
vi.mock('@/contexts/DirtyFormContext', () => ({
  useDirtyGuard: () => ({ confirmIfDirty: (fn: () => void) => fn() }),
}));
vi.mock('sonner', () => ({ toast: { info: toastInfo } }));

import { useRealtimeResetRequests } from './useRealtimeResetRequests';

const wrapper = ({ children }: { children: React.ReactNode }) => <MemoryRouter>{children}</MemoryRouter>;

describe('useRealtimeResetRequests (A.10.63)', () => {
  beforeEach(() => {
    chamadas.length = 0;
    toastInfo.mockClear();
  });

  it('assina somente INSERT em password_reset_requests', () => {
    renderHook(() => useRealtimeResetRequests(), { wrapper });
    expect(chamadas).toHaveLength(1);
    expect(chamadas[0].specs).toEqual([{ table: 'password_reset_requests', event: 'INSERT' }]);
  });

  it('avisa o gestor quando chega um pedido novo', () => {
    renderHook(() => useRealtimeResetRequests(), { wrapper });
    chamadas[0].cb({ new: { user_email: 'a@b.com', requested_by_name: 'Ana', status: 'pending' } });
    expect(toastInfo).toHaveBeenCalledTimes(1);
  });
});
