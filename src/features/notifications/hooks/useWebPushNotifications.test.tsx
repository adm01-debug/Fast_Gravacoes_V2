import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const deleteResult = { error: null as unknown };
const estado = vi.hoisted(() => ({ user: { id: "u1" } as { id: string } | null }));
const unsubscribeMock = vi.fn();
const toastError = vi.fn();
const toastSuccess = vi.fn();
const invokeMock = vi.fn();

vi.mock("@/features/auth", () => ({ useAuth: () => ({ user: estado.user }) }));
vi.mock("@/lib/logger", () => ({ logger: { error: vi.fn(), warn: vi.fn() } }));
vi.mock("sonner", () => ({ toast: { success: (...a: unknown[]) => toastSuccess(...a), error: (...a: unknown[]) => toastError(...a) } }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    functions: { invoke: (...a: unknown[]) => invokeMock(...a) },
    from: () => ({
      select: () => ({ eq: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { id: "s1" } }) }) }) }),
      delete: () => ({ eq: () => ({ eq: async () => deleteResult }) }),
    }),
  },
}));

import { useWebPushNotifications } from "./useWebPushNotifications";

describe("useWebPushNotifications — desativar", () => {
  beforeEach(() => {
    deleteResult.error = null;
    estado.user = { id: "u1" };
    unsubscribeMock.mockReset();
    toastError.mockReset();
    Object.defineProperty(window, "PushManager", { value: function PushManager() {}, configurable: true });
    Object.defineProperty(window, "Notification", {
      value: { permission: "granted" },
      configurable: true,
    });
    Object.defineProperty(navigator, "serviceWorker", {
      configurable: true,
      value: {
        ready: Promise.resolve({
          pushManager: {
            getSubscription: async () => ({ endpoint: "https://push/1", unsubscribe: unsubscribeMock }),
          },
        }),
      },
    });
  });

  it("avisa quando o servidor não apagou a inscrição — push continuaria chegando", async () => {
    deleteResult.error = { message: "permission denied" };
    const { result } = renderHook(() => useWebPushNotifications());
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    let ok: boolean | undefined;
    await act(async () => {
      ok = await result.current.unsubscribe();
    });

    expect(ok).toBe(false);
    expect(toastError).toHaveBeenCalledWith(
      expect.stringContaining("Não foi possível desativar no servidor"),
    );
    expect(result.current.isSubscribed).toBe(true);
  });

  it("desativa de verdade quando o servidor confirma", async () => {
    const { result } = renderHook(() => useWebPushNotifications());
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    let ok: boolean | undefined;
    await act(async () => {
      ok = await result.current.unsubscribe();
    });

    expect(ok).toBe(true);
    expect(unsubscribeMock).toHaveBeenCalled();
    expect(toastError).not.toHaveBeenCalled();
    expect(result.current.isSubscribed).toBe(false);
  });
});

describe("useWebPushNotifications — teste de notificação", () => {
  beforeEach(() => {
    deleteResult.error = null;
    estado.user = { id: "u1" };
    toastError.mockReset();
    toastSuccess.mockReset();
    invokeMock.mockReset();
    Object.defineProperty(window, "PushManager", { value: function PushManager() {}, configurable: true });
    Object.defineProperty(window, "Notification", { value: { permission: "granted" }, configurable: true });
    Object.defineProperty(navigator, "serviceWorker", {
      configurable: true,
      value: { ready: Promise.resolve({ pushManager: { getSubscription: async () => null } }) },
    });
  });

  it("não diz 'enviada' quando a função responde 200 com sent 0 (N42)", async () => {
    invokeMock.mockResolvedValue({ data: { success: true, message: "No subscriptions found", sent: 0 }, error: null });
    const { result } = renderHook(() => useWebPushNotifications());
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    let ok: boolean | undefined;
    await act(async () => {
      ok = await result.current.sendTestNotification();
    });

    expect(ok).toBe(false);
    expect(toastSuccess).not.toHaveBeenCalled();
    expect(toastError).toHaveBeenCalled();
  });

  it("confirma o envio quando pelo menos um aparelho recebeu", async () => {
    invokeMock.mockResolvedValue({ data: { success: true, sent: 1, total: 1 }, error: null });
    const { result } = renderHook(() => useWebPushNotifications());
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    let ok: boolean | undefined;
    await act(async () => {
      ok = await result.current.sendTestNotification();
    });

    expect(ok).toBe(true);
    expect(toastSuccess).toHaveBeenCalledWith("Notificação de teste enviada!");
    expect(toastError).not.toHaveBeenCalled();
  });
});
