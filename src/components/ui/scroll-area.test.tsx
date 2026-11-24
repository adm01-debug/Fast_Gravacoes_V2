import { describe, it, expect, vi, beforeAll, afterEach } from "vitest";
import { render } from "@testing-library/react";
import { ScrollArea } from "./scroll-area";

// jsdom nao implementa ResizeObserver. Ele so reage a mudancas posteriores de
// tamanho; a primeira medicao roda no mount, entao aqui basta um stub.
class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}

beforeAll(() => {
  vi.stubGlobal("ResizeObserver", ResizeObserverStub);
});

afterEach(() => {
  vi.restoreAllMocks();
});

// jsdom nao faz layout: sem estes stubs todo elemento mede 0x0 (nunca transborda).
const stubViewport = (contentHeight: number) => {
  vi.spyOn(Element.prototype, "scrollHeight", "get").mockReturnValue(contentHeight);
  vi.spyOn(Element.prototype, "scrollWidth", "get").mockReturnValue(50);
  vi.spyOn(Element.prototype, "clientHeight", "get").mockReturnValue(100);
  vi.spyOn(Element.prototype, "clientWidth", "get").mockReturnValue(100);
};

const viewportOf = (container: HTMLElement) =>
  container.querySelector<HTMLElement>("[data-radix-scroll-area-viewport]");

describe("ScrollArea (axe scrollable-region-focusable)", () => {
  it("nao cria parada de Tab quando o conteudo cabe no viewport", () => {
    stubViewport(80);
    const { container } = render(
      <ScrollArea>
        <div>conteudo curto</div>
      </ScrollArea>,
    );

    const viewport = viewportOf(container);
    expect(viewport).not.toBeNull();
    expect(viewport?.hasAttribute("tabindex")).toBe(false);
  });

  it("torna a regiao focavel quando o conteudo transborda", () => {
    stubViewport(500);
    const { container } = render(
      <ScrollArea>
        <div>conteudo longo</div>
      </ScrollArea>,
    );

    const viewport = viewportOf(container);
    expect(viewport).not.toBeNull();
    expect(viewport?.getAttribute("tabindex")).toBe("0");
  });
});