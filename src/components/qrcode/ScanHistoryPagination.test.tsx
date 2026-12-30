import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { ScanHistoryPagination } from "./ScanHistoryPagination";

describe("ScanHistoryPagination", () => {
  it("setas e páginas têm nome acessível e a página atual é marcada", () => {
    render(
      <ScanHistoryPagination
        currentPage={2}
        totalPages={4}
        totalItems={40}
        itemsPerPage={10}
        onPageChange={vi.fn()}
        onItemsPerPageChange={vi.fn()}
      />,
    );
    expect(screen.getByRole("button", { name: "Primeira página" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Página anterior" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Próxima página" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Última página" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Página 2" }).getAttribute("aria-current")).toBe("page");
    expect(screen.getByRole("button", { name: "Página 3" }).getAttribute("aria-current")).toBeNull();
  });
});
