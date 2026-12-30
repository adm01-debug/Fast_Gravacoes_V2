import { assert, assertEquals, assertFalse } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  corpoDoEnvio,
  destinoPorGrupo,
  destinoPorTelefone,
  ehJidDeGrupo,
  enviarAvisoAColaboradores,
  gruposConfigurados,
  contatosPorUsuario,
  type ConsultaDePerfis,
  enviarPorZapp,
  telefoneWhatsApp,
  textoDoAviso,
  zappConfigurado,
  LIMITE_TEXTO_WHATSAPP,
  PROJETO_NO_ZAPP,
} from "./zapp-send.ts";

const ENV = (valores: Record<string, string>) => (nome: string) => valores[nome];

function resposta(status: number, corpo: unknown): typeof fetch {
  return () => Promise.resolve(new Response(JSON.stringify(corpo), { status }));
}

const ENTREGUE = { ok: true, delivered: 1, failed: 0, results: [{ status: "sent", message_id: "3EB0ABC" }] };

Deno.test("telefone: normaliza formatos livres e recusa o que não é número", () => {
  assertEquals(telefoneWhatsApp("(11) 99999-8888"), "5511999998888");
  assertEquals(telefoneWhatsApp("+55 11 99999-8888"), "5511999998888");
  assertEquals(telefoneWhatsApp("11 3333-4444"), "551133334444");
  assertEquals(telefoneWhatsApp("5511999998888"), "5511999998888");
  assertEquals(telefoneWhatsApp("123"), null);
  assertEquals(telefoneWhatsApp(""), null);
  assertEquals(telefoneWhatsApp(null), null);
  assertEquals(telefoneWhatsApp("+" + "9".repeat(16)), null);
});

Deno.test("destinos: telefone e grupo nas três formas do contrato", () => {
  assertEquals(destinoPorTelefone("11 99999-8888"), { kind: "telefone", numero: "5511999998888" });
  assertEquals(destinoPorGrupo("120363041234567890@g.us"), { kind: "grupo", chave: "120363041234567890@g.us" });
  assertEquals(destinoPorGrupo("120363041234567890-123@g.us")?.kind, "grupo");
  assertEquals(destinoPorGrupo(" Operações "), { kind: "grupo", chave: "Operações" });
  assertEquals(destinoPorGrupo(""), null);
  assertEquals(destinoPorGrupo("a,b"), null);
  assert(ehJidDeGrupo("120363041234567890@g.us"));
  assertFalse(ehJidDeGrupo("Operações"));
});

Deno.test("canal: desligado sem as duas variáveis", () => {
  assertFalse(zappConfigurado(ENV({})));
  assertFalse(zappConfigurado(ENV({ ZAPP_API_URL: "https://z/zapp" })));
  assertFalse(zappConfigurado(ENV({ ZAPP_API_KEY: "chave" })));
  assert(zappConfigurado(ENV({ ZAPP_API_URL: "https://z/zapp", ZAPP_API_KEY: "chave" })));
});

Deno.test("texto do aviso: assunto na primeira linha e teto do WhatsApp", () => {
  assertEquals(textoDoAviso("OS atrasada", "Gravação 12 parou"), "OS atrasada\n\nGravação 12 parou");
  assertEquals(textoDoAviso("Só título", "   "), "Só título");
  assertEquals(textoDoAviso("t", "x".repeat(9000)).length, LIMITE_TEXTO_WHATSAPP);
});

Deno.test("corpo: colaborador por e-mail ou id do DP, grupo por chave ou por JID", () => {
  const colaborador = corpoDoEnvio({ kind: "colaborador", email: "ana@promobrindes.com.br" }, "oi");
  assertEquals(colaborador, {
    action: "send",
    project: PROJETO_NO_ZAPP,
    audience: "collaborator",
    recipients: [{ email: "ana@promobrindes.com.br" }],
    text: "oi",
  });

  const porIdDoDp = corpoDoEnvio({ kind: "colaborador", colaboradorId: "dp-77" }, "oi");
  assertEquals(porIdDoDp.recipients, [{ collaborator_id: "dp-77" }]);

  const porJid = corpoDoEnvio({ kind: "grupo", chave: "120363041234567890@g.us" }, "oi", "req-1");
  assertEquals(porJid.group_jids, ["120363041234567890@g.us"]);
  assertEquals(porJid.group_keys, undefined);
  assertEquals(porJid.request_id, "req-1");

  const porNome = corpoDoEnvio({ kind: "grupo", chave: "Operações" }, "oi");
  assertEquals(porNome.group_keys, ["Operações"]);
  assertEquals(porNome.group_jids, undefined);
});

