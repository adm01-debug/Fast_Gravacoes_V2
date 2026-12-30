/**
 * A.1.28: concorrencia do singleton de tempo real e metrica de reuso.
 *
 * O canal e compartilhado por nome (jobs, notificacoes, ...). Se o singleton
 * quebrar, cada tela abre o seu e o Supabase reclama de callback depois do
 * subscribe; se a contagem de referencias quebrar, um unmount derruba o canal
 * de quem continua na tela - ou o canal fica orfao.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { StrictMode } from 'react';

const mocks = vi.hoisted(() => {
  type Handler = (...args: unknown[]) => void;
  interface Chamada {
    kind: string;
    filter: Record<string, unknown>;
    cb: Handler;
  }

  class CanalFalso {
    name: string;
    chamadas: Chamada[] = [];
    statusCb?: (status: string) => void;
    quantidadeSubscribe = 0;

    constructor(name: string) {
      this.name = name;
    }

    on(kind: string, filter: Record<string, unknown>, cb: Handler) {
      this.chamadas.push({ kind, filter, cb });
      return this;
    }

    subscribe(cb?: (status: string) => void) {
      this.quantidadeSubscribe += 1;
      this.statusCb = cb;
      return this;
    }

    async unsubscribe() {
      return 'ok';
    }

    presenceState() {
      return { eu: [{ id: 'presenca-1' }] };
    }

    emitir(payload: Record<string, unknown>) {
      for (const c of this.chamadas) {
        if (c.kind === 'postgres_changes') c.cb(payload);
      }
    }

    emitirPresence(event: 'sync' | 'join' | 'leave', payload?: unknown) {
      for (const c of this.chamadas) {
        if (c.kind === 'presence' && c.filter.event === event) c.cb(payload);
      }
    }

    confirmar(status = 'SUBSCRIBED') {
      this.statusCb?.(status);
    }
  }

  const canais: CanalFalso[] = [];
  const channelSpy = vi.fn((name: string) => {
    const canal = new CanalFalso(name);
    canais.push(canal);
    return canal;
  });
  const removeChannelSpy = vi.fn((_canal?: unknown) => Promise.resolve('ok'));
  return { CanalFalso, canais, channelSpy, removeChannelSpy };
});

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    channel: (name: string) => mocks.channelSpy(name),
    removeChannel: (canal: unknown) => mocks.removeChannelSpy(canal),
  },
}));

import {
  __resetRealtimeRegistryForTests,
  getRealtimeUsage,
  usePresenceChannel,
  useRealtimeChannel,
} from './realtimeChannel';

const specsJobs = [{ event: '*' as const, table: 'jobs' as const }];

describe('realtimeChannel (singleton e metricas)', () => {
  beforeEach(() => {
    __resetRealtimeRegistryForTests();
    vi.clearAllMocks();
    mocks.canais.length = 0;
  });

  it('dois consumidores do mesmo nome compartilham UM canal fisico e recebem o mesmo evento', () => {
    const a = vi.fn();
    const b = vi.fn();
    const r1 = renderHook(() => useRealtimeChannel('jobs', specsJobs, a));
    const r2 = renderHook(() => useRealtimeChannel('jobs', specsJobs, b));

    expect(mocks.channelSpy).toHaveBeenCalledTimes(1);
    expect(mocks.canais).toHaveLength(1);
    expect(mocks.canais[0]!.quantidadeSubscribe).toBe(1);

    act(() => mocks.canais[0]!.emitir({ eventType: 'UPDATE', new: { id: 1 } }));
    expect(a).toHaveBeenCalledTimes(1);
    expect(b).toHaveBeenCalledTimes(1);

    // Metrica de reuso: 2 assinaturas para 1 canal fisico = reuso 2.
    expect(getRealtimeUsage()).toEqual({
      canaisCriados: 1,
      canaisRemovidos: 0,
      assinaturas: 2,
      assinaturasAtivas: 2,
      canaisAtivos: 1,
      maxAssinantesPorCanal: 2,
      reuso: 2,
    });

    // Desmontar um nao derruba o canal de quem ficou.
    r1.unmount();
    expect(mocks.removeChannelSpy).not.toHaveBeenCalled();
    expect(getRealtimeUsage()).toMatchObject({ canaisAtivos: 1, assinaturasAtivas: 1, reuso: 1 });

    act(() => mocks.canais[0]!.emitir({ eventType: 'INSERT', new: { id: 2 } }));
    expect(a).toHaveBeenCalledTimes(1);
    expect(b).toHaveBeenCalledTimes(2);

    // O ultimo a sair remove o canal fisico e zera a contagem.
    r2.unmount();
    expect(mocks.removeChannelSpy).toHaveBeenCalledTimes(1);
    expect(mocks.removeChannelSpy).toHaveBeenCalledWith(mocks.canais[0]);
    expect(getRealtimeUsage()).toEqual({
      canaisCriados: 1,
      canaisRemovidos: 1,
      assinaturas: 2,
      assinaturasAtivas: 0,
      canaisAtivos: 0,
      maxAssinantesPorCanal: 2,
      reuso: 0,
    });
  });

  it('nomes diferentes abrem canais diferentes e cada um fecha o seu', () => {
    const a = vi.fn();
    const b = vi.fn();
    const r1 = renderHook(() => useRealtimeChannel('jobs', specsJobs, a));
    const r2 = renderHook(() => useRealtimeChannel('notificacoes', [{ table: 'notifications' as never }], b));

    expect(mocks.channelSpy).toHaveBeenCalledTimes(2);
    expect(mocks.canais.map((c) => c.name)).toEqual(['jobs', 'notificacoes']);
    expect(getRealtimeUsage()).toMatchObject({ canaisAtivos: 2, assinaturasAtivas: 2, reuso: 1 });

    r1.unmount();
    expect(mocks.removeChannelSpy).toHaveBeenCalledTimes(1);
    expect(mocks.removeChannelSpy).toHaveBeenCalledWith(mocks.canais[0]);
    r2.unmount();
    expect(mocks.removeChannelSpy).toHaveBeenCalledTimes(2);
    expect(getRealtimeUsage().canaisAtivos).toBe(0);
  });

  it('aplica event/schema/table/filter de cada spec no canal (default schema public, event *)', () => {
    const r = renderHook(() =>
      useRealtimeChannel(
        'filtrado',
        [
          { event: 'INSERT', table: 'jobs', filter: 'status=eq.EM_PRODUCAO' },
          { table: 'profiles' },
        ],
        vi.fn(),
      ),
    );

    expect(mocks.canais[0]!.chamadas.map((c) => c.filter)).toEqual([
      { event: 'INSERT', schema: 'public', table: 'jobs', filter: 'status=eq.EM_PRODUCAO' },
      { event: '*', schema: 'public', table: 'profiles' },
    ]);
    r.unmount();
  });

  it('onStatus recebe o status corrente ao montar e as mudancas seguintes; quem chega depois ve o status atual', () => {
    const onStatus1 = vi.fn();
    const r1 = renderHook(() => useRealtimeChannel('status', specsJobs, vi.fn(), onStatus1));
    expect(onStatus1).toHaveBeenCalledWith('CONNECTING');

    act(() => mocks.canais[0]!.confirmar('SUBSCRIBED'));
    expect(onStatus1).toHaveBeenLastCalledWith('SUBSCRIBED');

    // Segundo consumidor entra com o canal ja conectado: nao pode ouvir CONNECTING.
    const onStatus2 = vi.fn();
    const r2 = renderHook(() => useRealtimeChannel('status', specsJobs, vi.fn(), onStatus2));
    expect(onStatus2).toHaveBeenCalledWith('SUBSCRIBED');
    expect(onStatus2).not.toHaveBeenCalledWith('CONNECTING');

    act(() => mocks.canais[0]!.confirmar('CHANNEL_ERROR'));
    expect(onStatus1).toHaveBeenLastCalledWith('CHANNEL_ERROR');
    expect(onStatus2).toHaveBeenLastCalledWith('CHANNEL_ERROR');

    r1.unmount();
    r2.unmount();
    expect(mocks.channelSpy).toHaveBeenCalledTimes(1);
  });

  it('StrictMode (monta-desmonta-monta) nao deixa canal orfao nem contagem negativa', () => {
    const { unmount } = renderHook(() => useRealtimeChannel('strict', specsJobs, vi.fn()), {
      wrapper: StrictMode,
    });

    // 1o mount cria, cleanup remove, 2o mount cria de novo: nunca mais de um ativo.
    expect(mocks.channelSpy).toHaveBeenCalledTimes(2);
    expect(mocks.removeChannelSpy).toHaveBeenCalledTimes(1);
    expect(getRealtimeUsage()).toEqual({
      canaisCriados: 2,
      canaisRemovidos: 1,
      assinaturas: 2,
      assinaturasAtivas: 1,
      canaisAtivos: 1,
      maxAssinantesPorCanal: 1,
      reuso: 1,
    });

    unmount();
    expect(getRealtimeUsage()).toMatchObject({ canaisAtivos: 0, assinaturasAtivas: 0, canaisRemovidos: 2 });
    expect(mocks.removeChannelSpy).toHaveBeenCalledTimes(2);
  });

  it('trocar o identificador (usuario logado muda) fecha o canal antigo e abre o novo', () => {
    let nome = 'notificacoes:u1';
    const { rerender, unmount } = renderHook(() => useRealtimeChannel(() => nome, [{ table: 'notifications' as never }], vi.fn()));
    expect(mocks.canais.map((c) => c.name)).toEqual(['notificacoes:u1']);

    nome = 'notificacoes:u2';
    rerender();

    expect(mocks.canais.map((c) => c.name)).toEqual(['notificacoes:u1', 'notificacoes:u2']);
    expect(mocks.removeChannelSpy).toHaveBeenCalledTimes(1);
    expect(mocks.removeChannelSpy).toHaveBeenCalledWith(mocks.canais[0]);
    expect(getRealtimeUsage()).toMatchObject({ canaisAtivos: 1, assinaturasAtivas: 1, canaisCriados: 2, canaisRemovidos: 1 });

    unmount();
    expect(mocks.removeChannelSpy).toHaveBeenCalledTimes(2);
    expect(getRealtimeUsage().canaisAtivos).toBe(0);
  });

  it('presence: mesmo nome compartilha um canal e faz fanout de sync/join/leave', () => {
    const sync1 = vi.fn();
    const join1 = vi.fn();
    const leave1 = vi.fn();
    const sync2 = vi.fn();

    const r1 = renderHook(() => usePresenceChannel('presence:sala', sync1, join1, leave1));
    const r2 = renderHook(() => usePresenceChannel('presence:sala', sync2));

    expect(mocks.channelSpy).toHaveBeenCalledTimes(1);
    const canal = mocks.canais[0]!;

    act(() => canal.emitirPresence('sync'));
    expect(sync1).toHaveBeenCalledWith({ eu: [{ id: 'presenca-1' }] });
    expect(sync2).toHaveBeenCalledWith({ eu: [{ id: 'presenca-1' }] });

    act(() => canal.emitirPresence('join', { newPresences: [{ id: 'novo' }] }));
    expect(join1).toHaveBeenCalledWith([{ id: 'novo' }]);

    act(() => canal.emitirPresence('leave', { leftPresences: [{ id: 'saiu' }] }));
    expect(leave1).toHaveBeenCalledWith([{ id: 'saiu' }]);

    // r1 tinha 3 efeitos (sync/join/leave); r2 tem 1. Derrubar r1 mantem o canal.
    r1.unmount();
    expect(mocks.removeChannelSpy).not.toHaveBeenCalled();
    act(() => canal.emitirPresence('sync'));
    expect(sync1).toHaveBeenCalledTimes(1);
    expect(sync2).toHaveBeenCalledTimes(2);

    r2.unmount();
    expect(mocks.removeChannelSpy).toHaveBeenCalledTimes(1);
  });
});
