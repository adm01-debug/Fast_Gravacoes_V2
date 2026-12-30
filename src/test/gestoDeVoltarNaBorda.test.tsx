import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useSwipeGesture } from "@/hooks/use-swipe-gesture";

function Alvo({ edgeWidth, onSwipeRight }: { edgeWidth: number; onSwipeRight: () => void }) {
  const { ref } = useSwipeGesture<HTMLDivElement>({ onSwipeRight, threshold: 40, edgeWidth });
  return <div ref={ref} data-testid="area" />;
}

function AlvoComEstado({ edgeWidth, onSwipeRight }: { edgeWidth: number; onSwipeRight: () => void }) {
  const { ref, direction, swiping } = useSwipeGesture<HTMLDivElement>({ onSwipeRight, threshold: 40, edgeWidth });
  return <div ref={ref} data-testid="area" data-direcao={direction ?? ''} data-swiping={String(swiping)} />;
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

  it("arrasto que nasce fora da borda nao acende o indicador (A.18.61)", () => {
    render(<AlvoComEstado edgeWidth={32} onSwipeRight={vi.fn()} />);
    const area = document.querySelector('[data-testid="area"]') as HTMLElement;
    fireEvent.touchStart(area, { touches: [{ clientX: 200, clientY: 300 }] });
    fireEvent.touchMove(area, { touches: [{ clientX: 360, clientY: 300 }] });
    expect(area.getAttribute('data-direcao')).not.toBe('right');
    expect(area.getAttribute('data-swiping')).toBe('false');
  });

  it("arrasto que nasce na borda acende o indicador (A.18.61)", () => {
    render(<AlvoComEstado edgeWidth={32} onSwipeRight={vi.fn()} />);
    const area = document.querySelector('[data-testid="area"]') as HTMLElement;
    fireEvent.touchStart(area, { touches: [{ clientX: 10, clientY: 300 }] });
    fireEvent.touchMove(area, { touches: [{ clientX: 170, clientY: 300 }] });
    expect(area.getAttribute('data-direcao')).toBe('right');
    expect(area.getAttribute('data-swiping')).toBe('true');
  });

  it("sem edgeWidth configurado o gesto continua livre", () => {
    const voltar = vi.fn();
    render(<Alvo edgeWidth={0} onSwipeRight={voltar} />);

    arrastarParaDireita(200);

    expect(voltar).toHaveBeenCalledTimes(1);
  });
});