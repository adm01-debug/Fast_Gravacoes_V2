/**
 * Datas de negócio no fuso da Promo.
 *
 * O runtime das Edge Functions roda em UTC: `new Date().toISOString()` vira
 * "amanhã" entre 21h e 24h em São Paulo (UTC-3). Resumo do dia, KPIs e
 * rankings passavam a consultar o dia errado nessa faixa — zerando números que
 * já existiam. Use sempre estes helpers para "hoje" de negócio.
 */
export const FUSO_BRASIL = "America/Sao_Paulo";

/** Deslocamento do fuso brasileiro no instante dado, no formato "-03:00". */
export function deslocamentoBrasil(instante: Date = new Date()): string {
  const partes = new Intl.DateTimeFormat("en-US", {
    timeZone: FUSO_BRASIL,
    timeZoneName: "longOffset",
  }).formatToParts(instante);
  const nome = partes.find((p) => p.type === "timeZoneName")?.value ?? "GMT-03:00";
  const deslocamento = nome.replace("GMT", "");
  return deslocamento === "" ? "+00:00" : deslocamento;
}

/** Data de hoje ("yyyy-MM-dd") no fuso brasileiro. */
export function dataBrasilHoje(agora: Date = new Date()): string {
  // en-CA formata como yyyy-MM-dd, que é o formato das colunas DATE.
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: FUSO_BRASIL,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(agora);
}

/** Instante UTC que corresponde a 00:00 do dia informado em São Paulo. */
export function inicioDoDiaBrasil(dia: string, referencia: Date = new Date()): Date {
  return new Date(`${dia}T00:00:00${deslocamentoBrasil(referencia)}`);
}

function somaDias(dia: string, dias: number): string {
  const d = new Date(`${dia}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

function diaDaSemana(dia: string): number {
  // 0 = domingo … 6 = sábado, lendo o dia como data pura (sem fuso).
  return new Date(`${dia}T12:00:00Z`).getUTCDay();
}

export type TipoDePeriodo = "daily" | "weekly" | "monthly";

/**
 * Janela do período de ranking em instantes UTC: dia, semana (segunda a
 * domingo) e mês, todos cortados à meia-noite de São Paulo.
 */
export function intervaloRankingBrasil(
  tipo: TipoDePeriodo,
  agora: Date = new Date(),
): { inicio: Date; fim: Date } {
  const hoje = dataBrasilHoje(agora);

  if (tipo === "daily") {
    return {
      inicio: inicioDoDiaBrasil(hoje, agora),
      fim: inicioDoDiaBrasil(somaDias(hoje, 1), agora),
    };
  }

  if (tipo === "weekly") {
    const dia = diaDaSemana(hoje);
    const recuo = dia === 0 ? 6 : dia - 1;
    const segunda = somaDias(hoje, -recuo);
    return {
      inicio: inicioDoDiaBrasil(segunda, agora),
      fim: inicioDoDiaBrasil(somaDias(segunda, 7), agora),
    };
  }

  const [ano, mes] = hoje.split("-").map(Number);
  const primeiroDia = `${ano}-${String(mes).padStart(2, "0")}-01`;
  const proximoMes = mes === 12 ? `${ano + 1}-01-01` : `${ano}-${String(mes + 1).padStart(2, "0")}-01`;
  return {
    inicio: inicioDoDiaBrasil(primeiroDia, agora),
    fim: inicioDoDiaBrasil(proximoMes, agora),
  };
}
