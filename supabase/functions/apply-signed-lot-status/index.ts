// AT.28: assinatura eletronica validada no servidor (21 CFR Part 11).
//
// Antes, `ElectronicSignatureDialog` validava a senha no navegador por um fetch
// cru a /auth/v1/token e depois alterava production_lots pelo client. Quem
// chamasse o banco direto trocava o status de um lote sem assinar nada.
//
// Agora o caminho e este: a function valida a senha no proprio GoTrue
// (signInWithPassword) e entao chama `apply_signed_lot_status_bulk`, que so o
// service_role pode executar. A RPC aplica a troca e grava a trilha de auditoria
// na mesma transacao. Sem passar por aqui, nao ha como aplicar a operacao.
import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "npm:@supabase/supabase-js@2.120.0";
import { z } from "npm:zod@4.6.7";

import { authenticate, ELEVATED_ROLES, jsonError, jsonOk, requireRole } from "../_shared/auth.ts";
import { getCorsHeaders, handleCorsPreflight } from "../_shared/cors.ts";
import { getOrCreateRequestId, withRequestId } from "../_shared/logger.ts";
import { checkRateLimit } from "../_shared/rateLimit.ts";
import { parseOrError } from "../_shared/validation.ts";

export const statusDestinoSchema = z.enum(["consumed", "quarantine", "blocked", "active", "expired"]);

export const bodySchema = z.object({
  password: z.string().min(1, "Senha de assinatura obrigatoria"),
  reason: z.string().trim().min(5, "Motivo da alteracao obrigatorio para auditoria").max(2000),
  new_status: statusDestinoSchema,
  lot_ids: z.array(z.string().uuid()).min(1, "Nenhum lote informado").max(500),
});

function getClientIp(req: Request): string | null {
  const forwardedFor = req.headers.get("x-forwarded-for");
  if (forwardedFor) return forwardedFor.split(",")[0].trim();
  return req.headers.get("x-real-ip")?.trim() ?? null;
}

export async function handler(req: Request): Promise<Response> {
  const preflight = handleCorsPreflight(req);
  if (preflight) return preflight;

  const requestId = getOrCreateRequestId(req);
  const corsHeaders = withRequestId(getCorsHeaders(req), requestId);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !supabaseAnonKey || !supabaseServiceKey) {
    return jsonError("CONFIG_AUSENTE", "Configuracao do servidor incompleta.", {
      requestId,
      corsHeaders,
      status: 500,
    });
  }

  if (req.method !== "POST") {
    return jsonError("METODO_INVALIDO", "Use POST.", { requestId, corsHeaders, status: 405 });
  }

  const auth = await authenticate(req, { supabaseUrl, supabaseAnonKey, requestId, corsHeaders });
  if (!auth.ok) return auth.response;

  // A RPC roda como service_role e passa por cima do RLS: a regra de quem mexe
  // em lote (coordenacao para cima) precisa ser cobrada aqui.
  const forbidden = requireRole(auth.ctx, ELEVATED_ROLES, { requestId, corsHeaders });
  if (forbidden) return forbidden;

  // Senha errada tentada em serie e ataque de forca bruta: limite por usuario.
  const limited = await checkRateLimit(
    createClient(supabaseUrl, supabaseServiceKey),
    {
      endpoint: "apply-signed-lot-status",
      identity: { userId: auth.ctx.userId },
      max: 10,
      windowSeconds: 60,
      corsHeaders,
      requestId,
    },
  );
  if (limited) return limited;

  const parsed = await parseOrError(bodySchema, req, { corsHeaders, requestId });
  if (parsed.response) return parsed.response;
  const { password, reason, new_status, lot_ids } = parsed.data;

  if (!auth.ctx.email) {
    return jsonError("SEM_EMAIL", "A conta nao tem e-mail: nao ha como validar a senha de assinatura.", {
      requestId,
      corsHeaders,
      status: 400,
    });
  }

  // Valida a senha no GoTrue. A sessao devolvida e descartada de proposito: o
  // usuario continua na sessao atual (nao ha re-login nem novo 2FA).
  const authCheckClient = createClient(supabaseUrl, supabaseAnonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error: senhaError } = await authCheckClient.auth.signInWithPassword({
    email: auth.ctx.email,
    password,
  });

  const admin = createClient(supabaseUrl, supabaseServiceKey);

  if (senhaError) {
    // Tentativa de assinatura com senha errada fica registrada: para 21 CFR
    // Part 11, a recusa tambem e evento auditavel.
    await admin.from("security_events").insert({
      event_type: "electronic_signature_failed",
      severity: "warning",
      user_id: auth.ctx.userId,
      user_email: auth.ctx.email,
      ip_address: getClientIp(req),
      user_agent: req.headers.get("user-agent")?.slice(0, 500) ?? null,
      details: {
        motivo: "senha de assinatura invalida",
        status_destino: new_status,
        lotes_solicitados: lot_ids.length,
        request_id: requestId,
      },
    });
    return jsonError("SENHA_INVALIDA", "Senha incorreta.", { requestId, corsHeaders, status: 401 });
  }

  const { data, error } = await admin.rpc("apply_signed_lot_status_bulk", {
    p_actor: auth.ctx.userId,
    p_lot_ids: lot_ids,
    p_new_status: new_status,
    p_reason: reason,
    p_ip: getClientIp(req),
    p_user_agent: req.headers.get("user-agent")?.slice(0, 500) ?? null,
  });

  if (error) {
    console.error("[apply-signed-lot-status] RPC falhou", { requestId, code: error.code, message: error.message });
    return jsonError("OPERACAO_FALHOU", "Nao foi possivel aplicar a operacao assinada.", {
      requestId,
      corsHeaders,
      status: 500,
      details: { code: error.code, message: error.message },
    });
  }

  const resultado = data as {
    applied_ids: string[] | null;
    aborted_ids: string[] | null;
    security_event_id?: string;
  };

  return jsonOk(
    {
      applied_ids: resultado.applied_ids ?? [],
      aborted_ids: resultado.aborted_ids ?? [],
      security_event_id: resultado.security_event_id ?? null,
    },
    { requestId, corsHeaders },
  );
}

if (import.meta.main) {
  serve(handler);
}
