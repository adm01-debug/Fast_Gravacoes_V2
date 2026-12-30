import { createClient } from "npm:@supabase/supabase-js@2.120.0";
import { getCorsHeaders, handleCorsPreflight } from "../_shared/cors.ts"
import { createLogger, getOrCreateRequestId, withRequestId } from '../_shared/logger.ts'
import { authenticate, requireRole } from '../_shared/auth.ts';
import { requireCronSecret } from '../_shared/cronAuth.ts';
import { escapeHtml } from "../_shared/htmlEscape.ts";
import {
  emailsDosPapeis,
  PAPEIS_DO_RELATORIO,
  type UsuarioComEmail,
} from "./relatorio.ts";

interface ReportRequest {
  report_type: 'daily' | 'weekly' | 'monthly' | 'custom';
  recipients: string[];
  start_date: string;
  end_date: string;
  include_charts?: boolean;
  include_details?: boolean;
  technique_ids?: string[];
  machine_ids?: string[];
}

Deno.serve(async (req) => {
  const preflight = handleCorsPreflight(req);
  if (preflight) return preflight;

  const requestId = getOrCreateRequestId(req);
  const log = createLogger({ fn: 'send-email-report', requestId });
  const cors = withRequestId(getCorsHeaders(req), requestId);

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const resendApiKey = Deno.env.get('RESEND_API_KEY');

    const supabase = createClient(supabaseUrl, supabaseKey);

    // Cron do painel chama no padrão dual-header (Bearer service_role +
    // x-cron-secret) e não carrega JWT de usuário — avaliar o segredo ANTES
    // do authenticate, senão a chamada do agendador vira 401 e o segredo
    // nunca é consultado. failClosed: e-mail de relatório expõe dados de
    // produção, então sem CRON_SECRET configurado ninguém passa por aqui.
    const isCron = !requireCronSecret(req, { failClosed: true, corsHeaders: cors });
    if (!isCron) {
      // Etapas 26-27 do plano-50: middleware comum substitui a verificação manual
      // duplicada. Contrato preservado: coordinator/admin (sem AAL2).
      const auth = await authenticate(req, {
        supabaseUrl,
        supabaseAnonKey: Deno.env.get("SUPABASE_ANON_KEY")!,
        requestId,
        corsHeaders: cors,
      });
      if (!auth.ok) {
        log.warn("auth.rejected");
        return auth.response;
      }

      // Restrict to coordinator/admin role — report emails expose production data.
      const forbidden = requireRole(auth.ctx, ["coordinator", "admin"], { requestId, corsHeaders: cors });
      if (forbidden) {
        log.warn("guard.rejected", { roles: auth.ctx.roles });
        return forbidden;
      }
    }

    const rawBody = await req.json().catch(() => null);
    if (!rawBody || typeof rawBody !== 'object' || Array.isArray(rawBody)) {
      return new Response(JSON.stringify({ error: 'Invalid request body' }), {
        status: 400,
        headers: { ...cors, 'Content-Type': 'application/json' },
      });
    }

    const VALID_REPORT_TYPES = ['daily', 'weekly', 'monthly', 'custom'] as const;
    const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}(T[\d:.Z+-]+)?$/;
    const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    const MAX_DESTINATARIOS = 25;

    // A.14.15/A.14.30: o agendador (pg_cron) chama esta função sem corpo e
    // sem usuário logado. Antes isso caía na validação de recipients e virava
    // 400 — o agendamento nunca enviava nada. Quando a chamada vem do cron,
    // o período sai da frequência e os destinatários são os cadastrados em
    // `report_schedules` (coordenadores e gerentes ativos).
    let payload = rawBody;
    if (isCron) {
      const cronBody = rawBody as Record<string, unknown>;
      const freq = typeof cronBody.report_type === 'string' ? cronBody.report_type : 'daily';
      const fim = new Date();
      const inicio = new Date(fim.getTime());
      if (freq === 'weekly') inicio.setDate(inicio.getDate() - 7);
      else if (freq === 'monthly') inicio.setMonth(inicio.getMonth() - 1);
      else inicio.setDate(inicio.getDate() - 1);

      let destinatarios = Array.isArray(cronBody.recipients)
        ? (cronBody.recipients as unknown[]).filter((e): e is string => typeof e === 'string')
        : [];
      if (destinatarios.length === 0) {
        // `public.profiles` NAO tem email, role nem is_active (so id, full_name,
        // avatar_url, phone, created_at, updated_at). A consulta anterior pedia
        // colunas inexistentes, o erro do PostgREST era descartado e os tres
        // jobs de pg_cron respondiam 409: nenhum relatorio agendado saia.
        // Papeis vem de `user_roles` e os enderecos de `auth.users`, paginando
        // listUsers (50 por pagina por padrao) -- mesmo padrao de send-tpm-email
        // e send-loss-risk-alert.
        const { data: papeis, error: papeisError } = await supabase
          .from('user_roles')
          .select('user_id')
          .in('role', [...PAPEIS_DO_RELATORIO])
          .eq('is_active', true);

        if (papeisError) {
          log.error('destinatarios.papeis', papeisError);
          throw papeisError;
        }

        const ids = new Set(
          (papeis ?? [])
            .map((p: { user_id: string | null }) => p.user_id)
            .filter((id): id is string => Boolean(id)),
        );

        const usuarios: UsuarioComEmail[] = [];
        const perPage = 1000;
        for (let page = 1; ; page++) {
          const { data: usersData, error: usersError } = await supabase.auth.admin.listUsers({ page, perPage });
          if (usersError) {
            log.error('destinatarios.auth', usersError);
            throw usersError;
          }
          const lote = usersData?.users ?? [];
          for (const u of lote) {
            if (u.email && ids.has(u.id)) usuarios.push({ id: u.id, email: u.email });
          }
          if (lote.length < perPage || usuarios.length >= ids.size) break;
        }

        destinatarios = emailsDosPapeis(papeis ?? [], usuarios);
      }
      if (destinatarios.length === 0) {
        log.warn('agendamento.sem_destinatario', { papeis: PAPEIS_DO_RELATORIO.join(',') });
        return new Response(JSON.stringify({ error: 'Nenhum destinatário para o relatório agendado' }), {
          status: 409,
          headers: { ...cors, 'Content-Type': 'application/json' },
        });
      }

      payload = {
        ...cronBody,
        report_type: ['daily', 'weekly', 'monthly', 'custom'].includes(freq) ? freq : 'daily',
        recipients: destinatarios,
        start_date: typeof cronBody.start_date === 'string' ? cronBody.start_date : inicio.toISOString(),
        end_date: typeof cronBody.end_date === 'string' ? cronBody.end_date : fim.toISOString(),
      };
    }

    const { report_type, recipients, start_date, end_date, technique_ids, machine_ids } = payload as Record<string, unknown>;

    if (!VALID_REPORT_TYPES.includes(report_type as typeof VALID_REPORT_TYPES[number])) {
      return new Response(JSON.stringify({ error: 'Invalid report_type' }), {
        status: 400,
        headers: { ...cors, 'Content-Type': 'application/json' },
      });
    }
    if (!Array.isArray(recipients) || recipients.length === 0 || !recipients.every(r => typeof r === 'string' && EMAIL_RE.test(r))) {
      return new Response(JSON.stringify({ error: 'Informe ao menos um destinat\u00e1rio com e-mail v\u00e1lido' }), {
        status: 400,
        headers: { ...cors, 'Content-Type': 'application/json' },
      });
    }
    // A.10.55: teto de 25 destinatarios por envio. Uma lista sem limite virava
    // N chamadas paralelas ao Resend e um relatorio gigante por e-mail. A
    // chamada manual e recusada com mensagem clara; o agendador (isCron), que
    // monta a lista a partir dos perfis ativos, segue entrando porque o envio
    // abaixo e feito em lotes de MAX_DESTINATARIOS.
    if (!isCron && recipients.length > MAX_DESTINATARIOS) {
      return new Response(JSON.stringify({
        error: `O relat\u00f3rio aceita no m\u00e1ximo ${MAX_DESTINATARIOS} destinat\u00e1rios por envio (recebido: ${recipients.length})`,
      }), {
        status: 400,
        headers: { ...cors, 'Content-Type': 'application/json' },
      });
    }
    if (typeof start_date !== 'string' || !ISO_DATE_RE.test(start_date)) {
      return new Response(JSON.stringify({ error: 'start_date must be a valid ISO date string' }), {
        status: 400,
        headers: { ...cors, 'Content-Type': 'application/json' },
      });
    }
    if (typeof end_date !== 'string' || !ISO_DATE_RE.test(end_date)) {
      return new Response(JSON.stringify({ error: 'end_date must be a valid ISO date string' }), {
        status: 400,
        headers: { ...cors, 'Content-Type': 'application/json' },
      });
    }
    if (new Date(start_date) > new Date(end_date)) {
      return new Response(JSON.stringify({ error: 'start_date must not be after end_date' }), {
        status: 400,
        headers: { ...cors, 'Content-Type': 'application/json' },
      });
    }
    if (technique_ids !== undefined && !(Array.isArray(technique_ids) && technique_ids.every(id => typeof id === 'string' && UUID_RE.test(id)))) {
      return new Response(JSON.stringify({ error: 'technique_ids must be an array of UUIDs' }), {
        status: 400,
        headers: { ...cors, 'Content-Type': 'application/json' },
      });
    }
    if (machine_ids !== undefined && !(Array.isArray(machine_ids) && machine_ids.every(id => typeof id === 'string' && UUID_RE.test(id)))) {
      return new Response(JSON.stringify({ error: 'machine_ids must be an array of UUIDs' }), {
        status: 400,
        headers: { ...cors, 'Content-Type': 'application/json' },
      });
    }

    const body: ReportRequest = {
      report_type: report_type as ReportRequest['report_type'],
      recipients: recipients as string[],
      start_date: start_date as string,
      end_date: end_date as string,
      include_charts: typeof payload.include_charts === 'boolean' ? payload.include_charts : undefined,
      include_details: typeof payload.include_details === 'boolean' ? payload.include_details : undefined,
      technique_ids: technique_ids as string[] | undefined,
      machine_ids: machine_ids as string[] | undefined,
    };

    console.log('[send-email-report] Request:', { report_type: body.report_type, recipients_count: body.recipients.length, start_date, end_date });

    // Etapa 134 (EDG-11): os totais sao somados no banco. Ler `jobs` pelo
    // PostgREST e somar aqui truncava no `max_rows` do projeto (1000 linhas),
    // entao o relatorio saia calculado sobre uma fatia e era enviado como total.
    const techniqueIds = body.technique_ids?.length ? body.technique_ids : null;
    const machineIds = body.machine_ids?.length ? body.machine_ids : null;

    const { data: reportData, error: jobsError } = await supabase
      .rpc('jobs_production_report', {
        p_start: body.start_date,
        p_end: body.end_date,
        p_technique_ids: techniqueIds,
        p_machine_ids: machineIds,
      });

    if (jobsError) {
      console.error('[send-email-report] Jobs fetch error:', jobsError);
      throw jobsError;
    }

    const report = (reportData || {}) as {
      stats?: Record<string, number>;
      by_technique?: Array<{ technique: string; jobs: number; produced: number; lost: number }>;
    };

    const stats = {
      total_jobs: Number(report.stats?.total_jobs ?? 0),
      completed: Number(report.stats?.completed ?? 0),
      in_progress: Number(report.stats?.in_progress ?? 0),
      delayed: Number(report.stats?.delayed ?? 0),
      total_produced: Number(report.stats?.total_produced ?? 0),
      total_planned: Number(report.stats?.total_planned ?? 0),
      total_lost: Number(report.stats?.total_lost ?? 0),
    };

    const efficiency = stats.total_planned > 0
      ? Math.round((stats.total_produced / stats.total_planned) * 100)
      : 0;

    const quality = stats.total_produced > 0
      ? Math.round(((stats.total_produced - stats.total_lost) / stats.total_produced) * 100)
      : 100;

    // Por tecnica: ja agrupado pelo banco
    const byTechnique: Record<string, { jobs: number; produced: number; lost: number }> = {};
    for (const linha of report.by_technique || []) {
      byTechnique[linha.technique] = {
        jobs: Number(linha.jobs ?? 0),
        produced: Number(linha.produced ?? 0),
        lost: Number(linha.lost ?? 0),
      };
    }

    // Detalhes sao as primeiras OS do periodo - fatia proposital e limitada.
    let jobs: Array<{ order_number: string; client: string; status: string; quantity: number }> | null = null;
    if (body.include_details) {
      let detailsQuery = supabase
        .from('jobs')
        .select('order_number, client, status, quantity')
        .gte('created_at', body.start_date)
        .lte('created_at', body.end_date)
        .order('created_at', { ascending: false })
        .limit(10);

      if (techniqueIds) detailsQuery = detailsQuery.in('technique_id', techniqueIds);
      if (machineIds) detailsQuery = detailsQuery.in('machine_id', machineIds);

      const { data: detalhes, error: detailsError } = await detailsQuery;
      if (detailsError) throw detailsError;
      jobs = detalhes;
    }

    // Build HTML email
    const reportTitle = body.report_type === 'daily' ? 'Diário' :
                        body.report_type === 'weekly' ? 'Semanal' :
                        body.report_type === 'monthly' ? 'Mensal' : 'Personalizado';

    const htmlContent = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; margin: 0; padding: 20px; background: #f5f5f5; }
    .container { max-width: 600px; margin: 0 auto; background: white; border-radius: 12px; overflow: hidden; box-shadow: 0 2px 8px rgba(0,0,0,0.1); }
    .header { background: linear-gradient(135deg, #f97316 0%, #ea580c 100%); color: white; padding: 30px; text-align: center; }
    .header h1 { margin: 0; font-size: 24px; }
    .header p { margin: 10px 0 0; opacity: 0.9; }
    .content { padding: 30px; }
    .stats-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 15px; margin-bottom: 30px; }
    .stat-card { background: #f9fafb; border-radius: 8px; padding: 15px; text-align: center; }
    .stat-value { font-size: 28px; font-weight: bold; color: #111; }
    .stat-label { font-size: 12px; color: #666; margin-top: 5px; }
    .stat-card.success .stat-value { color: #16a34a; }
    .stat-card.warning .stat-value { color: #f97316; }
    .stat-card.danger .stat-value { color: #dc2626; }
    .section { margin-top: 25px; }
    .section h3 { font-size: 16px; color: #333; margin-bottom: 15px; border-bottom: 2px solid #f97316; padding-bottom: 8px; }
    table { width: 100%; border-collapse: collapse; }
    th, td { padding: 10px; text-align: left; border-bottom: 1px solid #eee; }
    th { background: #f9fafb; font-weight: 600; color: #333; }
    .progress-bar { height: 8px; background: #e5e7eb; border-radius: 4px; overflow: hidden; }
    .progress-fill { height: 100%; background: #f97316; border-radius: 4px; }
    .footer { padding: 20px 30px; background: #f9fafb; text-align: center; font-size: 12px; color: #666; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>📊 Relatório ${reportTitle} de Produção</h1>
      <p>${body.start_date} até ${body.end_date}</p>
    </div>
    
    <div class="content">
      <div class="stats-grid">
        <div class="stat-card">
          <div class="stat-value">${stats.total_jobs}</div>
          <div class="stat-label">Total de Jobs</div>
        </div>
        <div class="stat-card success">
          <div class="stat-value">${stats.completed}</div>
          <div class="stat-label">Finalizados</div>
        </div>
        <div class="stat-card warning">
          <div class="stat-value">${stats.in_progress}</div>
          <div class="stat-label">Em Produção</div>
        </div>
        <div class="stat-card ${stats.delayed > 0 ? 'danger' : ''}">
          <div class="stat-value">${stats.delayed}</div>
          <div class="stat-label">Atrasados</div>
        </div>
      </div>

      <div class="stats-grid">
        <div class="stat-card">
          <div class="stat-value">${stats.total_produced.toLocaleString('pt-BR')}</div>
          <div class="stat-label">Peças Produzidas</div>
        </div>
        <div class="stat-card">
          <div class="stat-value">${efficiency}%</div>
          <div class="stat-label">Eficiência</div>
          <div class="progress-bar" style="margin-top: 8px;">
            <div class="progress-fill" style="width: ${efficiency}%"></div>
          </div>
        </div>
        <div class="stat-card ${quality < 95 ? 'warning' : 'success'}">
          <div class="stat-value">${quality}%</div>
          <div class="stat-label">Qualidade</div>
        </div>
        <div class="stat-card ${stats.total_lost > 0 ? 'danger' : ''}">
          <div class="stat-value">${stats.total_lost.toLocaleString('pt-BR')}</div>
          <div class="stat-label">Perdas</div>
        </div>
      </div>

      ${Object.keys(byTechnique).length > 0 ? `
      <div class="section">
        <h3>📈 Por Técnica</h3>
        <table>
          <thead>
            <tr>
              <th>Técnica</th>
              <th>Jobs</th>
              <th>Produzido</th>
              <th>Perdas</th>
            </tr>
          </thead>
          <tbody>
            ${Object.entries(byTechnique).map(([name, data]: [string, any]) => `
              <tr>
                <td>${escapeHtml(name)}</td>
                <td>${data.jobs}</td>
                <td>${data.produced.toLocaleString('pt-BR')}</td>
                <td>${data.lost.toLocaleString('pt-BR')}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
      ` : ''}

      ${body.include_details && jobs && jobs.length > 0 ? `
      <div class="section">
        <h3>📋 Últimos Jobs</h3>
        <table>
          <thead>
            <tr>
              <th>Pedido</th>
              <th>Cliente</th>
              <th>Status</th>
              <th>Qtd</th>
            </tr>
          </thead>
          <tbody>
            ${jobs.slice(0, 10).map(job => `
              <tr>
                <td>${escapeHtml(job.order_number)}</td>
                <td>${escapeHtml(job.client)}</td>
                <td>${escapeHtml(job.status)}</td>
                <td>${job.quantity}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
        ${stats.total_jobs > jobs.length ? `<p style="color: #666; font-size: 12px; margin-top: 10px;">... e mais ${(stats.total_jobs - jobs.length).toLocaleString('pt-BR')} jobs no período</p>` : ''}
      </div>
      ` : ''}
    </div>
    
    <div class="footer">
      <p>Relatório gerado automaticamente pelo 52 STÚDIOS DE GRAVAÇÃO</p>
      <p>© ${new Date().getFullYear()} - Sistema de Gestão de Produção</p>
    </div>
  </div>
</body>
</html>
    `.trim();

    // Send email via Resend if configured
    if (resendApiKey) {
      // A.10.55: lotes de MAX_DESTINATARIOS para nunca disparar mais de 25
      // chamadas simultaneas ao Resend quando o agendador tem muitos perfis.
      const emailResults: PromiseSettledResult<{ recipient: string; status: string }>[] = [];
      for (let i = 0; i < body.recipients.length; i += MAX_DESTINATARIOS) {
        const lote = body.recipients.slice(i, i + MAX_DESTINATARIOS);
        emailResults.push(...await Promise.allSettled(
          lote.map(async (recipient) => {
            const response = await fetch('https://api.resend.com/emails', {
              method: 'POST',
              signal: AbortSignal.timeout(10_000),
              headers: {
                'Authorization': `Bearer ${resendApiKey}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                from: '52 STÚDIOS DE GRAVAÇÃO <reports@resend.dev>',
                to: [recipient],
                subject: `📊 Relatório ${reportTitle} de Produção - ${body.start_date}`,
                html: htmlContent,
              }),
            });

            if (!response.ok) {
              const error = await response.text();
              throw new Error(`Email send failed: ${error}`);
            }

            return { recipient, status: 'sent' };
          })
        ));
      }

      const sentCount = emailResults.filter(r => r.status === 'fulfilled').length;
      const failedCount = emailResults.filter(r => r.status === 'rejected').length;

      console.log(`[send-email-report] Sent: ${sentCount}, Failed: ${failedCount}`);

      // Registro do envio em daily_summaries. O banco tem índice único
      // idx_daily_summaries_date_type em (date, summary_type), então o insert
      // simples quebrava na segunda execução do mesmo dia (cron + chamada
      // manual) com 23505 — e, como o retorno não era conferido, o erro
      // passava em silêncio e o último envio não ficava registrado.
      // Upsert com onConflict grava o estado do envio mais recente.
      const { error: summaryError } = await supabase
        .from('daily_summaries')
        .upsert({
          date: new Date().toISOString().split('T')[0],
          summary_type: 'email_report',
          data: {
            report_type: body.report_type,
            recipients: body.recipients,
            sent_count: sentCount,
            failed_count: failedCount,
            stats,
          },
        }, {
          onConflict: 'date,summary_type',
        });

      // Falha de registro não invalida o e-mail já enviado, mas não pode
      // ficar invisível.
      if (summaryError) {
        console.error('[send-email-report] daily_summaries upsert error:', summaryError.message);
      }

      return new Response(
        JSON.stringify({
          success: true,
          sent: sentCount,
          failed: failedCount,
          stats,
        }),
        { headers: { ...cors, 'Content-Type': 'application/json' } }
      );
    } else {
      // No Resend API key - return report data for preview
      console.log('[send-email-report] RESEND_API_KEY not configured, returning preview');
      
      return new Response(
        JSON.stringify({
          success: true,
          sent: false,
          preview: true,
          message: 'Email não enviado - RESEND_API_KEY não configurada',
          html: htmlContent,
          stats,
        }),
        { headers: { ...cors, 'Content-Type': 'application/json' } }
      );
    }
  } catch (error: unknown) {
    console.error('[send-email-report] Error:', error instanceof Error ? error.message : String(error));
    return new Response(
      JSON.stringify({ error: 'Internal server error' }),
      { status: 500, headers: { ...cors, 'Content-Type': 'application/json' } }
    );
  }
});
