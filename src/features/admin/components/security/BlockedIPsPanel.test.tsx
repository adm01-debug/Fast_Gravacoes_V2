import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { BlockedIPsPanel } from './BlockedIPsPanel';
import type { BlockedIP } from '@/features/admin/hooks/useRateLimitLogs';
import { bloqueioEstaAtivo } from '@/features/admin/hooks/useRateLimitLogs';

const mocks = vi.hoisted(() => ({
  useBlockedIPs: vi.fn(),
  useBlockedIPsHistory: vi.fn(),
  useRealtimeBlockedIPs: vi.fn(),
}));

vi.mock('@/features/admin/hooks/useRateLimitLogs', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/features/admin/hooks/useRateLimitLogs')>();
  return {
    ...real,
    useBlockedIPs: mocks.useBlockedIPs,
    useBlockedIPsHistory: mocks.useBlockedIPsHistory,
    useBlockIP: () => ({ mutateAsync: vi.fn(), isPending: false }),
    useUnblockIP: () => ({ mutateAsync: vi.fn(), isPending: false }),
  };
});

vi.mock('@/features/admin/hooks/useSecurityEvents', () => ({
  useRealtimeBlockedIPs: mocks.useRealtimeBlockedIPs,
}));

const passado = new Date(Date.now() - 3_600_000).toISOString();

const vencido: BlockedIP = {
  id: 'vencido',
  ip_address: '10.0.0.9',
  reason: 'abuso',
  blocked_at: new Date(Date.now() - 7_200_000).toISOString(),
  expires_at: passado,
  is_permanent: false,
  blocked_by: null,
  unblocked_at: null,
  unblocked_by: null,
  request_count_at_block: 10,
  created_at: passado,
};

describe('BlockedIPsPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.useBlockedIPs.mockReturnValue({ data: [], isLoading: false });
    mocks.useBlockedIPsHistory.mockReturnValue({ data: [vencido] });
    mocks.useRealtimeBlockedIPs.mockReturnValue({ newBlocks: [vencido] });
  });

  it('nao conta nem lista o bloqueio vencido que ficou no estado do realtime', () => {
    render(<BlockedIPsPanel />);

    expect(screen.getByText('Ativos (0)')).toBeInTheDocument();
    expect(screen.getByText('Nenhum IP bloqueado no momento')).toBeInTheDocument();
    expect(screen.queryByText('10.0.0.9')).not.toBeInTheDocument();
  });

  it('bloqueioEstaAtivo nega o prazo vencido e aceita permanente e sem prazo', () => {
    const agora = Date.now();
    expect(bloqueioEstaAtivo(vencido, agora)).toBe(false);
    expect(bloqueioEstaAtivo({ ...vencido, is_permanent: true }, agora)).toBe(true);
    expect(bloqueioEstaAtivo({ ...vencido, expires_at: null }, agora)).toBe(true);
    expect(bloqueioEstaAtivo({ ...vencido, expires_at: null, unblocked_at: passado }, agora)).toBe(false);
  });
});