Deno.test("envio: desligado não faz rede", async () => {
  let chamou = false;
  const fetcher = (() => {
    chamou = true;
    return Promise.resolve(new Response("{}", { status: 200 }));
  }) as unknown as typeof fetch;
  const r = await enviarPorZapp({ kind: "colaborador", email: "ana@promobrindes.com.br" }, "oi", {
    env: ENV({}),
    fetcher,
  });
  assertFalse(r.ok);
  assertEquals((r as { motivo: string }).motivo, "nao_configurado");
  assertFalse(chamou);
});

Deno.test("envio: texto vazio não faz rede", async () => {
  const r = await enviarPorZapp({ kind: "colaborador", email: "ana@promobrindes.com.br" }, "   ", {
    env: ENV({ ZAPP_API_URL: "https://z/zapp", ZAPP_API_KEY: "chave" }),
    fetcher: resposta(200, ENTREGUE),
  });
  assertFalse(r.ok);
  assertEquals((r as { motivo: string }).motivo, "texto_vazio");
});

Deno.test("envio: usa a porta única (external-send-message, x-cron-secret)", async () => {
  let url = "";
  let init: RequestInit | undefined;
  const fetcher = ((u: string, i: RequestInit) => {
    url = u;
    init = i;
    return Promise.resolve(new Response(JSON.stringify(ENTREGUE), { status: 200 }));
  }) as unknown as typeof fetch;

  const r = await enviarPorZapp({ kind: "colaborador", email: "ana@promobrindes.com.br" }, "Olá equipe", {
    env: ENV({ ZAPP_API_URL: "https://z/zapp/", ZAPP_API_KEY: "chave" }),
    fetcher,
    requestId: "push-1",
  });

  assert(r.ok);
  assertEquals(r.ok ? r.messageId : null, "3EB0ABC");
  assertEquals(r.ok ? r.duplicado : null, false);
  assertEquals(url, "https://z/zapp/external-send-message");
  const cabecalhos = (init?.headers ?? {}) as Record<string, string>;
  assertEquals(cabecalhos["x-cron-secret"], "chave");
  assertEquals(cabecalhos["Authorization"], undefined);
  assertEquals(JSON.parse(String(init?.body)), {
    action: "send",
    project: PROJETO_NO_ZAPP,
    audience: "collaborator",
    recipients: [{ email: "ana@promobrindes.com.br" }],
    text: "Olá equipe",
    request_id: "push-1",
  });
});

Deno.test("envio: grupo vai como group_jids e nome vai como group_keys", async () => {
  let corpo: Record<string, unknown> = {};
  const fetcher = ((_u: string, i: RequestInit) => {
    corpo = JSON.parse(String(i.body)) as Record<string, unknown>;
    return Promise.resolve(new Response(JSON.stringify(ENTREGUE), { status: 200 }));
  }) as unknown as typeof fetch;

  const r = await enviarPorZapp({ kind: "grupo", chave: "120363041234567890@g.us" }, "reunião", {
    env: ENV({ ZAPP_API_URL: "https://z/zapp", ZAPP_API_KEY: "chave" }),
    fetcher,
  });
  assert(r.ok);
  assertEquals(corpo.audience, "group");
  assertEquals(corpo.group_jids, ["120363041234567890@g.us"]);
  assertEquals(corpo.number, undefined);

  await enviarPorZapp({ kind: "grupo", chave: "Operações" }, "reunião", {
    env: ENV({ ZAPP_API_URL: "https://z/zapp", ZAPP_API_KEY: "chave" }),
    fetcher,
  });
  assertEquals(corpo.group_keys, ["Operações"]);
  assertEquals(corpo.group_jids, undefined);
});

