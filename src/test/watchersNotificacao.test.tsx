import { describe, it, expect, vi, beforeEach } from "vitest";
import { render } from "@testing-library/react";

// A.10.33 / A0693 — os tres watchers montados em AppProviders.tsx (linhas
// 131-133) sao componentes sem UI que so disparam efeitos. Os testes abaixo
// capturam os canais Realtime registrados e conferem o que cada evento
// empurra para o NotificationsContext (sino) e que os hooks de alerta sao
// chamados uma unica vez por montagem.

const mocks = vi.hoisted(() => ({
  channels: new Map<string, { tables: Array<{ table: string; filter?: string }>; cb: (payload: unknown) => void }>(),
  add: vi.fn(),
  user: { id: "u1" } as { id: string } | null,
  useSmartDelayAlerts: vi.fn(),
  usePriorityEscalation: vi.fn(),
  useTechniqueCapacityAlerts: vi.fn(),
  useOEEAlerts: vi.fn(),
}));

vi.mock("@/lib/realtimeChannel", () => ({
  useRealtimeChannel: (
    name: string,
    tables: Array<{ table: string; filter?: string }>,
    cb: (payload: unknown) => void,
  ) => {
    mocks.channels.set(name, { tables, cb });
    return "SUBSCRIBED";
  },
}));
vi.mock("@/features/auth", () => ({
  useAuth: () => ({ user: mocks.user }),
}));
vi.mock("@/contexts/NotificationsContext", () => ({
  useNotificationsContext: () => ({ add: mocks.add }),
}));
vi.mock("@/hooks/useSmartDelayAlerts", () => ({
  useSmartDelayAlerts: () => mocks.useSmartDelayAlerts(),
}));
vi.mock("@/features/jobs", () => ({
  usePriorityEscalation: () => mocks.usePriorityEscalation(),
}));
vi.mock("@/hooks/useTechniqueCapacityAlerts", () => ({
  useTechniqueCapacityAlerts: () => mocks.useTechniqueCapacityAlerts(),
}));
vi.mock("@/features/production", () => ({
  useOEEAlerts: () => mocks.useOEEAlerts(),
}));

import { InAppNotificationWatcher } from "@/features/notifications/components/InAppNotificationWatcher";
import { SmartAlertsWatcher } from "@/features/notifications/components/SmartAlertsWatcher";
import { BIAlertsWatcher } from "@/features/analytics/components/bi/BIAlertsWatcher";

function emit(canal: string, payload: unknown) {
  const entry = mocks.channels.get(canal);
  if (!entry) throw new Error(`canal ${canal} nao registrado`);
  entry.cb(payload);
}

