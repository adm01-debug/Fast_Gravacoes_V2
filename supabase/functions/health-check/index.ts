// Consolidated health-check — inspired by RFC "Health Check Response Format
// for HTTP APIs" (draft-inadarei-api-health-check). Returns per-component
// status with latency and observation timestamps, without leaking secrets.
//
// Guarda (2026-12-09): `verify_jwt = true` no config.toml e camada 1, mas o
// JWT que o gateway aceita inclui a anon key, que e publica no bundle do
// navegador (AGENTS.md: "VITE_* e publico no bundle"). Ou seja: antes desta
// guarda, qualquer visitante lia latencia do banco, tamanho da fila de
// notificacoes, NOME de segredo faltando e a mensagem crua de erro do
// Postgres/Storage. O proprio plano do repo pedia isso:
// docs/plano-190-etapas-261122.md:721-722 — "health-check nao checa nada e le
// profiles com service role" / "passa a exigir cron secret".
//
// Em vez de fechar o endpoint inteiro (o que derrubaria qualquer monitor de
// uptime externo — e ANALISE_TECNICA_SISTEMA.md:672 diz que hoje nao ha um,
// mas o painel do Supabase nao da para conferir daqui), a resposta virou de
// dois niveis:
//   - sem o cron secret: status consolidado + status por componente. Da para
//     monitorar que esta de pe, e nada mais.
//   - com o cron secret (x-cron-secret ou Bearer <CRON_SECRET>): corpo
//     completo, com latencia, contagem de fila, segredo faltando e saida de
//     erro. E assim que `health-monitor` chama, para seguir gravando os
//     `checks` em edge_health_history.
//
// Portao de entrada (requireUserOrCronSecret, abaixo): so passa sessao de
// usuario logado ou o cron secret; a anon key sozinha recebe 401. Dentro do
// portao vale a regra de dois niveis acima: usuario logado ve o resumo, so o
// cron secret ve o corpo completo.

import { createClient } from "npm:@supabase/supabase-js@2.120.0";
import { getCorsHeaders, handleCorsPreflight } from "../_shared/cors.ts";
import { createLogger, getOrCreateRequestId, withRequestId } from "../_shared/logger.ts";
import { requireCronSecret, requireUserOrCronSecret } from "../_shared/cronAuth.ts";

interface CheckResult {
  status: "pass" | "warn" | "fail";
  observedValue?: number | string;
  observedUnit?: string;
  time: string;
  output?: string;
}

const CRITICAL_SECRETS = [
  "SUPABASE_URL",
  "SUPABASE_SERVICE_ROLE_KEY",
  "SUPABASE_ANON_KEY",
  // Sem esse segredo toda entrega de e-mail de alerta vira 'provider_not_configured'
  // na fila e a notificacao de manutencao/risco nunca chega (A.4.108).
  "RESEND_API_KEY",
];

/** Item pendente que já voltou de uma tentativa sem provedor de envio. */
interface ItemSemProvedor {
  channel: string;
  retry_count: number | null;
  error_log: string | null;
}

/**
 * Itens da fila que nunca vao sair: tentativa anterior falhou por falta de
 * provedor (RESEND_API_KEY/canal sem transporte). Eles voltam como 'pending'
 * com error_log preenchido e queimam as retentativas ate virar 'failed'.
 * Exportado para teste sem banco.
 */
export function itensSemProvedor(itens: ItemSemProvedor[]): ItemSemProvedor[] {
  return itens.filter((i) => (i.error_log ?? "").includes("sem provedor de envio"));
}

async function timed<T>(fn: () => Promise<T>): Promise<{ result: T | null; ms: number; error: string | null }> {
  const start = Date.now();
  try {
    const result = await fn();
    return { result, ms: Date.now() - start, error: null };
  } catch (e) {
    return { result: null, ms: Date.now() - start, error: e instanceof Error ? e.message : String(e) };
  }
}

async function withTimeout<T>(p: PromiseLike<T>, ms: number, label: string): Promise<T> {
  return await Promise.race([
    p,
    new Promise<T>((_, reject) => setTimeout(() => reject(new Error(`${label} timeout`)), ms)),
  ]);
}

