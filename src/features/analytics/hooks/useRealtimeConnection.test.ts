import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { useRealtimeConnection } from './useRealtimeConnection';
import { supabase } from '@/integrations/supabase/client';

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    channel: vi.fn(),
    removeChannel: vi.fn(),
  },
}));

describe('useRealtimeConnection', () => {
  let mockChannel: {
    on: ReturnType<typeof vi.fn>;
    subscribe: ReturnType<typeof vi.fn>;
  };
  let emitirStatus: (status: string) => void;

  beforeEach(() => {
    vi.clearAllMocks();
    emitirStatus = () => {};

    mockChannel = {
      on: vi.fn().mockReturnThis(),
      subscribe: vi.fn((cb: (status: string) => void) => {
        emitirStatus = cb;
        cb('SUBSCRIBED');
        return mockChannel;
      }),
    };

    (supabase.channel as ReturnType<typeof vi.fn>).mockReturnValue(mockChannel);
  });

  it('usa o canal compartilhado e nao abre um por montagem', () => {
    renderHook(() => useRealtimeConnection());
    expect(supabase.channel).toHaveBeenCalledWith('realtime-status-monitor');
  });

  it('fica conectado quando a inscricao sobe', async () => {
    const { result } = renderHook(() => useRealtimeConnection());
    await waitFor(() => expect(result.current.status).toBe('connected'));
    expect(result.current.isConnected).toBe(true);
  });

  it('vira erro quando o canal reporta falha', async () => {
    const { result } = renderHook(() => useRealtimeConnection());
    emitirStatus('CHANNEL_ERROR');
    await waitFor(() => expect(result.current.status).toBe('error'));
    expect(result.current.isConnected).toBe(false);
  });
});
