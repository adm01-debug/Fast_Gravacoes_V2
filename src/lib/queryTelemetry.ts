/**
 * Instrumentador do navegador para a trilha `query_telemetry`.
 *
 * A.17.51: o painel de telemetria (AdminTelemetriaPage) le `query_telemetry`,
 * mas depois da BD-12 (trilhas so com escrita de servidor) nenhum caminho do
 * app gravava ali — a tabela ficava vazia e a tela mentia "nada a mostrar".
 * O client do Supabase ja media a duracao das chamadas REST para o `logger`;
 * agora as consultas lentas/falhas tambem vao para a trilha, via edge function
 * `query-telemetry` (service_role), que recalcula a severidade no servidor.
 */
import {
  LIMITE_LENTA_MS,
  classificarSeveridade,
  type ConsultaTelemetrica,
} from '../../supabase/functions/_shared/queryTelemetryRules';

const INTERVALO_MINIMO_POR_ASSINATURA_MS = 60_000;
const MAXIMO_POR_SESSAO = 50;
const TABELAS_IGNORADAS = new Set(['query_telemetry', 'error_logs', 'telemetry_traces']);

const ultimoRegistroPorAssinatura = new Map<string, number>();
let totalNestaSessao = 0;

export interface RequisicaoRest {
  operation: string;
  table_name: string | null;
  rpc_name: string | null;
}

/** Traduz a URL do PostgREST em operacao + tabela/RPC da trilha. */
export function descreverRequisicaoRest(url: string, method: string): RequisicaoRest | null {
  const caminho = url.split('?')[0];
  const indice = caminho.indexOf('/rest/v1/');
  if (indice === -1) return null;

  const resto = caminho.slice(indice + '/rest/v1/'.length).replace(/\/+$/, '');
  if (!resto) return null;

  if (resto.startsWith('rpc/')) {
    const nome = resto.slice(4);
    if (!nome) return null;
    return { operation: 'RPC', table_name: null, rpc_name: nome };
  }

  const tabela = resto.split('/')[0];
  if (!tabela) return null;
  return { operation: (method || 'GET').toUpperCase(), table_name: tabela, rpc_name: null };
}

/**
 * Decide se a consulta merece linha na trilha. Registra erro sempre; consulta
 * saudavel e rapida nunca (evita encher a tabela com ruido de operacao normal).
 */
export function deveRegistrarConsulta(params: {
  url: string;
  method: string;
  durationMs: number;
  ok: boolean;
  errorMessage?: string | null;
  agora?: number;
}): ConsultaTelemetrica | null {
  const { url, method, durationMs, ok, errorMessage = null } = params;
  const agora = params.agora ?? Date.now();

  const descricao = descreverRequisicaoRest(url, method);
  if (!descricao) return null;

  const nomeDaTabela = descricao.table_name ?? descricao.rpc_name;
  if (nomeDaTabela && TABELAS_IGNORADAS.has(nomeDaTabela)) return null;

  const temErro = !ok || !!errorMessage;
  if (!temErro && durationMs < LIMITE_LENTA_MS) return null;
  if (totalNestaSessao >= MAXIMO_POR_SESSAO) return null;

  const assinatura = `${descricao.operation}:${nomeDaTabela}`;
  const anterior = ultimoRegistroPorAssinatura.get(assinatura);
  if (anterior !== undefined && agora - anterior < INTERVALO_MINIMO_POR_ASSINATURA_MS) {
    return null;
  }

  ultimoRegistroPorAssinatura.set(assinatura, agora);
  totalNestaSessao += 1;

  return {
    ...descricao,
    duration_ms: Math.max(0, Math.round(durationMs)),
    severity: classificarSeveridade(durationMs, temErro ? 'falha na requisicao' : null),
    error_message: temErro ? (errorMessage ?? 'falha na requisicao') : null,
  };
}

/** Envia a linha para a edge function `query-telemetry` (fire-and-forget). */
export async function enviarTelemetriaDeConsulta(registro: ConsultaTelemetrica): Promise<boolean> {
  try {
    const { supabase } = await import('@/integrations/supabase/client');
    const { error } = await supabase.functions.invoke('query-telemetry', { body: registro });
    if (error) {
      await registrarFalhaDeEnvio(`envio recusado: ${error.message}`);
      return false;
    }
    return true;
  } catch (erro) {
    await registrarFalhaDeEnvio(erro instanceof Error ? erro.message : String(erro));
    return false;
  }
}

/**
 * Falha ao gravar a trilha nunca pode derrubar a tela nem entrar em laco: vai
 * para o `logger` (que o `client.ts` já ignora na instrumentacao) uma vez.
 */
async function registrarFalhaDeEnvio(motivo: string): Promise<void> {
  try {
    const { logger } = await import('@/lib/logger');
    logger.warn('[queryTelemetry] telemetria nao registrada', { motivo });
  } catch {
    // logger indisponivel: a trilha e acessorio, nao vale propagar
  }
}

/** Estado em modulo: os testes precisam zerar entre casos. */
export function resetarEstadoDeTelemetria(): void {
  ultimoRegistroPorAssinatura.clear();
  totalNestaSessao = 0;
}
