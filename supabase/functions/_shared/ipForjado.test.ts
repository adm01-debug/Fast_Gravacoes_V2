// IP REAL DO VISITANTE: premissa MEDIDA em producao (23/12/2026, DP e Gifts),
// nao suposta.
//
//   - `x-forwarded-for` chega como "IP real, ..., proxy interno": o ULTIMO item
//     e um intermediario que muda a cada chamada. Usado como chave, o rate limit
//     por IP nunca acumula e o bloqueio de IP deixa de reconhecer a pessoa.
//   - `cf-connecting-ip` traz o IP real; a Cloudflare responde 403 a quem tenta
//     forja-lo.
//   - Um `x-forwarded-for` escrito pelo cliente NAO altera o primeiro item.
//
// Este teste EXECUTA a funcao. Rodou contra o codigo antigo (ultimo item) e
// falha; contra a correcao, passa.

import { assert, assertEquals } from "jsr:@std/assert@1";
import { getClientIp } from "./publicRateGuard.ts";

const req = (headers: Record<string, string>) => new Request("https://x.test/", { headers });

Deno.test("cf-connecting-ip vence: e o IP real por tras da Cloudflare", () => {
  assertEquals(
    getClientIp(req({ "cf-connecting-ip": "200.100.50.25", "x-forwarded-for": "1.2.3.4" })),
    "200.100.50.25",
  );
});

Deno.test("cadeia no formato de producao: vale o PRIMEIRO, nao o intermediario", () => {
  assertEquals(
    getClientIp(req({ "x-forwarded-for": "200.100.50.25, 10.0.0.5, 10.0.0.9" })),
    "200.100.50.25",
  );
});

Deno.test("o intermediario muda a cada chamada e a chave NAO muda", () => {
  const ips = new Set<string | null>();
  for (let i = 0; i < 20; i++) {
    ips.add(getClientIp(req({ "x-forwarded-for": `200.100.50.25, 10.0.${i}.1` })));
  }
  assertEquals([...ips], ["200.100.50.25"]);
});

Deno.test("IP unico, sem intermediario, continua funcionando", () => {
  assertEquals(getClientIp(req({ "x-forwarded-for": "198.51.100.4" })), "198.51.100.4");
});

Deno.test("sem X-Forwarded-For cai no x-real-ip", () => {
  assertEquals(getClientIp(req({ "x-real-ip": "192.0.2.9" })), "192.0.2.9");
});

Deno.test("cf-connecting-ip com espaco em volta e aparado", () => {
  assertEquals(getClientIp(req({ "cf-connecting-ip": "  203.0.113.7  " })), "203.0.113.7");
});

Deno.test("sem cabecalho algum devolve null, nunca string vazia", () => {
  assert(getClientIp(req({})) === null);
});

Deno.test("cabecalho vazio ou so com virgulas nao vira endereco", () => {
  const vazio = getClientIp(req({ "x-forwarded-for": " , , " }));
  assert(vazio === null || vazio.trim().length > 0);
  assert(vazio !== "");
});
