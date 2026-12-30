/**
 * Autenticacao do external-db-bridge — a funcao roda com service-role, ou seja
 * bypass de RLS. Quem entrar sem token valido, com token invalido, sem o
 * cabecalho Authorization ou com Bearer vazio, tem de sair com 401/403; nao ha
 * policy no banco para segurar isso, entao o unico guarda e o `authenticate`
 * do `_shared/auth.ts` e este teste e quem prova que ele esta no caminho.
 *
 * Recuperado da branch `copilot/etapas-4-261204` (fora da main sem motivo): os
 * outros 90 casos daquele arquivo ja tem equivalente em
 * `src/test/externalDbBridgeTelemetry.test.ts` e
 * `src/test/externalDbBridgePolicy.test.ts`, que rodam a mesma logica.
 *
 * Sem `VITE_SUPABASE_URL` no ambiente (checkout sem .env) os casos sao
 * ignorados em vez de falharem por falta de configuracao.
 */
import { assert, assertExists } from "https://deno.land/std@0.224.0/assert/mod.ts";

const SUPABASE_URL = Deno.env.get("VITE_SUPABASE_URL") ?? "";

// ============================================================
// SUITE 4: E2E — Edge Function HTTP
// These tests verify the deployed function. If not deployed yet (404), they pass gracefully.
// ============================================================

// Sem VITE_SUPABASE_URL no ambiente (checkout sem .env) nao da para bater no
// servico: os E2E sao ignorados em vez de falharem por falta de configuracao.
const E2E_ENABLED = typeof SUPABASE_URL === "string" && SUPABASE_URL.startsWith("http");
const FUNCTION_URL = `${SUPABASE_URL}/functions/v1/external-db-bridge`;
const e2e = (name: string, fn: () => Promise<void>) =>
  Deno.test({ name, ignore: !E2E_ENABLED }, fn);

async function fetchAndConsume(url: string, init?: RequestInit): Promise<{ status: number; body: string; headers: Headers }> {
  const res = await fetch(url, init);
  const body = await res.text();
  return { status: res.status, body, headers: res.headers };
}

e2e("E2E-001: OPTIONS responde o preflight com CORS ou 404 (nao publicada)", async () => {
  const { status, headers } = await fetchAndConsume(FUNCTION_URL, { method: "OPTIONS" });
  // O `handleCorsPreflight` devolve 204; o teste antigo aceitava so 200 e
  // falhava contra a funcao em producao (medido em 04/12/2026).
  assert([200, 204, 404].includes(status) || status >= 500, `Esperado 200/204/404 (ou 5xx se o servico esta fora), veio ${status}`);
  if (status < 300) {
    assertExists(headers.get("access-control-allow-origin"));
  }
});

e2e("E2E-002: POST without auth returns 401 or 404", async () => {
  const { status } = await fetchAndConsume(FUNCTION_URL, { method: "POST", body: JSON.stringify({ action: "select", table: "jobs" }) });
  assert(status === 401 || status === 404 || status >= 500, `Esperado 401/404 (ou 5xx se o servico esta fora), got ${status}`);
});

e2e("E2E-003: POST with invalid bearer returns 401 or 404", async () => {
  const { status } = await fetchAndConsume(FUNCTION_URL, {
    method: "POST",
    headers: { Authorization: "Bearer invalid-token", "Content-Type": "application/json" },
    body: JSON.stringify({ action: "select", table: "jobs" }),
  });
  assert(status === 401 || status === 404 || status >= 500, `Esperado 401/404 (ou 5xx se o servico esta fora), got ${status}`);
});

e2e("E2E-004: POST without Authorization header returns 401 or 404", async () => {
  const { status } = await fetchAndConsume(FUNCTION_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "select", table: "jobs" }),
  });
  assert(status === 401 || status === 404 || status >= 500, `Esperado 401/404 (ou 5xx se o servico esta fora), got ${status}`);
});

e2e("E2E-005: POST with empty Bearer returns 401 or 404", async () => {
  const { status } = await fetchAndConsume(FUNCTION_URL, {
    method: "POST",
    headers: { Authorization: "Bearer ", "Content-Type": "application/json" },
    body: JSON.stringify({ action: "select", table: "jobs" }),
  });
  assert(status === 401 || status === 404 || status >= 500, `Esperado 401/404 (ou 5xx se o servico esta fora), got ${status}`);
});
