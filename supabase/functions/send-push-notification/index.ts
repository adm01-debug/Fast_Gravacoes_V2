import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2.120.0";
import { getCorsHeaders, handleCorsPreflight } from "../_shared/cors.ts";
import { encryptPushPayload } from "../_shared/webpushEncrypt.ts";
import { parseOrError } from "../_shared/validation.ts";
import { checkRateLimit } from "../_shared/rateLimit.ts";
import { secretEquals } from "../_shared/secretEquals.ts";
import { getOrCreateRequestId } from "../_shared/logger.ts";
import { pushNotificationPayloadSchema } from "../_shared/validation.ts";
import {
  destinoPorGrupo,
  gruposConfigurados,
  enviarPorZapp,
  textoDoAviso,
  zappConfigurado,
} from "../_shared/zapp-send.ts";

interface PushNotificationRequest {
  user_id?: string;
  title: string;
  body: string;
  icon?: string;
  data?: Record<string, unknown>;
  broadcast?: boolean;
}

interface PushSubscription {
  endpoint: string;
  p256dh: string;
  auth: string;
  user_id: string;
}

type PushResult = "sent" | "expired" | "failed";

/**
 * Validates that a push endpoint URL is a legitimate HTTPS URL pointing to an
 * external push service — not a private IP, loopback, or link-local address.
 * Without this check, a malicious user could insert a fake subscription row
 * pointing to an internal service and cause the edge function to SSRF it.
 */
function isValidPushEndpoint(endpoint: string): boolean {
  let url: URL;
  try {
    url = new URL(endpoint);
  } catch {
    return false;
  }

  if (url.protocol !== "https:") return false;

  const h = url.hostname;

  if (h === "localhost" || h === "::1") return false;
  if (h.endsWith(".local") || h.endsWith(".internal") || h.endsWith(".localhost")) return false;

  const v4 = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (v4) {
    const [a, b] = [Number(v4[1]), Number(v4[2])];
    if (a === 0 || a === 10 || a === 127) return false;
    if (a === 172 && b >= 16 && b <= 31) return false;
    if (a === 192 && b === 168) return false;
    if (a === 169 && b === 254) return false;
    if (a === 100 && b >= 64 && b <= 127) return false;
    if (a >= 224) return false; // multicast / reserved
  }

  return true;
}

