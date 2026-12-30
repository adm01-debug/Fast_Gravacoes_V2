import { createClient } from "npm:@supabase/supabase-js@2.120.0";
import { getCorsHeaders, handleCorsPreflight } from "../_shared/cors.ts";
import { createLogger, getOrCreateRequestId, withRequestId } from "../_shared/logger.ts";
import { authenticate, requireElevatedAal2 } from "../_shared/auth.ts";
import { isWriteAllowedForRoles, validateBridgeRequest } from "./policy.ts";
import { checkRateLimit } from "../_shared/rateLimit.ts";
import {
  campo as campoInvalido,
  resolverVersaoDeContrato,
  respostaDeContratoInvalido,
  respostaDeJsonInvalido,
  respostaDeVersaoNaoSuportada,
} from "../_shared/contractError.ts";
// Logica pura num modulo proprio para ser testavel: index.ts chama Deno.serve
// no topo e nao e importavel fora do Deno (etapa 209).
import {
  buildTelemetryPayload,
  classifySeverity,
  validateColumns,
  type TelemetryPayload,
} from "./telemetry.ts";
export { buildTelemetryPayload, classifySeverity, validateColumns };

export { ALLOWED_RPCS, ALLOWED_TABLES, isWriteAllowedForRoles, validateBridgeRequest, WRITE_ACTIONS } from "./policy.ts";

/**
 * Persist telemetry to the database (fire-and-forget).
 *
 * A.9.53/A.9.106: a RLS de `query_telemetry` so aceita INSERT de `authenticated`
 * (`auth.uid() IS NOT NULL`); com a service_role o `auth.uid()` e nulo e o
 * insert era recusado — por isso a tabela nunca teve linha. O registro vai com
 * o token do proprio usuario da requisicao quando ele existe.
 */
