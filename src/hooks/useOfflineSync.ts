import { useState, useEffect, useCallback, useRef } from 'react';
import { supabase } from '@/integrations/supabase/client';
import type { TablesUpdate } from '@/integrations/supabase/types';
import { assertTransition } from '@/features/jobs/services/jobStateMachine';
import type { JobStatus } from '@/types/scheduling';
import { logger } from '@/lib/logger';
import { registerBackgroundSync } from '@/lib/offlineStorage';
import { toast } from 'sonner';
import { processPendingAction } from '@/lib/offline/replayPendingAction';
import {
  MAX_RETRIES,
  RETRY_BACKOFF_BASE_MS,
  STORAGE_KEYS,
  quarantineOfflineQueueStorage,
    readQuarantinedQueue,
    dropQuarantinedQueue,
    purgeExpiredQuarantines,
  mergeJobIntoCache,
  readAcknowledgedFromStorage,
  readQueueFromStorage,
  safeLocalStorageSet,
} from '@/lib/offline/offlineQueue';
import type {
  CachedData,
  FailedAction,
  PendingAction,
} from '@/lib/offline/offlineQueue';

export function useOfflineSync() {
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [pendingActions, setPendingActions] = useState<PendingAction[]>(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEYS.PENDING_ACTIONS);
      return stored ? (JSON.parse(stored) as PendingAction[]) : [];
    } catch (error) {
      logger.warn('Falha ao carregar ações offline do localStorage', error, 'useOfflineSync');
      localStorage.removeItem(STORAGE_KEYS.PENDING_ACTIONS);
      return [];
    }
  });
  const [cachedData, setCachedData] = useState<CachedData | null>(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEYS.CACHED_DATA);
      return stored ? (JSON.parse(stored) as CachedData) : null;
    } catch (error) {
      logger.warn('Falha ao carregar dados em cache do localStorage', error, 'useOfflineSync');
      localStorage.removeItem(STORAGE_KEYS.CACHED_DATA);
      return null;
    }
  });
  const [failedActions, setFailedActions] = useState<FailedAction[]>(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEYS.FAILED_ACTIONS);
      return stored ? (JSON.parse(stored) as FailedAction[]) : [];
    } catch (error) {
      logger.warn('Falha ao carregar ações não sincronizadas do localStorage', error, 'useOfflineSync');
      localStorage.removeItem(STORAGE_KEYS.FAILED_ACTIONS);
      return [];
    }
  });
  const [isSyncing, setIsSyncing] = useState(false);
  // isSyncing (state) is not safe as a concurrency guard on its own: two
  // effect firings before the first setIsSyncing(true) commit can both pass
  // the `isSyncing` check and start syncing the same queue concurrently,
  // duplicating replays. This ref is set synchronously the instant a sync
  // pass starts, closing that window.
  const syncInFlightRef = useRef(false);
  // Dono das ações quando ele sai DURANTE um lote de sync. Quarentenar ali
  // guardaria a fila anterior ao lote (com ações que o servidor acabou de
  // aceitar) e a próxima entrada as reenviaria; então a quarentena é adiada
  // para o fim do lote, quando o resultado já está gravado.
  const pendingSignOutOwnerRef = useRef<{ ownerId: string | null } | null>(null);
  // Cópia guardada que não pôde ser devolvida à fila ativa (não coube no
  // storage). Ela só deve ser descartada quando a fila ativa for gravada com
  // sucesso para ESSE mesmo dono; senão o próximo carregamento reenviaria o
  // que já foi sincronizado por memória.
  const quarantineMirrorOwnerRef = useRef<string | null>(null);
  // Dono da sessão atual (null quando ninguém está logado). Impede que um lote
  // de um operador descarte a cópia guardada de outro.
  const currentOwnerIdRef = useRef<string | null>(null);
  // Espelho de `failedActions` (a lista de rejeições já revisáveis). A saída de
  // sessão zera o estado, então é preciso tirar a foto dele antes de limpar:
  // as rejeições do operador que sai não podem sumir junto.
  const failedActionsRef = useRef<FailedAction[]>([]);
  const departingFailedRef = useRef<FailedAction[]>([]);
  // Live mirror of the pending queue for the sync pass — the pass can run
  // from a stale closure (the trigger effect calls the syncRef captured in
  // a previous commit), and actions whose localStorage persist failed in
  // addPendingAction exist only in memory; a ref read at pass time covers
  // both cases without depending on closure freshness.
  const pendingActionsRef = useRef<PendingAction[]>([]);
  // IDs of actions that were never durably persisted (localStorage write
  // failed in addPendingAction). Only these may be unioned into a sync pass
  // from memory — a hydrated copy of an action another tab already drained
  // from storage must NOT re-enter the queue (it would duplicate the write
  // or dead-letter a false conflict).
  const unpersistedIdsRef = useRef<Set<string>>(new Set());
  // IDs already processed but whose removal couldn't be written back to
  // storage (persist of remainingActions failed — they stay in the stored
  // queue as ghosts). Future passes must skip them or the same write gets
  // replayed: false updated_at conflicts, or a real double write when the
  // action has no baseUpdatedAt. Seeded from storage so acknowledgements
  // made by another tab are honored here too.
  const acknowledgedIdsRef = useRef<Set<string>>(readAcknowledgedFromStorage());
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEYS.CACHED_DATA);
      if (!stored) return null;
      const data = JSON.parse(stored) as CachedData;
      return data.lastSyncedAt ? new Date(data.lastSyncedAt) : null;
    } catch {
      return null;
    }
  });

  // Save pending actions to localStorage whenever they change. When the
  // write succeeds after earlier failures, those actions are durable again —
  // clear their unpersisted marks so the next enqueue doesn't merge
  // duplicate copies into the queue.
  // Merge instead of blind overwrite: this snapshot may be stale relative to
  // the shared queue (another tab can enqueue while storage was broken and
  // recover before this write). Unioning storage ∪ state (memory copy
  // preferred for the same id — it carries the fresher retryCount) keeps
  // both sides' operations.
  useEffect(() => {
    const storedNow = readQueueFromStorage();
    const storedIds = new Set(storedNow.map(a => a.id));
    const memoryById = new Map(
      pendingActions.filter(a => unpersistedIdsRef.current.has(a.id)).map(a => [a.id, a]),
    );
    const merged = [
      ...storedNow.map(a => memoryById.get(a.id) ?? a),
      ...pendingActions.filter(a => unpersistedIdsRef.current.has(a.id) && !storedIds.has(a.id)),
    ];
    if (safeLocalStorageSet(STORAGE_KEYS.PENDING_ACTIONS, JSON.stringify(merged))) {
      pendingActions.forEach(a => unpersistedIdsRef.current.delete(a.id));
    }
  }, [pendingActions]);

  useEffect(() => {
    pendingActionsRef.current = pendingActions;
  }, [pendingActions]);

    // A fila e o cache desta fila vivem no localStorage e sobrevivem ao logout.
    // Sem tratar aqui, o próximo operador no mesmo aparelho herda ações
    // pendentes e dados do usuário anterior (etapa 232) — limpar só o IndexedDB
    // (offlineStorage.clearAll) não alcança estas chaves. Cada instância montada
    // se limpa: o provider e os indicadores continuam montados após a saída.
    // As alterações AINDA NÃO entregues não são descartadas: vão para quarentena
    // sob o id do dono e voltam quando o mesmo operador entra de novo, porque o
    // servidor nunca as recebeu e não existe outra cópia.
    useEffect(() => {
      let ownerId: string | null = null;
      const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
        const currentUserId = session?.user?.id ?? null;
              currentOwnerIdRef.current = currentUserId;
              // Qualquer evento de auth é oportunidade de limpar cópias vencidas de
              // outrem: o prazo não pode depender de o dono voltar a este aparelho.
              purgeExpiredQuarantines();
        if (currentUserId) {
          const restored = readQuarantinedQueue(currentUserId);
          if (restored) {
            let pendingStored = true;
            if (restored.pending.length) {
              // Grava a fila ativa ANTES de apagar a cópia guardada: se a aba
              // fechar no meio da restauração, a quarentena continua sendo a
              // última cópia. Marca como não persistida para o efeito de
              // persistência não reconciliar a memória com o storage e apagar
              // as ações restauradas.
              pendingStored = safeLocalStorageSet(
                STORAGE_KEYS.PENDING_ACTIONS,
                JSON.stringify(restored.pending)
              );
              restored.pending.forEach((action) => unpersistedIdsRef.current.add(action.id));
              setPendingActions(restored.pending);
            }
            if (restored.failed.length) {
              safeLocalStorageSet(
                STORAGE_KEYS.FAILED_ACTIONS,
                JSON.stringify(restored.failed)
              );
              setFailedActions(restored.failed);
            }
            if (restored.acknowledged.length) {
              acknowledgedIdsRef.current = new Set(restored.acknowledged);
              safeLocalStorageSet(
                STORAGE_KEYS.ACKNOWLEDGED_ACTIONS,
                JSON.stringify(restored.acknowledged)
              );
            }
            // Se a fila ativa não pôde ser gravada, a cópia guardada fica: é a
            // única cópia durável da alteração até o próximo sync dar conta.
            if (pendingStored) {
              dropQuarantinedQueue(currentUserId);
            } else {
              quarantineMirrorOwnerRef.current = currentUserId;
            }
          }
          ownerId = currentUserId;
          return;
        }
        if (event !== 'SIGNED_OUT') return;
                currentOwnerIdRef.current = null;
                // Foto das rejeições do operador que sai: o estado é zerado abaixo,
                // antes de o efeito de persistência escrever a lista vazia.
                departingFailedRef.current = failedActionsRef.current;
        if (syncInFlightRef.current) {
          pendingSignOutOwnerRef.current = { ownerId };
        } else {
                  quarantineOfflineQueueStorage(ownerId, { pending: readQueueFromStorage(), failed: departingFailedRef.current });
                  departingFailedRef.current = [];
        }
        unpersistedIdsRef.current.clear();
        acknowledgedIdsRef.current.clear();
        pendingActionsRef.current = [];
        setPendingActions([]);
        setCachedData(null);
        setFailedActions([]);
      });
      return () => subscription.unsubscribe();
    }, []);

  // Save failed (conflicted or retry-exhausted) actions — a dead-letter
  // store so writes that couldn't be applied are never silently discarded;
  // they stay visible for manual review/re-entry instead.
  useEffect(() => {
    safeLocalStorageSet(STORAGE_KEYS.FAILED_ACTIONS, JSON.stringify(failedActions));
      failedActionsRef.current = failedActions;
  }, [failedActions]);

  // Listen for online/offline events
  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      toast.success('Conexão restaurada', {
        description: 'Sincronizando dados pendentes...',
      });
    };

    const handleOffline = () => {
      setIsOnline(false);
      toast.warning('Sem conexão', {
        description: 'Os dados serão salvos localmente e sincronizados quando a conexão voltar.',
      });
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Sync pending actions when coming back online (kept in a ref to avoid
  // re-running the effect on every pendingActions/cacheData change).
  const syncRef = useRef<(() => Promise<void>) | null>(null);
  useEffect(() => {
    if (isOnline && pendingActions.length > 0) {
      syncRef.current?.();
    }
  }, [isOnline, pendingActions.length]);

  // The service worker's background 'sync' event fires when the browser
  // regains connectivity (even if the 'online' event was missed, e.g. the tab
  // was throttled). The SW can't replay the localStorage queue itself, so it
  // posts SYNC_PENDING_ACTIONS and the app runs a sync pass here.
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    const onMessage = (event: MessageEvent) => {
      if ((event.data as { type?: string } | null)?.type === 'SYNC_PENDING_ACTIONS') {
        syncRef.current?.();
      }
    };
    navigator.serviceWorker.addEventListener('message', onMessage);
    return () => navigator.serviceWorker.removeEventListener('message', onMessage);
  }, []);

  // Cache essential data for offline use
  // Reads live connectivity, not the captured isOnline — the sync pass can
  // invoke this through a closure created while still offline (the trigger
  // effect fires before the syncRef refresh effect in the same commit).
  const cacheData = useCallback(async () => {
    if (!navigator.onLine) return;

    try {
      const [jobsRes, machinesRes, techniquesRes] = await Promise.all([
        supabase.from('jobs').select('*').order('created_at', { ascending: false }).limit(100),
        supabase.from('machines').select('*').eq('is_active', true),
        supabase.from('techniques').select('*'),
      ]);

      const newCachedData: CachedData = {
        jobs: jobsRes.data || [],
        machines: machinesRes.data || [],
        techniques: techniquesRes.data || [],
        lastSyncedAt: new Date().toISOString(),
      };

      setCachedData(newCachedData);
      setLastSyncedAt(new Date());
      safeLocalStorageSet(STORAGE_KEYS.CACHED_DATA, JSON.stringify(newCachedData));

    } catch (error) {
      logger.error('Falha ao armazenar dados em cache offline', error, 'useOfflineSync');
    }
  }, []);

  // Add a pending action
  // E417: quem chama pode informar o id (carimbo unico). A leitura de QR de
  // cracha nao tem chave natural no servidor; com id gerado aqui, cada
  // tentativa offline virava uma linha nova. O id estavel deixa o replay
  // repetir sem duplicar.
  const addPendingAction = useCallback((
    type: PendingAction['type'],
    payload: Record<string, unknown>,
    id?: string,
  ) => {
    const action: PendingAction = {
      id: id ?? crypto.randomUUID(),
      type,
      payload,
      createdAt: new Date().toISOString(),
      retryCount: 0,
    };

    // Read-modify-write against localStorage (not this instance's possibly
    // stale state) so an already-processed queue can't be resurrected by an
    // instance that missed another instance's sync pass. Actions that only
    // exist in memory (earlier persist failures) are merged too — with
    // storage still broken, dropping them here loses those operations.
    const seenIds = new Set<string>();
    const next = [
      ...readQueueFromStorage(),
      ...pendingActionsRef.current.filter(a => unpersistedIdsRef.current.has(a.id)),
      action,
    ].filter(a => {
      // An unpersisted mark can be stale (a later persist succeeded) — the
      // same action would then arrive from both storage and memory.
      if (seenIds.has(a.id)) return false;
      seenIds.add(a.id);
      return true;
    });
    if (!safeLocalStorageSet(STORAGE_KEYS.PENDING_ACTIONS, JSON.stringify(next))) {
      unpersistedIdsRef.current.add(action.id);
    }
    // Update the mirror synchronously — the mirror effect only runs after
    // commit, and a second enqueue in the same event (e.g. status update +
    // QR scan in one handler) would otherwise miss this action entirely.
    pendingActionsRef.current = next;
    setPendingActions(next);

    // Ask the browser to fire the SW 'sync' event when connectivity returns,
    // even if this tab is throttled/closed-reopened and misses the 'online'
    // event. Best-effort — the online-event path above still covers browsers
    // without Background Sync.
    registerBackgroundSync().catch(() => { /* unsupported — online event path covers it */ });

    toast.info('Ação salva offline', {
      description: 'Será sincronizada quando a conexão voltar.',
    });

    return action.id;
  }, []);

  // Process a single pending action. When the payload carries a
  // `baseUpdatedAt` (the job's updated_at at the moment the action was
  // queued), the write is conditioned on `.eq('updated_at', baseUpdatedAt)`
  // — an optimistic-concurrency guard. Without it, a stale offline payload
  // silently overwrites whatever changed on the server while the device was
  // offline (status, machine, quantity — even a cancelled job resurrected to
  // 'finished' by register_production's unconditional status write).

  // Sync all pending actions. The tab-local ref guard stops concurrent
  // passes within this tab; the Web Locks request below extends that
  // exclusion across tabs — the localStorage queue is shared, so two open
  // windows woken by the same 'online'/SW-sync signal would otherwise both
  // replay it. Replays are individually idempotent (updated_at guards,
  // upsert-by-id), so the lock is belt-and-suspenders; when Web Locks is
  // unavailable the behavior degrades to today's per-tab guard.
  // The guards read live state (navigator.onLine + the storage queue, which
  // is already the source of truth for runSyncPass) rather than the captured
  // render state: the trigger effect can invoke a stale closure from the
  // previous commit (its ref is only refreshed by a later effect), and a
  // stale `isOnline`/`pendingActions` would skip the pass and strand the
  // queue forever after reconnecting.
  const syncPendingActions = useCallback(async () => {
    if (!navigator.onLine || syncInFlightRef.current) return;

    const acknowledged = new Set([
      ...acknowledgedIdsRef.current,
      ...readAcknowledgedFromStorage(),
    ]);
    const storedNow = readQueueFromStorage();
    const actionable = storedNow.filter(a => !acknowledged.has(a.id));
    if (actionable.length === 0 && unpersistedIdsRef.current.size === 0) {
      // Nothing actionable — but if acknowledged ghosts still occupy the
      // stored queue, retry their removal so stale entries don't outlive
      // the storage outage and linger as fake "pending" rows forever.
      // Re-read before writing: another tab may have enqueued an action
      // between our snapshot and this cleanup.
      const fresh = readQueueFromStorage();
      const cleaned = fresh.filter(a => !acknowledged.has(a.id));
      if (fresh.length !== cleaned.length && safeLocalStorageSet(STORAGE_KEYS.PENDING_ACTIONS, JSON.stringify(cleaned))) {
        fresh.filter(a => acknowledged.has(a.id)).forEach(a => acknowledgedIdsRef.current.delete(a.id));
        safeLocalStorageSet(STORAGE_KEYS.ACKNOWLEDGED_ACTIONS, JSON.stringify([...acknowledgedIdsRef.current]));
      }
      // Reconcile this tab's state either way — it may still display actions
      // another tab already drained, while keeping true memory-only ones.
      setPendingActions([
        ...cleaned,
        ...pendingActionsRef.current.filter(a => unpersistedIdsRef.current.has(a.id) && !cleaned.some(c => c.id === a.id)),
      ]);
      return;
    }

    if (typeof navigator !== 'undefined' && 'locks' in navigator) {
      const ran = await navigator.locks.request(
        'fastgravacoes-offline-sync',
        { ifAvailable: true },
        async (lock) => {
          if (!lock) return false; // another tab/instance is already syncing
          await runSyncPass();
          return true;
        },
      );
      if (!ran) {
        logger.info('Sync pass skipped — another instance holds the sync lock', undefined, 'useOfflineSync');
        // Reconcile this instance's view with the queue the lock holder is
        // draining, so it doesn't keep exposing already-processed actions —
        // but keep actions that exist only in memory (unpersisted): storage
        // can't contain them and dropping them here loses the operation.
        setPendingActions([
          ...readQueueFromStorage(),
          ...pendingActionsRef.current.filter(a => unpersistedIdsRef.current.has(a.id)),
        ]);
      }
      return;
    }

    await runSyncPass();

    async function runSyncPass() {
    if (syncInFlightRef.current) return;
    syncInFlightRef.current = true;
    setIsSyncing(true);

        // Resultado deste lote, para a quarentena de uma saída no meio dele: o
        // estado do React só grava depois, então a quarentena do `finally` não
        // pode ler fila/fracassos do storage — leria a foto anterior ao lote.
        let batchOutcome: {
      pending: PendingAction[];
      failed: FailedAction[];
      processedIds: Set<string>;
    } | null = null;

    try {
      let successCount = 0;
      const remainingActions: PendingAction[] = [];
      const newlyFailed: FailedAction[] = [];
      let hadRetryableFailure = false;

      // Replay storage + never-persisted actions (a failed persist in
      // addPendingAction leaves the action in React state only — without
      // the union it would never be replayed and would die on reload).
      // Hydrated in-memory copies of actions another tab already drained
      // are excluded via unpersistedIdsRef — without it, cross-tab stale
      // state would replay the same write twice.
      // Ghost entries acknowledged by this or another tab (whose removal
      // never persisted) are skipped — replaying them doubles the write.
      const storedAcknowledged = readAcknowledgedFromStorage();
      const storedQueue = readQueueFromStorage().filter(
        a => !acknowledgedIdsRef.current.has(a.id) && !storedAcknowledged.has(a.id),
      );
      const storedIds = new Set(storedQueue.map(a => a.id));
      // For ids that live in both places, prefer the memory copy: when the
      // write-back of remainingActions failed, memory holds the fresher
      // version (incremented retryCount) while storage keeps the stale one —
      // replaying the stale copy resets retries forever.
      const memoryOnlyById = new Map(
        pendingActionsRef.current
          .filter(a => unpersistedIdsRef.current.has(a.id))
          .map(a => [a.id, a]),
      );
      const queue = [
        ...storedQueue.map(a => memoryOnlyById.get(a.id) ?? a),
        ...pendingActionsRef.current.filter(a => unpersistedIdsRef.current.has(a.id) && !storedIds.has(a.id)),
      ];

      for (const action of queue) {
        const result = await processPendingAction(action);

        if (result === 'success') {
          successCount++;
        } else if (result === 'conflict') {
          // Not retryable — replaying the same stale payload would conflict
          // again forever. Surface it instead of silently dropping the write.
          newlyFailed.push({ ...action, failedAt: new Date().toISOString(), reason: 'conflict' });
        } else if (action.retryCount < MAX_RETRIES) {
          hadRetryableFailure = true;
          remainingActions.push({ ...action, retryCount: action.retryCount + 1 });
        } else {
          // Retries exhausted — move to the dead-letter store instead of
          // discarding; the write is never applied and never surfaced again
          // otherwise.
          newlyFailed.push({ ...action, failedAt: new Date().toISOString(), reason: 'exhausted' });
        }
      }

      // Persist immediately so other instances reading storage see the
      // drained queue even before this instance's persist effect runs.
      // Every action in this pass is done being "memory-only": processed
      // ones are finished, retried ones are in remainingActions. If that
      // persist also fails (private mode), re-mark the survivors so the
      // next pass still unions them.
      // Re-read before writing: enqueue doesn't take the sync lock, so
      // another tab can append while this pass holds it. Entries in
      // storage that aren't part of this pass's snapshot must survive the
      // write-back instead of being clobbered by it.
      const snapshotIds = new Set(queue.map(a => a.id));
      const concurrentAdds = readQueueFromStorage().filter(
        a => !snapshotIds.has(a.id) && !acknowledgedIdsRef.current.has(a.id) && !storedAcknowledged.has(a.id),
      );
      // Actions enqueued in THIS tab during the pass whose storage append
      // failed live only in memory + unpersisted marks — union them too or
      // the state replace below erases their only copy.
      const concurrentIds = new Set(concurrentAdds.map(a => a.id));
      const inFlightAdds = pendingActionsRef.current.filter(
        a => unpersistedIdsRef.current.has(a.id) && !snapshotIds.has(a.id) && !concurrentIds.has(a.id),
      );
      const remainingMerged = [...remainingActions, ...concurrentAdds, ...inFlightAdds];
      const persisted = safeLocalStorageSet(STORAGE_KEYS.PENDING_ACTIONS, JSON.stringify(remainingMerged));
      queue.forEach(a => unpersistedIdsRef.current.delete(a.id));
      if (persisted) {
        inFlightAdds.forEach(a => unpersistedIdsRef.current.delete(a.id));
        queue.forEach(a => acknowledgedIdsRef.current.delete(a.id));
      } else {
        // Storage still holds every entry from this pass: mark the processed
        // ones so future passes skip them instead of replaying applied
        // writes, and re-mark the unprocessed survivors as memory-only. The
        // acknowledgement is persisted too — another tab with an empty
        // in-memory set would otherwise replay the same ghosts.
        const remainingIds = new Set(remainingActions.map(a => a.id));
        queue.forEach(a => {
          if (remainingIds.has(a.id)) {
            unpersistedIdsRef.current.add(a.id);
          } else {
            acknowledgedIdsRef.current.add(a.id);
          }
        });
        safeLocalStorageSet(STORAGE_KEYS.ACKNOWLEDGED_ACTIONS, JSON.stringify([...acknowledgedIdsRef.current]));
      }
      setPendingActions(remainingMerged);
      if (newlyFailed.length > 0) {
        setFailedActions(prev => [...prev, ...newlyFailed]);
      }
            batchOutcome = { pending: remainingMerged, failed: newlyFailed, processedIds: snapshotIds };
            // A fila ativa está durável: a cópia guardada do mesmo dono virou
            // redundante e, se ficar, reenviaria no próximo carregamento o que já
            // foi sincronizado por memória.
            if (persisted && quarantineMirrorOwnerRef.current && quarantineMirrorOwnerRef.current === currentOwnerIdRef.current) {
              dropQuarantinedQueue(quarantineMirrorOwnerRef.current);
              quarantineMirrorOwnerRef.current = null;
            }

      if (successCount > 0 && !pendingSignOutOwnerRef.current) {
        toast.success(`${successCount} ação(ões) sincronizada(s)`, {
          description: newlyFailed.length > 0 ? `${newlyFailed.length} não puderam ser aplicadas` : undefined,
        });
      }
      if (newlyFailed.length > 0 && !pendingSignOutOwnerRef.current) {
        toast.error(`${newlyFailed.length} ação(ões) não puderam ser sincronizadas`, {
          description: 'Revise em Ações Pendentes — os dados não foram perdidos, mas não foram aplicados.',
        });
      }

      // Refresh cache after sync (não depois de uma saída: o cache é do
      // operador anterior e a quarentena o descarta logo abaixo).
      if (!pendingSignOutOwnerRef.current) {
        await cacheData();
      }

      // If some actions are still retryable, schedule the next pass with
      // exponential backoff instead of letting the pendingActions.length
      // effect re-trigger instantly (which hammers a flaky/down backend in
      // a tight loop with zero delay between passes).
      if (hadRetryableFailure && remainingActions.length > 0) {
        const nextRetryCount = Math.min(...remainingActions.map(a => a.retryCount));
        const delay = RETRY_BACKOFF_BASE_MS * Math.pow(2, nextRetryCount - 1);
        window.setTimeout(() => {
          syncRef.current?.();
        }, delay);
      }
    } finally {
      syncInFlightRef.current = false;
      setIsSyncing(false);
      const pendingSignOut = pendingSignOutOwnerRef.current;
      if (pendingSignOut) {
        pendingSignOutOwnerRef.current = null;
        // A saída aconteceu no meio do lote: só agora o resultado dele está
        // gravado (ações confirmadas já fora da fila), então é agora que a
        // quarentena representa a verdade — e o cache que o lote reescreveu
        // para o operador anterior precisa sair junto.
        quarantineOfflineQueueStorage(pendingSignOut.ownerId, {
          pending: batchOutcome ? batchOutcome.pending : readQueueFromStorage(),
          failed: [...departingFailedRef.current, ...(batchOutcome ? batchOutcome.failed : [])],
          processedIds: batchOutcome?.processedIds,
        });
        departingFailedRef.current = [];
        unpersistedIdsRef.current.clear();
        acknowledgedIdsRef.current.clear();
        pendingActionsRef.current = [];
        setPendingActions([]);
        setCachedData(null);
        setFailedActions([]);
      }
    }
    }
  }, [cacheData]);

  useEffect(() => {
    syncRef.current = syncPendingActions;
    // Cold-mount hazard: the trigger effect above runs in the same commit
    // with syncRef.current still null, so a queue hydrated from localStorage
    // would never drain after reload. Kick the pass here, where the ref is
    // fresh. The guards read live state, so this is a no-op when the queue
    // is already empty/drained or the tab is offline.
    if (navigator.onLine) {
      syncPendingActions();
    }
  }, [syncPendingActions]);

  /**
   * A.2.26/A.2.27/A.2.28 — escrita online de `jobs` com a mesma marca de versão
   * que a fila offline já usa (`baseUpdatedAt`). Antes, quiosque, QR e registro
   * de produção gravavam direto: duas abas na mesma máquina (ou o supervisor
   * editando a OS) sobrescreviam um ao outro e o app mostrava sucesso. Agora a
   * linha só é alterada se o `updated_at` do servidor ainda for o que estava em
   * cache; se mudou, volta erro para a tela em vez de perder a alteração alheia.
   */
  const gravarJobOnline = useCallback((
    jobId: string,
    updates: TablesUpdate<'jobs'>
  ) => {
    const baseUpdatedAt = (cachedData?.jobs.find((j) => j.id === jobId) as { updated_at?: string } | undefined)?.updated_at;
    let query = supabase.from('jobs').update(updates).eq('id', jobId);
    if (baseUpdatedAt) query = query.eq('updated_at', baseUpdatedAt);
    return query.select('id').then((result: { data: unknown[] | null; error: Error | null }) => {
      if (!result.error && baseUpdatedAt && (!result.data || result.data.length === 0)) {
        return {
          data: null,
          error: new Error(
            'Esta OS mudou enquanto você a usava (outra pessoa ou outra aba salvou antes). Recarregue e tente de novo.',
          ),
        };
      }
      return result;
    });
  }, [cachedData]);

  // Update job offline (for operators)
  const updateJobOffline = useCallback((
    jobId: string,
    updates: TablesUpdate<'jobs'>
  ) => {
    // Etapa 283 — quem chama com `status` (QR, quiosque, tabela do painel)
    // gravava direto em `jobs`, sem passar pela maquina de estados: uma OS ja
    // concluida ou cancelada voltava para "Em producao" por qualquer leitor.
    // Aqui a transicao e validada antes de sair da tela, usando o status do
    // cache offline como origem.
    if (updates.status) {
      const atual = cachedData?.jobs.find((j) => j.id === jobId)?.status;
      if (atual && atual !== updates.status) {
        try {
          assertTransition(atual as JobStatus, updates.status as JobStatus);
        } catch (err) {
          return { error: err as Error, data: null };
        }
      }
    }

    if (isOnline) {
      return gravarJobOnline(jobId, updates);
    } else {
      // Capture the job's updated_at as it was last cached, so replay can be
      // conditioned on it (see processPendingAction) instead of blindly
      // overwriting whatever changed on the server while offline.
      const baseUpdatedAt = (cachedData?.jobs.find((j) => j.id === jobId) as { updated_at?: string } | undefined)?.updated_at;
      addPendingAction('update_job', { jobId, updates, baseUpdatedAt });

      const newCachedData = mergeJobIntoCache(cachedData, jobId, updates);
      if (newCachedData) {
        setCachedData(newCachedData);
        safeLocalStorageSet(STORAGE_KEYS.CACHED_DATA, JSON.stringify(newCachedData));
      }

      return { error: null, data: null };
    }
  }, [isOnline, cachedData, addPendingAction, gravarJobOnline]);

  // Register production offline
  const registerProductionOffline = useCallback((
    jobId: string,
    producedQuantity: number,
    lostPieces: number,
    notes?: string,
    photos?: string[],
    // FAST[17]: o banco recusa `status = 'finished'` sem a primeira peca
    // aprovada. Sem rede nao ha como registrar nem aprovar a peca, entao a
    // acao guarda o que foi produzido e mantem a OS em producao; o chamador
    // pede o fechamento (`finalizar`) so quando a peca ja esta aprovada.
    opcoes?: { finalizar?: boolean },
  ) => {
    const finalizar = opcoes?.finalizar !== false;
    if (isOnline) {
      return gravarJobOnline(jobId, {
        produced_quantity: producedQuantity,
        lost_pieces: lostPieces,
        notes,
        production_photos: photos,
        ...(finalizar
          ? { status: 'finished', actual_end_time: new Date().toISOString() }
          : {}),
      });
    } else {
      const baseUpdatedAt = (cachedData?.jobs.find((j) => j.id === jobId) as { updated_at?: string } | undefined)?.updated_at;
      addPendingAction('register_production', {
        jobId,
        producedQuantity,
        lostPieces,
        notes,
        photos,
        baseUpdatedAt,
        finalizar,
      });

      const newCachedData = mergeJobIntoCache(cachedData, jobId, {
        produced_quantity: producedQuantity,
        lost_pieces: lostPieces,
        notes,
        production_photos: photos,
        ...(finalizar ? { status: 'finished' } : {}),
      });
      if (newCachedData) {
        setCachedData(newCachedData);
        safeLocalStorageSet(STORAGE_KEYS.CACHED_DATA, JSON.stringify(newCachedData));
      }

      return { error: null, data: null };
    }
  }, [isOnline, cachedData, addPendingAction, gravarJobOnline]);

  // Record QR scan offline
  const recordQRScanOffline = useCallback((
    // A.8.60: null em leituras sem OS (cracha do operador).
    jobId: string | null,
    operatorId: string,
    action: string,
    deviceInfo?: string,
    notes?: string,
    // E417: carimbo unico da leitura. Reenviar a MESMA leitura (resposta
    // perdida, fila repetida, dois toques) nao pode virar duas linhas.
    // Sem carimbo, um id novo e gerado, como antes.
    scanId?: string,
  ) => {
    const id = scanId ?? crypto.randomUUID();
    if (isOnline) {
      // `.upsert` na chave: se esta leitura ja foi gravada, repetir e no-op.
      return supabase
        .from('qr_scan_history')
        .upsert({
          id,
          job_id: jobId,
          operator_id: operatorId,
          action,
          device_info: deviceInfo,
          notes,
        }, { onConflict: 'id' });
    } else {
      addPendingAction('qr_scan', {
        jobId,
        operatorId,
        action,
        deviceInfo,
        notes,
      }, id);

      return { error: null, data: null };
    }
  }, [isOnline, addPendingAction]);

  // Get cached jobs for offline use
  const getCachedJobs = useCallback(() => {
    return cachedData?.jobs || [];
  }, [cachedData]);

  // Get cached machines for offline use
  const getCachedMachines = useCallback(() => {
    return cachedData?.machines || [];
  }, [cachedData]);

  // Get cached techniques for offline use
  const getCachedTechniques = useCallback(() => {
    return cachedData?.techniques || [];
  }, [cachedData]);

  // Clear all pending actions
  const clearPendingActions = useCallback(() => {
    setPendingActions([]);
    localStorage.removeItem(STORAGE_KEYS.PENDING_ACTIONS);
  }, []);

  // A.19.10: devolve uma rejeição para a fila ativa, zerando o contador de
  // tentativas — quem clicou em "Tentar de novo" quer uma nova rodada completa.
  // Usado pela lista item a item; sai do dead-letter para não duplicar.
  const retryFailedAction = useCallback((id: string): boolean => {
    const alvo = failedActionsRef.current.find((a) => a.id === id);
    if (!alvo) return false;
    const acao: PendingAction = {
      id: alvo.id,
      type: alvo.type,
      payload: alvo.payload,
      createdAt: alvo.createdAt,
      retryCount: 0,
    };
    setFailedActions((prev) => prev.filter((a) => a.id !== id));
    // Reenfileira pelo mesmo caminho de `addPendingAction` (lê a fila do
    // storage): a próxima persistência reconcilia com o storage, e uma ação só
    // em memória seria descartada por ela. Se o storage não puder ser lido,
    // marca como não persistida para a memória sobreviver à reconciliação.
    const proxima = [...readQueueFromStorage().filter((a) => a.id !== id), acao];
    if (!safeLocalStorageSet(STORAGE_KEYS.PENDING_ACTIONS, JSON.stringify(proxima))) {
      unpersistedIdsRef.current.add(acao.id);
    }
    pendingActionsRef.current = proxima;
    setPendingActions(proxima);
    return true;
  }, []);

  // Clear the dead-letter store (actions that conflicted or exhausted
  // retries) — use only after the underlying data has been reviewed/manually
  // reconciled; this does not retry or apply them.
  // Com um id, descarta só aquela rejeição (usado item a item na fila).
  const clearFailedActions = useCallback((id?: string) => {
    if (id) {
      setFailedActions((prev) => prev.filter((a) => a.id !== id));
      return;
    }
    setFailedActions([]);
    localStorage.removeItem(STORAGE_KEYS.FAILED_ACTIONS);
  }, []);

  // Force sync
  const forceSync = useCallback(async () => {
    if (!isOnline) {
      toast.error('Sem conexão', {
        description: 'Aguarde a conexão ser restaurada para sincronizar.',
      });
      return;
    }

    await syncPendingActions();
    await cacheData();
  }, [isOnline, syncPendingActions, cacheData]);

  return {
    // State
    isOnline,
    isSyncing,
    pendingActions,
    pendingActionsCount: pendingActions.length,
    // Actions that conflicted with a server-side change or exhausted
    // retries — never applied, kept visible instead of silently dropped.
    failedActions,
    failedActionsCount: failedActions.length,
    cachedData,
    lastSyncedAt,
    hasCachedData: !!cachedData,

    // Actions
    cacheData,
    addPendingAction,
    syncPendingActions,
    forceSync,
    clearPendingActions,
    clearFailedActions,
    retryFailedAction,

    // Offline operations
    updateJobOffline,
    registerProductionOffline,
    recordQRScanOffline,

    // Cached data getters
    getCachedJobs,
    getCachedMachines,
    getCachedTechniques,
  };
}