Deno.test("envio: duplicate da porta é sucesso sem reenvio", async () => {
  const r = await enviarPorZapp({ kind: "colaborador", email: "ana@promobrindes.com.br" }, "oi", {
    env: ENV({ ZAPP_API_URL: "https://z/zapp", ZAPP_API_KEY: "chave" }),
    fetcher: resposta(200, {
      ok: true,
      delivered: 0,
      duplicate: 1,
      results: [{ status: "duplicate" }],
    }),
    requestId: "push-1",
  });
  assert(r.ok);
  assertEquals(r.ok ? r.duplicado : null, true);
  assertEquals(r.ok ? r.messageId : null, null);
});

Deno.test("envio: recusa vira resultado, não exceção", async () => {
  for (const status of [400, 401, 410, 502, 503]) {
    const r = await enviarPorZapp({ kind: "colaborador", email: "ana@promobrindes.com.br" }, "oi", {
      env: ENV({ ZAPP_API_URL: "https://z/zapp", ZAPP_API_KEY: "chave" }),
      fetcher: resposta(status, { ok: false, error: "invalid_number" }),
    });
    assertFalse(r.ok);
    assertEquals((r as { motivo: string }).motivo, "recusado");
    assertEquals((r as { httpStatus?: number }).httpStatus, status);
  }
});

Deno.test("envio: 200 sem ok=true é recusa (falha fechada da porta)", async () => {
  const r = await enviarPorZapp({ kind: "colaborador", email: "ana@promobrindes.com.br" }, "oi", {
    env: ENV({ ZAPP_API_URL: "https://z/zapp", ZAPP_API_KEY: "chave" }),
    fetcher: resposta(200, { delivered: 0, failed: 0, results: [] }),
  });
  assertFalse(r.ok);
  assertEquals((r as { motivo: string }).motivo, "recusado");
});

Deno.test("envio: queda de rede vira resultado, não exceção", async () => {
  const fetcher = (() => Promise.reject(new Error("ECONNRESET"))) as unknown as typeof fetch;
  const r = await enviarPorZapp({ kind: "colaborador", email: "ana@promobrindes.com.br" }, "oi", {
    env: ENV({ ZAPP_API_URL: "https://z/zapp", ZAPP_API_KEY: "chave" }),
    fetcher,
  });
  assertFalse(r.ok);
  assertEquals((r as { motivo: string }).motivo, "rede");
  assertEquals((r as { detalhe?: string }).detalhe, "ECONNRESET");
});

function leitorDePerfis(
  perfis: Array<{ id: string; email: string | null }>,
  erro: unknown = null,
): ConsultaDePerfis {
  return {
    from: () => ({
      select: () => ({
        in: (_coluna: string, ids: string[]) =>
          Promise.resolve({
            data: erro ? null : perfis.filter((perfil) => ids.includes(perfil.id)),
            error: erro,
          }),
      }),
    }),
  };
}

function fetcherQueConta(): { fetcher: typeof fetch; corpos: Record<string, unknown>[] } {
  const corpos: Record<string, unknown>[] = [];
  const fetcher = ((_u: string, i: RequestInit) => {
    corpos.push(JSON.parse(String(i.body)) as Record<string, unknown>);
    return Promise.resolve(new Response(JSON.stringify(ENTREGUE), { status: 200 }));
  }) as unknown as typeof fetch;
  return { fetcher, corpos };
}

Deno.test("grupos configurados: chaves e JIDs válidos, sem repetição", () => {
  assertEquals(gruposConfigurados(ENV({})), []);
  assertEquals(
    gruposConfigurados(ENV({
      ZAPP_GROUP_IDS: "120363041234567890@g.us, Operações ,120363041234567890@g.us,120363049876543210@g.us",
    })),
    ["120363041234567890@g.us", "Operações", "120363049876543210@g.us"],
  );
});

