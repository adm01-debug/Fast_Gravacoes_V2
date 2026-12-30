import { useEffect, useState, useCallback } from 'react';
import { useAuth } from '@/features/auth';
import { createAppError } from '@/lib/errorHandling';
import { logger } from '@/lib/logger';
import { usePresenceChannel } from '@/lib/realtimeChannel';

const PRESENCE_ERROR_CONTEXT = {
  track: { entity: 'operator_presence', operation: 'track' },
  sync: { entity: 'operator_presence', operation: 'sync' },
};

// A.8.56: `lastSeen` vivia so na memoria do componente. Ao recarregar a
// pagina (ou abrir outro dispositivo) o operador que tinha acabado de sair
// aparecia como "nunca visto", e a tela de Operadores perdia a informacao
// mais util do plantao: quem saiu e quando. Nao existe coluna no banco para
// isso e presencar e' dado de sessao — fica no navegador, que ja guarda os
// filtros da mesma tela.
const LAST_SEEN_STORAGE_KEY = 'operator-last-seen-v1';
const LAST_SEEN_LIMIT = 200;

function lerLastSeenSalvo(): Map<string, Date> {
  try {
    const bruto = localStorage.getItem(LAST_SEEN_STORAGE_KEY);
    if (!bruto) return new Map();
    const parsed = JSON.parse(bruto) as Record<string, string>;
    const mapa = new Map<string, Date>();
    for (const [usuario, iso] of Object.entries(parsed)) {
      const data = new Date(iso);
      if (!Number.isNaN(data.getTime())) mapa.set(usuario, data);
    }
    return mapa;
  } catch {
    return new Map();
  }
}

function salvarLastSeen(mapa: Map<string, Date>) {
  try {
    const entradas = [...mapa.entries()]
      .sort((a, b) => b[1].getTime() - a[1].getTime())
      .slice(0, LAST_SEEN_LIMIT);
    localStorage.setItem(LAST_SEEN_STORAGE_KEY, JSON.stringify(Object.fromEntries(entradas)));
  } catch {
    // modo privado / quota cheia: a tela continua funcionando com o que tem em memoria
  }
}

interface PresenceState {
  [key: string]: {
    user_id: string;
    online_at: string;
  }[];
}

export function useOperatorPresence() {
  const { user } = useAuth();
  const [onlineUsers, setOnlineUsers] = useState<Set<string>>(new Set());
  const [lastSeen, setLastSeen] = useState<Map<string, Date>>(lerLastSeenSalvo);
  const [isTracking, setIsTracking] = useState(false);

  // Sync handler: updates the online set from the current presence state.
  const handleSync = useCallback((state: Record<string, unknown>) => {
    const online = new Set<string>();
    Object.values(state).forEach((presences) => {
      (presences as PresenceState[keyof PresenceState]).forEach((presence) => {
        if (presence.user_id) online.add(presence.user_id);
      });
    });
    setOnlineUsers(online);
  }, []);

  const handleJoin = useCallback((newPresences: unknown[]) => {
    setOnlineUsers((prev) => {
      const updated = new Set(prev);
      (newPresences as Array<{ user_id?: string }>).forEach((presence) => {
        if (presence.user_id) updated.add(presence.user_id);
      });
      return updated;
    });
  }, []);

  const handleLeave = useCallback((leftPresences: unknown[]) => {
    const now = new Date();
    setOnlineUsers((prev) => {
      const updated = new Set(prev);
      (leftPresences as Array<{ user_id?: string }>).forEach((presence) => {
        if (presence.user_id) {
          updated.delete(presence.user_id);
          setLastSeen((prevLastSeen) => {
            const newMap = new Map(prevLastSeen);
            newMap.set(presence.user_id ?? '', now);
            salvarLastSeen(newMap);
            return newMap;
          });
        }
      });
      return updated;
    });
  }, []);

  // Shared presence channel via realtimeChannel singleton — handles
  // StrictMode double-mount and multi-consumer scenarios.
  const channel = usePresenceChannel('operators-presence', handleSync, handleJoin, handleLeave);

  // Once the channel exists (singleton pattern), we register our own
  // presence tracking. Runs only when both `channel` and `user.id` are
  // available, so we don't track before login.
  useEffect(() => {
    if (!channel || !user?.id) return;

    let cancelled = false;

    channel.track({
      user_id: user.id,
      online_at: new Date().toISOString(),
    })
      .then(() => {
        if (!cancelled) setIsTracking(true);
      })
      .catch((error) => {
        // A.2.43: o createAppError era criado e jogado fora. Presenca que nao
        // registra = operador aparece offline sem ninguem saber por que.
        const appError = createAppError(error, PRESENCE_ERROR_CONTEXT.track);
        logger.warn('Falha ao registrar presenca do operador', appError, 'useOperatorPresence');
      });

    return () => {
      cancelled = true;
      setIsTracking(false);
    };
  }, [channel, user?.id]);

  const isOnline = useCallback((userId: string) => onlineUsers.has(userId), [onlineUsers]);

  const getLastSeen = useCallback((userId: string) => lastSeen.get(userId), [lastSeen]);

  return {
    onlineUsers,
    isOnline,
    isTracking,
    onlineCount: onlineUsers.size,
    lastSeen,
    getLastSeen,
  };
}