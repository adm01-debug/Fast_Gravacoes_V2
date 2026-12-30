/**
 * Ponte de WhatsApp dos avisos a colaborador.
 *
 * Decisão do dono (2026-12-15): toda mensagem a colaborador da Promo Brindes sai
 * pelo WhatsApp do Zapp Web V2 — ao contato e ao grupo de trabalho. O Zapp é o
 * dono do canal; aqui é só o cliente consumidor, apontado para a API de
 * integração dele (`POST {ZAPP_API_URL}/messages/send-text`, PR #4014).
 *
 * Sem `ZAPP_API_URL`/`ZAPP_API_KEY` o canal fica DESLIGADO: nenhuma chamada de
 * rede, nenhum erro de aviso, e o Fast segue entregando por Web Push, e-mail e
 * Central. Configuração ausente nunca vira regressão de aviso.
 */

/** Teto de texto de uma mensagem do WhatsApp. */
export const LIMITE_TEXTO_WHATSAPP = 4096;

export type ZappDestino =
  | { kind: "telefone"; numero: string }
  | { kind: "grupo"; jid: string };

export interface ZappEnvioOpcoes {
  env?: (nome: string) => string | undefined;
  fetcher?: typeof fetch;
  timeoutMs?: number;
}

export type ZappEnvioResultado =
  | { ok: true; messageId: string | null }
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

/** JID de grupo do WhatsApp (`<digitos>@g.us`); qualquer outra coisa é recusada. */
export function destinoPorGrupo(jid: unknown): { kind: "grupo"; jid: string } | null {
  if (typeof jid !== "string") return null;
  const limpo = jid.trim();
  return /^\d+(?:-\d+)?@g\.us$/.test(limpo) ? { kind: "grupo", jid: limpo } : null;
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

/**
 * Envia um texto pelo Zapp. NUNCA lança: qualquer falha volta como resultado,
 * porque o aviso ao colaborador não pode derrubar o despacho do push.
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

  const ehTelefone = destino.kind === "telefone" ? destino.numero : "";
  const ehGrupo = destino.kind === "grupo" ? destino.jid : "";
  const alvo = ehTelefone || ehGrupo;
  if (!alvo) return { ok: false, motivo: "destino_invalido" };

  const instancia = (env("ZAPP_INSTANCE_NAME") ?? "").trim();
  const corpo: Record<string, unknown> = {
    number: alvo,
    text: conteudo.slice(0, LIMITE_TEXTO_WHATSAPP),
  };
  if (instancia) corpo.instance = instancia;

  let resposta: Response;
  try {
    resposta = await fetcher(`${base}/messages/send-text`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${chave}`,
      },
      body: JSON.stringify(corpo),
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
  if (resposta.status === 200 || resposta.status === 202) {
    let messageId: string | null = null;
    try {
      const json = JSON.parse(bruto) as { message_id?: unknown };
      if (typeof json.message_id === "string" && json.message_id) messageId = json.message_id;
    } catch {
      messageId = null;
    }
    return { ok: true, messageId };
  }

  const detalhe = detalheDaResposta(bruto);
  console.warn(JSON.stringify({
    level: "warn",
    source: "zapp-send",
    msg: "envio pelo Zapp recusado",
    httpStatus: resposta.status,
    detalhe,
  }));
  return { ok: false, motivo: "recusado", httpStatus: resposta.status, detalhe };
}