Deno.test("contatos por usuário: normaliza, ignora inválido e lê só os pedidos", async () => {
  let pedidos: string[] = [];
  const perfis: ConsultaDePerfis = {
    from: () => ({
      select: () => ({
        in: (_coluna: string, ids: string[]) => {
          pedidos = ids;
          return Promise.resolve({
            error: null,
            data: [
              { id: "u1", email: " Ana@PromoBrindes.com.br " },
              { id: "u2", email: "sem-arroba" },
              { id: "u3", email: null },
            ],
          });
        },
      }),
    }),
  };

  const mapa = await contatosPorUsuario(perfis, ["u1", "u2", "u1", "u3"]);
  assertEquals(pedidos, ["u1", "u2", "u3"]);
  assertEquals([...mapa.entries()], [["u1", "ana@promobrindes.com.br"]]);
});

Deno.test("contatos por usuário: falha de leitura vira mapa vazio, não exceção", async () => {
  const mapa = await contatosPorUsuario(leitorDePerfis([], new Error("boom")), ["u1"]);
  assertEquals(mapa.size, 0);
});

Deno.test("aviso a colaboradores: desligado não faz rede", async () => {
  let chamou = false;
  const fetcher = (() => {
    chamou = true;
    return Promise.resolve(new Response("{}", { status: 200 }));
  }) as unknown as typeof fetch;

  const r = await enviarAvisoAColaboradores(
    leitorDePerfis([{ id: "u1", email: "ana@promobrindes.com.br" }]),
    { userIds: ["u1"], titulo: "t", corpo: "c", requestId: "alerta-0" },
    { env: ENV({}), fetcher },
  );
  assertFalse(r.ligado);
  assertEquals([r.enviados, r.falhas, r.semTelefone], [0, 0, 0]);
  assertFalse(chamou);
});

Deno.test("aviso a colaboradores: um envio por contato e um por grupo", async () => {
  const { fetcher, corpos } = fetcherQueConta();
  const r = await enviarAvisoAColaboradores(
    leitorDePerfis([
      { id: "u1", email: "ana@promobrindes.com.br" },
      { id: "u2", email: "ana@promobrindes.com.br" },
      { id: "u3", email: null },
    ]),
    {
      userIds: ["u1", "u2", "u3"],
      titulo: "OS atrasada",
      corpo: "Gravação 12 parou",
      requestId: "alerta-1",
    },
    {
      env: ENV({
        ZAPP_API_URL: "https://z/zapp",
        ZAPP_API_KEY: "chave",
        ZAPP_GROUP_IDS: "120363041234567890@g.us",
      }),
      fetcher,
    },
  );

  assert(r.ligado);
  assertEquals([r.enviados, r.falhas, r.semTelefone], [2, 0, 1]);
  assertEquals(corpos.map((c) => c.audience), ["collaborator", "group"]);
  assertEquals(corpos[0].recipients, [{ email: "ana@promobrindes.com.br" }]);
  assertEquals(corpos[1].group_jids, ["120363041234567890@g.us"]);
  assertEquals(corpos[0].text, "OS atrasada\n\nGravação 12 parou");
  // Um id por destinatario: repetir o mesmo id faria o Zapp devolver
  // `duplicate` no segundo e o aviso sumiria em silencio.
  assertEquals(corpos.map((c) => c.request_id), [
    "alerta-1:ana@promobrindes.com.br",
    "alerta-1:120363041234567890@g.us",
  ]);
});

Deno.test("aviso a colaboradores: falha de envio é contabilizada, não lançada", async () => {
  const fetcher = (() => Promise.reject(new Error("ECONNRESET"))) as unknown as typeof fetch;
  const r = await enviarAvisoAColaboradores(
    leitorDePerfis([{ id: "u1", email: "ana@promobrindes.com.br" }]),
    { userIds: ["u1"], titulo: "t", corpo: "c", requestId: "alerta-2", grupos: ["120363041234567890@g.us"] },
    { env: ENV({ ZAPP_API_URL: "https://z/zapp", ZAPP_API_KEY: "chave" }), fetcher },
  );
  assert(r.ligado);
  assertEquals([r.enviados, r.falhas], [0, 2]);
});
