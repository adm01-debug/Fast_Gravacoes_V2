/**
 * Trava da cadeia de alerta (etapa 213).
 *
 * O defeito original (INT-01) gravava `cron_email_sent` mesmo sem
 * `RESEND_API_KEY`, e o reenvio ficava bloqueado por 6h sem ninguem ter sido
 * avisado. Estes testes rodam a funcao real com banco e provedor dubles —
 * nenhuma chamada sai para a rede.
 */
import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { runCronAlertEmail } from "./index.ts";

type Linha = Record<string, unknown>;

function rotinaFalhando(): Linha {
  return {
    jobid: 42,
    jobname: "snapshot_cron_health",
    schedule: "*/15 * * * *",
    last_status: "failed",
    last_run: new Date().toISOString(),
    last_error: "timeout",
    consecutive_failures: 5,
    is_stale: false,
    expected_interval_minutes: 15,
    captured_at: new Date().toISOString(),
  };
}

interface Estado {
  health: Linha[];
  notificacoes: Linha[];
}

/** Dublê encadeável: só os métodos que a função usa. */
function fakeClient(estado: Estado) {
  const tabela = (nome: string) => {
    const resultado = () => {
      if (nome === "cron_health_history") return { data: estado.health, error: null };
      if (nome === "user_roles") return { data: [{ user_id: "u1" }], error: null };
      if (nome === "user_notification_settings") {
        return { data: [{ user_id: "u1", email_enabled: true, notification_types: [] }], error: null };
      }
      return { data: [], error: null };
    };
    // O builder do Supabase é "thenable": `await` em qualquer encadeamento
    // devolve o resultado. Sem `then`, uma leitura que não termina em `limit`
    // (as buscas de marcadores) voltava `undefined` e escondia o alerta.
    const api = {
      then: (resolve: (v: unknown) => unknown) => Promise.resolve(resultado()).then(resolve),
      select: () => api,
      gte: () => api,
      eq: () => api,
      in: () => api,
      order: () => api,
      limit: () => Promise.resolve(resultado()),
      insert: (rows: Linha | Linha[]) => {
        if (nome === "push_notifications") {
          estado.notificacoes.push(...(Array.isArray(rows) ? rows : [rows]));
        }
        return Promise.resolve({ data: null, error: null });
      },
    };
    return api;
  };
  return {
    from: (nome: string) => tabela(nome),
    auth: {
      admin: {
        getUserById: () => Promise.resolve({ data: { user: { email: "coord@teste.dev" } } }),
      },
    },
  };
}

/** Intercepta o Resend e responde o que o teste mandar. */
function interceptarProvedor(status: number, corpo: string) {
  const original = globalThis.fetch;
  const chamadas: string[] = [];
  globalThis.fetch = ((entrada: Request | URL | string, init?: RequestInit) => {
    const url = String(entrada);
    if (url.startsWith("https://api.resend.com")) {
      chamadas.push(url);
      return Promise.resolve(new Response(corpo, { status }));
    }
    return original(entrada as Request, init);
  }) as typeof fetch;
  return {
    chamadas,
    restaurar: () => {
      globalThis.fetch = original;
    },
  };
}

function comRotinaFalhando(): Estado {
  return { health: [rotinaFalhando()], notificacoes: [] };
}

const marcadorDeEnvio = (estado: Estado) =>
  estado.notificacoes.filter((n) => (n.data as Linha)?.type === "cron_email_sent");

Deno.test("cron-alert-email: sem RESEND_API_KEY nao marca envio e avisa na central", async () => {
  const estado = comRotinaFalhando();
  const provedor = interceptarProvedor(200, '{"id":"msg-1"}');
  try {
    const { body } = await runCronAlertEmail(fakeClient(estado) as never, {
      resendApiKey: undefined,
    });
    if (body.error) throw new Error(String(body.error));

    assertEquals(provedor.chamadas.length, 0, "sem credencial o provedor nao pode ser chamado");
    assertEquals(body.sent, 0, "nada foi enviado, entao nada pode contar como enviado");
    assertEquals(body.semCredencial, [42]);
    assertEquals(marcadorDeEnvio(estado).length, 0, "marcador de envio bloqueava o reenvio por 6h");

    assertEquals(estado.notificacoes.length, 1);
    const dados = estado.notificacoes[0].data as Linha;
    assertEquals(dados.type, "cron_alert");
    assertEquals(dados.email_enviado, false);
    assertEquals(dados.jobid, 42);
  } finally {
    provedor.restaurar();
  }
});

Deno.test("cron-alert-email: recusa do provedor conta como falha e nao confirma envio", async () => {
  const estado = comRotinaFalhando();
  const provedor = interceptarProvedor(422, '{"message":"domain is not verified"}');
  try {
    const { body } = await runCronAlertEmail(fakeClient(estado) as never, { resendApiKey: "re_test" });
    if (body.error) throw new Error(String(body.error));

    assertEquals(provedor.chamadas.length, 1);
    assertEquals(body.sent, 0);
    assertEquals(body.failed, 1);
    assertEquals(body.falhasDeEnvio, [42]);
    assertEquals(marcadorDeEnvio(estado).length, 0, "recusa nao pode virar marcador de envio");
  } finally {
    provedor.restaurar();
  }
});

Deno.test("cron-alert-email: provedor aceitando confirma envio para os destinatarios", async () => {
  const estado = comRotinaFalhando();
  const provedor = interceptarProvedor(200, '{"id":"msg-2"}');
  try {
    const { body } = await runCronAlertEmail(fakeClient(estado) as never, { resendApiKey: "re_test" });
    if (body.error) throw new Error(String(body.error));

    assertEquals(body.sent, 1);
    assertEquals(body.failed, 0);
    const envio = marcadorDeEnvio(estado)[0];
    assertEquals((envio?.data as Linha)?.email_enviado, true);
  } finally {
    provedor.restaurar();
  }
});

Deno.test("cron-alert-email: rotina saudavel nao gera alerta", async () => {
  const estado = comRotinaFalhando();
  estado.health = [{
    ...rotinaFalhando(),
    last_status: "succeeded",
    consecutive_failures: 0,
    is_stale: false,
    last_error: null,
  }];
  const provedor = interceptarProvedor(200, '{"id":"x"}');
  try {
    const { body } = await runCronAlertEmail(fakeClient(estado) as never, { resendApiKey: "re_test" });
    if (body.error) throw new Error(String(body.error));
    assertEquals(body.sent, 0);
    assertEquals(estado.notificacoes.length, 0);
    assertEquals(provedor.chamadas.length, 0);
  } finally {
    provedor.restaurar();
  }
});

Deno.test("cron-alert-email: falha de rede no provedor nao derruba a rodada", async () => {
  const estado = comRotinaFalhando();
  estado.health = [rotinaFalhando(), { ...rotinaFalhando(), jobid: 43, jobname: "outra_rotina" }];
  const original = globalThis.fetch;
  globalThis.fetch = ((entrada: Request | URL | string) => {
    if (String(entrada).startsWith("https://api.resend.com")) {
      return Promise.reject(new Error("ECONNRESET"));
    }
    return original(entrada as Request);
  }) as typeof fetch;
  try {
    const { body, status } = await runCronAlertEmail(fakeClient(estado) as never, {
      resendApiKey: "re_test",
    });
    assertEquals(status, 200);
    assertEquals(body.failed, 2);
    assertEquals(marcadorDeEnvio(estado).length, 0);
    assertEquals(estado.notificacoes.filter((n) => (n.data as Linha)?.type === "cron_alert").length, 2);
  } finally {
    globalThis.fetch = original;
  }
});