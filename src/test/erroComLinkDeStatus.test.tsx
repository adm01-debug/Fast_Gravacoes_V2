import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ErrorBoundary } from "@/components/ui/error-boundary";

function Explode(): JSX.Element {
  throw new Error("falha proposital do teste");
}

describe("estado de erro aponta para o status do sistema (A.18.152)", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.removeItem("__last_error_boundary_crash__");
  });

  it("mostra o link /status junto com tentar novamente", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    render(
      <ErrorBoundary>
        <Explode />
      </ErrorBoundary>,
    );

    const link = screen.getByRole("link", { name: /Ver status do sistema/ });
    expect(link).toHaveAttribute("href", "/status");
    expect(screen.getByRole("button", { name: /Tentar novamente/ })).toBeInTheDocument();
  });
});