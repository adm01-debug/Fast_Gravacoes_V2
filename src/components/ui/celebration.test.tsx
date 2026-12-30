import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { AchievementBadge, ProgressMilestone } from "./celebration";

describe("ProgressMilestone", () => {
  it("expõe a meta como barra de progresso acessível", () => {
    render(<ProgressMilestone current={120} total={200} />);
    const barra = screen.getByRole("progressbar");
    expect(barra.getAttribute("aria-valuenow")).toBe("120");
    expect(barra.getAttribute("aria-valuemax")).toBe("200");
    expect(barra.getAttribute("aria-valuetext")).toContain("60%");
  });

  it("anuncia o marco atravessado numa região viva", async () => {
    const onMilestone = vi.fn();
    const { rerender } = render(
      <ProgressMilestone current={10} total={100} onMilestone={onMilestone} />,
    );
    rerender(<ProgressMilestone current={55} total={100} onMilestone={onMilestone} />);
    expect(onMilestone).toHaveBeenCalledWith(50);
    expect(await screen.findByText("Marco de 50% alcançado")).toBeTruthy();
  });
});

describe("AchievementBadge", () => {
  it("só aparece quando visível e mostra título/subtítulo", () => {
    const { rerender } = render(<AchievementBadge isVisible={false} title="Lenda" />);
    expect(screen.queryByText("Lenda")).toBeNull();

    rerender(<AchievementBadge isVisible title="Lenda" subtitle="+50 pontos" />);
    expect(screen.getByText("Lenda")).toBeTruthy();
    expect(screen.getByText("+50 pontos")).toBeTruthy();
  });
});
