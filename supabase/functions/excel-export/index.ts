import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "npm:@supabase/supabase-js@2.120.0";

import { getCorsHeaders, handleCorsPreflight } from "../_shared/cors.ts";
import { createLogger, getOrCreateRequestId, withRequestId } from "../_shared/logger.ts";
import { authenticate, requireRole } from "../_shared/auth.ts";
import { checkRateLimit } from "../_shared/rateLimit.ts";
import { excelExportSchema, parseOrError } from "../_shared/validation.ts";

// Only allow export from these tables
serve(async (req) => {
  const preflight = handleCorsPreflight(req);
  if (preflight) return preflight;

  const requestId = getOrCreateRequestId(req);
  const log = createLogger({ fn: "excel-export", requestId });
  const cors = withRequestId(getCorsHeaders(req), requestId);

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

    // Etapas 26-27 do plano-50: middleware comum substitui a verificação manual
    // duplicada. Contrato preservado: coordinator/manager/admin (sem AAL2).
    const auth = await authenticate(req, {
      supabaseUrl,
      supabaseAnonKey,
      requestId,
      corsHeaders: cors,
    });
    if (!auth.ok) {
      log.warn("auth.rejected");
      return auth.response;
    }

    const forbidden = requireRole(auth.ctx, ['coordinator', 'manager', 'admin'], { requestId, corsHeaders: cors });
    if (forbidden) {
      log.warn("guard.rejected", { roles: auth.ctx.roles });
      return forbidden;
    }

    const adminClient = createClient(supabaseUrl, supabaseServiceKey);

    // A.16.50/A.16.59: exportar planilha le a tabela inteira e nao tinha teto.
    const rateLimited = await checkRateLimit(adminClient, {
      endpoint: "excel-export",
      identity: {
        userId: auth.ctx.userId,
        email: auth.ctx.email,
        ip: req.headers.get("x-forwarded-for"),
      },
      max: 20,
      windowSeconds: 300,
      corsHeaders: cors,
      requestId,
    });
    if (rateLimited) {
      log.warn("rate_limited", { userId: auth.ctx.userId });
      return rateLimited;
    }

    // A allowlist de tabela e a regex de `columns` (que barra select de relação
    // embutida, do tipo "*, user_roles(role)", capaz de exfiltrar dado de
    // junção pelo cliente de service role) vivem em `excelExportSchema`.
    const corpoExport = await parseOrError(excelExportSchema, req, {
      corsHeaders: cors,
      requestId,
      mensagemLegada: "Tabela não permitida para exportação",
    });
    if (corpoExport.response) return corpoExport.response;
    const { table, filters, columns } = corpoExport.data;

    // Build query using service role for data access. Capped — an
    // unbounded select on a large table (e.g. jobs, spc_measurements) risks
    // function timeout/OOM; exports beyond this size should be paginated by
    // the caller instead of one giant response.
    const EXPORT_ROW_LIMIT = 20000;
    // `table` foi validado contra a allowlist acima — o nome é literalmente um
    // dos valores permitidos; o alias tipado evita propagar `unknown` ao builder.
    const tableName: string = table;
    let query = adminClient.from(tableName).select(columns?.join(",") || "*").limit(EXPORT_ROW_LIMIT);

    // Chave de filtro: identificador simples, como em `columns`.
    const COLUMN_RE = /^[a-zA-Z_][a-zA-Z0-9_]*$/;
    if (filters) {
      const filterEntries = Object.entries(filters);
      const invalidKey = filterEntries.find(([key]) => !COLUMN_RE.test(key));
      if (invalidKey) {
        return new Response(JSON.stringify({ error: "Chave de filtro inválida" }), {
          status: 400,
          headers: { ...cors, "Content-Type": "application/json" },
        });
      }
      filterEntries.forEach(([key, value]) => {
        // Lista de valores (ex.: vários status) vira `in`; valor simples, igualdade.
        query = Array.isArray(value) ? query.in(key, value.slice(0, 100)) : query.eq(key, value);
      });
    }

    const { data, error } = await query;
    if (error) throw error;

    if (!data || data.length === 0) {
      return new Response("", {
        headers: {
          ...cors,
          "Content-Type": "text/csv",
          "Content-Disposition": `attachment; filename="${tableName}-export-${Date.now()}.csv"`,
        },
      });
    }

    // Convert to CSV. Cells starting with = + - @ are formula-injection
    // vectors in Excel/Sheets (e.g. =HYPERLINK(...)) — prefix with a quote
    // so they render as literal text instead of executing on open.
    const headers = columns || Object.keys(data[0] || {});
    const csvContent = [
      headers.join(","),
      // `data` chega tipado como GenericStringError[] (peculiaridade do
      // supabase-js com from()/select() dinamicos) — o cast explicita a
      // forma real das linhas retornadas.
      ...(data as unknown as Record<string, unknown>[]).map((row) =>
        headers.map((h: string) => {
          const raw = String(row[h] ?? "");
          const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
          return `"${safe.replace(/"/g, '""')}"`;
        }).join(",")
      ),
    ].join("\n");

    return new Response(csvContent, {
      headers: {
        ...cors,
        "Content-Type": "text/csv",
        "Content-Disposition": `attachment; filename="${table}-export-${Date.now()}.csv"`,
      },
    });
  } catch (error) {
    console.error('Excel export error:', error instanceof Error ? error.message : String(error));
    return new Response(JSON.stringify({ error: 'Internal server error' }), {
      status: 500,
      headers: { ...cors, "Content-Type": "application/json" },
    });
  }
});
