import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  BitrixWebhookPayloadSchema,
  DeleteMappingBodySchema,
  HistoryQuerySchema,
  PushBodySchema,
  SaveMappingBodySchema,
  primeiroErro,
  statusForResult,
} from "./schemas.ts";

const UUID = "3f2504e0-4f89-11d3-9a0c-0305e82c3301";

Deno.test("push exige uuid e status da lista", () => {
  assertEquals(PushBodySchema.safeParse({ jobId: UUID, status: "finished" }).success, true);
  assertEquals(PushBodySchema.safeParse({ jobId: "abc", status: "finished" }).success, false);
  assertEquals(PushBodySchema.safeParse({ jobId: UUID, status: "Pronto" }).success, false);
  assertEquals(PushBodySchema.safeParse({ jobId: UUID }).success, false);
});

Deno.test("history limita o teto de linhas e cai no default", () => {
  assertEquals(HistoryQuerySchema.parse({}).limit, 20);
  assertEquals(HistoryQuerySchema.parse({ limit: "50" }).limit, 50);
  assertEquals(HistoryQuerySchema.safeParse({ limit: "5000" }).success, false);
  assertEquals(HistoryQuerySchema.safeParse({ limit: "abc" }).success, false);
});

Deno.test("save-mapping exige os tres campos e trima", () => {
  const ok = SaveMappingBodySchema.safeParse({ mapping_type: " stage ", source_key: "NEW", target_key: "queue" });
  assertEquals(ok.success, true);
  if (ok.success) {
    assertEquals(ok.data.mapping_type, "stage");
    assertEquals(ok.data.priority, 0);
  }
  assertEquals(SaveMappingBodySchema.safeParse({ mapping_type: "stage", source_key: "NEW" }).success, false);
});

Deno.test("delete-mapping aceita id ou o trio completo", () => {
  assertEquals(DeleteMappingBodySchema.safeParse({ id: "x" }).success, true);
  assertEquals(
    DeleteMappingBodySchema.safeParse({ mapping_type: "t", source_key: "s", target_key: "k" }).success,
    true
  );
  assertEquals(DeleteMappingBodySchema.safeParse({ mapping_type: "t", source_key: "s" }).success, false);
  assertEquals(DeleteMappingBodySchema.safeParse({}).success, false);
});

Deno.test("webhook exige event e mantem campos extras", () => {
  const ok = BitrixWebhookPayloadSchema.safeParse({
    event: "ONCRMDEALUPDATE",
    data: { FIELDS: { ID: "42" } },
    auth: { domain: "x" },
  });
  assertEquals(ok.success, true);
  if (ok.success) assertEquals((ok.data.data as { FIELDS: { ID: string } }).FIELDS.ID, "42");

  assertEquals(BitrixWebhookPayloadSchema.safeParse({ data: {} }).success, false);
  assertEquals(BitrixWebhookPayloadSchema.safeParse({ event: "  " }).success, false);
});

Deno.test("primeiroErro aponta o campo", () => {
  const r = PushBodySchema.safeParse({ jobId: "abc", status: "finished" });
  assertEquals(primeiroErro(r).startsWith("jobId: "), true);
});

Deno.test("statusForResult separa entrada invalida de falha de terceiro", () => {
  assertEquals(statusForResult({ ok: true }), 200);
  assertEquals(statusForResult({ error: "Missing id or (mapping_type, source_key, target_key)" }), 400);
  assertEquals(statusForResult({ error: "Invalid action" }), 400);
  assertEquals(statusForResult({ error: "Deal not found" }), 404);
  assertEquals(statusForResult({ error: "Token exchange failed" }), 502);
  assertEquals(statusForResult({ error: "Erro ao salvar mapeamento" }), 502);
  assertEquals(statusForResult({ error: "algo novo que ninguem mapeou" }), 400);
  assertEquals(statusForResult(null), 200);
});
