import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  ERPJobRequestSchema,
  ERPJobPatchSchema,
  ERPLotRequestSchema,
  dataIsoSchema,
} from "./contracts.ts";

const baseJob = {
  order_number: "OS-1",
  client: "Cliente",
  product: "Caneca",
  quantity: 10,
  technique_id: "laser-co2",
};

Deno.test("data precisa existir no calendario", () => {
  assertEquals(dataIsoSchema.safeParse("2026-02-28").success, true);
  assertEquals(dataIsoSchema.safeParse("2024-02-29").success, true);
  assertEquals(dataIsoSchema.safeParse("2026-02-29").success, false);
  assertEquals(dataIsoSchema.safeParse("2026-02-31").success, false);
  assertEquals(dataIsoSchema.safeParse("2026-13-01").success, false);
  assertEquals(dataIsoSchema.safeParse("31/01/2026").success, false);
});

Deno.test("job aceita o minimo e recusa texto acima do teto", () => {
  assertEquals(ERPJobRequestSchema.safeParse(baseJob).success, true);
  assertEquals(ERPJobRequestSchema.safeParse({ ...baseJob, notes: "x".repeat(5001) }).success, false);
  assertEquals(ERPJobRequestSchema.safeParse({ ...baseJob, order_number: "x".repeat(121) }).success, false);
  assertEquals(ERPJobRequestSchema.safeParse({ ...baseJob, scheduled_date: "2026-02-31" }).success, false);
  assertEquals(ERPJobRequestSchema.safeParse({ ...baseJob, quantity: 1_000_001 }).success, false);
  assertEquals(ERPJobRequestSchema.safeParse({ ...baseJob, quantity: 0 }).success, false);
});

Deno.test("patch valida status, data e teto de quantidade", () => {
  assertEquals(ERPJobPatchSchema.safeParse({ status: "production" }).success, true);
  assertEquals(ERPJobPatchSchema.safeParse({ status: "Pronto" }).success, false);
  assertEquals(ERPJobPatchSchema.safeParse({ scheduled_date: "2026-02-31" }).success, false);
  assertEquals(ERPJobPatchSchema.safeParse({ lost_pieces: 1_000_001 }).success, false);
});

Deno.test("lot valida numero e quantidade", () => {
  const base = { job_id: "3f2504e0-4f89-11d3-9a0c-0305e82c3301", lot_number: "L-1", quantity: 5 };
  assertEquals(ERPLotRequestSchema.safeParse(base).success, true);
  assertEquals(ERPLotRequestSchema.safeParse({ ...base, lot_number: "x".repeat(121) }).success, false);
  assertEquals(ERPLotRequestSchema.safeParse({ ...base, quantity: 0 }).success, false);
});
