// Nucleo puro do relatorio de producao por e-mail, separado de index.ts para
// que index.test.ts possa exercita-lo sem subir o servidor nem carregar o
// cliente do Supabase.
//
// Reune tres decisoes que estavam inline e sem teste:
//
//  * Etapa 134 (EDG-11): os totais vem somados do banco
//    (public.jobs_production_report, migration 20261204101000). Antes a edge
//    lia `jobs` do PostgREST sem paginacao e somava em memoria -- acima de
//    `max_rows` (1000 no projeto) o relatorio saia calculado sobre uma fatia e
//    era apresentado como total do periodo.
//  * A.14.15/A.14.30: o periodo do relatorio agendado sai da frequencia do
//    cron, que chama sem corpo.
//  * A.14.15: os destinatarios do agendamento sao os papeis de gestao ativos.
//    `public.profiles` nao tem email/role/is_active -- os papeis estao em
//    `public.user_roles` e os enderecos em `auth.users`.

export interface ReportStats {
  total_jobs: number;
  completed: number;
  in_progress: number;
  delayed: number;
  total_produced: number;
  total_planned: number;
  total_lost: number;
}

export interface TechniqueTotals {
  jobs: number;
  produced: number;
  lost: number;
}

// Formato devolvido por public.jobs_production_report.
export interface ProductionReport {
  stats?: Record<string, unknown> | null;
  by_technique?: Array<Record<string, unknown>> | null;
}

// `to_jsonb` de um `bigint` pode chegar como string em alguns clientes, entao
// todo total passa por Number() antes de virar numero do relatorio.
function numero(valor: unknown): number {
  const n = Number(valor);
  return Number.isFinite(n) ? n : 0;
}

export function normalizarRelatorio(relatorio: ProductionReport | null | undefined): {
  stats: ReportStats;
  byTechnique: Record<string, TechniqueTotals>;
} {
  const brutos: Record<string, unknown> = relatorio?.stats ?? {};

  const stats: ReportStats = {
    total_jobs: numero(brutos.total_jobs),
    completed: numero(brutos.completed),
    in_progress: numero(brutos.in_progress),
    delayed: numero(brutos.delayed),
    total_produced: numero(brutos.total_produced),
    total_planned: numero(brutos.total_planned),
    total_lost: numero(brutos.total_lost),
  };

  // A RPC devolve `by_technique` como lista ordenada; o HTML percorre um
  // objeto, entao convertemos preservando a ordem (chaves nao numericas
  // mantem a ordem de insercao).
  const byTechnique: Record<string, TechniqueTotals> = {};
  const linhas: Array<Record<string, unknown>> = relatorio?.by_technique ?? [];
  for (const linha of linhas) {
    const nome = typeof linha.technique === 'string' && linha.technique !== ''
      ? linha.technique
      : 'Sem tecnica';
    byTechnique[nome] = {
      jobs: numero(linha.jobs),
      produced: numero(linha.produced),
      lost: numero(linha.lost),
    };
  }

  return { stats, byTechnique };
}

// Quantas OS do periodo ficaram fora da tabela de detalhes. O total vem da
// RPC, nao do tamanho da lista exibida: com 1.500 OS no periodo o rodape
// antigo dizia "e mais 990" (1000 lidas - 10 mostradas) em vez de 1.490.
export function rodapeRestante(totalJobs: number, mostrados: number): string {
  const restantes = totalJobs - mostrados;
  if (restantes <= 0) return '';
  return `... e mais ${restantes.toLocaleString('pt-BR')} jobs no período`;
}

export type TipoRelatorio = 'daily' | 'weekly' | 'monthly' | 'custom';

export const TIPOS_RELATORIO: readonly TipoRelatorio[] = ['daily', 'weekly', 'monthly', 'custom'];

export function tipoRelatorioValido(valor: unknown): TipoRelatorio | null {
  return typeof valor === 'string' && (TIPOS_RELATORIO as readonly string[]).includes(valor)
    ? valor as TipoRelatorio
    : null;
}

// Periodo que o agendador fecha. `agora` entra por parametro para que o teste
// nao dependa do relogio. 'custom' sem datas no corpo nao tem janela propria:
// cai no dia anterior, como o diario.
export function periodoDoTipo(tipo: string, agora: Date): { inicio: string; fim: string } {
  const fim = new Date(agora.getTime());
  const inicio = new Date(agora.getTime());
  if (tipo === 'weekly') inicio.setDate(inicio.getDate() - 7);
  else if (tipo === 'monthly') inicio.setMonth(inicio.getMonth() - 1);
  else inicio.setDate(inicio.getDate() - 1);
  return { inicio: inicio.toISOString(), fim: fim.toISOString() };
}

// Papeis que recebem o relatorio agendado de producao.
export const PAPEIS_DO_RELATORIO: readonly string[] = ['coordinator', 'manager', 'admin'];

export interface PapelDeUsuario {
  user_id: string | null;
}

export interface UsuarioComEmail {
  id: string;
  email?: string | null;
}

// Cruza os papeis de gestao ativos com os enderecos de `auth.users`. Sem
// repeticoes (um usuario pode ter mais de um papel) e sem buracos (usuario sem
// e-mail no auth simplesmente nao recebe).
export function emailsDosPapeis(
  papeis: readonly PapelDeUsuario[],
  usuarios: readonly UsuarioComEmail[],
): string[] {
  const emailPorId = new Map<string, string>();
  for (const u of usuarios) {
    if (u.email) emailPorId.set(u.id, u.email);
  }

  const vistos = new Set<string>();
  const destinos: string[] = [];
  for (const p of papeis) {
    if (!p.user_id) continue;
    const email = emailPorId.get(p.user_id);
    if (!email || vistos.has(email)) continue;
    vistos.add(email);
    destinos.push(email);
  }
  return destinos;
}
