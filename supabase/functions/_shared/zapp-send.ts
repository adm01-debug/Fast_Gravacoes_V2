/**
 * Ponte de WhatsApp dos avisos a colaborador.
 *
 * Decisão do dono (2026-12-15): toda mensagem a colaborador da Promo Brindes sai
 * pelo WhatsApp do Zapp — ao contato e ao grupo de trabalho. Decisão da porta
 * única do ecossistema (claude/coordenador, 2026-12-14 20:20 e 22:03): a porta é
 * a edge `external-send-message`, com o contrato em
 * `docs/integracoes/canal-mensagens-zapp.md` (PR #4017 do Zapp_Web_V2). É a única
 * porta com registro de envio, idempotência e auditoria.
 *
 * Este arquivo é o cliente consumidor dessa porta:
 *
 *   POST {ZAPP_API_URL}/external-send-message
 *   x-cron-secret: <ZAPP_API_KEY>   (no Zapp o segredo se chama EXTERNAL_SEND_SECRET)
 *   { action: "send", project, audience, recipients | group_keys | group_jids, text, request_id }
 *
 * Sem `ZAPP_API_URL`/`ZAPP_API_KEY` o canal fica DESLIGADO: nenhuma chamada de
 * rede, nenhum erro de aviso, e o Fast segue entregando por Web Push, e-mail e
 * Central. Configuração ausente nunca vira regressão de aviso.
 */

/** Teto de texto de uma mensagem do WhatsApp. */
export const LIMITE_TEXTO_WHATSAPP = 4096;

/** Slug do Fast na lista de `project` aceitos pela porta do Zapp. */
export const PROJETO_NO_ZAPP = "fast_gravacoes";

export type ZappDestino =
  /**
   * Colaborador, identificado pelo CONTATO no Singu: e-mail (`profiles.email`)
   * ou id do colaborador no DP. A porta do Zapp resolve o numero — telefone
   * solto e' recusado por ela.
   */
  | { kind: "colaborador"; email?: string; colaboradorId?: string }
  /** `chave` = `group_key` do Zapp, nome exato do grupo ou JID (`…@g.us`). */
  | { kind: "grupo"; chave: string };

export interface ZappEnvioOpcoes {
  env?: (nome: string) => string | undefined;
  fetcher?: typeof fetch;
  timeoutMs?: number;
  /**
   * Id estável do aviso (`request_id` do contrato). Repetir a chamada com o
   * mesmo id devolve `duplicate` e NÃO reenvia — é o que impede o colaborador de
   * receber o mesmo aviso duas vezes numa retentativa.
   */
  requestId?: string;
}

export type ZappEnvioResultado =
  | { ok: true; messageId: string | null; duplicado: boolean }
  | {
    ok: false;
    motivo: "nao_configurado" | "destino_invalido" | "texto_vazio" | "rede" | "recusado";
    httpStatus?: number;
    detalhe?: string;
  };

/**
 * Telefone em dígitos com DDI do Brasil. `profiles.phone` é digitado livre
 * (`(11) 99999-8888`, `+55 11 …`), então normaliza aqui: 10 ou 11 dígitos ganham
 * o DDI 55; 12..15 são aceitos como já vêm. Menos de 10 não é telefone.
 */
export function telefoneWhatsApp(bruto: unknown): string | null {
  if (typeof bruto !== "string") return null;
  const digitos = bruto.replace(/\D/g, "");
  if (digitos.length < 10 || digitos.length > 15) return null;
  if (digitos.length <= 11) return `55${digitos}`;
  return digitos;
}

/** Destino 1:1 a partir do telefone cru; `null` quando não dá para chamar de número. */
export function destinoPorTelefone(bruto: unknown): { kind: "telefone"; numero: string } | null {
  const numero = telefoneWhatsApp(bruto);
  return numero ? { kind: "telefone", numero } : null;
}

/** JID de grupo do WhatsApp (`<digitos>@g.us`). */
export function ehJidDeGrupo(chave: unknown): chave is string {
  return typeof chave === "string" && /^\d+(?:-\d+)?@g\.us$/.test(chave.trim());
}

/**
 * Destino de grupo aceito pela porta, em qualquer das três formas do contrato:
 * `group_key` cadastrado, nome exato do grupo no Zapp ou JID cru.
 */
export function destinoPorGrupo(chave: unknown): { kind: "grupo"; chave: string } | null {
  if (typeof chave !== "string") return null;
  const limpo = chave.trim();
  if (!limpo || limpo.includes(",") || limpo.length > 120) return null;
  return { kind: "grupo", chave: limpo };
}

/** `true` só quando as duas variáveis do canal estão preenchidas. */
export function zappConfigurado(env: (nome: string) => string | undefined): boolean {
  const url = (env("ZAPP_API_URL") ?? "").trim();
  const chave = (env("ZAPP_API_KEY") ?? "").trim();
  return url.length > 0 && chave.length > 0;
}

