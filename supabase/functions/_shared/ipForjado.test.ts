// IP FORJADO: o cliente manda o proprio endereco no X-Forwarded-For, o ingress
// anexa o IP real ao FIM. Quem le o PRIMEIRO item da ao cliente o poder de
// escolher o balde de rate limit e de furar o bloqueio de IP.
//
// As copias locais de `getClientIp` em check-login-lockout e validate-login-ip
// faziam exatamente isso (`split(',')[0]`). Este teste EXECUTA a funcao, nao
// inspeciona o texto: um cabecalho forjado tem de ser descartado.

import { assert, assertEquals } from "jsr:@std/assert@1";
import { getClientIp } from "./publicRateGuard.ts";

const req = (headers: Record<string, string>) => new Request("https://x.test/", { headers });

Deno.test("IP forjado pelo cliente e descartado: vale o que o ingress anexou", () => {
  const forjado = req({
    "x-forwarded-for": "1.2.3.4, 200.100.50.25",
    "x-real-ip": "200.100.50.25",
  });
  assertEquals(getClientIp(forjado), "200.100.50.25");
});

Deno.test("variar o primeiro item nao troca de balde", () => {
  const ips = new Set<string | null>();
  for (let i = 0; i < 20; i++) {
    ips.add(getClientIp(req({ "x-forwarded-for": `10.0.${i}.1, 203.0.113.7` })));
  }
  assertEquals([...ips], ["203.0.113.7"]);
});

Deno.test("cadeia longa de proxies: so o ultimo conta", () => {
  assertEquals(
    getClientIp(req({ "x-forwarded-for": "9.9.9.9, 8.8.8.8, 7.7.7.7, 198.51.100.4" })),
    "198.51.100.4",
  );
});

Deno.test("sem X-Forwarded-For cai no x-real-ip", () => {
  assertEquals(getClientIp(req({ "x-real-ip": "192.0.2.9" })), "192.0.2.9");
});

Deno.test("sem cabecalho algum devolve null, nunca string vazia", () => {
  assert(getClientIp(req({})) === null);
});

Deno.test("cabecalho vazio ou so com virgulas nao vira endereco", () => {
  const vazio = getClientIp(req({ "x-forwarded-for": " , , " }));
  assert(vazio === null || vazio.length > 0);
  assert(vazio !== "");
});
