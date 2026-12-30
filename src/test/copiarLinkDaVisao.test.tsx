import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CopyViewLinkButton } from "@/components/navigation/CopyViewLinkButton";

describe("copiar link desta visao (A.18.151)", () => {
  const escrever = vi.fn().mockResolvedValue(undefined);

  beforeEach(() => {
    escrever.mockClear();
    window.history.replaceState({}, "", "/?status=pendente&page=2");
  });

  it("copia a URL com os filtros aplicados", async () => {
    // O userEvent instala o proprio stub de area de transferencia no setup,
    // por isso o mock precisa ser aplicado depois dele.
    const usuario = userEvent.setup();
    Object.defineProperty(window.navigator, "clipboard", {
      configurable: true,
      value: { writeText: escrever },
    });
    render(<CopyViewLinkButton />);

    await usuario.click(screen.getByRole("button", { name: "Copiar link desta visão" }));

    expect(escrever).toHaveBeenCalledWith(expect.stringContaining("status=pendente"));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Copiar link desta visão" })).toHaveTextContent("Link copiado"),
    );
  });
});