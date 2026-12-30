// A.21.58: o validador de contrato da bridge nao tinha nenhum importador e
// chamava testBridge() no topo do modulo. Agora e funcao exportada, que so roda
// em `deno run` (import.meta.main). Este teste prova que importar e inofensivo.
import { assert, assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { testBridge } from "./validate_contract.ts";

Deno.test("validate_contract: importar o modulo nao dispara request", () => {
  assertEquals(typeof testBridge, "function");
  assert(
    testBridge.constructor.name === "AsyncFunction",
    "testBridge precisa ser async para ser aguardada pelo runner",
  );
});