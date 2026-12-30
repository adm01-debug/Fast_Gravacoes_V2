import { useEffect } from 'react';
import {
  RealtimeChannel,
  RealtimePostgresChangesPayload,
  RealtimePresenceState,
} from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';
import type { Database } from '@/integrations/supabase/types';

/** Nome de tabela válido no schema `public` (AT.98). */
export type TabelaPublica = keyof Database['public']['Tables'];

type PgRow = Record<string, unknown>;
export type RealtimeChangePayload = RealtimePostgresChangesPayload<PgRow>;
export type RealtimeListener = (payload: RealtimeChangePayload) => void;

export interface PgBindSpec {
  event?: 'INSERT' | 'UPDATE' | 'DELETE' | '*';
  schema?: string;
  // AT.98: `string` aceitava qualquer coisa — inclusive erro de digitação, que
  // só apareceria como canal silenciosamente sem evento.
  table?: TabelaPublica;
  filter?: string;
}

interface Entry {
  channel: RealtimeChannel;
  refCount: number;
  listeners: Set<RealtimeListener>;
  /** Ultimo status da inscricao ('SUBSCRIBED', 'CHANNEL_ERROR', ...). */
  status: string;
  statusListeners: Set<(status: string) => void>;
}

const registry = new Map<string, Entry>();

/**
 * Metricas de reuso do singleton (A.1.28). `canaisCriados` conta canais
 * fisicos abertos no Supabase; `assinaturas` conta cada uso de hook. Com N
 * telas assinando o mesmo nome, o reuso e `assinaturas / canaisCriados` - 1
 * significa canal exclusivo por tela, >1 significa compartilhamento efetivo.
 */
interface RealtimeMetrics {
  canaisCriados: number;
  canaisRemovidos: number;
  assinaturas: number;
  assinaturasAtivas: number;
  canaisAtivos: number;
  maxAssinantesPorCanal: number;
}

const metrics: RealtimeMetrics = {
  canaisCriados: 0,
  canaisRemovidos: 0,
  assinaturas: 0,
  assinaturasAtivas: 0,
  canaisAtivos: 0,
  maxAssinantesPorCanal: 0,
};

export interface RealtimeUsageSnapshot extends RealtimeMetrics {
  /** Assinaturas por canal aberto (0 quando nenhum canal esta ativo). */
  reuso: number;
}

export function getRealtimeUsage(): RealtimeUsageSnapshot {
  return {
    ...metrics,
    reuso: metrics.canaisAtivos > 0 ? metrics.assinaturasAtivas / metrics.canaisAtivos : 0,
  };
}

function buildAndSubscribe(name: string, specs: PgBindSpec[], fanout: (p: RealtimeChangePayload) => void): Entry {
  let ch = supabase.channel(name);
  for (const spec of specs) {
    const extra = {
      schema: spec.schema ?? 'public',
      ...(spec.table ? { table: spec.table } : {}),
      ...(spec.filter ? { filter: spec.filter } : {}),
    };
    // Each .on() overload requires a literal event type in the filter, so a
    // union event can't be passed through a single call — dispatch instead.
    switch (spec.event ?? '*') {
      case 'INSERT':
        ch = ch.on('postgres_changes', { event: 'INSERT', ...extra }, fanout);
        break;
      case 'UPDATE':
        ch = ch.on('postgres_changes', { event: 'UPDATE', ...extra }, fanout);
        break;
      case 'DELETE':
        ch = ch.on('postgres_changes', { event: 'DELETE', ...extra }, fanout);
        break;
      default:
        ch = ch.on('postgres_changes', { event: '*', ...extra }, fanout);
    }
  }
  const entry: Entry = { channel: ch, refCount: 0, listeners: new Set(), status: 'CONNECTING', statusListeners: new Set() };
  entry.channel = ch.subscribe((status: string) => {
    entry.status = status;
    entry.statusListeners.forEach((fn) => fn(status));
  });
  registry.set(name, entry);
  metrics.canaisCriados += 1;
  metrics.canaisAtivos += 1;
  return entry;
}

function ensure(
  name: string,
  specs: PgBindSpec[],
): Entry {
  const existing = registry.get(name);
  if (existing) return existing;
  return buildAndSubscribe(name, specs, (payload) => {
    const entry = registry.get(name);
    entry?.listeners.forEach((fn) => fn(payload));
  });
}

function drop(name: string) {
  const entry = registry.get(name);
  if (!entry) return;
  entry.refCount -= 1;
  if (entry.refCount <= 0) {
    entry.listeners.clear();
    entry.statusListeners.clear();
    supabase.removeChannel(entry.channel);
    registry.delete(name);
    metrics.canaisRemovidos += 1;
    metrics.canaisAtivos = Math.max(0, metrics.canaisAtivos - 1);
  }
}

