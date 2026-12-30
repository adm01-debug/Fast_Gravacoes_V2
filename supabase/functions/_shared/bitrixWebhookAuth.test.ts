import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  BITRIX_WEBHOOK_SECRET_HEADER,
  verifyBitrixWebhookSecret,
} from "./bitrixWebhookAuth.ts";

const KEY = "BITRIX24_WEBHOOK_SECRET";

function withSecret<T>(value: string | null, fn: () => T): T {
  const previous = Deno.env.get(KEY);
  if (value === null) Deno.env.delete(KEY);
  else Deno.env.set(KEY, value);
  try {
    return fn();
  } finally {
    if (previous === undefined) Deno.env.delete(KEY);
    else Deno.env.set(KEY, previous);
  }
}

function req(
  { headers = {}, query = "" }: { headers?: Record<string, string>; query?: string } = {},
): Request {
  return new Request(`https://example.test/bitrix24-sync?action=webhook${query}`, {
    method: "POST",
    headers,
  });
}

Deno.test("aceita o segredo correto no cabeçalho", () => {
  withSecret("s3cr3t", () => {
    assertEquals(
      verifyBitrixWebhookSecret(req({ headers: { [BITRIX_WEBHOOK_SECRET_HEADER]: "s3cr3t" } })),
      { ok: true },
    );
  });
});

Deno.test("recusa chamada sem segredo com 401", () => {
  withSecret("s3cr3t", () => {
    assertEquals(verifyBitrixWebhookSecret(req()), {
      ok: false,
      status: 401,
      error: "Não autorizado",
    });
  });
});

Deno.test("recusa segredo errado no cabeçalho com 401", () => {
  withSecret("s3cr3t", () => {
    assertEquals(
      verifyBitrixWebhookSecret(req({ headers: { [BITRIX_WEBHOOK_SECRET_HEADER]: "errado" } })),
      { ok: false, status: 401, error: "Não autorizado" },
    );
  });
});

// O segredo não pode valer por parâmetro de URL: query string vai para o
// registro de acesso do gateway e vazaria a credencial em log.
Deno.test("recusa o segredo correto quando vem só em ?token=", () => {
  withSecret("s3cr3t", () => {
    assertEquals(verifyBitrixWebhookSecret(req({ query: "&token=s3cr3t" })), {
      ok: false,
      status: 401,
      error: "Não autorizado",
    });
  });
});

// A segunda porta removida usava BITRIX24_WEBHOOK_TOKEN e devolvia 503; o
// segredo do Bitrix é único, então esse nome não pode mais abrir nem fechar nada.
Deno.test("ignora BITRIX24_WEBHOOK_TOKEN: só BITRIX24_WEBHOOK_SECRET autoriza", () => {
  const previousToken = Deno.env.get("BITRIX24_WEBHOOK_TOKEN");
  Deno.env.set("BITRIX24_WEBHOOK_TOKEN", "outro-segredo");
  try {
    withSecret("s3cr3t", () => {
      assertEquals(
        verifyBitrixWebhookSecret(
          req({ headers: { [BITRIX_WEBHOOK_SECRET_HEADER]: "outro-segredo" } }),
        ),
        { ok: false, status: 401, error: "Não autorizado" },
      );
      assertEquals(
        verifyBitrixWebhookSecret(req({ headers: { [BITRIX_WEBHOOK_SECRET_HEADER]: "s3cr3t" } })),
        { ok: true },
      );
    });
  } finally {
    if (previousToken === undefined) Deno.env.delete("BITRIX24_WEBHOOK_TOKEN");
    else Deno.env.set("BITRIX24_WEBHOOK_TOKEN", previousToken);
  }
});

Deno.test("falha fechada: sem o segredo configurado, recusa com 401", () => {
  withSecret(null, () => {
    assertEquals(
      verifyBitrixWebhookSecret(req({ headers: { [BITRIX_WEBHOOK_SECRET_HEADER]: "qualquer" } })),
      { ok: false, status: 401, error: "Webhook não configurado" },
    );
  });
});
