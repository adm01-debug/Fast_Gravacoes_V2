/**
 * Quem recebe os e-mails de alerta do TPM.
 *
 * `user_notification_settings` nasceu como opt-in (so recebia quem tinha linha
 * com `email_enabled = true`) e a tabela estava com ZERO linhas em producao:
 * na pratica ninguem recebia e-mail de manutencao nem de risco de perda. A
 * regra agora e a mesma do cron-alert-email: sem linha = RECEBE (nunca
 * silenciar alerta critico por omissao de configuracao) e so o opt-out
 * explicito tira o colaborador da lista:
 *
 *  - `email_enabled = false` desliga todos os e-mails daquele usuario;
 *  - `notification_types` com o tipo do canal desligado (`tpm_off` nas
 *    severidades de manutencao, `loss_risk_off` no risco de perda);
 *  - `machine_filters` sem a maquina do alerta (lista vazia = todas).
 */

/** Linha de `user_notification_settings` (colunas que decidem o envio). */
export interface PreferenciaDeNotificacao {
  user_id: string;
  email_enabled?: boolean | null;
  notification_types?: string[] | null;
  machine_filters?: string[] | null;
}

/** Opcoes de filtro de um canal. */
export interface FiltroDeEnvio {
  /** Severidade/assunto do alerta (ex.: 'due'); `undefined` dispensa o filtro. */
  tipo?: string | null;
  /** Maquina do alerta; `null` = alerta sem maquina. */
  machineId?: string | null;
  /** Tipo que significa "nao quero e-mail deste canal". */
  tipoDesligado: string;
}

/**
 * Ids que recebem o e-mail do alerta. `preferencias` vazio (ninguem salvou
 * configuracao) devolve `todosOsIds` — o opt-out e' a excecao, nao a regra.
 */
export function destinatariosDoEmail(
  todosOsIds: Iterable<string>,
  preferencias: PreferenciaDeNotificacao[] | null | undefined,
  filtro: FiltroDeEnvio,
): string[] {
  const todos = Array.from(new Set(todosOsIds)).filter((id) => typeof id === 'string' && id.length > 0);
  if (todos.length === 0) return [];

  const porUsuario = new Map<string, PreferenciaDeNotificacao>();
  for (const pref of preferencias ?? []) {
    if (pref?.user_id) porUsuario.set(pref.user_id, pref);
  }

  return todos.filter((id) => {
    const pref = porUsuario.get(id);
    if (!pref) return true;
    if (pref.email_enabled === false) return false;

    const tipos = pref.notification_types ?? [];
    if (tipos.includes(filtro.tipoDesligado)) return false;
    if (filtro.tipo != null && tipos.length > 0 && !tipos.includes(filtro.tipo)) return false;

    const maquinas = pref.machine_filters ?? [];
    if (maquinas.length === 0) return true;
    return filtro.machineId != null && maquinas.includes(filtro.machineId);
  });
}
export interface UsuarioComEmail {
  id: string;
  email: string;
}

interface ClienteComListaDeUsuarios {
  auth: {
    admin: {
      listUsers(opcoes: { page: number; perPage: number }): Promise<{
        data?: { users?: Array<{ id?: string; email?: string | null }> } | null;
        error?: unknown;
      }>;
    };
  };
}

/** Todos os usuarios do Auth que tem e-mail, paginando ate o fim (o default e' 50/pagina). */
export async function usuariosComEmail(supabase: ClienteComListaDeUsuarios): Promise<UsuarioComEmail[]> {
  const encontrados: UsuarioComEmail[] = [];
  const perPage = 1000;
  for (let page = 1; ; page++) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage });
    if (error) throw error;
    const users = data?.users ?? [];
    for (const user of users) {
      if (user?.id && user.email) encontrados.push({ id: user.id, email: user.email });
    }
    if (users.length < perPage) break;
  }
  return encontrados;
}