describe("InAppNotificationWatcher (A.10.33)", () => {
  beforeEach(() => {
    mocks.channels.clear();
    mocks.add.mockClear();
    mocks.user = { id: "u1" };
  });

  it("registra os tres canais de tempo real e nao renderiza nada", () => {
    const { container } = render(<InAppNotificationWatcher />);
    expect(container.innerHTML).toBe("");
    expect([...mocks.channels.keys()].sort()).toEqual([
      "inapp-efficiency-alerts",
      "inapp-job-notifications",
      "inapp-maintenance-alerts",
    ]);
    const jobs = mocks.channels.get("inapp-job-notifications")!;
    expect(jobs.tables).toEqual([{ table: "jobs", filter: "assigned_operator_id=eq.u1" }]);
  });

  it("job atrasado gera notificacao warning com link para /alerts", () => {
    render(<InAppNotificationWatcher />);
    emit("inapp-job-notifications", {
      old: { status: "production" },
      new: { id: "j1", status: "delayed", order_number: "OP-1", client: "ACME" },
    });
    expect(mocks.add).toHaveBeenCalledTimes(1);
    expect(mocks.add).toHaveBeenCalledWith({
      title: "Job Atrasado!",
      message: "OP-1 - ACME está atrasado",
      type: "warning",
      href: "/alerts",
    });
  });

  it("job finalizado, iniciado e mudanca generica usam os textos certos", () => {
    render(<InAppNotificationWatcher />);
    emit("inapp-job-notifications", {
      old: { status: "production" },
      new: { id: "j2", status: "finished", order_number: "OP-2", product: "Caneca" },
    });
    expect(mocks.add).toHaveBeenLastCalledWith({
      title: "Produção Finalizada",
      message: "OP-2 - Caneca concluído",
      type: "success",
    });

    emit("inapp-job-notifications", {
      old: { status: "ready" },
      new: { id: "j2", status: "production", order_number: "OP-2" },
    });
    expect(mocks.add).toHaveBeenLastCalledWith({
      title: "Produção Iniciada",
      message: "OP-2 entrou em produção",
      type: "info",
    });

    emit("inapp-job-notifications", {
      old: { status: "queue" },
      new: { id: "j2", status: "ready", order_number: "OP-2" },
    });
    expect(mocks.add).toHaveBeenLastCalledWith({
      title: "Status Atualizado",
      message: "OP-2: Na Fila → No Jeito",
      type: "info",
    });
    expect(mocks.add).toHaveBeenCalledTimes(3);
  });

  it("ignora evento sem mudanca de status e deduplica o mesmo job+status", () => {
    render(<InAppNotificationWatcher />);
    emit("inapp-job-notifications", {
      old: { status: "queue" },
      new: { id: "j3", status: "queue", order_number: "OP-3" },
    });
    expect(mocks.add).not.toHaveBeenCalled();

    const evt = {
      old: { status: "queue" },
      new: { id: "j3", status: "ready", order_number: "OP-3" },
    };
    emit("inapp-job-notifications", evt);
    emit("inapp-job-notifications", evt);
    expect(mocks.add).toHaveBeenCalledTimes(1);
  });

  it("sem usuario logado nenhum evento de job vira notificacao", () => {
    mocks.user = null;
    const { container } = render(<InAppNotificationWatcher />);
    emit("inapp-job-notifications", {
      old: { status: "queue" },
      new: { id: "j4", status: "delayed", order_number: "OP-4", client: "X" },
    });
    expect(mocks.add).not.toHaveBeenCalled();
    expect(container.innerHTML).toBe("");
  });

  it("alerta de eficiencia critico vira error, os demais viram warning, e deduplica por id", () => {
    render(<InAppNotificationWatcher />);
    emit("inapp-efficiency-alerts", {
      new: { id: "e1", title: "Eficiência baixa", description: "Linha 3 abaixo de 40%", severity: "critical" },
    });
    expect(mocks.add).toHaveBeenLastCalledWith({
      title: "Eficiência baixa",
      message: "Linha 3 abaixo de 40%",
      type: "error",
      href: "/alerts",
    });

    emit("inapp-efficiency-alerts", {
      new: { id: "e2", title: "Parada longa", description: "Prensa 2", severity: "high" },
    });
    expect(mocks.add).toHaveBeenLastCalledWith({
      title: "Parada longa",
      message: "Prensa 2",
      type: "warning",
      href: "/alerts",
    });

    emit("inapp-efficiency-alerts", {
      new: { id: "e2", title: "Parada longa", description: "Prensa 2", severity: "high" },
    });
    expect(mocks.add).toHaveBeenCalledTimes(2);
  });

  it("alerta de manutencao aponta para /tpm", () => {
    render(<InAppNotificationWatcher />);
    emit("inapp-maintenance-alerts", { new: { id: "m1", message: "Troca de óleo na prensa 2" } });
    expect(mocks.add).toHaveBeenCalledWith({
      title: "Alerta de Manutenção",
      message: "Troca de óleo na prensa 2",
      type: "warning",
      href: "/tpm",
    });
  });
});

describe("SmartAlertsWatcher (A.10.33)", () => {
  beforeEach(() => {
    mocks.useSmartDelayAlerts.mockClear();
    mocks.usePriorityEscalation.mockClear();
    mocks.useTechniqueCapacityAlerts.mockClear();
  });

  it("liga os tres detectores de alerta e nao renderiza nada", () => {
    const { container } = render(<SmartAlertsWatcher />);
    expect(container.innerHTML).toBe("");
    expect(mocks.useSmartDelayAlerts).toHaveBeenCalledTimes(1);
    expect(mocks.usePriorityEscalation).toHaveBeenCalledTimes(1);
    expect(mocks.useTechniqueCapacityAlerts).toHaveBeenCalledTimes(1);
  });
});

describe("BIAlertsWatcher (A.10.33)", () => {
  it("liga o monitor de OEE e nao renderiza nada", () => {
    mocks.useOEEAlerts.mockClear();
    const { container } = render(<BIAlertsWatcher />);
    expect(container.innerHTML).toBe("");
    expect(mocks.useOEEAlerts).toHaveBeenCalledTimes(1);
  });
});
