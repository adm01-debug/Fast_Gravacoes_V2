/**
 * Porta somente-leitura `indicadores-360`: o Promo 360 (painel da diretoria)
 * le aqui os indicadores da Gravacao JA CALCULADOS pelo Fast. Formato da
 * resposta: contrato `indicadores-360` do Promo 360 (decisao do dono Q70).
 *
 * Regras do contrato que este modulo garante:
 *  - nunca linha crua nem dado pessoal: so numero agregado;
 *  - sem carga do passado: nada anterior a data de estreia entra na conta;
 *  - sem dado = item omitido; zero so sai quando foi medido de verdade;
 *  - indicador que o Fast ainda nao calcula nao e enviado. Dos seis numeros de
 *    entrada da Gravacao, hoje so `P07.E.04` tem dado no Fast; o que falta para
 *    os outros cinco esta em `docs/integracoes/porta-indicadores-360.md`.
 */
import { dataBrasilHoje, deslocamentoBrasil, FUSO_BRASIL, inicioDoDiaBrasil } from "./dateBrt.ts";
import { secretEquals } from "./secretEquals.ts";

export const CONTRATO_VERSAO = "1";
export const FONTE = "fast";

/** Nome do segredo com a chave so de leitura do consumidor Promo 360. */
export const SEGREDO_CHAVE_PROMO_360 = "INDICADORES_360_CHAVE_PROMO_360";
/** Nome da variavel com a data (AAAA-MM-DD) a partir da qual o dado e real. */
export const VARIAVEL_DATA_DE_ESTREIA = "INDICADORES_360_DATA_DE_ESTREIA";

const TAMANHO_MINIMO_DA_CHAVE = 32;

/**
 * A chave do Promo 360 so vale nesta porta (que so aceita GET): e o que a faz
 * ser "so de leitura". Sem segredo configurado, ou com segredo curto demais,
 * ninguem entra por ela.
 */
export function chavePromo360Valida(
  recebida: string | null,
  esperada: string | undefined,
): boolean {
  if (!esperada || esperada.length < TAMANHO_MINIMO_DA_CHAVE) return false;
  if (!recebida) return false;
  return secretEquals(recebida, esperada);
}

