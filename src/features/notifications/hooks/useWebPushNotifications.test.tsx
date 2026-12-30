import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const deleteResult = { error: null as unknown };
const estado = vi.hoisted(() => ({ user: { id: "u1" } as { id: string } | null }));
const unsubscribeMock = vi.fn();
const toastError = vi.fn();

vi.mock("@/features/auth", () => ({ useAuth: () => ({ user: estado.user }) }));
vi.mock("@/lib/logger", () => ({ logger: { error: vi.fn(), warn: vi.fn() } }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: (...a: unknown[]) => toastError(...a) } }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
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
