import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { BackupFreshnessCard } from "./BackupFreshnessCard";
import { useBackupFreshness } from "@/features/analytics/hooks/useBackupFreshness";

vi.mock("@/features/analytics/hooks/useBackupFreshness", () => ({ useBackupFreshness: vi.fn() }));

type Resultado = ReturnType<typeof useBackupFreshness>;

function frescor(extra: Partial<NonNullable<Resultado["data"]>>) {
  return {
    data: {
      ok: true,
      status: "em_dia",
      ultimo_backup: "2026-12-17T06:30:00Z",
      idade_dias: 0,
      tabelas_incompletas: [],
      ...extra,
    },
    isLoading: false,
    error: null,
  } as unknown as Resultado;
}

describe("BackupFreshnessCard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("confirma a cópia completa quando nenhuma tabela ficou de fora", () => {
    vi.mocked(useBackupFreshness).mockReturnValue(frescor({}));
    render(<BackupFreshnessCard />);
    expect(screen.getByText("em dia")).toBeTruthy();
    expect(screen.getByText(/Cópia completa: nenhuma tabela ficou de fora/)).toBeTruthy();
  });

  it("não apresenta como 'em dia' a execução que pulou tabelas e nomeia quais foram", () => {
    vi.mocked(useBackupFreshness).mockReturnValue(
      frescor({ tabelas_incompletas: ["jobs", "job_items"] }),
    );
    const { container } = render(<BackupFreshnessCard />);

    expect(screen.queryByText("em dia")).toBeNull();
    expect(screen.getByText("em dia, mas incompleto")).toBeTruthy();
    expect(container.textContent).toContain("Cópia incompleta: 2 tabela(s) ficaram de fora");
    expect(container.textContent).toContain("jobs, job_items");
  });

  it("avisa quando não deu para verificar se a cópia saiu completa", () => {
    vi.mocked(useBackupFreshness).mockReturnValue(frescor({ tabelas_incompletas: null }));
    render(<BackupFreshnessCard />);
    expect(
      screen.getByText(/Não foi possível verificar se a cópia saiu completa/),
    ).toBeTruthy();
  });

  it("não fala de completude quando a rotina nunca rodou", () => {
    vi.mocked(useBackupFreshness).mockReturnValue(
      frescor({ status: "sem_execucao", ultimo_backup: null, idade_dias: null }),
    );
    const { container } = render(<BackupFreshnessCard />);
    expect(screen.getByText("Nenhum backup registrado")).toBeTruthy();
    expect(container.textContent).not.toContain("Cópia completa");
  });
});
