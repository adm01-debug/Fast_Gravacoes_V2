import { renderHook, act } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { useMediaQuery } from "./useMediaQuery";

type Listener = (event: { matches: boolean }) => void;

function instalarMatchMedia(inicial: boolean) {
  const listeners = new Set<Listener>();
  const media = {
    matches: inicial,
    addEventListener: (_: string, cb: Listener) => listeners.add(cb),
    removeEventListener: (_: string, cb: Listener) => listeners.delete(cb),
  };
  window.matchMedia = vi.fn().mockReturnValue(media) as unknown as typeof window.matchMedia;
  return {
    disparar(matches: boolean) {
      media.matches = matches;
      listeners.forEach((cb) => cb({ matches }));
    },
  };
}

describe("useMediaQuery", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("comeca com o valor atual da consulta", () => {
    instalarMatchMedia(true);
    const { result } = renderHook(() => useMediaQuery("(prefers-reduced-motion: reduce)"));
    expect(result.current).toBe(true);
  });

  it("acompanha a mudanca da consulta", () => {
    const controle = instalarMatchMedia(false);
    const { result } = renderHook(() => useMediaQuery("(prefers-reduced-motion: reduce)"));
    expect(result.current).toBe(false);

    act(() => controle.disparar(true));
    expect(result.current).toBe(true);
  });
});
