import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useOperatorPresence } from './useOperatorPresence';

// O canal de presenca e' singleton e precisa de rede: aqui so interessa o
// que o hook faz com o evento de saida.
let aoSair: ((presencas: unknown[]) => void) | undefined;
let aoEntrar: ((presencas: unknown[]) => void) | undefined;

vi.mock('@/lib/realtimeChannel', () => ({
  usePresenceChannel: vi.fn((_nome: string, _sync: unknown, join: (p: unknown[]) => void, leave: (p: unknown[]) => void) => {
    aoEntrar = join;
    aoSair = leave;
    return { track: vi.fn().mockResolvedValue(undefined) };
  }),
}));

vi.mock('@/features/auth', () => ({
  useAuth: () => ({ user: { id: 'eu' } }),
}));

describe('useOperatorPresence — ultima vez visto (A.8.56)', () => {
  beforeEach(() => {
    localStorage.clear();
    aoSair = undefined;
  });

  it('guarda quem saiu para a informacao sobreviver ao recarregar a pagina', () => {
    const primeira = renderHook(() => useOperatorPresence());

    act(() => { aoEntrar?.([{ user_id: 'op-1' }]); });
    expect(primeira.result.current.isOnline('op-1')).toBe(true);

    act(() => { aoSair?.([{ user_id: 'op-1' }]); });
    expect(primeira.result.current.isOnline('op-1')).toBe(false);
    expect(primeira.result.current.getLastSeen('op-1')).toBeInstanceOf(Date);
    primeira.unmount();

    // Nova montagem = o que o operador ve depois de um F5.
    const segunda = renderHook(() => useOperatorPresence());
    expect(segunda.result.current.getLastSeen('op-1')).toBeInstanceOf(Date);
  });

  it('ignora registro corrompido no navegador em vez de quebrar a tela', () => {
    localStorage.setItem('operator-last-seen-v1', '{nao-e-json');
    const { result } = renderHook(() => useOperatorPresence());
    expect(result.current.getLastSeen('op-1')).toBeUndefined();
  });
});