export function useRealtimeChannel(
  name: string | (() => string),
  specs: PgBindSpec[],
  onChange: RealtimeListener,
  /**
   * Status da inscricao, para a tela mostrar "tempo real conectado". Recebe
   * tambem o status atual ao montar, senao quem chega depois nunca saberia.
   */
  onStatus?: (status: string) => void,
) {
  // Etapa 043 (EST-05): o nome e resolvido no render, nao dentro do efeito. Quem
  // passa `() => nome` (useNotifications, ScanHistory) cria uma funcao nova a
  // cada render; com a dependencia [name] o canal era derrubado e reaberto sem
  // parar. A string so muda quando o identificador muda (ex.: troca de usuario).
  const resolvedName = typeof name === 'function' ? name() : name;

  useEffect(() => {
    const entry = ensure(resolvedName, specs);
    entry.refCount += 1;
    metrics.assinaturas += 1;
    metrics.assinaturasAtivas += 1;
    if (entry.refCount > metrics.maxAssinantesPorCanal) {
      metrics.maxAssinantesPorCanal = entry.refCount;
    }
    entry.listeners.add(onChange);
    return () => {
      entry.listeners.delete(onChange);
      metrics.assinaturasAtivas = Math.max(0, metrics.assinaturasAtivas - 1);
      drop(resolvedName);
    };
  }, [resolvedName]); // eslint-disable-line react-hooks/exhaustive-deps -- `onChange`/`specs` sao frequentemente inline no caller; re-subscribing recriaria o canal compartilhado. A inscricao e idempotente por nome.

  useEffect(() => {
    if (!onStatus) return;
    const entry = ensure(resolvedName, specs);
    onStatus(entry.status);
    entry.statusListeners.add(onStatus);
    return () => {
      entry.statusListeners.delete(onStatus);
    };
  }, [resolvedName]); // eslint-disable-line react-hooks/exhaustive-deps -- mesma razao do efeito acima
}

export function __resetRealtimeRegistryForTests() {
  for (const entry of registry.values()) {
    supabase.removeChannel(entry.channel);
  }
  registry.clear();
  metrics.canaisCriados = 0;
  metrics.canaisRemovidos = 0;
  metrics.assinaturas = 0;
  metrics.assinaturasAtivas = 0;
  metrics.canaisAtivos = 0;
  metrics.maxAssinantesPorCanal = 0;
}

// ============================================
// PRESENCE CHANNELS (shared singleton)
// ============================================
//
// Same rationale as useRealtimeChannel: multiple consumers + StrictMode
// double-mount should share one channel instead of triggering
// "cannot add `presence` callbacks after `subscribe()`".

type PresenceListener = (state: RealtimePresenceState<Record<string, unknown>>) => void;
type PresenceJoinListener = (newPresences: unknown[]) => void;
type PresenceLeaveListener = (leftPresences: unknown[]) => void;

interface PresenceEntry {
  channel: RealtimeChannel;
  refCount: number;
  syncListeners: Set<PresenceListener>;
  joinListeners: Set<PresenceJoinListener>;
  leaveListeners: Set<PresenceLeaveListener>;
}

const presenceRegistry = new Map<string, PresenceEntry>();

function buildPresenceAndSubscribe(name: string): PresenceEntry {
  const syncListeners = new Set<PresenceListener>();
  const joinListeners = new Set<PresenceJoinListener>();
  const leaveListeners = new Set<PresenceLeaveListener>();
  // All presence callbacks are attached BEFORE subscribe() to satisfy
  // the Supabase client validation. Fanout to the listener sets at runtime.
  const ch = supabase.channel(name)
    .on('presence', { event: 'sync' }, () => {
      const state = ch.presenceState() as RealtimePresenceState<Record<string, unknown>>;
      syncListeners.forEach((fn) => fn(state));
    })
    .on('presence', { event: 'join' }, ({ newPresences }) => {
      joinListeners.forEach((fn) => fn(newPresences));
    })
    .on('presence', { event: 'leave' }, ({ leftPresences }) => {
      leaveListeners.forEach((fn) => fn(leftPresences));
    })
    .subscribe();
  const entry: PresenceEntry = { channel: ch, refCount: 0, syncListeners, joinListeners, leaveListeners };
  presenceRegistry.set(name, entry);
  return entry;
}

function ensurePresence(name: string): PresenceEntry {
  const existing = presenceRegistry.get(name);
  if (existing) return existing;
  return buildPresenceAndSubscribe(name);
}

function dropPresence(name: string) {
  const entry = presenceRegistry.get(name);
  if (!entry) return;
  entry.refCount -= 1;
  if (entry.refCount <= 0) {
    entry.syncListeners.clear();
    entry.joinListeners.clear();
    entry.leaveListeners.clear();
    supabase.removeChannel(entry.channel);
    presenceRegistry.delete(name);
  }
}

/**
 * Subscribes to the shared presence channel for `name`. All three listener
 * types are optional; only join/leave are forwarded if provided.
 *
 * Returns the underlying channel so callers can call `.track()`. The
 * reference becomes stable on the second render onward — first render
 * returns null while the singleton is being initialised.
 */
export function usePresenceChannel(
  name: string,
  onSync?: PresenceListener,
  onJoin?: PresenceJoinListener,
  onLeave?: PresenceLeaveListener,
): RealtimeChannel | null {
  // Effect for sync listeners (runs every render where onSync ref changes)
  useEffect(() => {
    if (!onSync) return;
    const entry = ensurePresence(name);
    entry.refCount += 1;
    entry.syncListeners.add(onSync);
    return () => {
      entry.syncListeners.delete(onSync);
      dropPresence(name);
    };
  }, [name, onSync]);

  useEffect(() => {
    if (!onJoin) return;
    const entry = ensurePresence(name);
    entry.refCount += 1;
    entry.joinListeners.add(onJoin);
    return () => {
      entry.joinListeners.delete(onJoin);
      dropPresence(name);
    };
  }, [name, onJoin]);

  useEffect(() => {
    if (!onLeave) return;
    const entry = ensurePresence(name);
    entry.refCount += 1;
    entry.leaveListeners.add(onLeave);
    return () => {
      entry.leaveListeners.delete(onLeave);
      dropPresence(name);
    };
  }, [name, onLeave]);

  return presenceRegistry.get(name)?.channel ?? null;
}
