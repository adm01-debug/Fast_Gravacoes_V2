import { describe, it, expect, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';

const mocks = vi.hoisted(() => ({ isLoading: true }));

vi.mock('@/features/admin/hooks/useBusinessConfig', () => ({
  useBusinessConfig: () => ({
    getConfig: (_key: string, padrao: unknown) => padrao,
    isLoading: mocks.isLoading,
  }),
}));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { functions: { invoke: vi.fn() } } }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), info: vi.fn(), warning: vi.fn(), error: vi.fn() } }));

import { useAutoBufferPromotion } from './useAutoBufferPromotion';

function wrapper() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client: queryClient }, children);
}

describe('useAutoBufferPromotion — carregamento do alvo (A.2.6)', () => {
  it('repassa isLoading da configuracao para a tela segurar o alvo padrao', () => {
    const { result } = renderHook(() => useAutoBufferPromotion({ showToasts: false }), { wrapper: wrapper() });
    expect(result.current.isLoadingConfig).toBe(true);
  });
});
