import { describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";

const movimentos = [
  { id: "m-in", item_id: "i1", type: "IN", quantity: 5, reason: "compra", from_location: null, to_location: null, user_id: "user-1", created_at: "2026-12-01T10:00:00Z", inventory_items: { name: "Tinta" }, profiles: { full_name: "Ana" } },
  { id: "m-out", item_id: "i1", type: "OUT", quantity: 2, reason: "uso", from_location: null, to_location: null, user_id: "user-1", created_at: "2026-12-02T10:00:00Z", inventory_items: { name: "Tinta" }, profiles: { full_name: "Ana" } },
  { id: "m-transfer", item_id: "i1", type: "TRANSFER", quantity: 1, reason: null, from_location: "A", to_location: "B", user_id: "user-1", created_at: "2026-12-03T10:00:00Z", inventory_items: { name: "Tinta" }, profiles: { full_name: "Ana" } },
  { id: "m-adjust", item_id: "i1", type: "ADJUST", quantity: 3, reason: "ajuste", from_location: null, to_location: null, user_id: "user-1", created_at: "2026-12-04T10:00:00Z", inventory_items: { name: "Tinta" }, profiles: { full_name: "Ana" } },
];

vi.mock("@/features/inventory/hooks/useInventory", () => ({
  useInventory: () => ({ deleteMovement: vi.fn() }),
  useInventoryMovements: () => ({ data: movimentos, isLoading: false, isError: false, refetch: vi.fn() }),
}));
vi.mock("@/features/auth/hooks/useAuth", () => ({
  useAuth: () => ({ user: { id: "user-1" } }),
}));
vi.mock("@/features/auth/hooks/useRBAC", () => ({
  useRBAC: () => ({ hasPermission: () => true }),
}));

import { InventoryHistoryTable } from "./InventoryHistoryTable";

describe("A.5.6 — desfazer movimentacao de estoque", () => {
  it("so oferece desfazer para IN e OUT", () => {
    const { container } = render(<InventoryHistoryTable />);
    const linhas = Array.from(container.querySelectorAll("tbody tr"));
    expect(linhas).toHaveLength(4);
    const temBotao = (linha: Element) => linha.querySelector("button") !== null;
    // ordem do array mockada
    expect(temBotao(linhas[0])).toBe(true);  // IN
    expect(temBotao(linhas[1])).toBe(true);  // OUT
    expect(temBotao(linhas[2])).toBe(false); // TRANSFER
    expect(temBotao(linhas[3])).toBe(false); // ADJUST
  });
});
