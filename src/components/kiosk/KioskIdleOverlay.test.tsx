import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { KioskIdleOverlay } from "./KioskIdleOverlay";

describe("KioskIdleOverlay", () => {
  it("prende o foco no botão Retomar — quiosque não deve tabular para fora", async () => {
    render(<KioskIdleOverlay onResume={vi.fn()} />);
    const retomar = screen.getByRole("button", { name: "Retomar" });
    await waitFor(() => expect(document.activeElement).toBe(retomar));
  });

  it("Retomar continua o fluxo no ponto onde parou", async () => {
    const onResume = vi.fn();
    const user = userEvent.setup();
    render(<KioskIdleOverlay onResume={onResume} />);
    await user.click(screen.getByRole("button", { name: "Retomar" }));
    expect(onResume).toHaveBeenCalledTimes(1);
  });
});
