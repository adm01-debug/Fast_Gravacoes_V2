import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  aprovacaoNaPrimeiraVez,
  chavePromo360Valida,
  type ConferenciaDoManuseio,
  isoBrasil,
  janelaDoMes,
  lerDataDeEstreia,
  montarRespostaIndicadores360,
} from "./indicadores360.ts";

const CHAVE = "k".repeat(40);

function conferencia(over: Partial<ConferenciaDoManuseio> = {}): ConferenciaDoManuseio {
  return {
    received_quantity: 100,
    approved_quantity: 100,
    lost_pieces: 0,
    parent_job_id: null,
    ...over,
  };
}

Deno.test("chave do Promo 360: so a chave exata entra", () => {
  assertEquals(chavePromo360Valida(CHAVE, CHAVE), true);
  assertEquals(chavePromo360Valida(`${CHAVE}x`, CHAVE), false);
  assertEquals(chavePromo360Valida("outra-chave-qualquer-com-mais-de-32-caracteres", CHAVE), false);
  assertEquals(chavePromo360Valida(null, CHAVE), false);
  assertEquals(chavePromo360Valida("", CHAVE), false);
});

Deno.test("chave do Promo 360: sem segredo configurado, ou segredo curto, ninguem entra", () => {
  assertEquals(chavePromo360Valida(CHAVE, undefined), false);
  assertEquals(chavePromo360Valida("", ""), false);
  assertEquals(chavePromo360Valida("curta", "curta"), false);
});

Deno.test("data de estreia: so AAAA-MM-DD de um dia que existe", () => {
  assertEquals(lerDataDeEstreia("2027-01-05"), "2027-01-05");
  assertEquals(lerDataDeEstreia(" 2027-01-05 "), "2027-01-05");
  assertEquals(lerDataDeEstreia(undefined), null);
  assertEquals(lerDataDeEstreia(""), null);
  assertEquals(lerDataDeEstreia("05/01/2027"), null);
  assertEquals(lerDataDeEstreia("2027-02-30"), null);
  assertEquals(lerDataDeEstreia("2027-13-01"), null);
});

Deno.test("isoBrasil devolve a hora de Sao Paulo com o fuso", () => {
  assertEquals(isoBrasil(new Date("2026-12-23T19:20:00Z")), "2026-12-23T16:20:00-03:00");
  // 01:30 UTC ainda e a noite do dia anterior em Sao Paulo.
  assertEquals(isoBrasil(new Date("2027-01-01T01:30:00Z")), "2026-12-31T22:30:00-03:00");
});

Deno.test("janela do mes: mes corrente inteiro quando a estreia e anterior", () => {
  const janela = janelaDoMes(new Date("2027-02-10T15:00:00Z"), "2027-01-05")!;
  assertEquals(janela.inicio, "2027-02-01");
  assertEquals(janela.fim, "2027-02-28");
  assertEquals(janela.inicioInstante.toISOString(), "2027-02-01T03:00:00.000Z");
});

Deno.test("janela do mes: nada antes da data de estreia entra na conta", () => {
  const janela = janelaDoMes(new Date("2027-01-20T15:00:00Z"), "2027-01-05")!;
  assertEquals(janela.inicio, "2027-01-05");
  assertEquals(janela.fim, "2027-01-31");
  assertEquals(janela.inicioInstante.toISOString(), "2027-01-05T03:00:00.000Z");
});

Deno.test("janela do mes: o mes e o de Sao Paulo, nao o do relogio UTC", () => {
  // 01:00 UTC de 1/fev ainda e 31/jan (22:00) em Sao Paulo.
  const janela = janelaDoMes(new Date("2027-02-01T01:00:00Z"), "2026-12-01")!;
  assertEquals(janela.inicio, "2027-01-01");
  assertEquals(janela.fim, "2027-01-31");
});

Deno.test("janela do mes: estreia no futuro nao abre janela; no proprio dia, abre", () => {
  assertEquals(janelaDoMes(new Date("2027-01-04T15:00:00Z"), "2027-01-05"), null);
  assertEquals(janelaDoMes(new Date("2027-01-05T15:00:00Z"), "2027-01-05")?.inicio, "2027-01-05");
});

Deno.test("aprovacao na primeira vez: aprovadas sobre gravadas, com uma casa", () => {
  const resultado = aprovacaoNaPrimeiraVez([
    conferencia({ received_quantity: 100, approved_quantity: 95 }),
    conferencia({ received_quantity: 200, approved_quantity: 200 }),
  ]);
  assertEquals(resultado, { valor: 98.3, n_amostra: 300 });
});

