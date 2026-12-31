import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, it, expect } from "vitest";
import { reportBodySchema } from "../../supabase/functions/pdf-generator/schemas.ts";

// A.14.19: o corpo da edge era aceito como `unknown` e ia direto para o gerador.
describe("pdf-generator — validação do corpo por tipo (A.14.19)", () => {
  it("aceita job-report com os campos que a tela envia", () => {
    const r = reportBodySchema.safeParse({
      type: "job-report",
      data: {
        id: "job-1",
        order_number: "OS-123",
        client: "Cliente",
        product: "Caneca",
        status: "in_progress",
        created_at: "2026-12-14T10:00:00.000Z",
        quantity: 100,
        produced_quantity: 90,
        lost_pieces: 10,
        machine_name: null,
      },
      options: {},
    });
    expect(r.success).toBe(true);
  });

  it("recusa job-report sem número de OS nem id", () => {
    const r = reportBodySchema.safeParse({ type: "job-report", data: { product: "Caneca" } });
    expect(r.success).toBe(false);
  });

  it("aceita quality-report com checklist e recusa checklist que não é lista", () => {
    const ok = reportBodySchema.safeParse({
      type: "quality-report",
      data: {
        period_start: "2026-12-14T10:00:00.000Z",
        period_end: "2026-12-14T11:00:00.000Z",
        order_number: "OS-123",
        total_produced: 90,
        total_lost: 10,
        quality_rate: 90,
        checklist: [{ id: "material_verified", description: "Material correto verificado", approved: true }],
      },
    });
    expect(ok.success).toBe(true);

    const ruim = reportBodySchema.safeParse({
      type: "quality-report",
      data: { order_number: "OS-123", checklist: "material_verified" },
    });
    expect(ruim.success).toBe(false);
  });

  it("exige execution.id no maintenance-report", () => {
    const ok = reportBodySchema.safeParse({
      type: "maintenance-report",
      data: {
        execution: {
          id: "exec-1",
          performed_by_name: "Técnico",
          adjustment_parameters: { pressure: 3 },
          quality_checklist_results: [{ id: "q1", approved: true }],
        },
        machine: { name: "Prensa", code: "M-01" },
        supplies: [{ name: "Tinta", quantity: 2 }],
        alerts: [{ severity: "warning", description: "Pressão alta", evidence_urls: ["https://exemplo/1.jpg"] }],
      },
    });
    expect(ok.success).toBe(true);

    const semId = reportBodySchema.safeParse({ type: "maintenance-report", data: { execution: {} } });
    expect(semId.success).toBe(false);
  });

  it("recusa tipo desconhecido", () => {
    const r = reportBodySchema.safeParse({ type: "excel-report", data: {} });
    expect(r.success).toBe(false);
  });

  // #1035 ligou este schema e a #1252 trocou por um que aceita qualquer `data`:
  // os testes acima seguiram verdes sobre codigo que nao rodava mais.
  it("a function valida o corpo com este schema", () => {
    const fonte = readFileSync(resolve(__dirname, "../../supabase/functions/pdf-generator/index.ts"), "utf8");
    expect(fonte).toContain("parseOrError(reportBodySchema, req");
  });
});
