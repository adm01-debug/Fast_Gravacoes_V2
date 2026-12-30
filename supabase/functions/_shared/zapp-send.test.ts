import { assert, assertEquals, assertFalse } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  destinoPorGrupo,
  destinoPorTelefone,
  enviarAvisoAColaboradores,
  gruposConfigurados,
  telefonesPorUsuario,
  type ConsultaDePerfis,
  enviarPorZapp,
  telefoneWhatsApp,
  textoDoAviso,
  zappConfigurado,
  LIMITE_TEXTO_WHATSAPP,
} from "./zapp-send.ts";

const ENV = (valores: Record<string, string>) => (nome: string) => valores[nome];

function resposta(status: number, corpo: unknown): typeof fetch {
  return () => Promise.resolve(new Response(JSON.stringify(corpo), { status }));
}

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

Deno.test("destinos: telefone e JID de grupo", () => {
  assertEquals(destinoPorTelefone("11 99999-8888"), { kind: "telefone", numero: "5511999998888" });
  assertEquals(destinoPorGrupo("120363041234567890@g.us"), { kind: "grupo", jid: "120363041234567890@g.us" });
  assertEquals(destinoPorGrupo("120363041234567890-123@g.us")?.kind, "grupo");
  assertEquals(destinoPorGrupo("Operações"), null);
  assertEquals(destinoPorGrupo(""), null);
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

Deno.test("envio: desligado não faz rede", async () => {
  let chamou = false;
  const fetcher = (() => {
    chamou = true;
    return Promise.resolve(new Response("{}", { status: 202 }));
  }) as unknown as typeof fetch;
  const r = await enviarPorZapp({ kind: "telefone", numero: "5511999998888" }, "oi", {
    env: ENV({}),
    fetcher,
  });
  assertFalse(r.ok);
  assertEquals((r as { motivo: string }).motivo, "nao_configurado");
  assertFalse(chamou);
});

Deno.test("envio: texto vazio não faz rede", async () => {
  const r = await enviarPorZapp({ kind: "telefone", numero: "5511999998888" }, "   ", {
    env: ENV({ ZAPP_API_URL: "https://z/zapp", ZAPP_API_KEY: "chave" }),
    fetcher: resposta(202, {}),
  });
  assertFalse(r.ok);
  assertEquals((r as { motivo: string }).motivo, "texto_vazio");
});

Deno.test("envio: 202 devolve o id da mensagem e usa o contrato do Zapp", async () => {
  let url = "";
  let init: RequestInit | undefined;
  const fetcher = ((u: string, i: RequestInit) => {
    url = u;
    init = i;
    return Promise.resolve(new Response(JSON.stringify({ message_id: "3EB0ABC", status: "queued" }), { status: 202 }));
  }) as unknown as typeof fetch;

  const r = await enviarPorZapp({ kind: "telefone", numero: "5511999998888" }, "Olá equipe", {
    env: ENV({ ZAPP_API_URL: "https://z/zapp/", ZAPP_API_KEY: "chave", ZAPP_INSTANCE_NAME: "promo" }),
    fetcher,
  });

  assert(r.ok);
  assertEquals(r.ok ? r.messageId : null, "3EB0ABC");
  assertEquals(url, "https://z/zapp/messages/send-text");
  const cabecalhos = (init?.headers ?? {}) as Record<string, string>;
  assertEquals(cabecalhos["Authorization"], "Bearer chave");
  assertEquals(JSON.parse(String(init?.body)), {
    number: "5511999998888",
    text: "Olá equipe",
    instance: "promo",
  });
});

Deno.test("envio: grupo vai como JID no campo number", async () => {
  let corpo: Record<string, unknown> = {};
  const fetcher = ((_u: string, i: RequestInit) => {
    corpo = JSON.parse(String(i.body)) as Record<string, unknown>;
    return Promise.resolve(new Response(JSON.stringify({ message_id: "g1" }), { status: 202 }));
  }) as unknown as typeof fetch;
  const r = await enviarPorZapp({ kind: "grupo", jid: "120363041234567890@g.us" }, "reunião", {
    env: ENV({ ZAPP_API_URL: "https://z/zapp", ZAPP_API_KEY: "chave" }),
    fetcher,
  });
  assert(r.ok);
  assertEquals(corpo.number, "120363041234567890@g.us");
  assertEquals(corpo.instance, undefined);
});

Deno.test("envio: recusa vira resultado, não exceção", async () => {
  for (const status of [400, 401, 410, 502, 503]) {
    const r = await enviarPorZapp({ kind: "telefone", numero: "5511999998888" }, "oi", {
      env: ENV({ ZAPP_API_URL: "https://z/zapp", ZAPP_API_KEY: "chave" }),
      fetcher: resposta(status, { error: "invalid_number" }),
    });
    assertFalse(r.ok);
    assertEquals((r as { motivo: string }).motivo, "recusado");
    assertEquals((r as { httpStatus?: number }).httpStatus, status);
  }
});

Deno.test("envio: queda de rede vira resultado, não exceção", async () => {
  const fetcher = (() => Promise.reject(new Error("ECONNRESET"))) as unknown as typeof fetch;
  const r = await enviarPorZapp({ kind: "telefone", numero: "5511999998888" }, "oi", {
    env: ENV({ ZAPP_API_URL: "https://z/zapp", ZAPP_API_KEY: "chave" }),
    fetcher,
  });
  assertFalse(r.ok);
  assertEquals((r as { motivo: string }).motivo, "rede");
  assertEquals((r as { detalhe?: string }).detalhe, "ECONNRESET");
});

function leitorDePerfis(
  perfis: Array<{ id: string; phone: string | null }>,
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
    return Promise.resolve(new Response(JSON.stringify({ message_id: "m" }), { status: 202 }));
  }) as unknown as typeof fetch;
  return { fetcher, corpos };
}

