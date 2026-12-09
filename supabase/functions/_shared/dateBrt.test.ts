import { assertEquals } from "https://deno.land/std@0.224.0/testing/asserts.ts";
import {
  dataBrasilHoje,
  deslocamentoBrasil,
  intervaloRankingBrasil,
  inicioDoDiaBrasil,
} from "./dateBrt.ts";

// 02:00Z de 08/12 é 23:00 de 07/12 em São Paulo: exatamente a faixa em que
// toISOString() já devolvia o dia seguinte.
const NOITE_BRT = new Date("2026-12-08T02:00:00Z");

Deno.test("dataBrasilHoje: 23h em São Paulo continua sendo o mesmo dia", () => {
  assertEquals(dataBrasilHoje(NOITE_BRT), "2026-12-07");
  assertEquals(dataBrasilHoje(new Date("2026-12-08T12:00:00Z")), "2026-12-08");
});

Deno.test("deslocamentoBrasil: -03:00 o ano inteiro", () => {
  assertEquals(deslocamentoBrasil(new Date("2026-01-15T12:00:00Z")), "-03:00");
  assertEquals(deslocamentoBrasil(NOITE_BRT), "-03:00");
  assertEquals(inicioDoDiaBrasil("2026-12-07", NOITE_BRT).toISOString(), "2026-12-07T03:00:00.000Z");
});

Deno.test("intervaloRankingBrasil: dia de negócio começa às 03:00Z", () => {
  const { inicio, fim } = intervaloRankingBrasil("daily", NOITE_BRT);
  assertEquals(inicio.toISOString(), "2026-12-07T03:00:00.000Z");
  assertEquals(fim.toISOString(), "2026-12-08T03:00:00.000Z");
});

Deno.test("intervaloRankingBrasil: semana começa na segunda-feira", () => {
  const { inicio, fim } = intervaloRankingBrasil("weekly", NOITE_BRT);
  assertEquals(inicio.getUTCDay(), 1);
  assertEquals(fim.getTime() - inicio.getTime(), 7 * 24 * 60 * 60 * 1000);
  // 07/12/2026 é segunda, então a semana de 23h é a que começa nela mesma.
  assertEquals(inicio.toISOString(), "2026-12-07T03:00:00.000Z");
});

Deno.test("intervaloRankingBrasil: mes fechado na virada do ano", () => {
  const { inicio, fim } = intervaloRankingBrasil("monthly", new Date("2026-12-31T15:00:00Z"));
  assertEquals(inicio.toISOString(), "2026-12-01T03:00:00.000Z");
  assertEquals(fim.toISOString(), "2027-01-01T03:00:00.000Z");
});
