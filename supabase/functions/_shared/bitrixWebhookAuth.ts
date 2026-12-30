/**
 * Guarda ÚNICA do webhook de entrada do Bitrix24 (`bitrix24-sync?action=webhook`).
 *
 * A function é pública (`verify_jwt = false` em `supabase/config.toml`) porque o
 * Bitrix chama sem sessão Supabase. A credencial é o segredo pré-combinado
 * `BITRIX24_WEBHOOK_SECRET`, aceito SÓ no cabeçalho `x-bitrix-webhook-secret`:
 * parâmetro de URL (`?token=`) entra no registro de acesso do gateway e vazaria
 * o segredo em log.
 *
 * Falha fechada: sem o segredo configurado, toda chamada é recusada com 401.
 */

export interface BitrixWebhookAuthResult {
  ok: boolean;
  status?: number;
  error?: string;
}

/** Único cabeçalho de onde o segredo é lido. */
export const BITRIX_WEBHOOK_SECRET_HEADER = "x-bitrix-webhook-secret";

export function verifyBitrixWebhookSecret(req: Request): BitrixWebhookAuthResult {
  const expected = Deno.env.get("BITRIX24_WEBHOOK_SECRET");

  if (!expected) {
    console.error(
      "[bitrix24-sync] BITRIX24_WEBHOOK_SECRET is not configured — rejecting all webhook calls (fail closed).",
    );
    return { ok: false, status: 401, error: "Webhook não configurado" };
  }

  if (req.headers.get(BITRIX_WEBHOOK_SECRET_HEADER) !== expected) {
    return { ok: false, status: 401, error: "Não autorizado" };
  }

  return { ok: true };
}
