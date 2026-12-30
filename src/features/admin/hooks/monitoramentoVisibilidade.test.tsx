import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import React from "react";

const espiões = vi.hoisted(() => ({
  from: vi.fn(),
  rpc: vi.fn(),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: (...args: unknown[]) => espiões.from(...args),
    rpc: (...args: unknown[]) => espiões.rpc(...args),
  },
}));

import { useMonitoringData } from "./useMonitoringData";
import { useSystemStatusSummary } from "./useSystemStatusSummary";
import { useCronHealth } from "./useCronHealth";
import { useCronHealthHistory } from "./useCronHealthHistory";

function criarWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 0 } },
  });
  return ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client: queryClient }, children);
}

const esperar = () => new Promise((r) => setTimeout(r, 30));

describe("A.19.17 — polling do monitoramento respeita enabled", () => {
  beforeEach(() => {
    const chain: Record<string, unknown> = {
      select: () => chain,
      in: () => chain,
      eq: () => chain,
      gte: () => chain,
      order: () => chain,
      or: () => chain,
      limit: () => Promise.resolve({ data: [], error: null }),
    };
    espiões.from.mockReset();
    espiões.from.mockImplementation(() => chain);
    espiões.rpc.mockReset();
    espiões.rpc.mockResolvedValue({ data: [], error: null });
  });

  it("não consulta o banco quando a aba está oculta", async () => {
    renderHook(() => useMonitoringData("24h", false), { wrapper: criarWrapper() });
    renderHook(() => useSystemStatusSummary(false), { wrapper: criarWrapper() });
    renderHook(() => useCronHealth(false), { wrapper: criarWrapper() });
    renderHook(() => useCronHealthHistory(7, false), { wrapper: criarWrapper() });
    await esperar();
    expect(espiões.from).not.toHaveBeenCalled();
    expect(espiões.rpc).not.toHaveBeenCalled();
  });

  it("consulta quando enabled é verdadeiro", async () => {
    renderHook(() => useMonitoringData("24h", true), { wrapper: criarWrapper() });
    renderHook(() => useSystemStatusSummary(true), { wrapper: criarWrapper() });
    renderHook(() => useCronHealth(true), { wrapper: criarWrapper() });
    renderHook(() => useCronHealthHistory(7, true), { wrapper: criarWrapper() });
    await waitFor(() => {
      expect(espiões.from).toHaveBeenCalled();
      expect(espiões.rpc).toHaveBeenCalled();
    });
  });
});
