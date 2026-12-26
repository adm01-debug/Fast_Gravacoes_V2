import { createClient } from 'npm:@supabase/supabase-js@2.120.0';
import { requireCronSecret, requireUserOrCronSecret } from '../_shared/cronAuth.ts';

import { getCorsHeaders, handleCorsPreflight } from "../_shared/cors.ts";
import { limitarDetalhes, tokenDoBearer } from './detalhes.ts';

Deno.serve(async (req) => {
  const preflight = handleCorsPreflight(req);
  if (preflight) return preflight;

  // Writes to the security_events audit table with the service-role key, so
  // gate it behind CRON_SECRET when configured (prevents forged audit records).
  // Writes to security_events (the audit trail) — fail closed so forged
  // records can't be planted just because CRON_SECRET isn't configured yet.
  // Escreve na trilha `security_events` com service_role. Dois chamadores
  // legítimos: crons do servidor (CRON_SECRET) e o próprio app em nome do
  // usuário logado (assinatura eletrônica, reautenticação, eventos de
  // segurança, teste de notificação TPM — enviados com o JWT da sessão).
  // Exigir só CRON_SECRET dava 401 em todos esses cinco caminhos e os
  // registros sumiam sem erro visível. `requireUserOrCronSecret` aceita
  // sessão válida OU o segredo, nunca um request sem credencial.
  const unauthorized = await requireUserOrCronSecret(req, {
    supabaseUrl: Deno.env.get('SUPABASE_URL')!,
    supabaseAnonKey: Deno.env.get('SUPABASE_ANON_KEY')!,
    corsHeaders: getCorsHeaders(req),
  });
  if (unauthorized) return unauthorized;

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseKey);

    // This endpoint is gated by CRON_SECRET above, so it may legitimately be
    // called by trusted server-side code with no end-user context (system
    // events). When the caller DOES forward an end-user's session, though,
    // verify it and bind the event to that JWT-derived identity so a caller
    // can't forge audit records attributed to another user.
    const authHeader = req.headers.get('authorization');
    let jwtIdentity: { id: string; email: string | null } | null = null;
    const token = tokenDoBearer(authHeader);
    if (token) {
      const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
      const userClient = createClient(supabaseUrl, anonKey);
      const { data: { user }, error: authError } = await userClient.auth.getUser(token);
      // Bearer que não resolve usuário (ex.: service_role do padrão
      // dual-header dos crons) não é rejeitado — a chamada já passou no
      // CRON_SECRET acima; registra sem identidade vinculada.
      if (!authError && user) {
        jwtIdentity = { id: user.id, email: user.email ?? null };
      }
    }

    const payload = await req.json().catch(() => null);
    if (!payload || typeof payload !== 'object') {
      return new Response(JSON.stringify({ error: 'Invalid request body' }), {
        status: 400,
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
      });
    }

    const ALLOWED_EVENT_TYPES = new Set([
      'login_success', 'login_failed', 'logout', 'password_change',
      'mfa_enabled', 'mfa_disabled', 'new_device', 'suspicious_activity',
      'rate_limit_exceeded', 'permission_denied', 'token_refresh',
      // Eventos que o proprio app registra: assinatura eletronica de operacao e
      // reverificacao de identidade (etapa 218 - antes gravados direto no banco).
      'electronic_signature', 'reauth_success', 'reauth_failed',
      // Trilhas de notificacao e bloqueio geografico (etapas 220 e 223).
      'notification_test', 'geo_blocked',
    ]);
    const ALLOWED_SEVERITIES = new Set(['info', 'low', 'medium', 'high', 'warning', 'error', 'critical']);

    // Campos extras que algumas trilhas carregam no details (geo/notificacao).
    const ALLOWED_CHANNELS = new Set(['email', 'whatsapp', 'push']);
    const ALLOWED_NOTIFICATION_STATUS = new Set(['success', 'failure', 'provider_not_configured']);

    if (!payload.event_type || !ALLOWED_EVENT_TYPES.has(payload.event_type)) {
      return new Response(JSON.stringify({ error: 'Invalid event_type' }), {
        status: 400,
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
      });
    }
    if (!payload.severity || !ALLOWED_SEVERITIES.has(payload.severity)) {
      return new Response(JSON.stringify({ error: 'Invalid severity' }), {
        status: 400,
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
      });
    }

    // Reject if the caller-supplied user_id doesn't match the authenticated
    // JWT principal (when one was provided) — prevents forging audit records
    // for other users.
    if (jwtIdentity && payload.user_id && payload.user_id !== jwtIdentity.id) {
      return new Response(JSON.stringify({ error: 'Forbidden' }), {
        status: 403,
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
      });
    }

    const details: Record<string, unknown> =
      typeof payload.details === 'object' && payload.details !== null ? { ...payload.details } : {};

    if (payload.event_type === 'notification_test' || payload.event_type === 'notification_sent') {
      if (!ALLOWED_CHANNELS.has(payload.channel) || !ALLOWED_NOTIFICATION_STATUS.has(payload.status)) {
        return new Response(JSON.stringify({ error: 'Invalid channel or status' }), {
          status: 400,
          headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
        });
      }
      details.channel = payload.channel;
      details.status = payload.status;
      details.machine_id = payload.machine_id ?? null;
      details.recipient = payload.recipient ?? null;
      if (payload.error_message) details.error_message = String(payload.error_message).slice(0, 500);
      if (typeof payload.payload === 'object' && payload.payload !== null) {
        details.payload = payload.payload;
      }
    }

    if (payload.event_type === 'geo_blocked') {
      if (!payload.country_code || !payload.action) {
        return new Response(JSON.stringify({ error: 'Invalid geo event' }), {
          status: 400,
          headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
        });
      }
      details.country_code = String(payload.country_code).slice(0, 2).toUpperCase();
      details.country_name = payload.country_name ?? null;
      details.action = String(payload.action).slice(0, 40);
      details.request_path = payload.request_path ?? null;
    }

    const { data: event, error } = await supabase
      .from('security_events')
      .insert({
        event_type: payload.event_type,
        severity: payload.severity,
        user_id: jwtIdentity?.id ?? payload.user_id ?? null,
        user_email: jwtIdentity?.email ?? payload.user_email ?? null,
        ip_address: payload.ip_address ?? null,
        user_agent: payload.user_agent ?? null,
        // `actor_source` diz se o autor veio da sessão ou foi declarado por
        // quem tem o segredo de cron; fica por último para não ser forjado.
        // Sessão que passou no gate mas não resolveu aqui não vira `cron`.
        details: {
          ...limitarDetalhes(details),
          actor_source: jwtIdentity ? 'jwt' : requireCronSecret(req, { failClosed: true }) ? 'nao_verificado' : 'cron',
        },
      })
      .select()
      .single();

    if (error) throw error;

    return new Response(
      JSON.stringify({ success: true, event_id: event.id }),
      { headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' }, status: 200 }
    );
  } catch (err: unknown) {
    console.error('Error in security-alert:', err instanceof Error ? err.message : err);
    return new Response(
      JSON.stringify({ error: 'Internal server error' }),
      { headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' }, status: 500 }
    );
  }
});
