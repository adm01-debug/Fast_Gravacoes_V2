/**
 * A.18b.73: formatação pt-BR centralizada. Antes cada tela concatenava
 * "R$ " com toFixed(), o que ignora separador de milhar e vírgula decimal.
 */
const MOEDA_BRL = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

interface OpcoesMoeda {
  casasDecimais?: number;
}

export function formatarMoeda(valor: number | null | undefined, opcoes: OpcoesMoeda = {}): string {
  const numero = Number(valor ?? 0);
  if (!Number.isFinite(numero)) return MOEDA_BRL.format(0);
  if (opcoes.casasDecimais === undefined) return MOEDA_BRL.format(numero);
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
    minimumFractionDigits: opcoes.casasDecimais,
    maximumFractionDigits: opcoes.casasDecimais,
  }).format(numero);
}

export function formatarNumero(valor: number | null | undefined, casasDecimais?: number): string {
  const numero = Number(valor ?? 0);
  if (!Number.isFinite(numero)) return "0";
  return new Intl.NumberFormat("pt-BR", {
    minimumFractionDigits: casasDecimais,
    maximumFractionDigits: casasDecimais,
  }).format(numero);
}
