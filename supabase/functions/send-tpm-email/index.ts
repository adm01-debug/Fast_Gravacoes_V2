import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "npm:@supabase/supabase-js@2.120.0";
import { requireCronSecret } from "../_shared/cronAuth.ts";
import { escapeHtml } from "../_shared/htmlEscape.ts";
import { parseOrError } from "../_shared/validation.ts";
import { getOrCreateRequestId } from "../_shared/logger.ts";
import { tpmAlertWebhookSchema } from "../_shared/validation.ts";

import { getCorsHeaders } from "../_shared/cors.ts";

// O runtime das edge functions roda em UTC: `toLocaleString('pt-BR')` sem fuso
// mostrava o horario tres horas adiantado nas ordens de servico e nos avisos.
function formatSaoPaulo(value: string | null | undefined): string {
  const date = value ? new Date(value) : new Date();
  if (Number.isNaN(date.getTime())) return 'N/A';
  return date.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: getCorsHeaders(req) });
  }

  // Triggered only by the Supabase DB webhook on maintenance_alerts INSERT —
  // requires the shared secret configured on that webhook's headers.
  const unauthorized = requireCronSecret(req, { failClosed: true, corsHeaders: getCorsHeaders(req) });
  if (unauthorized) return unauthorized;

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    // The cron-secret guard above is the authorization. This function used to
    // also demand a second credential equal to SUPABASE_SERVICE_ROLE_KEY, but
    // its only real caller (the trigger_send_tpm_email() webhook) authenticates
    // with the runtime_config key, which is a different value — so every
    // legitimate call was rejected with 401. A caller with no credential at all
    // is still refused.
    const providedKey = req.headers.get('authorization')?.match(/^Bearer\s+(.+)$/i)?.[1] || req.headers.get('x-api-key');
    if (!providedKey) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
      });
    }

    const resendApiKey = Deno.env.get('RESEND_API_KEY');

    const supabase = createClient(supabaseUrl, supabaseKey);
    const parsed = await parseOrError(tpmAlertWebhookSchema, req, { corsHeaders: getCorsHeaders(req), requestId: getOrCreateRequestId(req) });
    if (parsed.response) return parsed.response;
    const { record, event_type } = parsed.data;

    console.log('[send-tpm-email] Payload received:', event_type, 'machine_id:', record?.machine_id);
    
    if (event_type !== 'INSERT' || !record) {
      return new Response(JSON.stringify({ message: 'Ignore non-insert events' }), { status: 200 });
    }

    const alert = record;
    
    // 1. Fetch machine info
    const { data: machine } = await supabase
      .from('machines')
      .select('name, code')
      .eq('id', alert.machine_id ?? '')
      .single();

    // 2. Find users who should receive this notification
    const { data: subscribers } = await supabase
      .from('user_notification_settings')
      .select('user_id, email_enabled, notification_types, machine_filters')
      .eq('email_enabled', true);

    if (!subscribers || subscribers.length === 0) {
      return new Response(JSON.stringify({ message: 'No email subscribers found' }), { status: 200 });
    }

    const filteredSubscribers = subscribers.filter(s => {
      // notification_types / machine_filters can be NULL in the DB — guard against it.
      const types = s.notification_types ?? [];
      const machineFilters = s.machine_filters ?? [];
      const typeMatch = alert.alert_type ? types.includes(alert.alert_type) : false;
      // machine_filters vazio = inscrição em todas as máquinas (ver default em
      // 20260508115841). Sem parênteses, `?:` tem precedência menor que `||`
      // e um array vazio exigiria conter o machine_id — filtro errado.
      const machineMatch = machineFilters.length === 0 ||
        (alert.machine_id != null && machineFilters.includes(alert.machine_id));
      return typeMatch && machineMatch;
    });

    if (filteredSubscribers.length === 0) {
      return new Response(JSON.stringify({ message: 'No matching subscribers for this alert' }), { status: 200 });
    }

    // 3. Get subscriber emails — must paginate: default listUsers() returns only 50 rows
    const subscriberIds = new Set(filteredSubscribers.map(s => s.user_id));
    const emailById = new Map<string, string>();
    const perPage = 1000;
    for (let page = 1; ; page++) {
      const { data: usersData, error: usersError } = await supabase.auth.admin.listUsers({ page, perPage });
      if (usersError) throw usersError;
      const users = usersData?.users ?? [];
      for (const u of users) {
        if (u.email && subscriberIds.has(u.id)) emailById.set(u.id, u.email);
      }
      if (users.length < perPage || emailById.size >= subscriberIds.size) break;
    }
    const subscriberEmails = filteredSubscribers
      .map(s => emailById.get(s.user_id))
      .filter((email): email is string => !!email);

    if (subscriberEmails.length === 0) {
      return new Response(JSON.stringify({ message: 'No subscriber emails found' }), { status: 200 });
    }

    // 3.5. Template publicado na aba "Notificações TPM" (severidade × canal).
    // A tela grava em `tpm_notification_templates_published` e nada lia essa
    // tabela: o e-mail saía sempre com o texto fixo abaixo, então editar e
    // publicar um template não mudava nada no envio real.
    const { data: publishedTemplate } = await supabase
      .from('tpm_notification_templates_published')
      .select('subject, template_body')
      .eq('channel', 'email')
      .eq('severity', alert.alert_type ?? '')
      .order('published_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    const templateVars: Record<string, string> = {
      machine_name: machine?.name ?? '',
      machine_code: machine?.code ?? '',
      due_date: formatSaoPaulo(alert.created_at),
      days: String(alert.days ?? ''),
      message: alert.message ?? '',
    };

    const renderTemplate = (texto: string): string =>
      texto.replace(/\{\{\s*([a-z_]+)\s*\}\}/gi, (_m, chave: string) =>
        escapeHtml(templateVars[chave.toLowerCase()] ?? ''));

    const customBody = publishedTemplate?.template_body?.trim();
    const customSubject = publishedTemplate?.subject?.trim();

    // 4. Send email via Resend
    if (resendApiKey) {
      const iconMap: Record<string, string> = { upcoming: '📅', due: '⚠️', overdue: '🔴', critical: '🚨' };
      const titleMap: Record<string, string> = { upcoming: 'Manutenção Próxima', due: 'Manutenção Vencendo', overdue: 'Manutenção Atrasada', critical: 'ALERTA CRÍTICO' };

      const htmlContent = `
        <div style="font-family: sans-serif; padding: 20px; border: 1px solid #eee; border-radius: 8px;">
          <h2 style="color: #f97316;">${iconMap[alert.alert_type ?? ''] ?? '⚠️'} ${escapeHtml(titleMap[alert.alert_type ?? ''] ?? 'Alerta de manutenção')}</h2>
          <p>Olá,</p>
          <p>Uma nova notificação de manutenção foi gerada para o sistema TPM:</p>
          <div style="background: #f9fafb; padding: 15px; border-radius: 6px; margin: 20px 0;">
            <p><strong>Máquina:</strong> ${escapeHtml(machine?.name)} (${escapeHtml(machine?.code)})</p>
            <p><strong>Mensagem:</strong> ${escapeHtml(alert.message ?? '')}</p>
            <p><strong>Data/Hora:</strong> ${escapeHtml(formatSaoPaulo(alert.created_at))}</p>
          </div>
          <p>Para mais detalhes e execução da manutenção, acesse o painel TPM:</p>
          <a href="${Deno.env.get('PUBLIC_URL') || '#'}/tpm" style="display: inline-block; padding: 10px 20px; background: #f97316; color: white; text-decoration: none; border-radius: 6px;">Ver Painel TPM</a>
          <p style="margin-top: 30px; font-size: 12px; color: #666;">52 STÚDIOS DE GRAVAÇÃO - Sistema de Gestão de Produção</p>
        </div>
      `;

      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        signal: AbortSignal.timeout(10_000),
        headers: {
          'Authorization': `Bearer ${resendApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: '52 STÚDIOS DE GRAVAÇÃO TPM <notifications@resend.dev>',
          to: subscriberEmails,
          subject: customSubject
            ? renderTemplate(customSubject)
            : `${iconMap[alert.alert_type ?? ''] ?? '⚠️'} Alerta TPM: ${machine?.code}`,
          html: customBody
            ? `<div style="font-family: sans-serif; padding: 20px;">${renderTemplate(customBody).replace(/\r?\n/g, '<br />')}</div>`
            : htmlContent,
        }),
      });

      if (!response.ok) {
        const error = await response.text();
        throw new Error(`Failed to send email: ${error}`);
      }
    }

    // Sem provedor não houve envio: reportar falha em vez de 'success' com notified.
    if (!resendApiKey) {
      console.error('[send-tpm-email] RESEND_API_KEY ausente: nenhum e-mail foi enviado.');
      return new Response(JSON.stringify({ success: false, notified: 0, reason: 'email_provider_not_configured' }), { headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' } });
    }

    return new Response(JSON.stringify({ success: true, notified: subscriberEmails.length }), { headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' } });
  } catch (error: unknown) {
    console.error('[send-tpm-email] Error:', error instanceof Error ? error.message : String(error));
    return new Response(JSON.stringify({ error: 'Internal server error' }), { status: 500, headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' } });
  }
});
