import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { BlockedIPsPanel } from './BlockedIPsPanel';
import { ConfirmationProvider } from '@/contexts/ConfirmationContext';
import {
  useBlockedIPs,
  useBlockedIPsHistory,
  useBlockIP,
  useUnblockIP,
  type BlockedIP,
} from '@/features/admin/hooks/useRateLimitLogs';
import { useRealtimeBlockedIPs } from '@/features/admin/hooks/useSecurityEvents';

vi.mock('@/features/admin/hooks/useRateLimitLogs', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/features/admin/hooks/useRateLimitLogs')>();
  return {
    ...real,
    useBlockedIPs: vi.fn(),
    useBlockedIPsHistory: vi.fn(),
    useBlockIP: vi.fn(),
    useUnblockIP: vi.fn(),
  };
});

vi.mock('@/features/admin/hooks/useSecurityEvents', () => ({
  useRealtimeBlockedIPs: vi.fn(),
}));

const futuro = new Date(Date.now() + 3_600_000).toISOString();
const passado = new Date(Date.now() - 3_600_000).toISOString();

const bloqueio = (over: Partial<BlockedIP> = {}): BlockedIP => ({
  id: 'b1',
  ip_address: '10.0.0.1',
  reason: 'forca bruta',
  blocked_at: passado,
  expires_at: futuro,
  is_permanent: false,
  blocked_by: null,
  unblocked_at: null,
  unblocked_by: null,
  request_count_at_block: 12,
  created_at: passado,
  ...over,
});

const vencido = bloqueio({ id: 'vencido', ip_address: '10.0.0.9', expires_at: passado });
const permanente = bloqueio({
  id: 'permanente',
  ip_address: '10.0.0.7',
  is_permanent: true,
  expires_at: null,
});

describe('BlockedIPsPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useBlockedIPs).mockReturnValue({
      data: [vencido, permanente],
      isLoading: false,
    } as unknown as ReturnType<typeof useBlockedIPs>);
    vi.mocked(useBlockedIPsHistory).mockReturnValue({
      data: [vencido, permanente],
      isLoading: false,
    } as unknown as ReturnType<typeof useBlockedIPsHistory>);
    vi.mocked(useBlockIP).mockReturnValue({
      isPending: false,
      mutateAsync: vi.fn(),
    } as unknown as ReturnType<typeof useBlockIP>);
    vi.mocked(useUnblockIP).mockReturnValue({
      isPending: false,
      mutateAsync: vi.fn(),
    } as unknown as ReturnType<typeof useUnblockIP>);
    vi.mocked(useRealtimeBlockedIPs).mockReturnValue({
      newBlocks: [],
    } as unknown as ReturnType<typeof useRealtimeBlockedIPs>);
  });

  it('conta como ativo só o bloqueio que o login realmente barra', () => {
    render(<BlockedIPsPanel />, { wrapper: ConfirmationProvider });

    expect(screen.getByRole('tab', { name: /Ativos \(1\)/ })).toBeTruthy();
    expect(screen.getByRole('tab', { name: /Expirados \(1\)/ })).toBeTruthy();
    // Aba ativa mostra o permanente e não o vencido.
    expect(screen.getByText('10.0.0.7')).toBeTruthy();
    expect(screen.queryByText('10.0.0.9')).toBeNull();
  });

  it('lista o vencido na aba Expirados com a data de validade', () => {
    render(<BlockedIPsPanel />, { wrapper: ConfirmationProvider });

    fireEvent.mouseDown(screen.getByRole('tab', { name: /Expirados/ }));

    expect(screen.getByText('10.0.0.9')).toBeTruthy();
    expect(screen.getByText(/Venceu em/)).toBeTruthy();
  });

  it('mostra o estado vazio quando nenhum bloqueio está valendo', () => {
    vi.mocked(useBlockedIPs).mockReturnValue({
      data: [vencido],
      isLoading: false,
    } as unknown as ReturnType<typeof useBlockedIPs>);

    render(<BlockedIPsPanel />, { wrapper: ConfirmationProvider });

    expect(screen.getByRole('tab', { name: /Ativos \(0\)/ })).toBeTruthy();
    expect(screen.getByText('Nenhum IP bloqueado no momento')).toBeTruthy();
  });
  it('nao lista nem conta o bloqueio vencido que ficou no estado do realtime', () => {
    vi.mocked(useBlockedIPs).mockReturnValue({
      data: [],
      isLoading: false,
    } as unknown as ReturnType<typeof useBlockedIPs>);
    vi.mocked(useRealtimeBlockedIPs).mockReturnValue({
      newBlocks: [vencido],
    } as unknown as ReturnType<typeof useRealtimeBlockedIPs>);

    render(<BlockedIPsPanel />, { wrapper: ConfirmationProvider });

    expect(screen.getByRole('tab', { name: /Ativos \(0\)/ })).toBeTruthy();
    expect(screen.getByText('Nenhum IP bloqueado no momento')).toBeTruthy();
    expect(screen.queryByText('10.0.0.9')).toBeNull();
  });

  it('lista o bloqueio novo do realtime enquanto a validade esta no futuro', () => {
    vi.mocked(useBlockedIPs).mockReturnValue({
      data: [],
      isLoading: false,
    } as unknown as ReturnType<typeof useBlockedIPs>);
    vi.mocked(useRealtimeBlockedIPs).mockReturnValue({
      newBlocks: [bloqueio({ id: 'novo', ip_address: '10.0.0.5' })],
    } as unknown as ReturnType<typeof useRealtimeBlockedIPs>);

    render(<BlockedIPsPanel />, { wrapper: ConfirmationProvider });

    expect(screen.getByRole('tab', { name: /Ativos \(1\)/ })).toBeTruthy();
    expect(screen.getByText('10.0.0.5')).toBeTruthy();
  });
});
