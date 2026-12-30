import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { assertMethod } from "./http.ts";

const CORS = { "Access-Control-Allow-Origin": "https://exemplo.test" };
const pedido = (method: string) => new Request("https://edge.test/fn", { method });

Deno.test("assertMethod: método permitido segue sem resposta", () => {
  assertEquals(assertMethod(pedido("POST"), ["POST"], CORS), null);
});

Deno.test("assertMethod: método fora da lista devolve 405 com Allow, CORS e {error}", async () => {
  const res = assertMethod(pedido("GET"), ["POST"], CORS)!;
  assertEquals(res.status, 405);
  assertEquals(res.headers.get("Allow"), "POST");
  assertEquals(res.headers.get("Access-Control-Allow-Origin"), "https://exemplo.test");
  assertEquals(res.headers.get("Content-Type"), "application/json");
  assertEquals(await res.json(), { error: "Método não permitido" });
});

Deno.test("assertMethod: Allow lista todos os métodos aceitos", () => {
  const res = assertMethod(pedido("DELETE"), ["GET", "POST"], CORS)!;
  assertEquals(res.headers.get("Allow"), "GET, POST");
});
