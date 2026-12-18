import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { UserPreferencesProvider } from "@/contexts/UserPreferencesContext";
import { FontSizeSettings } from "@/components/settings/FontSizeSettings";

function montar() {
  return render(
    <UserPreferencesProvider>
      <FontSizeSettings />
    </UserPreferencesProvider>,
  );
}

describe("tamanho do texto nas configuracoes (A.18.95)", () => {
  beforeEach(() => {
    localStorage.clear();
    delete document.documentElement.dataset.fontScale;
  });

  it("comeca no padrao e marca a opcao ativa", () => {
    montar();
    expect(screen.getByRole("button", { name: /Padrão/ })).toHaveAttribute("aria-pressed", "true");
    expect(document.documentElement.dataset.fontScale).toBe("padrao");
  });

  it("aumentar o texto grava a preferencia e aplica no <html>", async () => {
    const usuario = userEvent.setup();
    montar();

    await usuario.click(screen.getByRole("button", { name: /Maior/ }));

    expect(document.documentElement.dataset.fontScale).toBe("maior");
    expect(screen.getByRole("button", { name: /Maior/ })).toHaveAttribute("aria-pressed", "true");
    expect(JSON.parse(localStorage.getItem("user-preferences") ?? "{}")).toMatchObject({ fontScale: "maior" });
  });
});