/** Aceita so `AAAA-MM-DD` de um dia que existe; qualquer outra coisa e `null`. */
export function lerDataDeEstreia(valor: string | undefined): string | null {
  const texto = (valor ?? "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(texto)) return null;
  const data = new Date(`${texto}T12:00:00Z`);
  if (Number.isNaN(data.getTime()) || data.toISOString().slice(0, 10) !== texto) return null;
  return texto;
}

/** Instante com o fuso de Sao Paulo, como `2026-12-23T16:20:00-03:00`. */
export function isoBrasil(instante: Date): string {
  const local = new Intl.DateTimeFormat("sv-SE", {
    timeZone: FUSO_BRASIL,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).format(instante).replace(" ", "T");
  return `${local}${deslocamentoBrasil(instante)}`;
}

export interface JanelaDoMes {
  /** Primeiro dia que entra na conta: o dia 1 ou a data de estreia, o que for mais tarde. */
  inicio: string;
  /** Ultimo dia do mes corrente. */
  fim: string;
  /** 00:00 de `inicio` em Sao Paulo, para filtrar carimbos de hora. */
  inicioInstante: Date;
}

/**
 * Mes corrente em Sao Paulo, cortado pela data de estreia. `null` quando a
 * estreia ainda nao chegou: ai nenhum indicador e enviado.
 */
export function janelaDoMes(agora: Date, dataDeEstreia: string): JanelaDoMes | null {
  const hoje = dataBrasilHoje(agora);
  if (dataDeEstreia > hoje) return null;
  const primeiroDia = `${hoje.slice(0, 8)}01`;
  const [ano, mes] = hoje.split("-").map(Number);
  const fim = new Date(Date.UTC(ano, mes, 0, 12)).toISOString().slice(0, 10);
  const inicio = dataDeEstreia > primeiroDia ? dataDeEstreia : primeiroDia;
  return { inicio, fim, inicioInstante: inicioDoDiaBrasil(inicio, agora) };
}

/** Uma conferencia concluida no manuseio, ja sem nada que identifique pessoa ou cliente. */
export interface ConferenciaDoManuseio {
  received_quantity: number | null;
  approved_quantity: number | null;
  /** Pecas perdidas na gravacao da mesma ordem (`jobs.lost_pieces`). */
  lost_pieces: number | null;
  /** Preenchido quando a ordem e um retrabalho de outra (`jobs.parent_job_id`). */
  parent_job_id: string | null;
}

function inteiroNaoNegativo(valor: number | null): number {
  const n = Number(valor ?? 0);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

/**
 * P07.E.04 — aprovacao na primeira vez: pecas aprovadas na conferencia sem
 * retoque, sobre as pecas gravadas.
 *
 *  - entram so as ordens originais: peca de ordem de retrabalho ja foi
 *    retocada e, por isso, nunca conta como "de primeira";
 *  - pecas gravadas = recebidas na conferencia + perdidas na gravacao (a peca
 *    perdida foi gravada e nao chegou a conferencia);
 *  - sem nenhuma peca gravada no periodo nao ha o que medir: devolve `null`
 *    e o item e omitido (nunca 0% no lugar de "sem dado").
 */
export function aprovacaoNaPrimeiraVez(
  conferencias: readonly ConferenciaDoManuseio[],
): { valor: number; n_amostra: number } | null {
  let aprovadas = 0;
  let gravadas = 0;
  for (const conferencia of conferencias) {
    if (conferencia.parent_job_id) continue;
    const recebidas = inteiroNaoNegativo(conferencia.received_quantity);
    aprovadas += Math.min(inteiroNaoNegativo(conferencia.approved_quantity), recebidas);
    gravadas += recebidas + inteiroNaoNegativo(conferencia.lost_pieces);
  }
  if (gravadas === 0) return null;
  return { valor: Math.round((aprovadas / gravadas) * 1000) / 10, n_amostra: gravadas };
}

export interface ItemIndicador360 {
  codigo: string;
  recorte: {
    empresa: null;
    setor: "gravacao" | null;
    pessoa: null;
    cliente: null;
    ramo: null;
    produto: null;
  };
  periodo: { tipo: "agora" | "dia" | "semana" | "mes"; inicio: string; fim: string };
  valor: number;
  unidade: string;
  n_amostra: number;
  referencia_abrir: string;
}

export interface RespostaIndicadores360 {
  contrato_versao: string;
  fonte: string;
  gerado_em: string;
  sinal_de_vida: string;
  data_de_estreia: string;
  itens: ItemIndicador360[];
}

export function montarRespostaIndicadores360(entrada: {
  agora: Date;
  /** Instante da ultima leitura da base que deu certo (independe de haver movimento). */
  sinalDeVida: Date;
  dataDeEstreia: string;
  janela: JanelaDoMes | null;
  conferencias: readonly ConferenciaDoManuseio[];
  /** Endereco publico do Fast, sem barra no fim. */
  origemDoApp: string;
}): RespostaIndicadores360 {
  const itens: ItemIndicador360[] = [];

  const primeiraVez = entrada.janela ? aprovacaoNaPrimeiraVez(entrada.conferencias) : null;
  if (entrada.janela && primeiraVez) {
    // O contrato pede o total sem detalhe alem do item por setor: o painel so
    // aplica o item com `setor` depois que o cadastro de setores (DP) chega.
    for (const setor of [null, "gravacao"] as const) {
      itens.push({
        codigo: "P07.E.04",
        recorte: { empresa: null, setor, pessoa: null, cliente: null, ramo: null, produto: null },
        periodo: { tipo: "mes", inicio: entrada.janela.inicio, fim: entrada.janela.fim },
        valor: primeiraVez.valor,
        unidade: "%",
        n_amostra: primeiraVez.n_amostra,
        referencia_abrir: `${entrada.origemDoApp}/packaging`,
      });
    }
  }

  return {
    contrato_versao: CONTRATO_VERSAO,
    fonte: FONTE,
    gerado_em: isoBrasil(entrada.agora),
    sinal_de_vida: isoBrasil(entrada.sinalDeVida),
    data_de_estreia: entrada.dataDeEstreia,
    itens,
  };
}