Deno.test("grupos configurados: só JIDs válidos, sem repetição", () => {
  assertEquals(gruposConfigurados(ENV({})), []);
  assertEquals(
    gruposConfigurados(ENV({
      ZAPP_GROUP_IDS: "120363041234567890@g.us, Operações ,120363041234567890@g.us,120363049876543210@g.us",
    })),
    ["120363041234567890@g.us", "120363049876543210@g.us"],
  );
});

Deno.test("telefones por usuário: normaliza, ignora inválido e lê só os pedidos", async () => {
  let pedidos: string[] = [];
  const perfis: ConsultaDePerfis = {
    from: () => ({
      select: () => ({
        in: (_coluna: string, ids: string[]) => {
          pedidos = ids;
          return Promise.resolve({
            error: null,
            data: [
              { id: "u1", phone: "(11) 99999-8888" },
              { id: "u2", phone: "123" },
              { id: "u3", phone: null },
            ],
          });
        },
      }),
    }),
  };

  const mapa = await telefonesPorUsuario(perfis, ["u1", "u2", "u1", "u3"]);
  assertEquals(pedidos, ["u1", "u2", "u3"]);
  assertEquals([...mapa.entries()], [["u1", "5511999998888"]]);
});

Deno.test("telefones por usuário: falha de leitura vira mapa vazio, não exceção", async () => {
  const mapa = await telefonesPorUsuario(leitorDePerfis([], new Error("boom")), ["u1"]);
  assertEquals(mapa.size, 0);
});

Deno.test("aviso a colaboradores: desligado não faz rede", async () => {
  let chamou = false;
  const fetcher = (() => {
    chamou = true;
    return Promise.resolve(new Response("{}", { status: 202 }));
  }) as unknown as typeof fetch;

  const r = await enviarAvisoAColaboradores(
    leitorDePerfis([{ id: "u1", phone: "11 99999-8888" }]),
    { userIds: ["u1"], titulo: "t", corpo: "c" },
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
      { id: "u1", phone: "11 99999-8888" },
      { id: "u2", phone: "11 99999-8888" },
      { id: "u3", phone: null },
    ]),
    { userIds: ["u1", "u2", "u3"], titulo: "OS atrasada", corpo: "Gravação 12 parou" },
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
  assertEquals(corpos.map((c) => c.number), ["5511999998888", "120363041234567890@g.us"]);
  assertEquals(corpos[0].text, "OS atrasada\n\nGravação 12 parou");
});

Deno.test("aviso a colaboradores: falha de envio é contabilizada, não lançada", async () => {
  const fetcher = (() => Promise.reject(new Error("ECONNRESET"))) as unknown as typeof fetch;
  const r = await enviarAvisoAColaboradores(
    leitorDePerfis([{ id: "u1", phone: "11 99999-8888" }]),
    { userIds: ["u1"], titulo: "t", corpo: "c", grupos: ["120363041234567890@g.us"] },
    { env: ENV({ ZAPP_API_URL: "https://z/zapp", ZAPP_API_KEY: "chave" }), fetcher },
  );
  assert(r.ligado);
  assertEquals([r.enviados, r.falhas], [0, 2]);
});
