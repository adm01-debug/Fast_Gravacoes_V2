import { assertEquals, assertNotEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";

// APP_URL/EXTRA_ALLOWED_ORIGINS are read at module load time (top-level
// consts in cors.ts), so each env combination needs its own dynamic import
// with a cache-busting query param — importing "./cors.ts" twice in one
// process would reuse the first evaluation's ALLOWED_ORIGINS.
async function loadCors(env: Record<string, string | undefined>) {
  const keys = ["APP_URL", "EXTRA_ALLOWED_ORIGINS"];
  const previous = new Map(keys.map((k) => [k, Deno.env.get(k)]));
  for (const k of keys) {
    const v = env[k];
    if (v === undefined) Deno.env.delete(k);
    else Deno.env.set(k, v);
  }
  try {
    return await import(`./cors.ts?t=${crypto.randomUUID()}`);
  } finally {
    for (const k of keys) {
      const v = previous.get(k);
      if (v === undefined) Deno.env.delete(k);
      else Deno.env.set(k, v);
    }
  }
}

function req(origin?: string, method = "GET"): Request {
  const headers: Record<string, string> = {};
  if (origin !== undefined) headers.origin = origin;
  return new Request("https://example.test/fn", { method, headers });
}

// Etapa 007: `APP_URL` nao existe no projeto Supabase. O default antigo
// (`https://fastgravacoes.com.br`) nao responde e o Supabase nem aceita esse
// host como `redirect_to` — com ele, a recuperacao de senha apontava para um
// dominio morto. Sem APP_URL configurado, a primeira origem precisa ser a que
// o app realmente serve.
Deno.test("ALLOWED_ORIGINS: sem APP_URL, a origem preferida e o dominio que responde", async () => {
  const { ALLOWED_ORIGINS } = await loadCors({ APP_URL: undefined });
  assertEquals(ALLOWED_ORIGINS[0], "https://fast-gravacoes-v2.vercel.app");
  assertEquals(ALLOWED_ORIGINS.some((o: string) => o === "https://fastgravacoes.com.br"), false);
});

Deno.test("ALLOWED_ORIGINS: APP_URL configurado continua na frente da lista", async () => {
  const { ALLOWED_ORIGINS } = await loadCors({ APP_URL: "https://app.exemplo.com.br" });
  assertEquals(ALLOWED_ORIGINS[0], "https://app.exemplo.com.br");
  assertEquals(ALLOWED_ORIGINS.some((o: string) => o === "https://fast-gravacoes-v2.vercel.app"), true);
});

Deno.test("pickAllowedOrigin: retorna o próprio origin quando está na allowlist", async () => {
  const { pickAllowedOrigin } = await loadCors({ APP_URL: "https://fastgravacoes.com.br" });
  assertEquals(pickAllowedOrigin(req("https://fastgravacoes.com.br")), "https://fastgravacoes.com.br");
});

Deno.test("pickAllowedOrigin: origin fora da allowlist cai para o primeiro permitido, nunca *", async () => {
  const { pickAllowedOrigin, ALLOWED_ORIGINS } = await loadCors({ APP_URL: "https://fastgravacoes.com.br" });
  const picked = pickAllowedOrigin(req("https://evil.example"));
  assertEquals(picked, ALLOWED_ORIGINS[0]);
  assertNotEquals(picked, "*");
});

Deno.test("pickAllowedOrigin: ausência de header Origin cai para o primeiro permitido", async () => {
  const { pickAllowedOrigin, ALLOWED_ORIGINS } = await loadCors({ APP_URL: "https://fastgravacoes.com.br" });
  assertEquals(pickAllowedOrigin(req(undefined)), ALLOWED_ORIGINS[0]);
});

Deno.test("EXTRA_ALLOWED_ORIGINS: entradas extras são aceitas quando presentes na env", async () => {
  const { pickAllowedOrigin } = await loadCors({
    APP_URL: "https://fastgravacoes.com.br",
    EXTRA_ALLOWED_ORIGINS: "https://staging.fastgravacoes.com.br, https://preview.example.com",
  });
  assertEquals(pickAllowedOrigin(req("https://staging.fastgravacoes.com.br")), "https://staging.fastgravacoes.com.br");
  assertEquals(pickAllowedOrigin(req("https://preview.example.com")), "https://preview.example.com");
});

Deno.test("o dominio de producao da Vercel e aceito sem depender de env", async () => {
  // Regressao: o front servido em fast-gravacoes-v2.vercel.app recebia o
  // dominio custom no Access-Control-Allow-Origin e o browser bloqueava o
  // login (check-login-lockout) e o alerta de novo dispositivo.
  const { pickAllowedOrigin, getCorsHeaders } = await loadCors({
    APP_URL: undefined,
    EXTRA_ALLOWED_ORIGINS: undefined,
  });
  const origin = "https://fast-gravacoes-v2.vercel.app";
  assertEquals(pickAllowedOrigin(req(origin)), origin);
  assertEquals(getCorsHeaders(req(origin))["Access-Control-Allow-Origin"], origin);
});

Deno.test("A.16.28/A.16.29: o preview do Lovable nao esta na allowlist por padrao", async () => {
  // O dominio `...lovableproject.com` ficou em DEFAULT_ORIGINS depois que a
  // producao passou a ser servida pela Vercel: qualquer preview publico podia
  // chamar as edges. Preview temporario precisa entrar por EXTRA_ALLOWED_ORIGINS.
  const preview = "https://xxroejpvloldkmqdydar.lovableproject.com";
  const { ALLOWED_ORIGINS, pickAllowedOrigin } = await loadCors({
    APP_URL: undefined,
    EXTRA_ALLOWED_ORIGINS: undefined,
  });
  assertEquals(ALLOWED_ORIGINS.some((o: string) => o === preview), false);
  assertEquals(pickAllowedOrigin(req(preview)), ALLOWED_ORIGINS[0]);

  const comExtra = await loadCors({ APP_URL: undefined, EXTRA_ALLOWED_ORIGINS: preview });
  assertEquals(comExtra.pickAllowedOrigin(req(preview)), preview);
});

Deno.test("getCorsHeaders: nunca emite Access-Control-Allow-Origin: * e sempre varia por Origin", async () => {
  const { getCorsHeaders } = await loadCors({ APP_URL: "https://fastgravacoes.com.br" });
  for (const origin of ["https://fastgravacoes.com.br", "https://evil.example", undefined]) {
    const headers = getCorsHeaders(req(origin));
    assertNotEquals(headers["Access-Control-Allow-Origin"], "*");
    assertEquals(headers["Vary"], "Origin");
  }
});

Deno.test("handleCorsPreflight: responde 204 só a OPTIONS, com os mesmos headers de getCorsHeaders", async () => {
  const { handleCorsPreflight, getCorsHeaders } = await loadCors({ APP_URL: "https://fastgravacoes.com.br" });
  const preflightReq = req("https://fastgravacoes.com.br", "OPTIONS");
  const res = handleCorsPreflight(preflightReq);
  assertEquals(res?.status, 204);
  assertEquals(res?.headers.get("Access-Control-Allow-Origin"), getCorsHeaders(preflightReq)["Access-Control-Allow-Origin"]);
  assertEquals(handleCorsPreflight(req("https://fastgravacoes.com.br", "GET")), null);
});

Deno.test("pickAllowedOrigin: devolve o proprio origin para servidores locais (localhost/127.0.0.1)", async () => {
  const { pickAllowedOrigin } = await loadCors({ APP_URL: "https://fastgravacoes.com.br" });
  for (const origin of [
    "http://127.0.0.1:8090",
    "http://localhost:5173",
    "http://localhost:3000",
    "https://localhost",
    "http://[::1]:8090",
  ]) {
    assertEquals(pickAllowedOrigin(req(origin)), origin, origin);
  }
});

Deno.test("pickAllowedOrigin: dominio que apenas imita loopback continua fora da allowlist", async () => {
  const { pickAllowedOrigin, ALLOWED_ORIGINS } = await loadCors({ APP_URL: "https://fastgravacoes.com.br" });
  for (const origin of [
    "http://localhost.evil.example",
    "http://127.0.0.1.evil.example",
    "http://notlocalhost",
        // userinfo depois da porta: montado por concatenacao para nao virar um
        // literal de URL com credenciais (o TruffleHog do CI sinaliza esse padrao)
        "http://localhost:8090" + "@evil.example",
  ]) {
    assertEquals(pickAllowedOrigin(req(origin)), ALLOWED_ORIGINS[0], origin);
  }
});
