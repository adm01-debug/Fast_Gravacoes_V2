import { assertEquals } from "https://deno.land/std@0.224.0/testing/asserts.ts";
import { pickJobsToPromote, notifyStuckJobs } from "./index.ts";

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

// --- notifyStuckJobs: o aviso que antes era so console.warn ----------------

type FakeRow = Record<string, unknown>;

function fakeClient(opts: {
  jaAvisado?: FakeRow[];
  destinatarios?: FakeRow[];
  insertError?: unknown;
  selectError?: unknown;
  roleError?: unknown;
}) {
  const inserts: FakeRow[][] = [];
  const chamadas: string[] = [];
  const build = (table: string): any => {
    const chain: any = {
      eq(column: string, value: unknown) {
        chamadas.push(`${table}:eq:${column}=${String(value)}`);
        return chain;
      },
      in(_column: string, _values: unknown[]) {
        chamadas.push(`${table}:in:${column}`);
        return chain;
      },
      gte(_column: string, _value: string) {
        chamadas.push(`${table}:gte:${column}`);
        return chain;
      },
      then(resolve: (v: unknown) => unknown) {
        if (table === "push_notifications") {
          return Promise.resolve({ data: opts.jaAvisado ?? [], error: opts.selectError ?? null }).then(resolve);
        }
        return Promise.resolve({ data: opts.destinatarios ?? [], error: opts.roleError ?? null }).then(resolve);
      },
    };
    return chain;
  };
  const client = {
    from(table: string) {
      return {
        select: () => build(table),
        insert(rows: FakeRow[]) {
          inserts.push(rows);
          return Promise.resolve({ error: opts.insertError ?? null });
        },
      };
    },
  };
  return { client, inserts, chamadas };
}

Deno.test({
  name: "notifyStuckJobs: sem OS travada nao consulta nem grava nada",
  sanitizeOps: false,
  sanitizeResources: false,
  async fn() {
    const { client, inserts, chamadas } = fakeClient({});
    const n = await notifyStuckJobs(client, []);
    assertEquals(n, 0);
    assertEquals(inserts.length, 0);
    assertEquals(chamadas.length, 0);
  },
});

Deno.test({
  name: "notifyStuckJobs: grava um aviso por gestor ativo, com type stuck_jobs",
  sanitizeOps: false,
  sanitizeResources: false,
  async fn() {
    const { client, inserts } = fakeClient({
      destinatarios: [{ user_id: "u1" }, { user_id: "u2" }],
    });
    const n = await notifyStuckJobs(client, [{ order_number: "OS-1" }, { order_number: "OS-2" }]);
    assertEquals(n, 2);
    assertEquals(inserts.length, 1);
    assertEquals(inserts[0].length, 2);
    const linha = inserts[0][0] as FakeRow;
    assertEquals(linha.user_id, "u1");
    assertEquals((linha.data as FakeRow).type, "stuck_jobs");
    assertEquals((linha.data as FakeRow).count, 2);
    assertEquals(linha.status, "pending");
  },
});

Deno.test({
  name: "notifyStuckJobs: dentro da janela de 6h nao repete o aviso",
  sanitizeOps: false,
  sanitizeResources: false,
  async fn() {
    const { client, inserts } = fakeClient({
      jaAvisado: [{ id: "n1" }],
      destinatarios: [{ user_id: "u1" }],
    });
    const n = await notifyStuckJobs(client, [{ order_number: "OS-1" }]);
    assertEquals(n, 0);
    assertEquals(inserts.length, 0);
  },
});

Deno.test({
  name: "notifyStuckJobs: sem gestor ativo nao grava e nao derruba a promocao",
  sanitizeOps: false,
  sanitizeResources: false,
  async fn() {
    const { client, inserts } = fakeClient({ destinatarios: [] });
    const n = await notifyStuckJobs(client, [{ order_number: "OS-1" }]);
    assertEquals(n, 0);
    assertEquals(inserts.length, 0);
  },
});

Deno.test({
  name: "notifyStuckJobs: erro no insert devolve 0 em vez de estourar",
  sanitizeOps: false,
  sanitizeResources: false,
  async fn() {
    const { client } = fakeClient({
      destinatarios: [{ user_id: "u1" }],
      insertError: { message: "rls" },
    });
    const n = await notifyStuckJobs(client, [{ order_number: "OS-1" }]);
    assertEquals(n, 0);
  },
});