/** Texto do aviso no formato do WhatsApp: assunto na primeira linha, corpo depois. */
export function textoDoAviso(titulo: string, corpo: string): string {
  const t = (titulo ?? "").trim();
  const c = (corpo ?? "").trim();
  const juntos = c ? `${t}\n\n${c}` : t;
  return juntos.slice(0, LIMITE_TEXTO_WHATSAPP);
}

function detalheDaResposta(corpo: string): string {
  const limpo = corpo.replace(/\s+/g, " ").trim();
  return limpo.slice(0, 200);
}

/** Resposta da porta: `ok` é o veredito, `results` traz um item por destinatário. */
interface RespostaDaPorta {
  ok?: unknown;
  messageId?: unknown;
  results?: Array<{ status?: unknown; message_id?: unknown }>;
}

/** Corpo no contrato da porta: destinatário decide a `audience`. */
export function corpoDoEnvio(
  destino: ZappDestino,
  texto: string,
  requestId?: string,
): Record<string, unknown> {
  const corpo: Record<string, unknown> = {
    action: "send",
    project: PROJETO_NO_ZAPP,
    text: texto.slice(0, LIMITE_TEXTO_WHATSAPP),
  };
  if (requestId) corpo.request_id = requestId;

  if (destino.kind === "colaborador") {
    corpo.audience = "collaborator";
    corpo.recipients = [
      destino.colaboradorId
        ? { collaborator_id: destino.colaboradorId }
        : { email: destino.email },
    ];
    return corpo;
  }

  corpo.audience = "group";
  if (ehJidDeGrupo(destino.chave)) corpo.group_jids = [destino.chave];
  else corpo.group_keys = [destino.chave];
  return corpo;
}

/**
 * Envia um texto pela porta do Zapp. NUNCA lança: qualquer falha volta como
 * resultado, porque o aviso ao colaborador não pode derrubar o despacho do push.
 */
export async function enviarPorZapp(
  destino: ZappDestino,
  texto: string,
  opcoes: ZappEnvioOpcoes = {},
): Promise<ZappEnvioResultado> {
  const env = opcoes.env ?? ((nome: string) => Deno.env.get(nome));
  const fetcher = opcoes.fetcher ?? fetch;
  const timeoutMs = opcoes.timeoutMs ?? 10_000;

  const base = (env("ZAPP_API_URL") ?? "").trim().replace(/\/+$/, "");
  const chave = (env("ZAPP_API_KEY") ?? "").trim();
  if (!base || !chave) return { ok: false, motivo: "nao_configurado" };

  const conteudo = (texto ?? "").trim();
  if (!conteudo) return { ok: false, motivo: "texto_vazio" };

  const alvo = destino.kind === "colaborador"
    ? (destino.colaboradorId || destino.email)
    : destino.chave;
  if (!alvo) return { ok: false, motivo: "destino_invalido" };

  let resposta: Response;
  try {
    resposta = await fetcher(`${base}/external-send-message`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-cron-secret": chave,
      },
      body: JSON.stringify(corpoDoEnvio(destino, conteudo, opcoes.requestId)),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err) {
    return {
      ok: false,
      motivo: "rede",
      detalhe: err instanceof Error ? err.message : String(err),
    };
  }

  const bruto = await resposta.text().catch(() => "");

  let json: RespostaDaPorta | null = null;
  try {
    json = JSON.parse(bruto) as RespostaDaPorta;
  } catch {
    json = null;
  }

  if (resposta.ok && json?.ok === true) {
    const primeiro = Array.isArray(json.results) ? json.results[0] : undefined;
    const id = primeiro?.message_id ?? json.messageId;
    const duplicado = primeiro?.status === "duplicate";
    return {
      ok: true,
      messageId: typeof id === "string" && id ? id : null,
      duplicado,
    };
  }

  const detalhe = detalheDaResposta(bruto);
  console.warn(JSON.stringify({
    level: "warn",
    source: "zapp-send",
    msg: "envio pela porta do Zapp recusado",
    httpStatus: resposta.status,
    detalhe,
  }));
  return { ok: false, motivo: "recusado", httpStatus: resposta.status, detalhe };
}

/** Interface mínima de leitura de `profiles`: o módulo não depende do client. */
export interface ConsultaDePerfis {
  from(tabela: "profiles"): {
    select(colunas: string): {
      in(coluna: string, valores: string[]): PromiseLike<{ data: unknown; error: unknown }>;
    };
  };
}

/**
 * Grupos de trabalho da Promo, em `ZAPP_GROUP_IDS` (chaves de grupo separadas por
 * vírgula — nome exato do grupo no Zapp, `group_key` cadastrado ou JID). É
 * configuração de ambiente, não código: sem a variável nenhum grupo recebe aviso.
 */
export function gruposConfigurados(env: (nome: string) => string | undefined): string[] {
  const bruto = (env("ZAPP_GROUP_IDS") ?? "").trim();
  if (!bruto) return [];
  const chaves = new Set<string>();
  for (const parte of bruto.split(",")) {
    const destino = destinoPorGrupo(parte);
    if (destino) chaves.add(destino.chave);
  }
  return [...chaves];
}

