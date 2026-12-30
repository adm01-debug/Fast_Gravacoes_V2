import { createClient } from "npm:@supabase/supabase-js@2.119.0";
import { getCorsHeaders, handleCorsPreflight } from "../_shared/cors.ts";
import { requireUserOrCronSecret } from "../_shared/cronAuth.ts";
import { validarCorpoDeTelemetria } from "../_shared/queryTelemetryRules.ts";

/**
 * Escritora da trilha `query_telemetry`.
 *
 * Por que existe: a migration BD-12 (etapas 218..223) tirou a policy de INSERT
 * do navegador nas 6 tabelas de trilha — correto, para ninguem forjar rastro —
 * mas deixou `query_telemetry` sem nenhum caminho de escrita do app: a tabela
 * ficou em 0 linhas e o painel de telemetria (AdminTelemetriaPage) lia o vazio.
 * Esta funcao e o caminho legitimo: exige sessao da Promo (ou segredo de cron),
 * valida o corpo, recalcula a severidade no servidor e grava com service_role,
 * vinculando `user_id` a identidade do JWT quando existe.
 */
Deno.serve(async (req): Promise<Response> => {
  const cors = getCorsHeaders(req);
  if (req.method === "OPTIONS") return handleCorsPreflight(req) ?? new Response(null, { status: 204, headers: cors });

  const unauthorized = await requireUserOrCronSecret(req, {
    supabaseUrl: Deno.env.get("SUPABASE_URL")!,
    supabaseAnonKey: Deno.env.get("SUPABASE_ANON_KEY")!,
    corsHeaders: cors,
  });
  if (unauthorized) return unauthorized;

  const body = await req.json().catch(() => null);
  const validacao = validarCorpoDeTelemetria(body);
  if (!validacao.ok || !validacao.valor) {
    return new Response(JSON.stringify({ error: validacao.erro ?? "corpo invalido" }), {
      status: 400,
      headers: { ...cors, "Content-Type": "application/json" },
    });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const supabase = createClient(supabaseUrl, serviceRoleKey);

  // Vincula a linha ao usuario do JWT: o cliente nunca escolhe o `user_id`.
  let userId: string | null = null;
  const authHeader = req.headers.get("authorization");
  if (authHeader?.startsWith("Bearer ")) {
    const userClient = createClient(supabaseUrl, Deno.env.get("SUPABASE_ANON_KEY")!);
    const { data: { user } } = await userClient.auth.getUser(authHeader.slice(7));
    if (user) userId = user.id;
  }

  const registro = { ...validacao.valor, user_id: userId };
  const { error } = await supabase.from("query_telemetry").insert(registro);
  if (error) {
    console.error("[query-telemetry] insert falhou:", error.message);
    return new Response(JSON.stringify({ error: "Falha ao registrar telemetria" }), {
      status: 500,
      headers: { ...cors, "Content-Type": "application/json" },
    });
  }

  return new Response(JSON.stringify({ registered: true, severity: registro.severity }), {
    status: 202,
    headers: { ...cors, "Content-Type": "application/json" },
  });
});