Deno.test("aprovacao na primeira vez: peca perdida na gravacao conta como gravada e nao aprovada", () => {
  const resultado = aprovacaoNaPrimeiraVez([
    conferencia({ received_quantity: 90, approved_quantity: 90, lost_pieces: 10 }),
  ]);
  assertEquals(resultado, { valor: 90, n_amostra: 100 });
});

Deno.test("aprovacao na primeira vez: ordem de retrabalho fica fora (peca retocada nao e 'de primeira')", () => {
  const resultado = aprovacaoNaPrimeiraVez([
    conferencia({ received_quantity: 100, approved_quantity: 80 }),
    conferencia({ received_quantity: 20, approved_quantity: 20, parent_job_id: "ordem-original" }),
  ]);
  assertEquals(resultado, { valor: 80, n_amostra: 100 });
});

Deno.test("aprovacao na primeira vez: zero medido sai como zero; sem peca gravada nao sai nada", () => {
  assertEquals(
    aprovacaoNaPrimeiraVez([conferencia({ received_quantity: 50, approved_quantity: 0 })]),
    { valor: 0, n_amostra: 50 },
  );
  assertEquals(aprovacaoNaPrimeiraVez([]), null);
  assertEquals(
    aprovacaoNaPrimeiraVez([conferencia({ received_quantity: 0, approved_quantity: 0 })]),
    null,
  );
  assertEquals(
    aprovacaoNaPrimeiraVez([conferencia({ parent_job_id: "ordem-original" })]),
    null,
  );
});

Deno.test("aprovacao na primeira vez: quantidade invalida nao vira numero inventado", () => {
  const resultado = aprovacaoNaPrimeiraVez([
    conferencia({ received_quantity: 100, approved_quantity: 150 }),
    conferencia({ received_quantity: null, approved_quantity: null, lost_pieces: null }),
  ]);
  assertEquals(resultado, { valor: 100, n_amostra: 100 });
});

Deno.test("resposta segue o contrato e so envia o que o Fast calcula", () => {
  const agora = new Date("2027-01-20T15:00:00Z");
  const resposta = montarRespostaIndicadores360({
    agora,
    sinalDeVida: new Date("2027-01-20T15:00:01Z"),
    dataDeEstreia: "2027-01-05",
    janela: janelaDoMes(agora, "2027-01-05"),
    conferencias: [conferencia({ received_quantity: 100, approved_quantity: 97 })],
    origemDoApp: "https://fast.exemplo",
  });

  assertEquals(resposta, {
    contrato_versao: "1",
    fonte: "fast",
    gerado_em: "2027-01-20T12:00:00-03:00",
    sinal_de_vida: "2027-01-20T12:00:01-03:00",
    data_de_estreia: "2027-01-05",
    // O total (sem setor) vem primeiro; o painel so aplica o item com setor depois do cadastro do DP.
    itens: [
      {
        codigo: "P07.E.04",
        recorte: { empresa: null, setor: null, pessoa: null, cliente: null, ramo: null, produto: null },
        periodo: { tipo: "mes", inicio: "2027-01-05", fim: "2027-01-31" },
        valor: 97,
        unidade: "%",
        n_amostra: 100,
        referencia_abrir: "https://fast.exemplo/packaging",
      },
      {
        codigo: "P07.E.04",
        recorte: { empresa: null, setor: "gravacao", pessoa: null, cliente: null, ramo: null, produto: null },
        periodo: { tipo: "mes", inicio: "2027-01-05", fim: "2027-01-31" },
        valor: 97,
        unidade: "%",
        n_amostra: 100,
        referencia_abrir: "https://fast.exemplo/packaging",
      },
    ],
  });
});

Deno.test("resposta: sem dado o item e omitido, e o sinal de vida continua andando", () => {
  const agora = new Date("2027-01-20T15:00:00Z");
  const resposta = montarRespostaIndicadores360({
    agora,
    sinalDeVida: agora,
    dataDeEstreia: "2027-01-05",
    janela: janelaDoMes(agora, "2027-01-05"),
    conferencias: [],
    origemDoApp: "https://fast.exemplo",
  });
  assertEquals(resposta.itens, []);
  assertEquals(resposta.sinal_de_vida, "2027-01-20T12:00:00-03:00");
});

Deno.test("resposta: antes da estreia nenhum indicador sai, mesmo com dado na base", () => {
  const agora = new Date("2027-01-04T15:00:00Z");
  const resposta = montarRespostaIndicadores360({
    agora,
    sinalDeVida: agora,
    dataDeEstreia: "2027-01-05",
    janela: janelaDoMes(agora, "2027-01-05"),
    conferencias: [conferencia()],
    origemDoApp: "https://fast.exemplo",
  });
  assertEquals(resposta.itens, []);
  assertEquals(resposta.data_de_estreia, "2027-01-05");
});