/**
 * E-mail do colaborador (`profiles.email`), que e' o contato que a porta do
 * Zapp usa para resolver o WhatsApp dele. Leitura que falha volta como mapa
 * vazio: o canal e' adicional, nunca bloqueia o aviso por push/e-mail/Central.
 */
export async function contatosPorUsuario(
  perfis: ConsultaDePerfis,
  userIds: string[],
): Promise<Map<string, string>> {
  const ids = [...new Set(userIds.filter((id) => typeof id === "string" && id.length > 0))];
  const mapa = new Map<string, string>();
  if (ids.length === 0) return mapa;

  try {
    const { data, error } = await perfis.from("profiles").select("id, email").in("id", ids);
    if (error) {
      console.error(JSON.stringify({
        level: "error",
        source: "zapp-send",
        msg: "falha ao ler profiles.email",
        detalhe: error instanceof Error ? error.message : String(error),
      }));
      return mapa;
    }
    for (const perfil of (data ?? []) as Array<{ id?: unknown; email?: unknown }>) {
      if (typeof perfil?.id !== "string") continue;
      if (typeof perfil.email !== "string") continue;
      const email = perfil.email.trim().toLowerCase();
      if (email.includes("@")) mapa.set(perfil.id, email);
    }
  } catch (err) {
    console.error(JSON.stringify({
      level: "error",
      source: "zapp-send",
      msg: "excecao ao ler profiles.email",
      detalhe: err instanceof Error ? err.message : String(err),
    }));
  }
  return mapa;
}

export interface AvisoAColaboradores {
  /**
   * Destinatarios 1:1, por `user_id` (colaborador). O telefone NUNCA vai aqui:
   * a porta do Zapp recusa telefone solto e o destino e' resolvido pelo
   * cadastro: e-mail (`profiles.email`) ou id do colaborador no DP.
   */
  userIds?: string[];
  /** Chaves de grupo; quando omitido, usa `ZAPP_GROUP_IDS`. */
  grupos?: string[];
  titulo: string;
  corpo: string;
  /** `request_id` do contrato; obrigatorio para a retentativa nao duplicar. */
  requestId: string;
}

export interface ResultadoAvisoAColaboradores {
  /** `false` quando o canal está desligado (sem URL/chave) ou o texto é vazio. */
  ligado: boolean;
  enviados: number;
  falhas: number;
  semTelefone: number;
}

/**
 * Entrega o mesmo aviso ao colaborador (contato) e aos grupos de trabalho.
 * NUNCA lança: cada envio é contabilizado e o resto do aviso segue.
 */
export async function enviarAvisoAColaboradores(
  perfis: ConsultaDePerfis,
  aviso: AvisoAColaboradores,
  opcoes: ZappEnvioOpcoes = {},
): Promise<ResultadoAvisoAColaboradores> {
  const env = opcoes.env ?? ((nome: string) => Deno.env.get(nome));
  const texto = textoDoAviso(aviso.titulo, aviso.corpo);
  if (!zappConfigurado(env) || !texto) {
    return { ligado: false, enviados: 0, falhas: 0, semTelefone: 0 };
  }

  const contatos = await contatosPorUsuario(perfis, aviso.userIds ?? []);
  const grupos = (aviso.grupos ?? gruposConfigurados(env))
    .map((chave) => destinoPorGrupo(chave))
    .filter((destino): destino is { kind: "grupo"; chave: string } => destino !== null);

  // `request_id` por destinatario: um id unico para todos fazia o primeiro
  // destinatario consumir o id e os demais voltarem como `duplicate`, entao o
  // aviso sumia em silencio. O sufixo e' o proprio destino, logo a retentativa
  // do MESMO destinatario continua idempotente.
  const idBase = (opcoes.requestId ?? aviso.requestId ?? '').trim();
  if (!idBase) {
    console.error(JSON.stringify({
      level: 'error',
      source: 'zapp-send',
      msg: 'aviso sem request_id: a retentativa vai duplicar no WhatsApp',
      titulo: aviso.titulo,
    }));
  }
  const idDoDestino = (destino: ZappDestino): string | undefined => {
    if (!idBase) return undefined;
    const sufixo = destino.kind === 'colaborador'
      ? (destino.colaboradorId || destino.email || '')
      : destino.chave;
    return `${idBase}:${sufixo}`;
  };

  let enviados = 0;
  let falhas = 0;
  for (const email of new Set(contatos.values())) {
    const destino: ZappDestino = { kind: 'colaborador', email };
    const envio = await enviarPorZapp(destino, texto, { ...opcoes, requestId: idDoDestino(destino) });
    if (envio.ok) enviados++;
    else falhas++;
  }
  for (const grupo of grupos) {
    const envio = await enviarPorZapp(grupo, texto, { ...opcoes, requestId: idDoDestino(grupo) });
    if (envio.ok) enviados++;
    else falhas++;
  }

  const semContato = (aviso.userIds ?? []).length - contatos.size;
  return { ligado: true, enviados, falhas, semTelefone: Math.max(semContato, 0) };
}
