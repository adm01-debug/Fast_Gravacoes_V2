import { createClient } from "npm:@supabase/supabase-js@2.120.0";
import { getCorsHeaders, handleCorsPreflight } from "../_shared/cors.ts";
import { requireUserOrCronSecret } from "../_shared/cronAuth.ts";
import { validarCorpoDeTelemetria } from "../_shared/queryTelemetryRules.ts";
import {
  campo as campoInvalido,
  resolverVersaoDeContrato,
  respostaDeContratoInvalido,
  respostaDeJsonInvalido,
  respostaDeVersaoNaoSuportada,
} from "../_shared/contractError.ts";
import { checkRateLimit } from "../_shared/rateLimit.ts";
import { decidirAcessoPorVinculo, decidirCorpo, TELEMETRIA_JANELA_SEGUNDOS, TELEMETRIA_MAX_POR_JANELA } from "./acesso.ts";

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
 *
 * A.20.40: a sessao sozinha nao bastava — usuario desativado (nenhum vinculo
 * ativo em user_roles) ainda escrevia na trilha, e nao havia teto de volume.
 * Agora exige vinculo ativo e aplica checkRateLimit por usuario.
 */
export async function handler(req: Request): Promise<Response> {
  const cors = getCorsHeaders(req);
  if (req.method === "OPTIONS") return handleCorsPreflight(req) ?? new Response(null, { status: 204, headers: cors });

  const unauthorized = await requireUserOrCronSecret(req, {
    supabaseUrl: Deno.env.get("SUPABASE_URL")!,
    supabaseAnonKey: Deno.env.get("SUPABASE_ANON_KEY")!,
    corsHeaders: cors,
  });
  if (unauthorized) return unauthorized;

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

  // A.20.40: sessao valida nao basta. Quem foi desativado (nenhum vinculo com
  // is_active em user_roles) perde o acesso ao app e tambem a escrita na
  // trilha. Sem o JWT do usuario (chamada de cron) a checagem nao se aplica.
  if (userId) {
    const { data: vinculo, error: vinculoError } = await supabase
      .from("user_roles")
      .select("id")
      .eq("user_id", userId)
      .eq("is_active", true)
      .limit(1)
      .maybeSingle();
    const decisao = decidirAcessoPorVinculo(vinculo, vinculoError);
    if (!decisao.permitido) {
      console.error("[query-telemetry] acesso negado:", decisao.motivo, vinculoError?.message ?? "");
      return new Response(JSON.stringify({ error: decisao.erro }), {
        status: decisao.status,
        headers: { ...cors, "Content-Type": "application/json" },
      });
    }

    // Teto de volume: 60 linhas por minuto por usuario (1/s). O painel mostra
    // tendencia; acima disso vira ruido e serve de enchimento da trilha.
    const rateLimited = await checkRateLimit(supabase, {
      endpoint: "query-telemetry",
      identity: { userId },
      max: TELEMETRIA_MAX_POR_JANELA,
      windowSeconds: TELEMETRIA_JANELA_SEGUNDOS,
      corsHeaders: cors,
    });
    if (rateLimited) return rateLimited;
  }

<<<<<<< HEAD
  const body = await req.json().catch(() => null);
  const decisao = decidirCorpo(body, userId, validarCorpoDeTelemetria);
  if (decisao.status === 400) {
    return new Response(JSON.stringify({ error: decisao.erro }), {
      status: 400,
      headers: { ...cors, "Content-Type": "application/json" },
=======
  // `validarCorpoDeTelemetria` continua sem zod (o mesmo arquivo entra no bundle
  // do navegador), mas a RESPOSTA agora e a do formato unico: v1 por padrao
  // (400 + `{error}`, que e o que o instrumentador ja recebia) e v2 por
  // `x-contract-version: 2` (422 + `{ok:false, error:{code,message,fields}}`).
  const versao = resolverVersaoDeContrato(req);
  if (versao.versao === null) {
    return respostaDeVersaoNaoSuportada(versao.valorRecebido, { corsHeaders: cors });
  }
  const ctxContrato = { corsHeaders: cors, contractVersion: versao.versao };

  const bruto = await req.text();
  let body: unknown = null;
  if (bruto.trim() !== "") {
    try {
      body = JSON.parse(bruto);
    } catch {
      return respostaDeJsonInvalido(ctxContrato, "corpo invalido");
    }
  }

  const validacao = validarCorpoDeTelemetria(body);
  if (!validacao.ok || !validacao.valor) {
    const mensagem = validacao.erro ?? "corpo invalido";
    return respostaDeContratoInvalido({
      campos: [campoInvalido(validacao.campo ?? "body", "invalid", mensagem)],
      ctx: ctxContrato,
      mensagemLegada: mensagem,
>>>>>>> origin/claude/chore-auditoria-ui-medida-261226-0250
    });
  }

  const registro = decisao.registro;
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
}

// So sobe o servidor quando este arquivo e o entrypoint: o teste de contrato
// importa o modulo e nao pode abrir porta.
if (import.meta.main) {
  Deno.serve(handler);
}
