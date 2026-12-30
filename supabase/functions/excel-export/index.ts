import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "npm:@supabase/supabase-js@2.120.0";

import { getCorsHeaders, handleCorsPreflight } from "../_shared/cors.ts";
import { createLogger, getOrCreateRequestId, withRequestId } from "../_shared/logger.ts";
import { authenticate, requireRole } from "../_shared/auth.ts";
import { checkRateLimit } from "../_shared/rateLimit.ts";
import {
  COLUNAS_PERMITIDAS,
  colunaDeOrdem,
  colunasValidas,
  lerEmPaginas,
  lerFiltros,
  TETO_DE_LINHAS,
} from "./consulta.ts";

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

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return new Response(JSON.stringify({ error: "Corpo da requisição inválido" }), {
        status: 400,
        headers: { ...cors, "Content-Type": "application/json" },
      });
    }
    const { table, filters, columns } = body as Record<string, unknown>;

    // Validate table name against allowlist (narrow unknown -> string)
    if (typeof table !== "string" || !Object.hasOwn(COLUNAS_PERMITIDAS, table)) {
      return new Response(JSON.stringify({ error: "Tabela não permitida para exportação" }), {
        status: 400,
        headers: { ...cors, "Content-Type": "application/json" },
      });
    }

    // Só colunas da lista da tabela. Isso também barra select de relação
    // embutida (ex.: "*, user_roles(role)") pelo client service_role.
    if (columns !== undefined && columns !== null && !colunasValidas(table, columns)) {
      return new Response(JSON.stringify({ error: "Parâmetro 'columns' inválido" }), {
        status: 400,
        headers: { ...cors, "Content-Type": "application/json" },
      });
    }

    const filterEntries = lerFiltros(table, filters);
    if (!filterEntries) {
      return new Response(JSON.stringify({ error: "Filtro inválido" }), {
        status: 400,
        headers: { ...cors, "Content-Type": "application/json" },
      });
    }

    // `table` foi validado contra a allowlist acima — o nome é literalmente um
    // dos valores permitidos; o alias tipado evita propagar `unknown` ao builder.
    const tableName: string = table;
    const pedidas = colunasValidas(table, columns) && columns.length > 0
      ? columns
      : [...COLUNAS_PERMITIDAS[tableName]];
    // `id` entra na leitura para deduplicar páginas; o CSV leva só `pedidas`.
    const selecao = [...new Set(["id", ...pedidas])].join(",");

    // Teto porque exportação sem limite estoura tempo/memória da função.
    const { linhas: data, cortado } = await lerEmPaginas((de, ate) => {
      let query = adminClient
        .from(tableName)
        .select(selecao)
        .order(colunaDeOrdem(tableName), { ascending: false })
        .order("id", { ascending: false })
        .range(de, ate);
      filterEntries.forEach(([key, value]) => {
        // Lista de valores (ex.: vários status) vira `in`; valor simples, igualdade.
        query = Array.isArray(value) ? query.in(key, value.slice(0, 100)) : query.eq(key, value as string);
      });
      return query;
    });

    if (data.length === 0) {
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
    const csvContent = [
      pedidas.join(","),
      ...data.map((row) =>
        pedidas.map((h) => {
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
        "Content-Disposition": `attachment; filename="${tableName}-export-${Date.now()}.csv"`,
        // O navegador só lê cabeçalho próprio quando ele é exposto.
        ...(cortado
          ? { "X-Export-Truncated": String(TETO_DE_LINHAS), "Access-Control-Expose-Headers": "X-Export-Truncated" }
          : {}),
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
