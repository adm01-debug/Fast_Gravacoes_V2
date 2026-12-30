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

/**
 * Decisao de saida depois de ler o corpo, separada do `handler` para poder
 * ser testada sem rede: o corpo valido vira a linha a inserir (com o
 * `user_id` do JWT, nunca do cliente) e o corpo invalido vira o 400.
 */
export type DecisaoDeCorpo =
  | { status: 202; registro: { user_id: string | null; severity: string } }
  | { status: 400; erro: string };

export function decidirCorpo(
  body: unknown,
  userId: string | null,
  validar: (corpo: unknown) => { ok: boolean; erro?: string; valor?: { severity: string } },
): DecisaoDeCorpo {
  const validacao = validar(body);
  if (!validacao.ok || !validacao.valor) {
    return { status: 400, erro: validacao.erro ?? "corpo invalido" };
  }
  return {
    status: 202,
    registro: { ...validacao.valor, user_id: userId } as { user_id: string | null; severity: string },
  };
}
