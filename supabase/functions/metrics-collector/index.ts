// Só cron: chamada servidor a servidor (pg_cron, com o CRON_SECRET). Não há
// navegador, logo não há preflight nem cabeçalho CORS a devolver.
import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "npm:@supabase/supabase-js@2.120.0";
import { requireCronSecret } from "../_shared/cronAuth.ts";
import { startOfOperationalDayUtc } from "../_shared/operationalDay.ts";

serve(async (req) => {
  const unauthorized = requireCronSecret(req, { failClosed: true });
  if (unauthorized) return unauthorized;

  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""
    );

    // Limites do dia no fuso operacional (America/Sao_Paulo) convertidos para
    // UTC. O runtime da edge function roda em UTC: meia-noite calculada com
    // setHours() viraria as 21h de Brasilia e a coleta descartaria a producao
    // da noite.
    const todayStartISO = startOfOperationalDayUtc(new Date()).toISOString();
    const metrics: Record<string, unknown> = {};

    // Jobs metrics
    const { count: totalJobs } = await supabase.from("jobs").select("*", { count: "exact", head: true });
    const { count: activeJobs } = await supabase.from("jobs").select("*", { count: "exact", head: true }).eq("status", "production");
    const { count: completedToday } = await supabase
      .from("jobs")
      .select("*", { count: "exact", head: true })
      .eq("status", "finished")
      .gte("actual_end_time", todayStartISO);

    metrics.jobs = { total: totalJobs, active: activeJobs, completedToday };

    // Operators metrics. The profiles table has no "status" column, so an
    // operator is considered "active" when they scanned a job today. Distinct
    // count is done in SQL (RPC) to avoid the PostgREST row cap undercounting.
    // O total sai de `user_roles` (role = operator), nao de `profiles`: remover
    // um operador apaga a linha de papel mas mantem o perfil, entao contar
    // perfis incluiria operadores removidos (14 perfis x 11 operadores reais).
    const { count: totalOperators } = await supabase
      .from("user_roles")
      .select("*", { count: "exact", head: true })
      .eq("role", "operator");
    const { data: activeOperatorsRpc, error: activeOperatorsError } = await supabase.rpc("count_active_operators_since", { p_since: todayStartISO });
    if (activeOperatorsError) {
      console.error("metrics-collector: count_active_operators_since failed:", activeOperatorsError.message);
    }
    // null (unknown) on failure — never persist a fake 0 that looks like real data.
    const activeOperators = activeOperatorsError ? null : Number(activeOperatorsRpc ?? 0);

    metrics.operators = { total: totalOperators, active: activeOperators };

    // Machines metrics. The machines table has no "status" column, so a machine
    // is considered "running" when it currently has a job in production.
    const { count: totalMachines } = await supabase
      .from("machines")
      .select("*", { count: "exact", head: true })
      .eq("is_active", true);
    const { data: runningMachinesRpc, error: runningMachinesError } = await supabase.rpc("count_running_machines");
    if (runningMachinesError) {
      console.error("metrics-collector: count_running_machines failed:", runningMachinesError.message);
    }
    const runningMachines = runningMachinesError ? null : Number(runningMachinesRpc ?? 0);

    metrics.machines = { total: totalMachines, running: runningMachines };

    // Store metrics
    // A.9.85: o insert nao checava erro e a funcao respondia success:true mesmo
    // sem gravar nada -- o painel dizia "coletado" com a serie vazia. Agora a
    // falha de gravacao sobe como 500 com o motivo.
    const { error: insertError } = await supabase.from("system_metrics").insert({
      collected_at: new Date().toISOString(),
      metrics,
    });

    if (insertError) {
      console.error("metrics-collector: system_metrics insert failed:", insertError.message);
      return new Response(
        JSON.stringify({ success: false, error: "Falha ao gravar a coleta", detail: insertError.message }),
        { status: 500, headers: { "Content-Type": "application/json" } },
      );
    }

    return new Response(JSON.stringify({ success: true, metrics }), {
      headers: { "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error('Metrics collector error:', error instanceof Error ? error.message : String(error));
    return new Response(JSON.stringify({ error: 'Internal server error' }), { status: 500 });
  }
});
