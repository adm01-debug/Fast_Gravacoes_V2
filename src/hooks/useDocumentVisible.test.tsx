import { describe, it, expect, afterEach } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { useDocumentVisible } from "./useDocumentVisible";

function definirVisibilidade(estado: DocumentVisibilityState) {
  Object.defineProperty(document, "visibilityState", {
    configurable: true,
    get: () => estado,
  });
}

describe("useDocumentVisible", () => {
  afterEach(() => definirVisibilidade("visible"));

  it("começa visível quando a aba está em primeiro plano", () => {
    definirVisibilidade("visible");
    const { result } = renderHook(() => useDocumentVisible());
    expect(result.current).toBe(true);
  });

  it("começa oculto quando a aba já está em segundo plano", () => {
    definirVisibilidade("hidden");
    const { result } = renderHook(() => useDocumentVisible());
    expect(result.current).toBe(false);
  });

  it("acompanha a troca de aba e volta a verdadeiro ao retornar", () => {
    definirVisibilidade("visible");
    const { result } = renderHook(() => useDocumentVisible());

    act(() => {
      definirVisibilidade("hidden");
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(result.current).toBe(false);

    act(() => {
      definirVisibilidade("visible");
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(result.current).toBe(true);
  });
});