export async function emitTelemetry(
  supabaseUrl: string,
  supabaseKey: string,
  payload: TelemetryPayload
): Promise<{ success: boolean; error?: string }> {
  try {
    const supabase = createClient(supabaseUrl, supabaseKey);
    const { error } = await supabase.from("query_telemetry").insert(payload);
    if (error) {
      console.error("[emitTelemetry] Insert error:", error.message);
      return { success: false, error: error.message };
    }
    return { success: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[emitTelemetry] Exception:", msg);
    return { success: false, error: msg };
  }
}

// Deno Deploy chama `serve` no topo do módulo; sob `deno test` o import
// do módulo não pode abrir socket (etapa 208), por isso o guarda.
if (import.meta.main) {
  Deno.serve(async (req: Request) => {
    const preflight = handleCorsPreflight(req);
    if (preflight) return preflight;

    const requestId = getOrCreateRequestId(req);
    const log = createLogger({ fn: "external-db-bridge", requestId });
    const cors = withRequestId(getCorsHeaders(req), requestId);

    try {
      const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
      const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

      // Etapas 26-27 do plano-50: middleware comum substitui a verificacao manual
      // duplicada (Bearer -> getUser -> role lookup -> gate).
      const auth = await authenticate(req, {
        supabaseUrl,
        supabaseAnonKey: Deno.env.get("SUPABASE_ANON_KEY")!,
        requestId,
        corsHeaders: cors,
      });
      if (!auth.ok) {
        log.warn("auth.rejected");
        return auth.response;
      }
      // BD-12 (etapas 218..223) removeu a policy de INSERT do navegador nas
      // trilhas: com o token do usuário o insert em `query_telemetry` passou a
      // ser recusado e o bridge ficou sem registrar nada. A trilha agora só
      // aceita escrita de servidor — a identidade segue vinculada porque o
      // payload leva `userId` de `auth.ctx` (ver `buildTelemetryPayload`).
      const telemetryKey = serviceRoleKey;

      // Este bridge roda com service-role (bypass de RLS) — restrito a
      // admin/manager. Contrato preservado; elevacao para AAL2 fica como
      // evolucao futura do plano-mestre.
      const forbidden = requireElevatedAal2(auth.ctx, { requestId, corsHeaders: cors }, ["admin", "manager"]);
      if (forbidden) {
        log.warn("guard.rejected", { roles: auth.ctx.roles });
        return forbidden;
      }

      // A.16.50/A.16.59: o bridge roda com service-role (bypass de RLS) e nao
      // tinha teto por chamador.
      const rateClient = createClient(supabaseUrl, serviceRoleKey);
      const rateLimited = await checkRateLimit(rateClient, {
        endpoint: "external-db-bridge",
        identity: {
          userId: auth.ctx.userId,
          email: auth.ctx.email,
          ip: req.headers.get("x-forwarded-for"),
        },
        max: 120,
        windowSeconds: 60,
        corsHeaders: cors,
        requestId,
      });
      if (rateLimited) {
        log.warn("rate_limited", { userId: auth.ctx.userId });
        return rateLimited;
      }

      // Formato unico de falha de validacao: v1 por padrao (400 + `{error}`, o
      // que os clientes ja recebiam) e v2 por `x-contract-version: 2` (422 +
      // `{ok:false, error:{code,message,fields}}`). Antes, corpo ilegivel nem
      // chegava aqui: `req.json()` lancava e virava 500.
      const versaoDoContrato = resolverVersaoDeContrato(req);
      if (versaoDoContrato.versao === null) {
        return respostaDeVersaoNaoSuportada(versaoDoContrato.valorRecebido, { requestId, corsHeaders: cors });
      }
      const ctxContrato = { requestId, corsHeaders: cors, contractVersion: versaoDoContrato.versao };

      let body: unknown;
      try {
        body = await req.json();
      } catch {
        return respostaDeJsonInvalido(ctxContrato, "Request body must be a JSON object");
      }

      const validation = validateBridgeRequest(body);

      if (!validation.valid) {
        const mensagem = validation.error ?? "Request body must be a JSON object";
        return respostaDeContratoInvalido({
          campos: [campoInvalido(validation.campo ?? "body", "invalid", mensagem)],
          ctx: ctxContrato,
          mensagemLegada: mensagem,
        });
      }

      const { action, table, rpc, params } = validation.data!;

      // Escrita por este caminho (service-role, sem RLS) fica so com admin:
      // manager mantem a leitura que ja usava. Sem isso, um manager autenticado
      // alterava qualquer tabela liberada sem passar por nenhuma policy.
      if (!isWriteAllowedForRoles(action, auth.ctx.roles)) {
        log.warn("guard.write_rejected", { action, roles: auth.ctx.roles });
        return new Response(
          JSON.stringify({ error: `Action '${action}' requires the 'admin' role` }),
          { status: 403, headers: { ...cors, "Content-Type": "application/json" } }
        );
      }

      // Defense-in-depth: never allow an unscoped (empty match) update/delete,
      // which would mutate/wipe an entire table.
      if (action === "delete" || action === "update") {
        const match = params?.match;
        const hasScope = match && typeof match === "object" && Object.keys(match as object).length > 0;
        if (!hasScope) {
          return new Response(
            JSON.stringify({ error: `Action '${action}' requires a non-empty 'match' filter` }),
            { status: 400, headers: { ...cors, "Content-Type": "application/json" } }
          );
        }
      }
      const startTime = performance.now();
      let result: any = null;
      let errorMessage: string | null = null;
      let recordCount: number | null = null;

      try {
        const supabase = createClient(supabaseUrl, serviceRoleKey);

        if (action === "rpc") {
          const { data, error } = await supabase.rpc(rpc!, params as any);
          if (error) throw error;
          result = data;
          recordCount = Array.isArray(data) ? data.length : data ? 1 : 0;
        } else {
          const query = supabase.from(table!);
          switch (action) {
            case "select": {
              const cols = validateColumns(params?.columns);
              if (cols === null) {
                return new Response(
                  JSON.stringify({ error: "Invalid 'columns' parameter: only simple comma-separated identifiers are allowed" }),
                  { status: 400, headers: { ...cors, "Content-Type": "application/json" } }
                );
              }
              const q = query.select(cols);
              if (params?.limit) q.limit(params.limit as number);
              if (params?.offset) q.range(params.offset as number, (params.offset as number) + ((params.limit as number) || 100) - 1);
              const { data, error } = await q;
              if (error) throw error;
              result = data;
              recordCount = Array.isArray(data) ? data.length : 0;
              break;
            }
            case "insert": {
              const { data, error } = await query.insert(params?.data as any).select();
              if (error) throw error;
              result = data;
              recordCount = Array.isArray(data) ? data.length : 1;
              break;
            }
            case "update": {
              const { data, error } = await query.update(params?.data as any).match(params?.match as any).select();
              if (error) throw error;
              result = data;
              recordCount = Array.isArray(data) ? data.length : 0;
              break;
            }
            case "delete": {
              const { data, error } = await query.delete().match(params?.match as any).select();
              if (error) throw error;
              result = data;
              recordCount = Array.isArray(data) ? data.length : 0;
              break;
            }
            case "upsert": {
              const { data, error } = await query.upsert(params?.data as any).select();
              if (error) throw error;
              result = data;
              recordCount = Array.isArray(data) ? data.length : 0;
              break;
            }
          }
        }
      } catch (err) {
        errorMessage = err instanceof Error ? err.message : String(err);
      }

      const durationMs = performance.now() - startTime;
      const telemetry = buildTelemetryPayload(
        action,
        table || null,
        rpc || null,
        durationMs,
        {
          recordCount,
          queryLimit: (params?.limit as number) || null,
          queryOffset: (params?.offset as number) || null,
          countMode: (params?.count as string) || null,
          errorMessage,
          userId: auth.ctx.userId,
        }
      );

      // Only persist telemetry for slow/error queries
      if (telemetry.severity !== "normal") {
        emitTelemetry(supabaseUrl, telemetryKey, telemetry).catch(console.error);
      }

      if (errorMessage) {
        // Log the detailed error server-side; return only a generic message to the caller
        // to prevent DB internals (table names, column names, constraint names) from leaking.
        console.error("[external-db-bridge] Operation error:", errorMessage);
        return new Response(
          JSON.stringify({ error: "Operation failed", telemetry: { severity: telemetry.severity, duration_ms: telemetry.duration_ms } }),
          { status: 500, headers: { ...cors, "Content-Type": "application/json" } }
        );
      }

      return new Response(
        JSON.stringify({
          data: result,
          meta: {
            duration_ms: telemetry.duration_ms,
            record_count: recordCount,
            severity: telemetry.severity,
          },
        }),
        { status: 200, headers: { ...cors, "Content-Type": "application/json" } }
      );
    } catch (err) {
      console.error("[external-db-bridge] Unhandled exception:", err instanceof Error ? err.message : String(err));
      return new Response(JSON.stringify({ error: "Internal server error" }), {
        status: 500,
        headers: { ...cors, "Content-Type": "application/json" },
      });
    }
  });
}
