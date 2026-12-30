import type { ErrorInfo } from "react";
import { logger } from "@/lib/logger";
import { reportException, type CrashContext } from "@/lib/crashReporting";

/** Escopo que capturou o erro — vira tag no monitoramento externo. */
export type EscopoDeBoundary = CrashContext["source"];

type InfoDeErro = Pick<ErrorInfo, "componentStack"> | null | undefined;

/**
 * A.18.86: codigo curto exibido ao usuario e gravado em `error_logs.metadata`
 * para o suporte localizar o crash. Nao carrega dados sensiveis.
 */
export function gerarCodigoDeSuporte(agora = Date.now(), aleatorio = Math.random()): string {
  const base = agora.toString(36).toUpperCase();
  const sufixo = Math.floor(aleatorio * 36 ** 4).toString(36).toUpperCase().padStart(4, '0');
  return `FG-${base}-${sufixo}`;
}

/**
 * A.18b.38: caminho único de telemetria para todos os ErrorBoundary.
 *
 * Antes cada limite mandava o erro por um canal diferente — o global e o de
 * autenticação iam para o Sentry, o de rota e o de seção gravavam apenas no
 * logger local. Um widget que quebrava fora do limite global não chegava a
 * monitoramento nenhum. Agora todos passam por aqui.
 *
 * Nunca lança: telemetria não pode mascarar o erro original.
 */
export function reportarErroDeBoundary(
  escopo: EscopoDeBoundary,
  error: unknown,
  errorInfo?: InfoDeErro,
  detalhe?: string,
): void {
  try {
    reportException(error, { source: escopo, componentStack: errorInfo?.componentStack });
  } catch {
    // reportException já é defensivo; isto cobre falha inesperada do próprio reporter.
  }

  try {
    logger.error(`[${escopo}]${detalhe ? ` ${detalhe}` : ""}`, error, detalhe);
  } catch {
    // logger nunca deve derrubar a tela de fallback.
  }

  void import("@/lib/errorMonitoring")
    .then(({ captureException }) =>
      captureException(error, { boundary: escopo, componentStack: errorInfo?.componentStack }),
    )
    .catch(() => {
      // Sem SDK disponível: os canais acima já registraram.
    });
}

/**
 * A.18b.38: gravação única em `error_logs` — usada pelo limite global e pelo de
 * autenticação, que antes repetiam o mesmo insert com nomes de campo próprios.
 * Best-effort: falhar aqui nunca deve mascarar o erro original.
 */
export async function registrarErroNoBanco(
  componentName: string,
  error: Error,
  errorInfo?: InfoDeErro,
  metadadosExtras?: Record<string, unknown>,
): Promise<void> {
  try {
    // Import tardio: o cliente Supabase só é carregado quando há um crash de
    // verdade, e não em toda tela que monta um limite de erro.
    const { supabase } = await import("@/integrations/supabase/client");
    const {
      data: { user },
    } = await supabase.auth.getUser();

    await supabase.from("error_logs").insert({
      message: error.message,
      stack: error.stack,
      component_name: componentName,
      url: window.location.href,
      user_id: user?.id,
      metadata: {
        componentStack: errorInfo?.componentStack,
        userAgent: navigator.userAgent,
        timestamp: new Date().toISOString(),
        ...metadadosExtras,
      },
    });
  } catch {
    // Persistir o log de erro é best-effort.
  }
}