// Web Push implementation using fetch API.
// Returns "expired" ONLY for 404/410 (the push service says the subscription is
// gone). Any other failure (transient 5xx/429, VAPID/key errors, network) is
// "failed" and must NOT cause the subscription to be deleted.
async function sendWebPush(
  subscription: PushSubscription,
  payload: string,
  vapidPublicKey: string,
  vapidPrivateKey: string,
  vapidSubject: string
): Promise<PushResult> {
  try {
    // Create JWT for VAPID
    const header = { alg: "ES256", typ: "JWT" };
    const now = Math.floor(Date.now() / 1000);
    const audience = new URL(subscription.endpoint).origin;
    
    const claims = {
      aud: audience,
      exp: now + 12 * 60 * 60, // 12 hours
      sub: vapidSubject,
    };

    // Base64url encode
    const base64UrlEncode = (data: string | Uint8Array): string => {
      const base64 = typeof data === "string" 
        ? btoa(data) 
        : btoa(String.fromCharCode(...data));
      return base64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    };

    const encodedHeader = base64UrlEncode(JSON.stringify(header));
    const encodedPayload = base64UrlEncode(JSON.stringify(claims));
    const unsignedToken = `${encodedHeader}.${encodedPayload}`;

    // Import private key and sign.
    // The web-push generator emits the private key as a raw P-256 scalar
    // (32 bytes, base64url) — NOT a DER PKCS#8 structure. Accept both formats:
    // a 32-byte scalar (derive the JWK x/y from the matching public key) or a
    // full PKCS#8 DER blob.
    const privateKeyDecoded = atob(vapidPrivateKey.replace(/-/g, "+").replace(/_/g, "/"));
    const privateKeyBuffer = Uint8Array.from(privateKeyDecoded, c => c.charCodeAt(0));

    let cryptoKey: CryptoKey;
    if (privateKeyBuffer.length === 32) {
      // Raw P-256 scalar — build a JWK using the public key coordinates.
      const publicKeyDecoded = atob(vapidPublicKey.replace(/-/g, "+").replace(/_/g, "/"));
      const publicKeyRaw = Uint8Array.from(publicKeyDecoded, c => c.charCodeAt(0));
      if (publicKeyRaw.length !== 65 || publicKeyRaw[0] !== 0x04) {
        throw new Error("VAPID_PUBLIC_KEY must be an uncompressed P-256 point (65 bytes, 0x04 prefix)");
      }
      const jwk: JsonWebKey = {
        kty: "EC",
        crv: "P-256",
        x: btoa(String.fromCharCode(...publicKeyRaw.subarray(1, 33)))
          .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""),
        y: btoa(String.fromCharCode(...publicKeyRaw.subarray(33, 65)))
          .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""),
        d: btoa(String.fromCharCode(...privateKeyBuffer)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""),
      };
      cryptoKey = await crypto.subtle.importKey(
        "jwk",
        jwk,
        { name: "ECDSA", namedCurve: "P-256" },
        false,
        ["sign"]
      );
    } else {
      cryptoKey = await crypto.subtle.importKey(
        "pkcs8",
        privateKeyBuffer,
        { name: "ECDSA", namedCurve: "P-256" },
        false,
        ["sign"]
      );
    }

    const signature = await crypto.subtle.sign(
      { name: "ECDSA", hash: { name: "SHA-256" } },
      cryptoKey,
      new TextEncoder().encode(unsignedToken)
    );

    const token = `${unsignedToken}.${base64UrlEncode(new Uint8Array(signature))}`;

    // Guard against SSRF: reject non-HTTPS endpoints and private/loopback addresses.
    if (!isValidPushEndpoint(subscription.endpoint)) {
      console.error(`[send-push-notification] Rejected invalid endpoint: ${subscription.endpoint.substring(0, 60)}`);
      return "failed";
    }

    // Send push notification
    const response = await fetch(subscription.endpoint, {
      method: "POST",
      signal: AbortSignal.timeout(10_000),
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Encoding": "aes128gcm",
        "TTL": "86400",
        "Authorization": `vapid t=${token}, k=${vapidPublicKey}`,
      },
      body: await encryptPushPayload(subscription, payload),
    });

    if (response.status === 201 || response.status === 200) {
      console.log(`Push sent successfully to ${subscription.endpoint.substring(0, 50)}...`);
      return "sent";
    } else if (response.status === 410 || response.status === 404) {
      console.log(`Subscription expired: ${subscription.endpoint.substring(0, 50)}...`);
      return "expired";
    } else {
      const errorBody = (await response.text()).substring(0, 200);
      console.error(`Push failed with status ${response.status}: ${errorBody}`);
      return "failed";
    }
  } catch (error) {
    console.error("Web Push error:", error);
    return "failed";
  }
}

// G18 / A.10.16 — triggers e rotinas do banco gravam o aviso em
// `push_notifications` com status 'pending' e ninguem o transformava em Web
// Push. O pg_cron chama esta funcao com `?mode=dispatch_pending`
// (public.dispatch_pending_push) e cada linha pendente vira push para os
// aparelhos do proprio usuario. Reivindica as linhas com UPDATE condicional
// (status 'pending' -> 'sending'), entao duas execucoes simultaneas nunca
// enviam o mesmo aviso duas vezes. So linhas dos ultimos 2 dias: historico
// antigo nao vira rajada de push. Marcador de dedupe `cron_email_sent` nao e
// aviso ao usuario e fica de fora.
const LOTE_DESPACHO = 50;
const JANELA_DESPACHO_MS = 2 * 24 * 60 * 60 * 1000;
// Linha reivindicada ('sending') carrega `sent_at` = hora da reivindicacao. Se a
// funcao cair ou estourar o tempo no meio do lote, a linha volta para a fila
// depois deste prazo (lote de 50 x 10 s por aparelho cabe com folga).
const PRAZO_RECUPERACAO_MS = 10 * 60 * 1000;

