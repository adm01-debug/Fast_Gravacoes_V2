import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "npm:@supabase/supabase-js@2.120.0";
import { WebhookPayloadSchema, WebhookResponseSchema } from "../_shared/contracts.ts";
import { validateWebhookData } from "../_shared/validation.ts";
import {
  campo,
  CAMPO_RAIZ,
  camposDeZod,
  resolverVersaoDeContrato,
  respostaDeContratoInvalido,
  respostaDeJsonInvalido,
  respostaDeVersaoNaoSuportada,
} from "../_shared/contractError.ts";
import { getCorsHeaders, handleCorsPreflight } from "../_shared/cors.ts";
import { createLogger, getOrCreateRequestId, withRequestId } from "../_shared/logger.ts";

import { checkRateLimit } from "../_shared/rateLimit.ts";

// Tipos de dependência injetável — permite testar o handler sem rede/segredos.
// deno-lint-ignore no-explicit-any
export type WebhookDeps = { createClient?: (url: string, key: string) => any };

export const handler = async (req: Request, deps: WebhookDeps = {}): Promise<Response> => {
  const preflight = handleCorsPreflight(req);
  if (preflight) return preflight;

  const requestId = getOrCreateRequestId(req);
  const log = createLogger({ fn: "webhook-handler", requestId });
  const started = Date.now();
  const jsonHeaders = withRequestId({ ...getCorsHeaders(req), "Content-Type": "application/json" }, requestId);

  // v1 (padrão, sem cabeçalho) = 400 + `{error, details, requestId}`, o que os
  // provedores já consomem. v2 (`x-contract-version: 2`) = 422 + envelope com a
  // lista de campos. Versão fora de [1,2]: 400 UNSUPPORTED_CONTRACT_VERSION.
  const versaoPedida = resolverVersaoDeContrato(req);
  if (versaoPedida.versao === null) {
    log.warn("contract.version_unsupported", { recebido: versaoPedida.valorRecebido });
    return respostaDeVersaoNaoSuportada(versaoPedida.valorRecebido, {
      corsHeaders: getCorsHeaders(req),
      requestId,
    });
  }
  const ctxContrato = {
    corsHeaders: getCorsHeaders(req),
    requestId,
    contractVersion: versaoPedida.versao,
  };

  try {
    const supabase = (deps.createClient ?? createClient)(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""
    );

    // Rate limit: 120 webhooks/min per source IP.
    const rateLimited = await checkRateLimit(supabase, {
      endpoint: "webhook-handler",
      identity: { ip: req.headers.get("x-forwarded-for") ?? req.headers.get("x-real-ip") },
      max: 120,
      windowSeconds: 60,
      corsHeaders: withRequestId(getCorsHeaders(req), requestId),
      requestId,
    });
    if (rateLimited) {
      log.warn("rate_limited");
      return rateLimited;
    }

    const signature = req.headers.get("x-webhook-signature");
    if (!signature) {
      log.error("hmac.missing_signature");
      return new Response(JSON.stringify({ error: "Invalid signature", requestId }), {
        status: 401,
        headers: jsonHeaders,
      });
    }

    const bodyText = await req.text();
    let payload;
    try {
      payload = JSON.parse(bodyText);
    } catch {
      log.warn("payload.invalid_json", { bytes: bodyText.length });
      return respostaDeJsonInvalido(ctxContrato);
    }

    // A assinatura vem antes da validacao: quem nao provou quem e nao recebe de volta o
    // que esta errado no aviso. O segredo depende da fonte, que vem no corpo; fonte
    // desconhecida nao tem segredo e cai no 422 do contrato, logo abaixo.
    const fonte = WebhookPayloadSchema.shape.source.safeParse(payload?.source);
    if (fonte.success) {
      const secret = Deno.env.get(`WEBHOOK_SECRET_${fonte.data.toUpperCase()}`);
      if (!secret) {
        log.child({ source: fonte.data }).error("hmac.secret_missing");
        return new Response(JSON.stringify({ error: "Webhook source not configured", requestId }), {
          status: 401,
          headers: jsonHeaders,
        });
      }

      const encoder = new TextEncoder();
      const key = await crypto.subtle.importKey(
        "raw",
        encoder.encode(secret),
        { name: "HMAC", hash: "SHA-256" },
        false,
        ["verify"]
      );

      const sigBuffer = new Uint8Array(
        signature.match(/.{1,2}/g)?.map(byte => parseInt(byte, 16)) || []
      );

      const isValid = await crypto.subtle.verify(
        "HMAC",
        key,
        sigBuffer,
        encoder.encode(bodyText)
      );

      if (!isValid) {
        log.child({ source: fonte.data }).error("hmac.invalid_signature");
        return new Response(JSON.stringify({ error: "Invalid signature", requestId }), {
          status: 401,
          headers: jsonHeaders,
        });
      }
    }

    const validation = WebhookPayloadSchema.safeParse(payload);

    if (!validation.success) {
      const campos = camposDeZod(validation.error, payload);
      log.warn("contract.validation_failed", { campos });
      return respostaDeContratoInvalido({
        campos,
        ctx: ctxContrato,
        mensagemLegada: "Contract validation failed",
        detailsLegado: validation.error.format(),
      });
    }

    const { source, event, data } = validation.data;
    const sanitizedData = data;
    const scoped = log.child({ source, event });

    const dataCheck = validateWebhookData(source, sanitizedData);
    if (!dataCheck.success) {
      scoped.warn("payload.data_invalid", { details: dataCheck.details });
      // `details` do validador vem como "campo: mensagem" relativo a `data`.
      const campos = dataCheck.details.map((linha) => {
        const corte = linha.indexOf(": ");
        const caminho = corte > 0 ? linha.slice(0, corte) : CAMPO_RAIZ;
        const mensagem = corte > 0 ? linha.slice(corte + 2) : linha;
        return campo(caminho === "data" ? "data" : `data.${caminho}`, "invalid_data", mensagem);
      });
      return respostaDeContratoInvalido({
        campos,
        ctx: ctxContrato,
        mensagemLegada: dataCheck.error,
        message: dataCheck.error,
        detailsLegado: dataCheck.details,
      });
    }

    const { error: logError } = await supabase.from("webhook_logs").insert({
      source,
      event,
      payload: sanitizedData,
      created_at: new Date().toISOString(),
    });

    if (logError) {
      scoped.error("webhook_logs.insert_failed", logError);
    }

    let result = { processed: true };

    switch (source) {
      case "stripe":
        result = await processStripeWebhook(supabase, event, sanitizedData, scoped);
        break;
      default:
        scoped.info("source.unknown");
    }

    const responsePayload = {
      ...result,
      source,
      event,
      timestamp: new Date().toISOString(),
      requestId,
    };

    const responseValidation = WebhookResponseSchema.safeParse(responsePayload);
    if (!responseValidation.success) {
      scoped.error("response.contract_failed", responseValidation.error);
    }

    scoped.info("webhook.processed", { latencyMs: Date.now() - started });
    return new Response(JSON.stringify(responsePayload), { headers: jsonHeaders });
  } catch (error) {
    log.error("unhandled_error", error, { latencyMs: Date.now() - started });
    return new Response(JSON.stringify({ error: "Internal server error", requestId }), {
      status: 500,
      headers: jsonHeaders,
    });
  }
};

if (import.meta.main) {
  serve((req) => handler(req));
}

// deno-lint-ignore no-explicit-any
type Supa = any;
// deno-lint-ignore no-explicit-any
type EventData = any;
interface ScopedLogger {
  info(m: string, e?: Record<string, unknown>): void;
  warn(m: string, e?: Record<string, unknown>): void;
  error(m: string, err?: unknown, e?: Record<string, unknown>): void;
}

async function processStripeWebhook(_supabase: Supa, event: string, _data: EventData, log: ScopedLogger) {
  log.info("stripe.event_received");
  return {
    source: "stripe",
    event,
    processed: false,
    status: 'logged_only',
    detail: event === 'checkout.session.completed'
      ? 'Stripe checkout handler not yet implemented'
      : 'No handler for this Stripe event',
    timestamp: new Date().toISOString(),
  };
}
