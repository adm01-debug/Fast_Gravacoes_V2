/**
 * Porta de leitura de CAPACIDADE DA GRAVACAO (TAREFA 180 do coordenador,
 * politica de prazo de entrega). O Promo Gifts e o motor de prazo precisam
 * saber, por tecnica, quantas unidades o Fast fecha por dia e quantos dias de
 * fila existem hoje. A conta e feita sobre o que o Fast ja registra: jobs em
 * aberto (fila) e jobs finalizados com carimbo de fim (historico).
 *
 * Nada aqui inventa numero: quando a tecnica nao tem historico no periodo, a
 * capacidade fica `null`, `dias_de_fila` fica `null` e `estimativa` fica
 * `true` — o consumidor cai no tempo padrao cadastrado e marca a etapa como
 * estimativa, exatamente como a especificacao da politica exige.
 */

/** Status que representam trabalho ainda nao entregue (entram na fila). */
export const STATUS_ENCERRADOS = ["finished", "cancelled"] as const;

export interface TrabalhoDeCapacidade {
  technique_id: string | null;
  quantity: number | null;
  produced_quantity: number | null;
  status: string;
  actual_end_time: string | null;
}

export interface TecnicaDeCapacidade {
  id: string;
  name: string;
  short_name?: string | null;
  setup_time?: number | null;
}

export interface CapacidadeDaTecnica {
  technique_id: string | null;
  nome: string;
  setup_time_min: number | null;
  jobs_em_fila: number;
  unidades_em_fila: number;
  unidades_concluidas: number;
  dias_com_producao: number;
  capacidade_unidades_dia: number | null;
  dias_de_fila: number | null;
  estimativa: boolean;
}

export interface ResultadoDaCapacidade {
  janela_dias: number;
  tecnicas: CapacidadeDaTecnica[];
  total: {
    jobs_em_fila: number;
    unidades_em_fila: number;
    capacidade_unidades_dia: number | null;
    dias_de_fila: number | null;
    estimativa: boolean;
  };
}

const NOME_SEM_TECNICA = "Sem tecnica";

function arredondar(valor: number, casas: number): number {
  const fator = 10 ** casas;
  return Math.round(valor * fator) / fator;
}

/** Unidades ainda pendentes de um job: o pedido menos o que ja saiu; nunca negativo. */
function unidadesPendentes(job: TrabalhoDeCapacidade): number {
  const pedido = Number(job.quantity ?? 0);
  const produzido = Number(job.produced_quantity ?? 0);
  if (!Number.isFinite(pedido) || pedido <= 0) return 0;
  return Math.max(pedido - (Number.isFinite(produzido) ? produzido : 0), 0);
}

/** Dia operacional (America/Sao_Paulo) de um instante ISO, como `AAAA-MM-DD`. */
function diaOperacional(instante: string): string | null {
  const data = new Date(instante);
  if (Number.isNaN(data.getTime())) return null;
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(data);
}

export function capacidadePorTecnica(
  tecnicas: readonly TecnicaDeCapacidade[],
  jobs: readonly TrabalhoDeCapacidade[],
  opcoes: { janelaDias?: number; agora?: Date } = {},
): ResultadoDaCapacidade {
  const janelaDias = opcoes.janelaDias && opcoes.janelaDias > 0 ? opcoes.janelaDias : 90;
  const agora = opcoes.agora ?? new Date();
  const corte = new Date(agora.getTime() - janelaDias * 24 * 60 * 60 * 1000);

  const porTecnica = new Map<string, CapacidadeDaTecnica>();
  const chaveDe = (id: string | null): string => id ?? "";
  const garantir = (id: string | null, nome: string, setupTimeMin: number | null): CapacidadeDaTecnica => {
    const existente = porTecnica.get(chaveDe(id));
    if (existente) return existente;
    const criada: CapacidadeDaTecnica = {
      technique_id: id,
      nome,
      setup_time_min: setupTimeMin,
      jobs_em_fila: 0,
      unidades_em_fila: 0,
      unidades_concluidas: 0,
      dias_com_producao: 0,
      capacidade_unidades_dia: null,
      dias_de_fila: null,
      estimativa: true,
    };
    porTecnica.set(chaveDe(id), criada);
    return criada;
  };

  for (const tecnica of tecnicas) {
    garantir(tecnica.id, tecnica.name, tecnica.setup_time ?? null);
  }

  const diasPorTecnica = new Map<string, Set<string>>();

  for (const job of jobs) {
    const registro = garantir(job.technique_id, NOME_SEM_TECNICA, null);

    if (!(STATUS_ENCERRADOS as readonly string[]).includes(job.status)) {
      registro.jobs_em_fila += 1;
      registro.unidades_em_fila += unidadesPendentes(job);
      continue;
    }

    if (job.status !== "finished" || !job.actual_end_time) continue;
    const fim = new Date(job.actual_end_time);
    if (Number.isNaN(fim.getTime()) || fim < corte || fim > agora) continue;

    const dia = diaOperacional(job.actual_end_time);
    if (!dia) continue;

    registro.unidades_concluidas += Number(job.produced_quantity ?? job.quantity ?? 0) || 0;
    const dias = diasPorTecnica.get(chaveDe(job.technique_id)) ?? new Set<string>();
    dias.add(dia);
    diasPorTecnica.set(chaveDe(job.technique_id), dias);
  }

  for (const [chave, registro] of porTecnica) {
    registro.unidades_concluidas = arredondar(registro.unidades_concluidas, 3);
    registro.dias_com_producao = diasPorTecnica.get(chave)?.size ?? 0;
    if (registro.dias_com_producao > 0 && registro.unidades_concluidas > 0) {
      const capacidade = arredondar(registro.unidades_concluidas / registro.dias_com_producao, 2);
      registro.capacidade_unidades_dia = capacidade;
      registro.estimativa = false;
      registro.dias_de_fila = registro.unidades_em_fila > 0
        ? Math.ceil(registro.unidades_em_fila / capacidade)
        : 0;
    }
  }

  const lista = [...porTecnica.values()].sort((a, b) => {
    if (a.technique_id === null) return 1;
    if (b.technique_id === null) return -1;
    return a.nome.localeCompare(b.nome, "pt-BR");
  });

  const comHistorico = lista.filter((t) => t.capacidade_unidades_dia !== null);
  const capacidadeTotal = comHistorico.reduce((soma, t) => soma + (t.capacidade_unidades_dia ?? 0), 0);
  const unidadesEmFila = lista.reduce((soma, t) => soma + t.unidades_em_fila, 0);
  const total = {
    jobs_em_fila: lista.reduce((soma, t) => soma + t.jobs_em_fila, 0),
    unidades_em_fila: unidadesEmFila,
    capacidade_unidades_dia: comHistorico.length > 0 ? arredondar(capacidadeTotal, 2) : null,
    dias_de_fila: comHistorico.length > 0 && capacidadeTotal > 0 && unidadesEmFila > 0
      ? Math.ceil(unidadesEmFila / capacidadeTotal)
      : null,
    estimativa: comHistorico.length === 0,
  };

  return { janela_dias: janelaDias, tecnicas: lista, total };
}
