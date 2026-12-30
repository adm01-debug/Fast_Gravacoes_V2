import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import { useMLPredictions } from './useMLPredictions';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: vi.fn(),
    functions: { invoke: vi.fn() },
    auth: { getUser: vi.fn() },
  },
}));
vi.mock('@/lib/errorHandling', () => ({ showErrorToast: vi.fn() }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

function makeWrapper() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client }, children);
}

beforeEach(() => {
  vi.mocked(supabase.from).mockImplementation(() => {
    const b: Record<string, unknown> = {};
    Object.assign(b, {
      select() { return b; },
      eq() { return b; },
      order() { return b; },
      limit() { return b; },
      insert() { return b; },
      async then(resolve: (v: unknown) => void) {
        resolve({ data: [], error: null });
      },
    });
    return b as never;
  });
  vi.mocked(supabase.functions.invoke).mockReset();
  vi.mocked(supabase.functions.invoke).mockResolvedValue({
    data: { predictions_generated: 3 },
    error: null,
  } as never);
});

// A edge valida action com z.enum(["batch_analyze","single_machine"]) em
// supabase/functions/_shared/validation.ts: qualquer outra palavra vira 400 e
// nenhuma previsao e gerada.
const ACOES_ACEITAS_PELA_EDGE = ['batch_analyze', 'single_machine'];

describe('useMLPredictions.generatePredictions', () => {
  it('manda batch_analyze quando nenhuma maquina foi escolhida', async () => {
    const { result } = renderHook(() => useMLPredictions(), { wrapper: makeWrapper() });

    await result.current.generatePredictions.mutateAsync(undefined);

    expect(supabase.functions.invoke).toHaveBeenCalledWith('ml-predictions', {
      body: { action: 'batch_analyze' },
    });
  });

  it('manda single_machine com o id quando ha maquina escolhida', async () => {
    const { result } = renderHook(() => useMLPredictions(), { wrapper: makeWrapper() });

    await result.current.generatePredictions.mutateAsync('11111111-1111-4111-8111-111111111111');

    expect(supabase.functions.invoke).toHaveBeenCalledWith('ml-predictions', {
      body: { action: 'single_machine', machine_id: '11111111-1111-4111-8111-111111111111' },
    });
  });

  it('nao chama a edge com id fora do contrato e mostra a falha no toast', async () => {
    const { result } = renderHook(() => useMLPredictions(), { wrapper: makeWrapper() });

    await expect(result.current.generatePredictions.mutateAsync('maq-1')).rejects.toThrow('Invalid UUID');

    expect(supabase.functions.invoke).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith('Invalid UUID');
  });

  it('so usa acoes que a edge aceita', async () => {
    const { result } = renderHook(() => useMLPredictions(), { wrapper: makeWrapper() });

    await result.current.generatePredictions.mutateAsync(undefined);
    await result.current.generatePredictions.mutateAsync('11111111-1111-4111-8111-111111111111');

    for (const [, options] of vi.mocked(supabase.functions.invoke).mock.calls) {
      const body = (options as { body: { action: string } }).body;
      expect(ACOES_ACEITAS_PELA_EDGE).toContain(body.action);
    }
  });
});
