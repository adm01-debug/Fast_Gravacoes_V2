import { render, screen, act } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

import { MobileQuickActions } from "./MobileQuickActions";

vi.mock("@/hooks/use-device", () => ({ useDevice: () => ({ isMobile: true }) }));
vi.mock("@/features/auth", () => ({ useAuth: () => ({ role: "coordinator" }) }));
vi.mock("@/hooks/use-haptic-feedback", () => ({ useHapticFeedback: () => ({ trigger: vi.fn() }) }));
vi.mock("@/contexts/DirtyFormContext", () => ({ useDirtyGuard: () => ({ confirmIfDirty: (fn: () => void) => fn() }) }));

function renderizar() {
  return render(
    <MemoryRouter>
      <MobileQuickActions />
    </MemoryRouter>,
  );
}

describe("MobileQuickActions", () => {
  it("cada ação rápida tem nome acessível mesmo sem texto visível para o leitor", async () => {
    const user = userEvent.setup();
    renderizar();
    await user.click(screen.getByRole("button", { name: "Ações rápidas" }));
    expect(screen.getByRole("button", { name: "Novo Job" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Scanner" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Agenda" })).toBeTruthy();
  });

  it("Escape fecha o menu e devolve o foco ao botão que o abriu", async () => {
    const user = userEvent.setup();
    renderizar();
    const abridor = screen.getByRole("button", { name: "Ações rápidas" });
    await user.click(abridor);
    await act(async () => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    expect(screen.getByRole("button", { name: "Ações rápidas" })).toBe(abridor);
    expect(document.activeElement).toBe(abridor);
  });
});
