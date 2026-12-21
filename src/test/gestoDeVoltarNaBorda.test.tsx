import { fireEvent, render, screen } from "@testing-library/react";
import { useEffect } from "react";
import { describe, expect, it, vi } from "vitest";
import { useSwipeGesture } from "@/hooks/use-swipe-gesture";

// Sonda do estado exposto pelo hook: o que o MainLayout entrega ao indicador.
const gesto = vi.hoisted(() => ({ origemNaBorda: false, direction: null as string | null }));

function Alvo({ edgeWidth, onSwipeRight }: { edgeWidth: number; onSwipeRight: () => void }) {
  const { ref, origemNaBorda, direction } = useSwipeGesture<HTMLDivElement>({ onSwipeRight, threshold: 40, edgeWidth });
  useEffect(() => {
    gesto.origemNaBorda = origemNaBorda;
    gesto.direction = direction;
  }, [origemNaBorda, direction]);
  return <div ref={ref} data-testid="area" />;
}

function arrastarParaDireita(inicioX: number) {
  const area = screen.getByTestId("area");
  fireEvent.touchStart(area, { touches: [{ clientX: inicioX, clientY: 300 }] });
  fireEvent.touchMove(area, { touches: [{ clientX: inicioX + 160, clientY: 300 }] });
  fireEvent.touchEnd(area, { touches: [] });
}

describe("gesto de voltar exige comeco na borda (A.18.153)", () => {
  it("ignora arrasto que comecou no meio da tela", () => {
    const voltar = vi.fn();
    render(<Alvo edgeWidth={32} onSwipeRight={voltar} />);

    arrastarParaDireita(200);

    expect(voltar).not.toHaveBeenCalled();
  });

  it("volta quando o dedo nasce na borda esquerda", () => {
    const voltar = vi.fn();
    render(<Alvo edgeWidth={32} onSwipeRight={voltar} />);

    arrastarParaDireita(10);

    expect(voltar).toHaveBeenCalledTimes(1);
  });

  it("sem edgeWidth configurado o gesto continua livre", () => {
    const voltar = vi.fn();
    render(<Alvo edgeWidth={0} onSwipeRight={voltar} />);

    arrastarParaDireita(200);

    expect(voltar).toHaveBeenCalledTimes(1);
  });

  it("A.18.61: expoe no estado se o dedo nasceu na borda (para o indicador)", () => {
    render(<Alvo edgeWidth={32} onSwipeRight={vi.fn()} />);

    // Arrasto do meio da tela: mede o gesto, mas nao veio da borda.
    const area = screen.getByTestId("area");
    fireEvent.touchStart(area, { touches: [{ clientX: 200, clientY: 300 }] });
    fireEvent.touchMove(area, { touches: [{ clientX: 320, clientY: 300 }] });
    expect(gesto.direction).toBe("right");
    expect(gesto.origemNaBorda).toBe(false);
    fireEvent.touchEnd(area, { touches: [] });
    expect(gesto.origemNaBorda).toBe(false);

    // Arrasto que nasce na borda: mesmo arrasto, origem marcada.
    fireEvent.touchStart(area, { touches: [{ clientX: 10, clientY: 300 }] });
    fireEvent.touchMove(area, { touches: [{ clientX: 130, clientY: 300 }] });
    expect(gesto.origemNaBorda).toBe(true);
  });
});
