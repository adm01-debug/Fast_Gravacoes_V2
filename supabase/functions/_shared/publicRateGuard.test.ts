// Teto de volume das functions públicas (`csp-report`, verify_jwt = false).
//
// Cada caso mede as MESMAS 300 requisições contra os dois códigos:
//
//   ANTES  — `checkRateLimit` com os argumentos do call-site anterior
//            (`identity.ip` = x-forwarded-for cru), verbatim.
//   DEPOIS — `guardPublicRequest` com os parâmetros de produção do handler.
//
// O banco é um `rate_limit_logs` em memória que reimplementa as duas RPCs
// reais (migrations 20261001153000_rate_limit_check_and_record.sql e
// 20261002150000_rate_limit_pair.sql): contagem por bucket na janela, insert
// só quando a requisição é aceita, e os códigos de retorno do contrato.

import { assert, assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { checkRateLimit } from "./rateLimit.ts";
import { createInboundThrottle, guardPublicRequest } from "./publicRateGuard.ts";
import { getClientIp } from "./rateLimit.ts";

const CORS = { "Access-Control-Allow-Origin": "*" };
const PER_IP_MAX = 120;
const GLOBAL_MAX = 240;

interface Row {
  endpoint: string;
  ip_address: string;
  user_id: string | null;
  user_email: string | null;
}

function makeDb(opts: { rpcError?: string } = {}) {
  const rows: Row[] = [];
  const calls: string[] = [];
  const countBucket = (endpoint: string, ip: string) =>
    rows.filter((r) =>
      r.endpoint === endpoint && r.ip_address === ip && r.user_id === null && r.user_email === null
    ).length;
  const insert = (endpoint: string, ip: string) =>
    rows.push({ endpoint, ip_address: ip, user_id: null, user_email: null });

  const client = {
    rpc(fn: string, p: Record<string, unknown>) {
      calls.push(fn);
      if (opts.rpcError) {
        return Promise.resolve({ data: null, error: { message: opts.rpcError } });
      }
      if (fn === "rate_limit_check_and_record") {
        const ip = String(p.p_ip ?? "0.0.0.0");
        const used = countBucket(String(p.p_endpoint), ip);
        if (used >= Number(p.p_max)) return Promise.resolve({ data: -1, error: null });
        insert(String(p.p_endpoint), ip);
        return Promise.resolve({ data: used, error: null });
      }
      if (fn === "rate_limit_check_and_record_pair") {
        const ip = String(p.p_ip ?? "0.0.0.0");
        if (countBucket(String(p.p_per_ip_endpoint), ip) >= Number(p.p_per_ip_max)) {
          return Promise.resolve({ data: 1, error: null });
        }
        if (countBucket(String(p.p_global_endpoint), "0.0.0.0") >= Number(p.p_global_max)) {
          return Promise.resolve({ data: 2, error: null });
        }
        insert(String(p.p_per_ip_endpoint), ip);
        insert(String(p.p_global_endpoint), "0.0.0.0");
        return Promise.resolve({ data: 0, error: null });
      }
      return Promise.resolve({ data: null, error: { message: `função ${fn} inexistente` } });
    },
    // Caminho legado de checkRateLimit (SELECT+INSERT). Em produção a RPC
    // existe (docs/contexto/supabase/functions.md), então ele só é alcançado
    // quando a RPC falha — e aqui devolve erro de infra, que é exatamente o
    // que dispara o fail-open de rateLimit.ts:165-168.
    from() {
      return {
        select() {
          return {
            eq() {
              return this;
            },
            gte() {
              return Promise.resolve({ count: null, error: { message: "infra down" } });
            },
          };
        },
        insert() {
          return Promise.resolve({ error: { message: "infra down" } });
        },
      };
    },
  };
  return { client, rows, calls };
}

/** Call-site anterior ao guard, verbatim. */
function antes(db: ReturnType<typeof makeDb>, req: Request) {
  return checkRateLimit(db.client, {
    endpoint: "csp-report",
    identity: { ip: req.headers.get("x-forwarded-for") ?? req.headers.get("x-real-ip") },
    max: PER_IP_MAX,
    windowSeconds: 60,
    corsHeaders: CORS,
  });
}

/** Call-site atual, com os parâmetros de produção do handler. */
function depois(
  db: ReturnType<typeof makeDb>,
  req: Request,
  throttle: ReturnType<typeof createInboundThrottle>,
) {
  return guardPublicRequest(db.client, req, {
    endpoint: "csp-report",
    globalEndpoint: "csp-report-global",
    perIpMax: PER_IP_MAX,
    globalMax: GLOBAL_MAX,
    memoryIpMax: PER_IP_MAX,
    memoryGlobalMax: 600,
    throttle,
    corsHeaders: CORS,
  });
}

/**
 * XFF no formato MEDIDO em producao: "IP real, ..., proxy interno". O PRIMEIRO
 * item e o do visitante e nao muda; os seguintes sao proxies. Aqui o "forjado"
 * e o intermediario que varia a cada chamada ? e ele que NAO pode virar chave.
 */
const forjado = (i: number) =>
  new Request("http://local/functions/v1/csp-report?action=oauth-callback", {
    headers: { "x-forwarded-for": `198.51.100.9, 10.9.${(i >> 8) & 255}.${i & 255}` },
  });

const honesto = () =>
  new Request("http://local/functions/v1/csp-report?action=oauth-callback", {
    headers: { "x-forwarded-for": "198.51.100.9" },
  });

// ── Furo 1: teto desligado trocando o X-Forwarded-For ─────────────────────

Deno.test("furo 1 ANTES: X-Forwarded-For cru como chave cria 300 buckets e grava 300 linhas", async () => {
  const db = makeDb();
  let recusadas = 0;
  for (let i = 0; i < 300; i++) if (await antes(db, forjado(i))) recusadas++;
  // Todo header diferente virou um balde novo: 3.127 logins reais passaram
  // sem acumular. E o teto nunca acompanha o visitante, porque a chave e o
  // texto do header, nao o endereco. Toda requisicao vai ao banco.
  assertEquals({ recusadas, linhas: db.rows.length, rpcs: db.calls.length }, {
    recusadas: 300 - PER_IP_MAX,
    linhas: PER_IP_MAX,
    rpcs: 300,
  });
});

Deno.test("furo 1 DEPOIS: o IP do ingress colapsa os 300 buckets em um e o teto corta na 121ª", async () => {
  const db = makeDb();
  const throttle = createInboundThrottle();
  let aceitas = 0;
  let recusadas = 0;
  for (let i = 0; i < 300; i++) {
    const out = await depois(db, forjado(i), throttle);
    if (out.kind === "allowed") aceitas++;
    else if (out.kind === "limited") recusadas++;
    else throw new Error(`inesperado: ${out.kind}`);
  }
  assertEquals({ aceitas, recusadas, rpcs: db.calls.length }, {
    aceitas: PER_IP_MAX,
    recusadas: 300 - PER_IP_MAX,
    rpcs: PER_IP_MAX,
  });
  // Um único bucket per-IP, o do ingress — nenhum dos 300 forjados.
  assertEquals(
    [...new Set(db.rows.filter((r) => r.endpoint === "csp-report").map((r) => r.ip_address))],
    ["198.51.100.9"],
  );
});

Deno.test("getClientIp usa cf-connecting-ip e, na falta, o PRIMEIRO do XFF", () => {
  assertEquals(getClientIp(forjado(7)), "198.51.100.9");
  assertEquals(
    getClientIp(new Request("http://local/", {
      headers: { "cf-connecting-ip": "200.100.50.25", "x-forwarded-for": "1.2.3.4" },
    })),
    "200.100.50.25",
  );
  assertEquals(
    getClientIp(new Request("http://local/", { headers: { "x-real-ip": " 203.0.113.4 " } })),
    "203.0.113.4",
  );
  assertEquals(getClientIp(new Request("http://local/")), null);
});

// ── Furo 2: flood anônimo virando escrita e RPC sem teto ──────────────────

Deno.test("furo 2 ANTES: 300 requisições do mesmo IP = 300 RPCs (uma ida ao banco por requisição)", async () => {
  const db = makeDb();
  let recusadas = 0;
  for (let i = 0; i < 300; i++) if (await antes(db, honesto())) recusadas++;
  assertEquals({ recusadas, linhas: db.rows.length, rpcs: db.calls.length }, {
    recusadas: 180,
    linhas: 120,
    rpcs: 300,
  });
});

Deno.test("furo 2 DEPOIS: a partir da 121ª a recusa sai da memória, com zero ida ao banco", async () => {
  const db = makeDb();
  const throttle = createInboundThrottle();
  const buckets: Record<string, number> = {};
  for (let i = 0; i < 300; i++) {
    const out = await depois(db, honesto(), throttle);
    const label = out.kind === "limited" ? out.bucket : out.kind;
    buckets[label] = (buckets[label] ?? 0) + 1;
  }
  assertEquals(buckets, { allowed: PER_IP_MAX, "memory-ip": 300 - PER_IP_MAX });
  assertEquals(db.calls.length, PER_IP_MAX);
});

Deno.test("furo 2 DEPOIS: o balde global põe teto duro na escrita de um flood distribuído", async () => {
  const db = makeDb();
  const throttle = createInboundThrottle();
  // 10 IPs reais distintos × 40 requisições: o per-IP (120) não corta
  // nenhuma, então quem segura o volume é o global.
  const buckets: Record<string, number> = {};
  for (let i = 0; i < 400; i++) {
    const req = new Request("http://local/", {
      headers: { "x-forwarded-for": `198.51.100.${i % 10}` },
    });
    const out = await depois(db, req, throttle);
    const label = out.kind === "limited" ? out.bucket : out.kind;
    buckets[label] = (buckets[label] ?? 0) + 1;
  }
  assertEquals(buckets, { allowed: GLOBAL_MAX, global: 400 - GLOBAL_MAX });
  // 2 linhas por requisição aceita, nunca mais que 2 × globalMax por janela,
  // quantos IPs distintos venham.
  assertEquals(db.rows.length, 2 * GLOBAL_MAX);
});

// ── Furo 4: teto inconsultável não pode passar em silêncio ────────────────

Deno.test("furo 4 ANTES: erro de infra devolve null (passa) sem nenhum sinal", async () => {
  const db = makeDb({ rpcError: "connection reset" });
  assertEquals(await antes(db, honesto()), null);
});

Deno.test("furo 4 DEPOIS: o mesmo erro devolve unavailable com o motivo", async () => {
  const db = makeDb({ rpcError: "connection reset" });
  const out = await depois(db, honesto(), createInboundThrottle());
  assertEquals(out.kind, "unavailable");
  assert(out.kind === "unavailable" && out.reason.includes("connection reset"), out.kind);
});

Deno.test("furo 4 DEPOIS: RPC ausente (deploy sem db push) também é unavailable", async () => {
  const client = {
    rpc: () => Promise.resolve({ data: null, error: { message: "function does not exist" } }),
  };
  const out = await guardPublicRequest(client, honesto(), {
    endpoint: "csp-report",
    globalEndpoint: "csp-report-global",
    perIpMax: PER_IP_MAX,
    globalMax: GLOBAL_MAX,
    memoryIpMax: PER_IP_MAX,
    memoryGlobalMax: 600,
    throttle: createInboundThrottle(),
    corsHeaders: CORS,
  });
  assertEquals(out.kind, "unavailable");
});

Deno.test("furo 4 DEPOIS: exceção do cliente também vira unavailable", async () => {
  const client = {
    rpc: () => {
      throw new Error("socket hang up");
    },
  };
  const out = await guardPublicRequest(client, honesto(), {
    endpoint: "csp-report",
    globalEndpoint: "csp-report-global",
    perIpMax: PER_IP_MAX,
    globalMax: GLOBAL_MAX,
    memoryIpMax: PER_IP_MAX,
    memoryGlobalMax: 600,
    throttle: createInboundThrottle(),
    corsHeaders: CORS,
  });
  assert(out.kind === "unavailable" && out.reason.includes("socket hang up"), out.kind);
});

// ── O teto não atrapalha o tráfego legítimo ───────────────────────────────

Deno.test("120 sincronizações/min do mesmo IP passam; a 121ª recebe 429 com Retry-After", async () => {
  const db = makeDb();
  const throttle = createInboundThrottle();
  for (let i = 0; i < PER_IP_MAX; i++) {
    assertEquals((await depois(db, honesto(), throttle)).kind, "allowed");
  }
  const out = await depois(db, honesto(), throttle);
  assertEquals(out.kind, "limited");
  if (out.kind !== "limited") return;
  assertEquals(out.response.status, 429);
  assertEquals(out.response.headers.get("Retry-After"), "60");
  assertEquals(out.response.headers.get("X-RateLimit-Limit"), String(PER_IP_MAX));
  assertEquals(out.response.headers.get("Access-Control-Allow-Origin"), "*");
});
