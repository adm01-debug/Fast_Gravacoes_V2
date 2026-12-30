import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "npm:@supabase/supabase-js@2.120.0";
import { requireCronSecret } from "../_shared/cronAuth.ts";
import { escapeHtml } from "../_shared/htmlEscape.ts";
import { parseOrError } from "../_shared/validation.ts";
import { getOrCreateRequestId } from "../_shared/logger.ts";
import { tpmExecutionAlertWebhookSchema } from "../_shared/validation.ts";

function safeImageUrl(url: unknown): string | null {
  if (typeof url !== 'string') return null;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:') return null;
    return escapeHtml(url);
  } catch {
    return null;
  }
}

import { getCorsHeaders, handleCorsPreflight } from "../_shared/cors.ts";
import { destinatariosDoEmail, usuariosComEmail } from "../_shared/destinatariosDeEmail.ts";
import { enviarAvisoAColaboradores, type ConsultaDePerfis } from "../_shared/zapp-send.ts";

// O runtime das edge functions roda em UTC: `toLocaleString('pt-BR')` sem fuso
// mostrava o horario tres horas adiantado nas ordens de servico e nos avisos.
function formatSaoPaulo(value: string | null | undefined): string {
  const date = value ? new Date(value) : new Date();
  if (Number.isNaN(date.getTime())) return 'N/A';
  return date.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });
}

/**
 * Chave de idempotencia do aviso de risco de perda.
 *
 * Usa o `id` da linha de `tpm_execution_alerts`: cada alerta novo vira entrega
 * nova, e a repeticao do webhook do MESMO alerta (mesmo id) nao duplica. Sem o
 * id (payload antigo), cai na assinatura completa, inclusive o horario, para
 * nao engolir um segundo alerta do mesmo parametro na mesma execucao.
 */
export function requestIdDoAlerta(alerta: {
  id?: string | null;
  execution_id?: string | null;
  parameter_name?: string | null;
  created_at?: string | null;
}): string {
  const id = typeof alerta.id === 'string' && alerta.id.trim() ? alerta.id.trim() : null;
  if (id) return `risco-perda-${id}`;
  const execucao = alerta.execution_id || 'sem-execucao';
  const parametro = alerta.parameter_name || 'parametro';
  const criadoEm = alerta.created_at || '';
  return `risco-perda-${execucao}-${parametro}-${criadoEm}`;
}

