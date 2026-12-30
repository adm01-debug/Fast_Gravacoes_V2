/**
 * Guarda ÚNICA do webhook de entrada do Bitrix24 (`bitrix24-sync?action=webhook`).
 *
 * A function é pública (`verify_jwt = false` em `supabase/config.toml`) porque o
 * Bitrix chama sem sessão Supabase. A credencial é o segredo pré-combinado
 * `BITRIX24_WEBHOOK_SECRET`.
 *
 * POR QUE `?token=` É ACEITO (e não pode deixar de ser):
 * no webhook de saída do Bitrix24 configura-se apenas a URL de destino — não há
 * campo para cabeçalho. Exigir `x-bitrix-webhook-secret` deixaria o webhook sem
 * nenhum caminho de autenticação possível e todo negócio fechado no CRM
 * retornaria 401 sem virar OS (achado INT-02, `docs/qa/03-ACHADOS.md`). O
 * cabeçalho segue aceito para chamada manual e teste, onde não há essa limitação.
 *
 * O risco conhecido de `?token=` é o segredo aparecer no registro de acesso do
 * gateway. Isso não se resolve recusando o parâmetro — se resolve tratando o
 * segredo como rotacionável e pondo teto de chamadas na function (achado
 * INT-04, etapa própria). Comparação em tempo constante para não vazar o
 * segredo pelo tempo de resposta.
 *
 * Falha fechada: sem o segredo configurado, toda chamada é recusada com 401.
 */

export interface BitrixWebhookAuthResult {
  ok: boolean;
  status?: number;
  error?: string;
}

/** Cabeçalho aceito (chamada manual, teste). */
export const BITRIX_WEBHOOK_SECRET_HEADER = "x-bitrix-webhook-secret";
/** Parâmetro de URL aceito — único caminho que o webhook do Bitrix consegue usar. */
export const BITRIX_WEBHOOK_SECRET_QUERY = "token";

/** Comparação em tempo constante (mesmo padrão de `_shared/auth.ts`). */
function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) {
    let noop = 0;
    for (let i = 0; i < Math.max(a.length, b.length); i++) noop |= 1;
    void noop;
    return false;
  }
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export function verifyBitrixWebhookSecret(req: Request): BitrixWebhookAuthResult {
  const expected = Deno.env.get("BITRIX24_WEBHOOK_SECRET");

  if (!expected) {
    console.error(
      "[bitrix24-sync] BITRIX24_WEBHOOK_SECRET is not configured — rejecting all webhook calls (fail closed).",
    );
    return { ok: false, status: 401, error: "Webhook não configurado" };
  }

  const doCabecalho = req.headers.get(BITRIX_WEBHOOK_SECRET_HEADER);
  const daUrl = new URL(req.url).searchParams.get(BITRIX_WEBHOOK_SECRET_QUERY);
  const fornecido = doCabecalho ?? daUrl ?? "";

  if (!timingSafeEqual(fornecido, expected)) {
    return { ok: false, status: 401, error: "Não autorizado" };
  }

  return { ok: true };
}
