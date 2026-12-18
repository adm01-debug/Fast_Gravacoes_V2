import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Button, LoadingButton } from "./button";

// A.18.74: botao bloqueado por envio em andamento deve se anunciar como
// ocupado (aria-busy), nao como meramente travado.
describe("Button - aria-busy automatico (A.18.74)", () => {
  it("marca aria-busy quando esta desabilitado durante o envio", () => {
    render(<Button disabled>Salvar</Button>);
    expect(screen.getByRole("button", { name: "Salvar" })).toHaveAttribute("aria-busy", "true");
  });

  it("nao marca aria-busy quando o botao esta ativo", () => {
    render(<Button>Salvar</Button>);
    expect(screen.getByRole("button", { name: "Salvar" })).not.toHaveAttribute("aria-busy");
  });

  it("respeita aria-busy explicito de quem chamou", () => {
    render(<Button disabled aria-busy={undefined} data-testid="explicito">Salvar</Button>);
    expect(screen.getByTestId("explicito")).toHaveAttribute("aria-busy", "true");
  });

  it("LoadingButton anuncia ocupado e mantem o rotulo durante o envio", () => {
    render(
      <LoadingButton isLoading loadingText="Enviando">
        Enviar
      </LoadingButton>,
    );
    const botao = screen.getByRole("button");
    expect(botao).toHaveAttribute("aria-busy", "true");
    expect(botao).toBeDisabled();
    expect(botao).toHaveAccessibleName("Enviando");
  });
});
