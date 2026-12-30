import { assert, assertEquals } from "https://deno.land/std@0.224.0/testing/asserts.ts";

// Captura o handler em vez de abrir porta: a funcao chama Deno.serve ao ser importada.
let handler: (req: Request) => Promise<Response> = () => Promise.reject(new Error("sem handler"));
const serveOriginal = Deno.serve;
(Deno as { serve: unknown }).serve = (h: typeof handler) => {
  handler = h;
};

Deno.env.set("SUPABASE_URL", "https://fast.test");
Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "chave-nova");
Deno.env.set("SUPABASE_ANON_KEY", "chave-publica");
Deno.env.set("VAPID_PUBLIC_KEY", "publica");
Deno.env.set("VAPID_PRIVATE_KEY", "privada");
Deno.env.set("CRON_SECRET", "segredo-das-rotinas");
Deno.env.delete("ZAPP_API_URL");
await import("./index.ts");
(Deno as { serve: unknown }).serve = serveOriginal;

type Chamada = { metodo: string; url: URL; corpo: string };

/** Supabase simulado: nenhum usuario valido, fila com as linhas dadas, ninguem com aparelho. */
async function chamar(req: Request, fila: Array<Record<string, unknown>> = []) {
  const chamadas: Chamada[] = [];
  const fetchOriginal = globalThis.fetch;
  globalThis.fetch = (async (entrada: Request | URL | string, init?: RequestInit) => {
    const r = new Request(entrada, init);
    const c = { metodo: r.method, url: new URL(r.url), corpo: r.body ? await r.text() : "" };
    chamadas.push(c);
    const json = (v: unknown, status = 200) =>
      new Response(JSON.stringify(v), { status, headers: { "content-type": "application/json" } });
    if (c.url.pathname.startsWith("/auth/")) return json({ msg: "invalid" }, 401);
    if (c.url.pathname.endsWith("/push_notifications")) {
      if (c.metodo === "GET") return json(fila.map((l) => ({ id: l.id })));
      return json(c.corpo.includes('"sending"') ? fila : []);
    }
    return json([]);
  }) as typeof fetch;
  try {
    const res = await handler(req);
    return { status: res.status, corpo: await res.json(), chamadas };
  } finally {
    globalThis.fetch = fetchOriginal;
  }
}

const pedido = (cabecalhos: Record<string, string>, modo = "?mode=dispatch_pending") =>
  new Request("https://fast.test/functions/v1/send-push-notification" + modo, {
    method: "POST",
    headers: { "content-type": "application/json", ...cabecalhos },
    body: "{}",
  });

const teste = (name: string, fn: () => Promise<void>) =>
  Deno.test({ name, sanitizeOps: false, sanitizeResources: false, fn });

teste("rotina com a chave de servico antiga e o segredo das rotinas despacha", async () => {
  const r = await chamar(pedido({ authorization: "Bearer chave-antiga", "x-cron-secret": "segredo-das-rotinas" }));
  assertEquals(r.status, 200);
  assertEquals(r.corpo.claimed, 0);
  assert(!r.chamadas.some((c) => c.url.pathname.startsWith("/auth/")));
});

teste("sem o segredo, a chave antiga segue recusada e a fila nao e tocada", async () => {
  for (const extra of [{}, { "x-cron-secret": "errado" }] as Array<Record<string, string>>) {
    const r = await chamar(pedido({ authorization: "Bearer chave-antiga", ...extra }));
    assertEquals(r.status, 401);
    assert(!r.chamadas.some((c) => c.url.pathname.endsWith("/push_notifications")));
  }
});

teste("o segredo das rotinas so vale para o despacho, nao para enviar aviso", async () => {
  const r = await chamar(pedido({ authorization: "Bearer chave-antiga", "x-cron-secret": "segredo-das-rotinas" }, ""));
  assertEquals(r.status, 401);
});

teste("sem CRON_SECRET configurado, recusa", async () => {
  Deno.env.delete("CRON_SECRET");
  try {
    const r = await chamar(pedido({ authorization: "Bearer chave-antiga", "x-cron-secret": "" }));
    assertEquals(r.status, 401);
  } finally {
    Deno.env.set("CRON_SECRET", "segredo-das-rotinas");
  }
});

teste("so pega aviso das ultimas 6 horas, e quem nao tem aparelho nao vira erro", async () => {
  const r = await chamar(
    pedido({ authorization: "Bearer chave-nova" }),
    [{ id: "a1", user_id: "u1", title: "t", body: "b", icon: null, data: {} }],
  );
  assertEquals(r.status, 200);
  assertEquals([r.corpo.claimed, r.corpo.sent, r.corpo.no_subscription], [1, 0, 1]);
  const leitura = r.chamadas.find((c) => c.metodo === "GET" && c.url.pathname.endsWith("/push_notifications"))!;
  const desde = Date.parse(leitura.url.searchParams.get("created_at")!.replace("gte.", ""));
  assert(Math.abs(Date.now() - desde - 6 * 3600_000) < 60_000);
});
