import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { TPMNotificationPreferencesCard } from './TPMNotificationPreferencesCard';

vi.mock('@/features/notifications/hooks/usePushNotifications', () => ({
  usePushNotifications: () => ({
    permission: 'granted',
    isSupported: true,
    requestPermission: vi.fn(),
    sendNotification: vi.fn(),
  }),
}));

vi.mock('@/features/notifications/hooks/useNotificationSounds', () => ({
  useNotificationSounds: () => ({ playAlertSound: vi.fn() }),
}));

vi.mock('@/lib/realtimeChannel', () => ({ useRealtimeChannel: vi.fn() }));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    auth: { getUser: vi.fn().mockResolvedValue({ data: { user: null }, error: null }) },
    from: vi.fn(() => ({ select: vi.fn().mockResolvedValue({ data: [], error: null }) })),
    channel: vi.fn(() => ({ on: vi.fn().mockReturnThis(), subscribe: vi.fn() })),
    removeChannel: vi.fn(),
  },
}));

const CHAVE = 'tpm_notification_preferences';

const lerSalvo = () => JSON.parse(localStorage.getItem(CHAVE) ?? '{}');

describe('TPMNotificationPreferencesCard', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('mostra os avisos ligados no padrao e os cinco controles', () => {
    render(<TPMNotificationPreferencesCard />);

    const switches = screen.getAllByRole('switch');
    expect(switches).toHaveLength(5);
    for (const controle of switches) expect(controle).toHaveAttribute('data-state', 'checked');
  });

  it('grava a preferencia desligada para os avisos disparados fora do React', async () => {
    render(<TPMNotificationPreferencesCard />);

    fireEvent.click(screen.getByRole('switch', { name: 'Manutencao atrasada' }));

    await waitFor(() => expect(lerSalvo().overdueMaintenance).toBe(false));
    expect(screen.getByRole('switch', { name: 'Manutencao atrasada' })).toHaveAttribute('data-state', 'unchecked');
    // As outras continuam ligadas: desligar uma nao afeta as demais
    expect(lerSalvo().upcomingMaintenance).toBe(true);
    expect(lerSalvo().criticalAlerts).toBe(true);
  });

  it('carrega a preferencia ja salva ao abrir a tela', () => {
    localStorage.setItem(CHAVE, JSON.stringify({ overdueMaintenance: false, soundEnabled: false }));

    render(<TPMNotificationPreferencesCard />);

    expect(screen.getByRole('switch', { name: 'Manutencao atrasada' })).toHaveAttribute('data-state', 'unchecked');
    expect(screen.getByRole('switch', { name: 'Som nos avisos criticos' })).toHaveAttribute('data-state', 'unchecked');
    expect(screen.getByRole('switch', { name: 'Manutencao vencendo' })).toHaveAttribute('data-state', 'checked');
  });
});