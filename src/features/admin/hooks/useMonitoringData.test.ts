import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import React from "react";
import { useMonitoringData } from "./useMonitoringData";

type Resultado = { data: unknown[] | null; error: { message: string } | null };

const { fila, filtrosOr } = vi.hoisted(() => ({
  fila: [] as Resultado[],
  filtrosOr: [] as string[],
}));

// As cinco consultas sao criadas em ordem dentro do Promise.all, entao a fila
// devolve um resultado por consulta na mesma ordem.
vi.mock("@/integrations/supabase/client", () => {
  const construtor = () => {
    const chain = {
      select: (..._a: unknown[]) => chain,
      in: (..._a: unknown[]) => chain,
      eq: (..._a: unknown[]) => chain,
      or: (filtro: string) => {
        filtrosOr.push(filtro);
        return chain;
      },
      gte: (..._a: unknown[]) => chain,
      order: (..._a: unknown[]) => chain,
      limit: (..._a: unknown[]) =>
        Promise.resolve(fila.shift() ?? { data: [], error: null }),
    };
    return chain;
  };
  return { supabase: { from: (..._a: unknown[]) => construtor() } };
});

const ok = (): Resultado => ({ data: [], error: null });

const criarWrapper = () => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 0 } },
  });
  return ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client: queryClient }, children);
};

describe("useMonitoringData", () => {
  beforeEach(() => {
    fila.length = 0;
    filtrosOr.length = 0;
  });

  it("nao conta warn como erro de API", async () => {
    // `error_logs` guarda o nivel em metadata.level; sem este filtro o painel
    // somava os avisos e mostrava um numero de erros inflado para o dono.
    fila.push(ok(), ok(), ok(), ok(), ok());

    const { result } = renderHook(() => useMonitoringData("24h"), {
      wrapper: criarWrapper(),
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(filtrosOr).toContain(
      "metadata->>level.is.null,metadata->>level.neq.warn"
    );
  });

  it("rejeita quando uma das consultas falha, em vez de devolver zeros", async () => {
    // Leitura de erros de API barrada por RLS: antes virava apiErrors = 0.
    fila.push(ok(), { data: null, error: { message: "permission denied for table error_logs" } }, ok(), ok(), ok());

    const { result } = renderHook(() => useMonitoringData("24h"), {
      wrapper: criarWrapper(),
    });

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error?.message).toBe("permission denied for table error_logs");
    expect(result.current.data).toBeUndefined();
  });

  it("rejeita quando a consulta da media de duracao falha", async () => {
    fila.push(ok(), ok(), ok(), ok(), { data: null, error: { message: "statement timeout" } });

    const { result } = renderHook(() => useMonitoringData("1h"), {
      wrapper: criarWrapper(),
    });

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error?.message).toBe("statement timeout");
  });

  it("devolve o retrato com zeros quando as cinco consultas respondem sem erro", async () => {
    fila.push(ok(), ok(), ok(), ok(), ok());

    const { result } = renderHook(() => useMonitoringData("1h"), {
      wrapper: criarWrapper(),
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data?.totals).toEqual({
      rls: 0,
      apiErrors: 0,
      slowQueries: 0,
      failedLogins: 0,
      avgQueryMs: 0,
    });
    expect(result.current.data?.timeline).toHaveLength(1);
  });
});
