// Ponte autenticada entre o painel TPM e o cron-only tpm-notifications (F-011).
//
// `tpm-notifications` exige o segredo de cron (fail-closed) porque processa a
// fila de todos os usuários; o browser não pode chamá-la. Esta function valida
// a sessão e o papel do operador e então pede o envio de um teste REAL pelo
// mesmo caminho do envio de produção — sem provedor configurado ela responde
// `provider_not_configured` e nada é enviado.
//
// Docs: https://supabase.com/docs/guides/functions

import { createClient } from 'npm:@supabase/supabase-js@2.120.0';
import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';

import { authenticate, jsonError, jsonOk, requireRole } from '../_shared/auth.ts';
import { handleCorsPreflight, getCorsHeaders } from '../_shared/cors.ts';
import { getOrCreateRequestId } from '../_shared/logger.ts';
import { camposDeZod } from '../_shared/contractError.ts';
import { tpmNotificationTestSchema } from '../_shared/validation.ts';

const PAPEIS_PERMITIDOS = ['admin', 'manager', 'coordinator', 'operator'] as const;

serve(async (req) => {
  const preflight = handleCorsPreflight(req);
  if (preflight) return preflight;

  const requestId = getOrCreateRequestId(req);
  const corsHeaders = { ...getCorsHeaders(req), 'x-request-id': requestId };
  const opts = { requestId, corsHeaders };

  if (req.method !== 'POST') {
    return jsonError('method_not_allowed', 'Use POST.', { ...opts, status: 405 });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
  const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

  const auth = await authenticate(req, { supabaseUrl, supabaseAnonKey, ...opts });
  if (!auth.ok) return auth.response;

  const forbidden = requireRole(auth.ctx, [...PAPEIS_PERMITIDOS], opts);
  if (forbidden) return forbidden;

  let bruto: unknown;
  try {
    bruto = await req.json();
  } catch {
    return jsonError('invalid_body', 'Corpo JSON inválido.', { ...opts, status: 400 });
  }

  // O envelope de erro desta function é lido pelo painel em `error.code` e
  // `error.message` (useTpmNotificationTest.ts:91), por isso o schema valida mas
  // a resposta continua saindo por `jsonError` com os mesmos códigos. Antes
  // `recipient_ids` não era conferido: um valor que não fosse array quebrava o
  // `.filter` abaixo e virava 500 em vez de 400.
  const validado = tpmNotificationTestSchema.safeParse(bruto);
  if (!validado.success) {
    const campos = camposDeZod(validado.error, bruto);
    const problemaDeCanal = campos.some((c) => c.field === 'channel');
    return jsonError(
      problemaDeCanal ? 'invalid_channel' : 'invalid_body',
      // Push é testado no próprio navegador e não passa por provedor externo.
      campos[0]?.message ?? 'Corpo da requisição inválido.',
      { ...opts, status: 400, details: { fields: campos } },
    );
  }
  const corpo = validado.data;
  const canal = corpo.channel;

  // Destinatário: o e-mail do próprio solicitante, salvo quando ele informa
  // destinatários que já estão na lista de inscritos do canal. Resolver no
  // servidor impede usar o teste como relay de e-mail para terceiros.
  const supabase = createClient(supabaseUrl, serviceKey);

  const { data: inscritos, error: inscritosError } = await supabase
    .from('user_notification_settings')
    .select('user_id')
    .eq(canal === 'email' ? 'email_enabled' : 'whatsapp_enabled', true);

  if (inscritosError) {
    console.error(`[${requestId}] tpm-notification-test: falha ao listar inscritos`, inscritosError.message);
    return jsonError('settings_unavailable', 'Não foi possível ler as preferências de notificação.', { ...opts, status: 500 });
  }

  const idsInscritos = new Set((inscritos ?? []).map(i => i.user_id));
  const pedidos = (corpo.recipient_ids ?? []).filter(id => idsInscritos.has(id));

  if (pedidos.length === 0) {
    // Sem inscritos reconhecidos, o teste vai para o solicitante: é o único
    // destinatário que ele pode comprovar como próprio.
    pedidos.push(auth.ctx.userId);
  }

  const { data: usuarios, error: usuariosError } = await supabase.auth.admin.listUsers({ page: 1, perPage: 1000 });
  if (usuariosError) {
    console.error(`[${requestId}] tpm-notification-test: falha ao listar usuários`, usuariosError.message);
    return jsonError('recipients_unavailable', 'Não foi possível resolver os destinatários.', { ...opts, status: 500 });
  }

  const emails = pedidos
    .filter(id => id === auth.ctx.userId || idsInscritos.has(id))
    .map(id => usuarios.users.find(u => u.id === id)?.email)
    .filter((email): email is string => Boolean(email));

  if (emails.length === 0) {
    return jsonError('no_recipient', 'Nenhum destinatário com e-mail cadastrado.', { ...opts, status: 422 });
  }

  // `tpm-notifications` e cron-only: requireCronSecret(failClosed) aceita o
  // CRON_SECRET em `x-cron-secret` (ou no Bearer), NAO a service-role key. A
  // versao original mandava `Bearer <service_role>` e levava 401 em todo teste.
  // O `apikey` continua sendo a service-role porque e o que o gateway de
  // Functions exige para rotear a chamada.
  const cronSecret = Deno.env.get('CRON_SECRET');
  if (!cronSecret) {
    return jsonError(
      'cron_secret_missing',
      'CRON_SECRET nao esta configurado neste projeto: sem ele a ponte nao pode acionar tpm-notifications.',
      { ...opts, status: 503 },
    );
  }

  const resposta = await fetch(`${supabaseUrl}/functions/v1/tpm-notifications`, {
    method: 'POST',
    signal: AbortSignal.timeout(20_000),
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${cronSecret}`,
      'x-cron-secret': cronSecret,
      apikey: serviceKey,
      'x-request-id': requestId,
    },
    body: JSON.stringify({
      action: 'test',
      recipient: emails[0],
      machine_id: corpo.machine_id ?? null,
    }),
  });

  const resultado = await resposta.json().catch(() => ({}));

  if (!resposta.ok) {
    return jsonError('upstream_error', String(resultado?.error ?? 'Falha ao solicitar o teste.'), { ...opts, status: resposta.status });
  }

  return jsonOk(
    {
      success: Boolean(resultado?.success),
      channel: canal,
      sent: resultado?.success ? emails.length : 0,
      recipients: emails,
      reason: resultado?.success ? undefined : resultado?.reason ?? 'delivery_failed',
      error: resultado?.error,
    },
    opts,
  );
});