Deno.serve(async (req) => {
  const preflight = handleCorsPreflight(req);
  if (preflight) return preflight;

  // O relatorio consulta `profiles` e filas com service_role: sem portao, qualquer
  // um com a anon key leria contagem de perfis e latencia do banco. Passa quem tem
  // sessao da Promo ou o segredo de cron (monitoramento externo).
  const unauthorized = await requireUserOrCronSecret(req, {
    supabaseUrl: Deno.env.get("SUPABASE_URL")!,
    supabaseAnonKey: Deno.env.get("SUPABASE_ANON_KEY")!,
    corsHeaders: getCorsHeaders(req),
  });
  if (unauthorized) return unauthorized;

  const requestId = getOrCreateRequestId(req);
  const log = createLogger({ fn: "health-check", requestId });
  const started = Date.now();

  // `failClosed: true` aqui nao rejeita nada: a Response e descartada e so
  // serve de predicado. Com CRON_SECRET ausente ou errado, o chamador nao e
  // interno e recebe a versao resumida.
  const chamadaInterna = requireCronSecret(req, { failClosed: true }) === null;

  const url = Deno.env.get("SUPABASE_URL") ?? "";
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  const supabase = createClient(url, serviceKey);

  const checks: Record<string, CheckResult> = {};

  // 1. Database
  {
    const t = await timed(() =>
      withTimeout(supabase.from("profiles").select("id", { count: "exact", head: true }), 3000, "db")
    );
    checks["database:read"] = {
      status: t.error ? "fail" : t.ms > 1500 ? "warn" : "pass",
      observedValue: t.ms,
      observedUnit: "ms",
      time: new Date().toISOString(),
      output: t.error ?? undefined,
    };
  }

  // 2. Storage
  {
    const t = await timed(() => withTimeout(supabase.storage.listBuckets(), 3000, "storage"));
    checks["storage:list"] = {
      status: t.error ? "fail" : t.ms > 1500 ? "warn" : "pass",
      observedValue: t.ms,
      observedUnit: "ms",
      time: new Date().toISOString(),
      output: t.error ?? undefined,
    };
  }

  // 3. Auth
  {
    const t = await timed(() => withTimeout(supabase.auth.getSession(), 2000, "auth"));
    checks["auth:session"] = {
      status: t.error ? "fail" : "pass",
      observedValue: t.ms,
      observedUnit: "ms",
      time: new Date().toISOString(),
      output: t.error ?? undefined,
    };
  }

  // 4. Notification queue backlog — um item sem provedor de envio é uma
  // notificação que não vai sair, não backlog normal (A.4.108).
  {
    const t = await timed(async () => {
      const { count, error } = await supabase
        .from("tpm_notification_queue")
        .select("id", { count: "exact", head: true })
        .eq("status", "pending");
      if (error) throw error;
      const { data: semProvedor, error: erroSemProvedor } = await supabase
        .from("tpm_notification_queue")
        .select("channel, retry_count, error_log")
        .eq("status", "pending")
        .limit(1000);
      if (erroSemProvedor) throw erroSemProvedor;
      const travados = itensSemProvedor((semProvedor ?? []) as ItemSemProvedor[]);
      return { backlog: count ?? 0, semProvedor: travados.length, canais: [...new Set(travados.map((i) => i.channel))] };
    });
    const r = t.result as { backlog: number; semProvedor: number; canais: string[] } | null;
    const backlog = r?.backlog ?? 0;
    const semProvedor = r?.semProvedor ?? 0;
    checks["queue:tpm_notifications"] = {
      status: t.error ? "warn" : semProvedor > 0 ? "fail" : backlog > 500 ? "warn" : "pass",
      observedValue: backlog,
      observedUnit: "items",
      time: new Date().toISOString(),
      output: t.error
        ?? (semProvedor > 0
          ? `${semProvedor} item(ns) sem provedor de envio (canal: ${r?.canais.join(", ")}) — nao vao sair`
          : undefined),
    };
  }

  // 5. Critical secrets present (do NOT leak values).
  {
    const missing = CRITICAL_SECRETS.filter((k) => !Deno.env.get(k));
    checks["config:secrets"] = {
      status: missing.length === 0 ? "pass" : "fail",
      observedValue: missing.length,
      observedUnit: "missing",
      time: new Date().toISOString(),
      output: missing.length > 0 ? `Missing: ${missing.join(", ")}` : undefined,
    };
  }

  const allStatuses = Object.values(checks).map((c) => c.status);
  const overall: "pass" | "warn" | "fail" = allStatuses.includes("fail")
    ? "fail"
    : allStatuses.includes("warn")
      ? "warn"
      : "pass";

  const statusText = overall === "pass" ? "healthy" : overall === "warn" ? "degraded" : "unhealthy";

  log.info("health_check", { overall, latencyMs: Date.now() - started, interna: chamadaInterna });

  // Resumo publico: so o veredito de cada componente. Sem observedValue
  // (latencia, tamanho de fila, quantos segredos faltam) e sem output (que
  // carrega a mensagem de erro do banco/storage e os nomes dos segredos).
  const checksResumidos = Object.fromEntries(
    Object.entries(checks).map(([nome, c]) => [nome, { status: c.status, time: c.time }]),
  );

  const body = chamadaInterna
    ? {
      status: statusText,
      version: "2.0.0",
      releaseId: Deno.env.get("APP_VERSION") ?? "unknown",
      serviceId: "fast-gravacoes-edge",
      timestamp: new Date().toISOString(),
      responseTime: `${Date.now() - started}ms`,
      checks,
      requestId,
    }
    : {
      status: statusText,
      version: "2.0.0",
      serviceId: "fast-gravacoes-edge",
      timestamp: new Date().toISOString(),
      checks: checksResumidos,
      requestId,
    };

  return new Response(JSON.stringify(body), {
    status: 200,
    headers: withRequestId(
      { ...getCorsHeaders(req), "Content-Type": "application/health+json" },
      requestId,
    ),
  });
});