// Exportado e so iniciado quando o modulo e o ponto de entrada: o
// `requestIdDoAlerta.test.ts` importa este arquivo e, sem a guarda, o
// `serve` abria o listener na importacao e derrubava a suite do Deno.
export async function handler(req: Request): Promise<Response> {
  // Fora do try: a resposta de erro tambem espera o WhatsApp terminar.
  let envioWhatsapp: ReturnType<typeof enviarAvisoAColaboradores> | undefined;
  const preflight = handleCorsPreflight(req);
  if (preflight) return preflight;

  // Triggered only by the Supabase DB webhook on loss-risk-alert INSERT —
  // requires the shared secret configured on that webhook's headers.
  const unauthorized = requireCronSecret(req, { failClosed: true, corsHeaders: getCorsHeaders(req) });
  if (unauthorized) return unauthorized;

  try {
    // Validate webhook caller: the cron secret is the credential (the
    // notify_loss_risk() trigger sends it). The service-role comparison this
    // used to also require never matched that caller — runtime_config holds a
    // different key than SUPABASE_SERVICE_ROLE_KEY — so legitimate alerts were
    // dropped with 401. No credential at all is still refused.
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    // Only the service-role caller is accepted. The WEBHOOK_API_KEY branch
    // this used to carry could never match — the variable was never
    // provisioned — so it only implied a credential that does not exist.
    const providedKey = req.headers.get('authorization')?.match(/^Bearer\s+(.+)$/i)?.[1] || req.headers.get('x-api-key');
    if (!providedKey) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
      });
    }

    const resendApiKey = Deno.env.get('RESEND_API_KEY');

    const supabase = createClient(supabaseUrl, supabaseKey);
    const parsed = await parseOrError(tpmExecutionAlertWebhookSchema, req, { corsHeaders: getCorsHeaders(req), requestId: getOrCreateRequestId(req) });
    if (parsed.response) return parsed.response;
    const { record, event_type } = parsed.data;

    console.log('[send-loss-risk-alert] Payload received:', event_type, 'execution_id:', record?.execution_id);
    
    if (event_type !== 'INSERT' || !record) {
      return new Response(JSON.stringify({ message: 'Ignore non-insert events' }), { status: 200 });
    }

    const alert = record;
    
    // 1. Fetch execution and machine info. execution_id points to
    // maintenance_records: the realigned FK (20261001143400) is the only FK
    // left on tpm_execution_alerts, so no legacy row can point elsewhere.
    const { data: maintenanceRecord } = await supabase
      .from('maintenance_records')
      .select('*, machine:machines(id, name, code)')
      .eq('id', alert.execution_id)
      .maybeSingle();

    const execution = maintenanceRecord as { performed_by_name?: string | null } | null;
    let machine = (maintenanceRecord as { machine?: { id: string; name: string; code: string }[] | { id: string; name: string; code: string } | null } | null)?.machine ?? null;
    if (Array.isArray(machine)) machine = machine[0] ?? null;

    if (!execution) {
      console.error('Execution not found:', alert.execution_id);
      return new Response(JSON.stringify({ error: 'Execution not found' }), { status: 404 });
    }

    // 2. Destinatarios: opt-out (sem linha em user_notification_settings = recebe).
    // O risco de perda e' o alerta mais critico do TPM e, com a tabela de
    // preferencias vazia em producao, ficava sem nenhum destinatario (A.10.29).
    const { data: preferencias, error: preferenciasError } = await supabase
      .from('user_notification_settings')
      .select('user_id, email_enabled, notification_types, machine_filters');
    if (preferenciasError) throw preferenciasError;

    const usuarios = await usuariosComEmail(supabase);
    const destinatarios = new Set(destinatariosDoEmail(
      usuarios.map((u) => u.id),
      preferencias,
      { tipo: 'critical', machineId: machine?.id ?? null, tipoDesligado: 'loss_risk_off' },
    ));

    if (destinatarios.size === 0) {
      return new Response(JSON.stringify({ message: 'No email subscribers found' }), { status: 200 });
    }

    // WhatsApp do Zapp (decisão do dono 2026-12-15): o mesmo alerta crítico vai
    // ao colaborador no contato e nos grupos de trabalho. Canal adicional: sem
    // ZAPP_API_URL/ZAPP_API_KEY nada muda e o e-mail segue como está.
    // Corre em paralelo com o e-mail: porta do Zapp lenta nao atrasa o alerta.
    envioWhatsapp = enviarAvisoAColaboradores(
      supabase as unknown as ConsultaDePerfis,
      {
        userIds: Array.from(destinatarios),
        // Idempotencia pela LINHA do alerta. Antes a chave era (execucao +
        // parametro): um segundo alerta do mesmo parametro na mesma execucao
        // voltava como `duplicate` e sumia sem avisar ninguem. A linha repetida
        // pelo retry do webhook traz o mesmo id, entao continua idempotente.
        requestId: requestIdDoAlerta(alert),
        titulo: `🚨 RISCO DE PERDA: ${machine?.code ?? 'Máquina'} - ${alert.parameter_name || 'Parâmetro'} fora do range`,
        corpo: [
          `Máquina: ${machine?.name ?? 'N/A'} (${machine?.code ?? 'N/A'})`,
          `Evento: ${alert.description}`,
          `Valor registrado: ${alert.actual_value}`,
          `Range esperado: ${alert.expected_range}`,
          `Operador: ${execution.performed_by_name || 'N/A'}`,
        ].join('\n'),
      },
    );
    const aguardarWhatsapp = async () => {
      const whatsapp = await envioWhatsapp!;
      if (whatsapp.falhas > 0 || whatsapp.semTelefone > 0) {
        console.error(
          `[send-loss-risk-alert] WhatsApp: ${whatsapp.enviados} enviados, ${whatsapp.falhas} falhas, ${whatsapp.semTelefone} sem telefone`,
        );
      }
      return whatsapp;
    };

    const subscriberEmails = usuarios
      .filter((u) => destinatarios.has(u.id))
      .map((u) => u.email);

    if (subscriberEmails.length === 0) {
      // Sem e-mail resolvido o alerta ainda pode chegar pelo WhatsApp.
      const whatsapp = await aguardarWhatsapp();
      return new Response(JSON.stringify({
        message: 'No subscriber emails found',
        whatsapp: { sent: whatsapp.enviados, failed: whatsapp.falhas, sem_telefone: whatsapp.semTelefone },
      }), { status: 200 });
    }


    // 4. Send email via Resend
    // Contadores fora do bloco do provedor: a resposta precisa do total real
    // entregue, inclusive quando RESEND_API_KEY falta (N40).
    let sentCount = 0;
    const sendErrors: string[] = [];
    if (resendApiKey) {
      const safeEvidenceUrls = Array.isArray(alert.evidence_urls)
        ? alert.evidence_urls.map(safeImageUrl).filter((u: string | null): u is string => u !== null)
        : [];
      const evidenceHtml = safeEvidenceUrls.length > 0
        ? `<p><strong>Evidências:</strong></p><div style="display: flex; gap: 10px; margin-top: 10px;">
           ${safeEvidenceUrls.map((url: string) => `<img src="${url}" style="width: 150px; height: 150px; object-fit: cover; border-radius: 4px; border: 1px solid #ddd;" />`).join('')}
           </div>`
        : '<p><em>Nenhuma foto de evidência anexada.</em></p>';

      const htmlContent = `
        <div style="font-family: sans-serif; padding: 20px; border: 1px solid #fee2e2; border-radius: 8px; border-left: 6px solid #ef4444;">
          <h2 style="color: #ef4444;">⚠️ ALERTA: Risco de Perda Detectado</h2>
          <p>Olá,</p>
          <p>Um novo alerta de risco crítico foi registrado durante a execução de uma manutenção TPM:</p>
          <div style="background: #fef2f2; padding: 15px; border-radius: 6px; margin: 20px 0;">
            <p><strong>Máquina:</strong> ${escapeHtml(machine?.name)} (${escapeHtml(machine?.code)})</p>
            <p><strong>Evento:</strong> ${escapeHtml(alert.description)}</p>
            <p><strong>Valor Registrado:</strong> ${escapeHtml(alert.actual_value)}</p>
            <p><strong>Range Esperado:</strong> ${escapeHtml(alert.expected_range)}</p>
            <p><strong>Horário da Ocorrência:</strong> ${escapeHtml(formatSaoPaulo(alert.created_at))}</p>
            <p><strong>Operador:</strong> ${escapeHtml(execution.performed_by_name || 'N/A')}</p>
          </div>
          ${evidenceHtml}
          <div style="margin-top: 25px;">
            <a href="${Deno.env.get('PUBLIC_URL') || '#'}/tpm" style="display: inline-block; padding: 12px 24px; background: #ef4444; color: white; text-decoration: none; border-radius: 6px; font-weight: bold;">Investigar Ocorrência</a>
          </div>
          <p style="margin-top: 30px; font-size: 12px; color: #666;">52 STÚDIOS DE GRAVAÇÃO - Sistema de Gestão de Produção</p>
        </div>
      `;

      // Cada envio leva um unico destinatario: o Resend limita 50 por
      // requisicao e a lista inteira em `to` expunha o endereco dos colegas.
      for (const destinatario of subscriberEmails) {
        const chunk = [destinatario];
        const response = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          signal: AbortSignal.timeout(10_000),
          headers: {
            'Authorization': `Bearer ${resendApiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: 'Alertas de Risco 52 STÚDIOS DE GRAVAÇÃO <notifications@resend.dev>',
            to: chunk,
            subject: `🚨 RISCO DE PERDA: ${machine?.code} - ${alert.parameter_name || 'Parâmetro'} fora do range`,
            html: htmlContent,
          }),
        });

        if (response.ok) {
          sentCount += chunk.length;
        } else {
          // Falha de um destinatario nao suprime os demais.
          sendErrors.push(await response.text());
        }
      }

      // Only fail the whole request if every batch failed.
      if (sentCount === 0 && sendErrors.length > 0) {
        throw new Error(`Failed to send email: ${sendErrors.join('; ')}`);
      }
      if (sendErrors.length > 0) {
        console.error('[send-loss-risk-alert] Some email batches failed:', sendErrors.join('; '));
      }
    }


    const whatsapp = await aguardarWhatsapp();

    // Sem provedor não houve envio: reportar falha em vez de 'success' com notified.
    if (!resendApiKey) {
      console.error('[send-loss-risk-alert] RESEND_API_KEY ausente: nenhum e-mail foi enviado.');
      return new Response(JSON.stringify({ success: false, notified: 0, reason: 'email_provider_not_configured' }), { headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' } });
    }

    // notify parcial nao pode se passar por sucesso completo (N40): o painel
    // precisa saber quantos destinatarios ficaram sem alerta.
    const parcial = sendErrors.length > 0;
    return new Response(JSON.stringify({
      success: !parcial,
      notified: sentCount,
      failed: subscriberEmails.length - sentCount,
      whatsapp: { sent: whatsapp.enviados, failed: whatsapp.falhas, sem_telefone: whatsapp.semTelefone },
      ...(parcial ? { errors: sendErrors } : {}),
    }), { headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' } });
  } catch (error: unknown) {
    await envioWhatsapp;
    console.error('[send-loss-risk-alert] Error:', error instanceof Error ? error.message : String(error));
    return new Response(JSON.stringify({ error: 'Internal server error' }), { status: 500, headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' } });
  }
}

if (import.meta.main) {
  serve(handler);
}
