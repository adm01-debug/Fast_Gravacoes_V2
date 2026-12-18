import { describe, expect, it } from "vitest";

import { formatarMoeda, formatarNumero } from "./format";

// Intl usa espaco nao separavel depois do simbolo da moeda (U+00A0).
const semNbsp = (v: string) => v.replace(/\u00a0/g, " ");

describe("formatarMoeda", () => {
  it("usa separador de milhar e virgula decimal do pt-BR", () => {
    expect(semNbsp(formatarMoeda(1234.5))).toBe("R$ 1.234,50");
    expect(semNbsp(formatarMoeda(0.9))).toBe("R$ 0,90");
  });

  it("respeita o numero de casas pedido", () => {
    expect(semNbsp(formatarMoeda(0.1234, { casasDecimais: 4 }))).toBe("R$ 0,1234");
    expect(semNbsp(formatarMoeda(1234.56, { casasDecimais: 0 }))).toBe("R$ 1.235");
  });

  it("nao quebra com valor ausente", () => {
    expect(semNbsp(formatarMoeda(undefined))).toBe("R$ 0,00");
    expect(semNbsp(formatarMoeda(null))).toBe("R$ 0,00");
    expect(semNbsp(formatarMoeda(Number.NaN))).toBe("R$ 0,00");
  });
});

describe("formatarNumero", () => {
  it("usa a virgula decimal do pt-BR", () => {
    expect(formatarNumero(1234.5678, 1)).toBe("1.234,6");
    expect(formatarNumero(42)).toBe("42");
  });
});
