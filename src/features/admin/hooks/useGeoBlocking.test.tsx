import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';

const sb = vi.hoisted(() => {
  const chain: Record<string, ReturnType<typeof vi.fn>> = {};
  const pass = () => vi.fn(() => chain);
  for (const name of ['select', 'limit', 'eq', 'order', 'insert', 'update', 'delete']) chain[name] = pass();
  chain.maybeSingle = vi.fn();
  chain.single = vi.fn();
  return { chain, from: vi.fn(() => chain) };
});

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() },
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: sb.from },
}));

import {
  useAddCountryRule,
  useGeoBlockingSettings,
  useUpdateGeoSettings,
} from './useGeoBlocking';

const chain = sb.chain;

function wrapper({ children }: { children: React.ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

describe('useGeoBlocking - ausencia de linha nao e erro (A.2.46)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    chain.maybeSingle.mockResolvedValue({ data: null, error: null });
    chain.single.mockResolvedValue({ data: { id: 'cfg-1', is_enabled: false }, error: null });
  });

  it('cria a configuracao padrao quando a tabela esta vazia', async () => {
    const { result } = renderHook(() => useGeoBlockingSettings(), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toMatchObject({ id: 'cfg-1' });
    expect(chain.insert).toHaveBeenCalledTimes(1);
    // A linha nasce no mesmo padrao do banco: lista negra, nunca lista branca
    // (lista branca sem pais cadastrado tranca todo mundo fora do login).
    expect(chain.insert).toHaveBeenCalledWith(expect.objectContaining({ mode: 'blocklist' }));
  });

  it('nao le a configuracao como erro quando a leitura devolve null', async () => {
    chain.maybeSingle.mockResolvedValue({ data: { id: 'cfg-2', is_enabled: true }, error: null });
    const { result } = renderHook(() => useGeoBlockingSettings(), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(chain.insert).not.toHaveBeenCalled();
  });

  it('insere a primeira configuracao em vez de falhar ao atualizar', async () => {
    const { result } = renderHook(() => useUpdateGeoSettings(), { wrapper });
    await result.current.mutateAsync({ is_enabled: true });
    expect(chain.insert).toHaveBeenCalledTimes(1);
    expect(chain.update).not.toHaveBeenCalled();
  });

  it('recusa pais repetido e cadastra quando ainda nao existe', async () => {
    const { result, rerender } = renderHook(() => useAddCountryRule(), { wrapper });

    await result.current.mutateAsync({ countryCode: 'BR', countryName: 'Brasil', isAllowed: true });
    expect(chain.insert).toHaveBeenCalledTimes(1);

    chain.maybeSingle.mockResolvedValue({ data: { id: 'rule-1' }, error: null });
    rerender();
    await expect(
      result.current.mutateAsync({ countryCode: 'BR', countryName: 'Brasil', isAllowed: true }),
    ).rejects.toThrow(/País já está na lista/);
  });
});
