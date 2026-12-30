import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const estado = vi.hoisted(() => ({ overflowing: false }));

vi.mock("@/hooks/use-overflowing", () => ({
  useOverflowing: () => ({ ref: { current: null }, overflowing: estado.overflowing }),
}));

import { TableScroll } from "./table-scroll";

describe("TableScroll", () => {
  it("envolve a tabela em area com rolagem horizontal", () => {
    estado.overflowing = false;
    render(
      <TableScroll>
        <table>
          <tbody>
            <tr>
              <td>celula</td>
            </tr>
          </tbody>
        </table>
      </TableScroll>,
    );
    const wrapper = screen.getByText("celula").closest("div");
    expect(wrapper?.className).toContain("overflow-auto");
    expect(wrapper?.className).toContain("w-full");
  });

  it("so entra na ordem de Tab quando a tabela transborda", () => {
    estado.overflowing = false;
    const { unmount } = render(
      <TableScroll>
        <table>
          <tbody>
            <tr>
              <td>sem transbordo</td>
            </tr>
          </tbody>
        </table>
      </TableScroll>,
    );
    expect(screen.getByText("sem transbordo").closest("div")).not.toHaveAttribute("tabindex");
    unmount();

    estado.overflowing = true;
    render(
      <TableScroll>
        <table>
          <tbody>
            <tr>
              <td>com transbordo</td>
            </tr>
          </tbody>
        </table>
      </TableScroll>,
    );
    expect(screen.getByText("com transbordo").closest("div")).toHaveAttribute("tabindex", "0");
  });
});
