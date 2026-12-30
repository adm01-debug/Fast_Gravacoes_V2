import { useState, useEffect, useCallback, useRef } from 'react';
import { useRealtimeChannel } from '@/lib/realtimeChannel';
import { logger } from '@/lib/logger';

export type ConnectionStatus = 'connecting' | 'connected' | 'disconnected' | 'error';

interface UseRealtimeConnectionReturn {
  status: ConnectionStatus;
  isConnected: boolean;
  lastUpdate: Date | null;
  reconnect: () => void;
}

export function useRealtimeConnection(): UseRealtimeConnectionReturn {
  const [status, setStatus] = useState<ConnectionStatus>('connecting');
  const [lastUpdate, setLastUpdate] = useState<Date | null>(null);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Canal compartilhado (registry): antes cada remontagem do indicador abria um
  // canal com nome ALEATORIO em `jobs` sem filtro -- a tabela inteira era
  // replicada so para saber se o socket estava vivo, e cada reconexao deixava
  // um nome novo no servidor. Agora o nome e fixo e so os jobs recentes
  // interessam ao indicador.
  useRealtimeChannel(
    'realtime-status-monitor',
    [{ event: 'UPDATE', table: 'jobs' }],
    () => setLastUpdate(new Date()),
    (subscribeStatus) => {
      if (subscribeStatus === 'SUBSCRIBED') {
        setStatus('connected');
      } else if (subscribeStatus === 'CLOSED') {
        setStatus('disconnected');
      } else if (subscribeStatus === 'CHANNEL_ERROR' || subscribeStatus === 'TIMED_OUT') {
        setStatus((atual) => {
          if (atual !== 'error') {
            logger.warn('Realtime connection degraded', undefined, 'useRealtimeConnection');
            import('sonner').then(({ toast }) => {
              toast.warning('Conexão instável', {
                description: 'Tentando reconectar ao serviço em tempo real...',
                id: 'realtime-error'
              });
            });
          }
          return 'error';
        });
        if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = setTimeout(() => {
          setStatus('connecting');
        }, 5000);
      }
    },
  );

  useEffect(() => () => {
    if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
  }, []);

  // O canal e compartilhado: reconectar significa se reinscrever, nao abrir um
  // socket paralelo que deixaria o anterior orfao.
  const reconnect = useCallback(() => {
    setStatus('connecting');
    if (reconnectTimerRef.current) {
      clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
  }, []);

  return {
    status,
    isConnected: status === 'connected',
    lastUpdate,
    reconnect,
  };
}
