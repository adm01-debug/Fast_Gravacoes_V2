import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { pickRateLimitRule } from "./rateLimit.ts";

function row(pattern: string, max: number, windowSeconds: number, is_active = true) {
  return { endpoint_pattern: pattern, max_requests: max, window_seconds: windowSeconds, is_active };
}

Deno.test("A.16.79 - regra exata do painel vence o default do codigo", () => {
  const r = pickRateLimitRule("check-login-lockout", [row("check-login-lockout", 4, 120)]);
  assertEquals(r, { max: 4, windowSeconds: 120, pattern: "check-login-lockout" });
});

Deno.test("A.16.79 - prefixo com curinga casa e perde para a regra exata", () => {
  const r = pickRateLimitRule("send-tpm-email", [
    row("send-*", 20, 60),
    row("send-tpm-email", 5, 300),
  ]);
  assertEquals(r, { max: 5, windowSeconds: 300, pattern: "send-tpm-email" });
});

Deno.test("A.16.79 - coringa global e regra inativa/invalida sao ignoradas", () => {
  assertEquals(pickRateLimitRule("qualquer", [row("*", 1000, 1)]), null);
  assertEquals(pickRateLimitRule("qualquer", [row("/api/*", 1000, 1)]), null);
  assertEquals(
    pickRateLimitRule("x-fn", [row("x-fn", 9, 60, false), row("x-fn", 0, 0)]),
    null,
  );
});

Deno.test("A.16.79 - lista vazia ou nula nao altera o limite", () => {
  assertEquals(pickRateLimitRule("x-fn", []), null);
  assertEquals(pickRateLimitRule("x-fn", null), null);
  assertEquals(pickRateLimitRule("x-fn", undefined), null);
});
