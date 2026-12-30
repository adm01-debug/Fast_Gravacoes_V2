import { assertEquals, assertNotEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";

import { requestIdDoAlerta } from "./index.ts";

// A #813 suprimia alertas: a chave era (execucao + parametro), entao o segundo
// alerta do mesmo parametro na mesma execucao voltava como `duplicate` no Zapp
// e sumia em silencio. A chave agora e a linha do alerta.
Deno.test("request_id: dois alertas do mesmo parametro na mesma execucao nao colidem", () => {
  const base = {
    execution_id: "exec-1",
    parameter_name: "Temperatura",
    created_at: "2026-12-15T10:00:00.000Z",
  };
  const primeiro = requestIdDoAlerta({ ...base, id: "alerta-1" });
  const segundo = requestIdDoAlerta({ ...base, id: "alerta-2" });
  assertNotEquals(primeiro, segundo);
  assertEquals(primeiro, "risco-perda-alerta-1");
  assertEquals(segundo, "risco-perda-alerta-2");
});

Deno.test("request_id: o mesmo alerta repetido pelo webhook mantem a chave", () => {
  const alerta = {
    id: "alerta-1",
    execution_id: "exec-1",
    parameter_name: "Temperatura",
    created_at: "2026-12-15T10:00:00.000Z",
  };
  assertEquals(requestIdDoAlerta(alerta), requestIdDoAlerta({ ...alerta }));
});

Deno.test("request_id: payload sem id usa a assinatura completa, com horario", () => {
  const primeiro = requestIdDoAlerta({
    execution_id: "exec-1",
    parameter_name: "Temperatura",
    created_at: "2026-12-15T10:00:00.000Z",
  });
  const segundo = requestIdDoAlerta({
    execution_id: "exec-1",
    parameter_name: "Temperatura",
    created_at: "2026-12-15T10:05:00.000Z",
  });
  assertNotEquals(primeiro, segundo);
  assertEquals(primeiro, "risco-perda-exec-1-Temperatura-2026-12-15T10:00:00.000Z");
});

Deno.test("request_id: campos vazios nao geram chave ambigua", () => {
  assertEquals(requestIdDoAlerta({ id: "   ", created_at: null }), "risco-perda-sem-execucao-parametro-");
});
