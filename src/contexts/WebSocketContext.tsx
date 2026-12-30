import { createContext, useContext, useEffect, useState, useCallback, useMemo, ReactNode } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { usePresenceChannel, useRealtimeChannel, type TabelaPublica } from '@/lib/realtimeChannel';

type ConnectionStatus = 'connecting' | 'connected' | 'disconnected' | 'error';

interface SubscribeOptions {
  // AT.98: mesma união de realtimeChannel — nome errado de tabela falha no
  // typecheck em vez de virar canal mudo em runtime.
  table: TabelaPublica;
  event?: 'INSERT' | 'UPDATE' | 'DELETE' | '*';
  filter?: string;
}

interface WebSocketContextType {
  status: ConnectionStatus;
}

type SubscriberProps = {
  channelName: string;
  options: SubscribeOptions;
  callback: (payload: Record<string, unknown>) => void;
};

const WebSocketContext = createContext<WebSocketContextType | undefined>(undefined);

export function WebSocketProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<ConnectionStatus>('connecting');

  // Shared presence channel via realtimeChannel singleton.
  // Sync listener fires when presence state is synchronized, indicating the
  // realtime WS is reachable. The handler must be stable (useCallback) so
  // the singleton isn't torn down on every render.
  const handleHeartbeat = useCallback(() => setStatus('connected'), []);
  usePresenceChannel('heartbeat', handleHeartbeat);


  useEffect(() => {
    // Initial state: connecting → connected when supabase realtime socket opens.
    const checkRealtime = () => {
      const realtime = (supabase as unknown as { realtime?: { isConnected?: () => boolean } }).realtime;
      if (realtime?.isConnected?.()) setStatus('connected');
      else setStatus('connecting');
    };
    checkRealtime();
    const id = setInterval(checkRealtime, 5000);
    return () => clearInterval(id);
  }, []);

  const value = useMemo(() => ({ status }), [status]);

  return (
    <WebSocketContext.Provider value={value}>
      {children}
    </WebSocketContext.Provider>
  );
}

export function useWebSocketContext() {
  const ctx = useContext(WebSocketContext);
  if (!ctx) throw new Error('useWebSocketContext must be used within WebSocketProvider');
  return ctx;
}

/**
 * Assinatura de uma tabela sem montar canal solto. O canal passa pelo registry
 * compartilhado (src/lib/realtimeChannel.ts), entao uma mesma tabela vista por
 * varias telas reaproveita o mesmo socket em vez de abrir um canal por tela.
 */
export function RealtimeSubscriber({ channelName, options, callback }: SubscriberProps) {
  const specs = useMemo(
    () => [{ event: options.event ?? '*', schema: 'public', table: options.table, filter: options.filter }],
    [options.event, options.table, options.filter],
  );
  const onChange = useCallback(
    (payload: unknown) => callback(payload as Record<string, unknown>),
    [callback],
  );
  useRealtimeChannel(channelName, specs, onChange);
  return null;
}
