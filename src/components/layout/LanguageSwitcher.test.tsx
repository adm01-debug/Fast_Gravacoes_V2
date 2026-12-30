import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import "@/i18n";

import { LanguageSwitcher } from "./LanguageSwitcher";

describe("LanguageSwitcher", () => {
  it("lista os tres idiomas e avisa que a cobertura de es/en e parcial", async () => {
    const user = userEvent.setup();
    render(<LanguageSwitcher />);

    await user.click(screen.getByRole("button", { name: /alterar idioma/i }));

    expect((await screen.findAllByText(/Português \(Brasil\)/i)).length).toBeGreaterThan(0);
    expect(screen.getByText(/English \(US\)/i)).toBeTruthy();
    expect(screen.getByText(/Español/i)).toBeTruthy();
    expect(screen.getByText(/idioma oficial/i)).toBeTruthy();
    expect(screen.getByText(/cobertura parcial/i)).toBeTruthy();
  });
});
