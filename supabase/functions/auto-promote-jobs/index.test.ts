import { assertEquals } from "https://deno.land/std@0.224.0/testing/asserts.ts";
import { pickJobsToPromote } from "./index.ts";

type QueueJob = { id: string; priority: string; created_at: string };

function job(id: string, priority: string, created_at: string): QueueJob {
  return { id, priority, created_at };
}

Deno.test({
  name: "pickJobsToPromote: urgente criada depois das 20 primeiras ainda e promovida (etapa 048 regressão)",
  sanitizeOps: false,
  sanitizeResources: false,
  fn() {
    // 25 OS 'medium' mais antigas, e por ultimo 1 'urgent' criada depois de
    // todas as outras. Com ORDER BY 'priority' (texto) + LIMIT 20 do bug
    // original, essa urgente nunca entraria no lote buscado do banco.
    const older = Array.from({ length: 25 }, (_, i) =>
      job(`old-${i}`, "medium", `2026-01-01T00:00:${String(i).padStart(2, "0")}Z`));
    const urgent = job("urgent-1", "urgent", "2026-01-01T00:01:00Z");
    const queueJobs = [...older, urgent];

    const picked = pickJobsToPromote(queueJobs, 3);

    assertEquals(picked.length, 3);
    assertEquals(picked[0].id, "urgent-1");
  },
});

Deno.test({
  name: "pickJobsToPromote: dentro da mesma prioridade, promove por ordem de chegada (FIFO)",
  sanitizeOps: false,
  sanitizeResources: false,
  fn() {
    const queueJobs = [
      job("b", "high", "2026-01-01T00:00:02Z"),
      job("a", "high", "2026-01-01T00:00:01Z"),
      job("c", "low", "2026-01-01T00:00:00Z"),
    ];

    const picked = pickJobsToPromote(queueJobs, 2);

    assertEquals(picked.map((j) => j.id), ["a", "b"]);
  },
});

Deno.test({
  name: "pickJobsToPromote: prioridade desconhecida cai no mesmo nivel de 'medium'",
  sanitizeOps: false,
  sanitizeResources: false,
  fn() {
    const queueJobs = [
      job("unknown", "nao-existe", "2026-01-01T00:00:00Z"),
      job("medium", "medium", "2026-01-01T00:00:01Z"),
      job("low", "low", "2026-01-01T00:00:02Z"),
    ];

    const picked = pickJobsToPromote(queueJobs, 3);

    assertEquals(picked.map((j) => j.id), ["unknown", "medium", "low"]);
  },
});