async function despacharPendentes(
  supabase: SupabaseClient,
  cors: Record<string, string>,
  vapid: { publica: string; privada: string; assunto: string },
): Promise<Response> {
  const desde = new Date(Date.now() - JANELA_DESPACHO_MS).toISOString();

  // WhatsApp do Zapp (decisão do dono 2026-12-15): o mesmo aviso que vai para o
  // aparelho vai para o colaborador, no contato e no grupo de trabalho. Sem
  // ZAPP_API_URL/ZAPP_API_KEY nada muda: o caminho antigo segue inteiro.
  const zappLigado = zappConfigurado((nome) => Deno.env.get(nome));

  // Grupos de trabalho fixos (`ZAPP_GROUP_IDS`): usados quando o aviso não
  // aponta um grupo próprio em `data.zapp_group`.
  const zappGruposPadrao = zappLigado
    ? gruposConfigurados((nome) => Deno.env.get(nome))
      .map((chave) => destinoPorGrupo(chave))
      .filter((destino): destino is { kind: "grupo"; chave: string } => destino !== null)
    : [];

  // Recupera o que ficou preso em 'sending' por uma execucao interrompida.
  const { error: recuperaError } = await supabase
    .from("push_notifications")
    .update({ status: "pending", sent_at: null })
    .eq("status", "sending")
    .lt("sent_at", new Date(Date.now() - PRAZO_RECUPERACAO_MS).toISOString())
    .gte("created_at", desde);
  if (recuperaError) console.error("Error recovering stuck push rows:", recuperaError);

  // E417: o aviso de ranking (calculate-rankings) e' gravado como broadcast
  // (`user_id: null`, alvo nos inscritos). O filtro `user_id IS NOT NULL`
  // descartava essas linhas e o aviso nunca saia. Linhas com dono seguem
  // iguais; as sem dono sao resolvidas para os inscritos em push_subscriptions.
  const { data: candidatas, error: candError } = await supabase
    .from("push_notifications")
    .select("id")
    .eq("status", "pending")
    .or("data->>type.is.null,data->>type.neq.cron_email_sent")
    .gte("created_at", desde)
    .order("created_at", { ascending: true })
    .limit(LOTE_DESPACHO);
  if (candError) throw candError;
  if (!candidatas || candidatas.length === 0) {
    return new Response(JSON.stringify({ success: true, claimed: 0, sent: 0 }), {
      status: 200,
      headers: { ...cors, "Content-Type": "application/json" },
    });
  }

  const { data: linhas, error: claimError } = await supabase
    .from("push_notifications")
    .update({ status: "sending", sent_at: new Date().toISOString() })
    .in("id", candidatas.map((c: { id: string }) => c.id))
    .eq("status", "pending")
    .select("id, user_id, title, body, icon, data");
  if (claimError) throw claimError;

  const userIds = [...new Set((linhas ?? []).map((l: { user_id: string | null }) => l.user_id))];
  // Broadcast (user_id null): os destinatarios sao todos os inscritos.
  let consultaInscricoes = supabase.from("push_subscriptions").select("*");
  if (userIds.some((id) => id !== null)) {
    consultaInscricoes = consultaInscricoes.in("user_id", userIds.filter((id) => id !== null));
  }
  const { data: inscricoes, error: subError } = await consultaInscricoes;
  if (subError) {
    // Devolve as linhas para a fila: falha de leitura nao e falha de entrega.
    await supabase
      .from("push_notifications")
      .update({ status: "pending", sent_at: null })
      .in("id", (linhas ?? []).map((l: { id: string }) => l.id));
    throw subError;
  }

  const porUsuario = new Map<string, PushSubscription[]>();
  for (const sub of (inscricoes ?? []) as PushSubscription[]) {
    porUsuario.set(sub.user_id, [...(porUsuario.get(sub.user_id) ?? []), sub]);
  }

  // `profiles.email` e' o contato que a porta do Zapp usa para achar o WhatsApp
  // do colaborador (telefone solto e' recusado por ela). Canal ADICIONAL: falha
  // de leitura aqui nunca devolve a linha nem derruba o push.
  const contatoPorUsuario = new Map<string, string>();
  const idsComDono = userIds.filter((id): id is string => id !== null);
  const temBroadcast = userIds.some((id) => id === null);
  if (zappLigado && (idsComDono.length > 0 || temBroadcast)) {
    const consultaPerfis = supabase.from("profiles").select("id, email");
    const { data: perfis, error: perfilError } = temBroadcast
      ? await consultaPerfis
      : await consultaPerfis.in("id", idsComDono);
    if (perfilError) {
      console.error("Error reading profiles.email for Zapp:", perfilError);
    }
    for (const p of (perfis ?? []) as Array<{ id: string; email: string | null }>) {
      const email = typeof p.email === "string" ? p.email.trim().toLowerCase() : "";
      if (email.includes("@")) contatoPorUsuario.set(p.id, email);
    }
  }

  let enviadas = 0;
  let semAparelho = 0;
  let falhas = 0;
  let zappEnviados = 0;
  let zappFalhas = 0;
  const zappGrupos = new Set<string>();
  const expirados: string[] = [];

  for (const n of (linhas ?? []) as Array<{
    id: string; user_id: string | null; title: string; body: string; icon: string | null; data: unknown;
  }>) {
    const textoAviso = textoDoAviso(n.title, n.body);
    // broadcast (user_id null) -> todos os inscritos; com dono -> so os dele.
    const emailDoDono = n.user_id === null ? null : contatoPorUsuario.get(n.user_id);
    const emailsZapp = n.user_id === null
      ? [...contatoPorUsuario.values()]
      : (emailDoDono ? [emailDoDono] : []);
    for (const email of emailsZapp) {
      const envio = await enviarPorZapp({ kind: "colaborador", email }, textoAviso, {
        requestId: `fast-push-${n.id}`,
      });
      if (envio.ok) zappEnviados++;
      else {
        zappFalhas++;
        console.error(
          `Zapp falhou para o aviso ${n.id}: ${envio.motivo}${
            envio.httpStatus ? ` (HTTP ${envio.httpStatus})` : ""
          }`,
        );
      }
    }
    // Grupo de trabalho: só quando o aviso marca `data.zapp_group` com o JID
    // (<digitos>@g.us). Uma mensagem por grupo e por execução, para o mesmo
    // assunto repetido em várias linhas não virar rajada no grupo.
    const dados = (n.data ?? {}) as Record<string, unknown>;
    const grupoDoAviso = destinoPorGrupo(dados.zapp_group);
    const gruposDoAviso = grupoDoAviso ? [grupoDoAviso] : zappGruposPadrao;
    for (const grupo of gruposDoAviso) {
      if (zappGrupos.has(grupo.chave)) continue;
      zappGrupos.add(grupo.chave);
      const envio = await enviarPorZapp(grupo, textoAviso, {
        requestId: `fast-push-grupo-${n.id}`,
      });
      if (envio.ok) zappEnviados++;
      else {
        zappFalhas++;
        console.error(`Zapp falhou para o grupo ${grupo.chave}: ${envio.motivo}`);
      }
    }

    const subs = n.user_id === null
      ? [...porUsuario.values()].flat()
      : (porUsuario.get(n.user_id) ?? []);
    if (subs.length === 0) {
      // Sem aparelho inscrito nao e erro: o aviso segue na Central do app.
      semAparelho++;
      const { error: semError } = await supabase
        .from("push_notifications")
        .update({ status: "no_subscription", sent_at: new Date().toISOString() })
        .eq("id", n.id);
      if (semError) console.error("Error marking no_subscription:", semError);
      continue;
    }

    const payload = JSON.stringify({
      title: n.title,
      body: n.body,
      icon: n.icon || "/pwa-icons/icon-192x192.png",
      data: n.data,
      timestamp: Date.now(),
    });
    let ok = 0;
    for (const sub of subs) {
      const r = await sendWebPush(sub, payload, vapid.publica, vapid.privada, vapid.assunto);
      if (r === "sent") ok++;
      else if (r === "expired") expirados.push(sub.endpoint);
    }
    if (ok > 0) enviadas++;
    else falhas++;
    const { error: finalError } = await supabase
      .from("push_notifications")
      .update({
        status: ok > 0 ? "sent" : "failed",
        sent_at: new Date().toISOString(),
        error_message: ok > 0 ? null : "Nenhum aparelho aceitou o envio",
      })
      .eq("id", n.id);
    if (finalError) console.error("Error saving push result:", finalError);
  }

  if (expirados.length > 0) {
    const { error: deleteError } = await supabase
      .from("push_subscriptions")
      .delete()
      .in("endpoint", expirados);
    if (deleteError) console.error("Error deleting expired subscriptions:", deleteError);
  }

  return new Response(
    JSON.stringify({
      success: true,
      claimed: (linhas ?? []).length,
      sent: enviadas,
      no_subscription: semAparelho,
      failed: falhas,
      zapp: { sent: zappEnviados, failed: zappFalhas },
    }),
    { status: 200, headers: { ...cors, "Content-Type": "application/json" } },
  );
}

