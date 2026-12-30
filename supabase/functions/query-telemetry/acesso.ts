/**
 * A.20.40: regras de acesso da escritora de telemetria, em modulo separado
 * porque importar `index.ts` sobe o `serve()`.
 */

export type DecisaoDeAcesso =
  | { permitido: true }
  | { permitido: false; status: 403 | 503; erro: string; motivo: "sem_papel_ativo" | "falha_ao_validar" };

/**
 * Sessao valida nao basta: usuario desativado continua com JWT valido ate
 * expirar. Sem nenhum vinculo ativo em `user_roles`, a escrita e negada.
 *
 * Chamada de cron (sem JWT de usuario) nao passa por aqui.
 */
export function decidirAcessoPorVinculo(
  vinculo: { id?: string | null } | null,
  erroDeLeitura: { message?: string } | null,
): DecisaoDeAcesso {
  if (erroDeLeitura) {
    return { permitido: false, status: 503, erro: "Falha ao validar acesso", motivo: "falha_ao_validar" };
  }
  if (!vinculo) {
    return { permitido: false, status: 403, erro: "Sem papel ativo", motivo: "sem_papel_ativo" };
  }
  return { permitido: true };
}

export const TELEMETRIA_MAX_POR_JANELA = 60;
export const TELEMETRIA_JANELA_SEGUNDOS = 60;