Deno.serve(async (req: Request): Promise<Response> => {
  const preflight = handleCorsPreflight(req);
  if (preflight) return preflight;

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    // Accept service-role key (internal Edge Function calls) or valid user JWT
    const authHeader = req.headers.get("Authorization") || req.headers.get("authorization");
    const providedKey = authHeader?.match(/^Bearer\s+(.+)$/i)?.[1];
    // E097: o despacho do pg_cron entra com x-cron-secret. public.dispatch_pending_push nao
    // envia mais a service_role_key guardada no banco (era a recusa 401 de um pedido por
    // minuto); quem manda o segredo do cron so pode fazer isto, nunca o envio avulso.
    // verify_jwt=false: o gateway nao valida JWT antes do codigo, entao sem Authorization
    // so passa quando o modo e dispatch_pending e o x-cron-secret confere.
    const modoDespacho = new URL(req.url).searchParams.get("mode") === "dispatch_pending";
    const segredoCron = Deno.env.get("CRON_SECRET") ?? "";
    const cronAutorizado =
      modoDespacho &&
      segredoCron !== "" &&
      secretEquals(req.headers.get("x-cron-secret") ?? "", segredoCron);
    let callerUserId: string | null = null;
    const isServiceRole = providedKey === supabaseServiceKey;
    if (!providedKey && !cronAutorizado) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...getCorsHeaders(req), "Content-Type": "application/json" },
      });
    }
    if (!isServiceRole && !cronAutorizado) {
      const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
      const userClient = createClient(supabaseUrl, anonKey);
      const { data: { user }, error: authError } = await userClient.auth.getUser(providedKey);
      if (authError || !user) {
        return new Response(JSON.stringify({ error: "Unauthorized" }), {
          status: 401,
          headers: { ...getCorsHeaders(req), "Content-Type": "application/json" },
        });
      }
      callerUserId = user.id;
    }

    const vapidPublicKey = Deno.env.get("VAPID_PUBLIC_KEY");
    const vapidPrivateKey = Deno.env.get("VAPID_PRIVATE_KEY");
    const vapidSubject = Deno.env.get("VAPID_SUBJECT") || "mailto:admin@fastgrava.com";

    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // A.16.50/A.16.59: notificar em massa (broadcast) nao tinha teto por
    // chamador. O despacho do pg_cron entra com service role e fica fora: a
    // cota dele e o proprio relogio do cron.
    if (!isServiceRole) {
      const rateLimited = await checkRateLimit(supabase, {
        endpoint: "send-push-notification",
        identity: {
          userId: callerUserId,
          ip: req.headers.get("x-forwarded-for"),
        },
        max: 60,
        windowSeconds: 3600,
        corsHeaders: getCorsHeaders(req),
        requestId: getOrCreateRequestId(req),
      });
      if (rateLimited) return rateLimited;
    }

    // G18: despacho das linhas 'pending' (service role ou, desde a E097, o segredo do cron).
    if ((isServiceRole || cronAutorizado) && modoDespacho) {
      if (!vapidPublicKey || !vapidPrivateKey) {
        return new Response(
          JSON.stringify({ error: "Envio de push nao configurado: VAPID_PUBLIC_KEY e/ou VAPID_PRIVATE_KEY ausentes", claimed: 0 }),
          { status: 503, headers: { ...getCorsHeaders(req), "Content-Type": "application/json" } }
        );
      }
      return await despacharPendentes(supabase, getCorsHeaders(req), {
        publica: vapidPublicKey,
        privada: vapidPrivateKey,
        assunto: vapidSubject,
      });
    }

    // A.10.56: o corpo passa por schema (teto de tamanho em title/body/icon/data
    // e user_id em uuid) em vez de desestruturar o JSON cru. Resposta 400 no
    // mesmo formato das outras funcoes: { error, details, requestId }.
    const parsed = await parseOrError(pushNotificationPayloadSchema, req, {
      corsHeaders: getCorsHeaders(req),
      requestId: getOrCreateRequestId(req),
    });
    if (parsed.response) return parsed.response;
    const { user_id, title, body, icon, data, broadcast }: PushNotificationRequest = parsed.data;

    // A.13.39: quem notifica outra pessoa ou faz broadcast sao os papeis de
    // gestao; o conjunto e o mesmo dos outros gates do dominio (update-operator,
    // create-operator, send-email-report). Antes desta unificacao o primeiro
    // gate exigia coordinator/admin e o segundo admin/manager, entao um
    // coordinator passava no primeiro e era recusado no segundo — o broadcast
    // da UI nunca funcionava. Roles lidas da service role: a policy de
    // user_roles e do proprio usuario e devolvia vazio para os demais papeis.
    const GESTORES = ["coordinator", "manager", "admin"];
    // Only coordinators/managers/admins can broadcast; operators can only notify themselves
    if (!isServiceRole && (broadcast || (user_id && user_id !== callerUserId))) {
      const { data: roleRows, error: roleCheckError } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", callerUserId!)
        .eq("is_active", true);
      if (roleCheckError) {
        return new Response(
          JSON.stringify({ error: "Falha ao verificar permissão" }),
          { status: 500, headers: { ...getCorsHeaders(req), "Content-Type": "application/json" } }
        );
      }
      if (!(roleRows ?? []).some((r: { role: string }) => GESTORES.includes(r.role))) {
        return new Response(
          JSON.stringify({ error: "Sem permissão para enviar notificações a outros usuários" }),
          { status: 403, headers: { ...getCorsHeaders(req), "Content-Type": "application/json" } }
        );
      }
    }

    // Non-broadcast requests must always provide a user_id
    if (!broadcast) {
      if (!user_id) {
        return new Response(JSON.stringify({ error: "user_id is required for non-broadcast push" }), {
          status: 400,
          headers: { ...getCorsHeaders(req), "Content-Type": "application/json" },
        });
      }
      if (!isServiceRole && user_id !== callerUserId) {
        return new Response(JSON.stringify({ error: "Forbidden: cannot send to another user's subscriptions" }), {
          status: 403,
          headers: { ...getCorsHeaders(req), "Content-Type": "application/json" },
        });
      }
    }

    console.log("Sending push notification:", { user_id, title, broadcast });

    // Sem as chaves VAPID nao existe provedor de envio: o caminho de reserva
    // apenas logava "would send" e incrementava o contador de sucesso, gravando
    // a notificacao como "sent" sem que nada tivesse saido (etapa 129 do plano
    // de QA). Canal sem provedor configurado nao e falha de entrega: registra o
    // estado proprio `provider_not_configured` (mesmo padrao da etapa 016 em
    // tpm-notifications; `push_notifications.status` e `text` livre, sem CHECK)
    // com o motivo em `error_message`, e devolve erro de configuracao antes de
    // buscar as inscricoes.
    if (!vapidPublicKey || !vapidPrivateKey) {
      const motivo = "Envio de push nao configurado: VAPID_PUBLIC_KEY e/ou VAPID_PRIVATE_KEY ausentes";
      console.error(motivo);
      const { error: registroError } = await supabase
        .from("push_notifications")
        .insert({
          user_id: broadcast ? null : user_id,
          title,
          body,
          icon,
          data,
          status: "provider_not_configured",
          error_message: motivo,
        });
      if (registroError) {
        console.error("Falha ao registrar notificacao sem provedor:", registroError.message);
      }
      return new Response(
        JSON.stringify({ error: motivo, sent: 0, vapid_configured: false }),
        { status: 503, headers: { ...getCorsHeaders(req), "Content-Type": "application/json" } }
      );
    }

    // Fetch subscriptions
    let subscriptionsQuery = supabase.from("push_subscriptions").select("*");

    if (!broadcast && user_id) {
      subscriptionsQuery = subscriptionsQuery.eq("user_id", user_id);
    }

    const { data: subscriptions, error: subError } = await subscriptionsQuery;

    if (subError) {
      console.error("Error fetching subscriptions:", subError);
      throw subError;
    }

    if (!subscriptions || subscriptions.length === 0) {
      console.log("No subscriptions found");
      return new Response(
        JSON.stringify({ success: true, message: "No subscriptions found", sent: 0 }),
        { status: 200, headers: { ...getCorsHeaders(req), "Content-Type": "application/json" } }
      );
    }

    console.log(`Found ${subscriptions.length} subscriptions`);

    // Create notification record
    const { data: notification, error: notifError } = await supabase
      .from("push_notifications")
      .insert({
        user_id: broadcast ? null : user_id,
        title,
        body,
        icon,
        data,
        status: "sending",
      })
      .select()
      .single();

    if (notifError) {
      console.error("Error creating notification record:", notifError);
    }

    const payload = JSON.stringify({
      title,
      body,
      icon: icon || "/pwa-icons/icon-192x192.png",
      data,
      timestamp: Date.now(),
    });

    // Send to each subscription
    let successCount = 0;
    const expiredEndpoints: string[] = [];

    for (const sub of subscriptions as PushSubscription[]) {
      try {
        if (vapidPublicKey && vapidPrivateKey) {
          const result = await sendWebPush(sub, payload, vapidPublicKey, vapidPrivateKey, vapidSubject);
          if (result === "sent") {
            successCount++;
          } else if (result === "expired") {
            // Only 404/410 means the subscription is truly gone — safe to delete.
            expiredEndpoints.push(sub.endpoint);
          }
          // result === "failed": transient/config error — keep the subscription.
        }
      } catch (error) {
        console.error(`Error sending to ${sub.endpoint}:`, error);
      }
    }

    // Clean up expired subscriptions
    if (expiredEndpoints.length > 0) {
      const { error: deleteError } = await supabase
        .from("push_subscriptions")
        .delete()
        .in("endpoint", expiredEndpoints);

      if (deleteError) {
        console.error("Error deleting expired subscriptions:", deleteError);
      } else {
        console.log(`Deleted ${expiredEndpoints.length} expired subscriptions`);
      }
    }

    // Update notification status
    if (notification) {
      await supabase
        .from("push_notifications")
        .update({
          status: successCount > 0 ? "sent" : "failed",
          sent_at: new Date().toISOString(),
        })
        .eq("id", notification.id);
    }

    console.log(`Push notification sent to ${successCount}/${subscriptions.length} subscribers`);

    return new Response(
      JSON.stringify({
        success: true,
        sent: successCount,
        total: subscriptions.length,
        notification_id: notification?.id,
        vapid_configured: !!(vapidPublicKey && vapidPrivateKey),
      }),
      {
        status: 200,
        headers: { ...getCorsHeaders(req), "Content-Type": "application/json" },
      }
    );
  } catch (error: unknown) {
    console.error("Error in send-push-notification:", error);
    return new Response(
      JSON.stringify({ error: "Internal server error" }),
      {
        status: 500,
        headers: { ...getCorsHeaders(req), "Content-Type": "application/json" },
      }
    );
  }
});
