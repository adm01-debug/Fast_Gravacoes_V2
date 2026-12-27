import { getCorsHeaders, handleCorsPreflight } from "../_shared/cors.ts";
import { createLogger, getOrCreateRequestId, withRequestId } from "../_shared/logger.ts";
import { authenticate, requireRole } from "../_shared/auth.ts";
import { createClient } from "npm:@supabase/supabase-js@2.120.0";
import { checkRateLimit } from "../_shared/rateLimit.ts";
<<<<<<< HEAD
import { reportBodySchema } from "./schemas.ts";
=======
import { parseOrError, pdfGeneratorSchema, PDF_REPORT_TYPES } from "../_shared/validation.ts";
>>>>>>> 753b1cf848 (feat(contratos): formato unico de erro 422 com schemas zod e auditoria de UI medida)

// O runtime das edge functions roda em UTC: `toLocaleString('pt-BR')` sem fuso
// mostrava o horario tres horas adiantado nas ordens de servico e nos avisos.
function formatSaoPaulo(value: string | null | undefined): string {
  const date = value ? new Date(value) : new Date();
  if (Number.isNaN(date.getTime())) return 'N/A';
  return date.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });
}

// NOTE — esta função NÃO gera PDFs binários hoje: ela monta um relatório em
// texto plano. Para não induzir clientes ao erro (Content-Type application/pdf
// com bytes de texto), respondemos honestamente como `text/plain`. A geração
// de PDF real deve ser implementada com `pdf-lib` ou similar; até lá o texto
// pode ser convertido para PDF do lado do cliente via jspdf, se necessário.

// Sanitize caller-supplied strings before embedding in plain-text report output.
// Collapses CR+LF to LF (prevents CRLF injection), strips ASCII control chars
// (except LF/TAB which are expected in multi-line fields).
// eslint-disable-next-line no-control-regex
const CONTROL_CHARS_RE = new RegExp('[\\x00-\\x08\\x0b\\x0c\\x0e-\\x1f\\x7f]', 'g');

function sanitizeText(value: unknown): string {
  if (value === null || value === undefined) return '';
  return String(value).replace(/\r\n?/g, '\n').replace(CONTROL_CHARS_RE, '');
}

Deno.serve(async (req) => {
  const preflight = handleCorsPreflight(req);
  if (preflight) return preflight;

  const requestId = getOrCreateRequestId(req);
  const log = createLogger({ fn: "pdf-generator", requestId });
  const cors = withRequestId(getCorsHeaders(req), requestId);

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;

    // Etapas 26-27 do plano-50: middleware comum substitui a verificação manual
    // duplicada. Contrato preservado: coordinator/manager/admin (sem AAL2).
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

    const forbidden = requireRole(auth.ctx, ["coordinator", "manager", "admin"], { requestId, corsHeaders: cors });
    if (forbidden) {
      log.warn("guard.rejected", { roles: auth.ctx.roles });
      return forbidden;
    }

    // A.16.50/A.16.59: relatorio percorre o periodo inteiro e nao tinha teto
    // nenhum. Mesmo helper e mesma tabela (`rate_limit_settings`) das outras
    // funcoes, por usuario que pede o arquivo.
    const rateClient = createClient(supabaseUrl, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const rateLimited = await checkRateLimit(rateClient, {
      endpoint: "pdf-generator",
      identity: {
        userId: auth.ctx.userId,
        email: auth.ctx.email,
        ip: req.headers.get("x-forwarded-for"),
      },
      max: 30,
      windowSeconds: 3600,
      corsHeaders: cors,
      requestId,
    });
    if (rateLimited) {
      log.warn("rate_limited", { userId: auth.ctx.userId });
      return rateLimited;
    }

<<<<<<< HEAD
    const body = await req.json().catch(() => null);
    if (!body) {
      return new Response(JSON.stringify({ error: "Invalid request body" }), {
        status: 400,
        headers: { ...cors, "Content-Type": "application/json" },
      });
    }
    // A.14.19: `data` era `unknown` e ia direto para o gerador — payload torto
    // virava campo vazio no arquivo entregue, sem aviso. Agora o corpo é
    // validado por tipo antes de montar qualquer texto.
    const parsed = reportBodySchema.safeParse(body);
    if (!parsed.success) {
      const primeiro = parsed.error.issues[0];
      // Mesma mensagem e status de antes para tipo desconhecido (contrato dos
      // chamadores); o detalhe do campo errado vai junto quando o tipo é válido.
      const tipoInvalido = primeiro?.code === "invalid_union";
      log.warn("validation.rejected", { issue: primeiro?.code, path: primeiro?.path?.join(".") });
      return new Response(
        JSON.stringify(
          tipoInvalido
            ? { error: "Tipo de relatório inválido" }
            : {
                error: `Dados do relatório inválidos: ${primeiro?.path?.join(".") || "data"} — ${primeiro?.message}`,
              },
        ),
        { status: 400, headers: { ...cors, "Content-Type": "application/json" } },
      );
    }
=======
    const corpoPdf = await parseOrError(pdfGeneratorSchema, req, {
      corsHeaders: cors,
      requestId,
      mensagemLegada: "Tipo de relatório inválido",
    });
    if (corpoPdf.response) return corpoPdf.response;
    const { type, data, options } = corpoPdf.data;
    type AllowedType = typeof PDF_REPORT_TYPES[number];
>>>>>>> 753b1cf848 (feat(contratos): formato unico de erro 422 com schemas zod e auditoria de UI medida)

    const { type, data, options } = parsed.data;

    let textContent: Uint8Array;

    switch (type) {
      case "job-report":
        textContent = await generateJobReport(data, options);
        break;
      case "quality-report":
        textContent = await generateQualityReport(data, options);
        break;
      case "maintenance-report":
        textContent = await generateMaintenanceReport(data, options);
        break;
    }

    return new Response(textContent.buffer as ArrayBuffer, {
      headers: {
        ...cors,
        // Honesto: o corpo é texto UTF-8, não um PDF binário.
        "Content-Type": "text/plain; charset=utf-8",
        "X-Report-Format": "text",
        "Content-Disposition": `attachment; filename="${type}-${Date.now()}.txt"`,
      },
    });
  } catch (error) {
    console.error("Error in pdf-generator:", error instanceof Error ? error.message : error);
    return new Response(JSON.stringify({ error: "Internal server error" }), {
      status: 500,
      headers: { ...cors, "Content-Type": "application/json" },
    });
  }
});

// A.14.17/A.14.19: os tipos job-report e quality-report não montavam relatório —
// devolviam `JSON.stringify(payload)`, ecoando o que o cliente enviou. Agora
// rendem um relatório em texto com os mesmos campos das outras abas do sistema.
async function generateJobReport(data: unknown, _options: unknown): Promise<Uint8Array> {
  const d = (data ?? {}) as Record<string, unknown>;
  const num = (v: unknown) => (v === null || v === undefined || v === '' ? 'N/A' : sanitizeText(v));

  let content = `RELATORIO DE JOB / ORDEM DE SERVICO\n`;
  content += `===================================\n\n`;
  content += `Gerado em: ${formatSaoPaulo(new Date().toISOString())}\n\n`;
  content += `IDENTIFICACAO\n`;
  content += `-------------\n`;
  content += `ID: ${num(d.id)}\n`;
  content += `OS: ${num(d.order_number)}\n`;
  content += `Cliente: ${num(d.client)}\n`;
  content += `Produto: ${num(d.product)}\n`;
  content += `Status: ${num(d.status)}\n`;
  content += `Criado em: ${num(d.created_at)}\n\n`;
  content += `PRODUCAO\n`;
  content += `---------\n`;
  content += `Quantidade pedida: ${num(d.quantity)}\n`;
  content += `Quantidade produzida: ${num(d.produced_quantity)}\n`;
  content += `Pecas perdidas: ${num(d.lost_pieces)}\n`;
  content += `Maquina: ${num(d.machine_name) || 'N/A'}\n`;
  content += `Operador: ${num(d.operator_name) || 'N/A'}\n`;

  return new TextEncoder().encode(content);
}

async function generateQualityReport(data: unknown, _options: unknown): Promise<Uint8Array> {
  const d = (data ?? {}) as Record<string, unknown>;
  const num = (v: unknown) => (v === null || v === undefined || v === '' ? 'N/A' : sanitizeText(v));
  const itens = Array.isArray(d.checklist) ? d.checklist : [];

  let content = `RELATORIO DE QUALIDADE\n`;
  content += `======================\n\n`;
  content += `Gerado em: ${formatSaoPaulo(new Date().toISOString())}\n\n`;
  content += `Periodo: ${num(d.period_start)} ate ${num(d.period_end)}\n`;
  content += `JOB: ${num(d.job_order_number) || num(d.order_number)}\n`;
  content += `Total produzido: ${num(d.total_produced)}\n`;
  content += `Total perdido: ${num(d.total_lost)}\n`;
  content += `Indice de qualidade: ${num(d.quality_rate)}%\n\n`;
  content += `CHECKLIST\n`;
  content += `---------\n`;
  if (itens.length === 0) {
    content += `Nenhum item informado.\n`;
  } else {
    for (const item of itens as Array<Record<string, unknown>>) {
      content += `[${item.approved ? 'OK' : 'X'}] ${num(item.description) || num(item.id)}\n`;
    }
  }
  content += `\nObservacoes:\n${num(d.notes) || 'Nenhuma.'}\n`;

  return new TextEncoder().encode(content);
}

async function generateMaintenanceReport(data: any, _options: any): Promise<Uint8Array> {
  const { execution, machine, technical_sheet, supplies, alerts } = data;

  let content = `ORDEM DE SERVIÇO TÉCNICA - TPM\n`;
  content += `====================================\n\n`;
  content += `ID Execução: ${sanitizeText(execution?.id) || 'N/A'}\n`;
  content += `Data: ${formatSaoPaulo(execution?.completed_at || execution?.started_at)}\n`;
  content += `Operador: ${sanitizeText(execution?.performed_by_name) || 'N/A'}\n\n`;

  content += `DADOS DA MÁQUINA E SERVIÇO\n`;
  content += `--------------------------\n`;
  content += `Máquina: ${sanitizeText(machine?.name)} (${sanitizeText(machine?.code)})\n`;
  content += `Técnica: ${sanitizeText(technical_sheet?.techniques?.name) || 'N/A'}\n`;
  content += `Produto: ${sanitizeText(technical_sheet?.product_categories?.name) || 'N/A'}\n\n`;

  content += `PARÂMETROS DE REGULAGEM APLICADOS\n`;
  content += `---------------------------------\n`;
  const params = execution?.adjustment_parameters || {};
  content += `Passadas de Rodo: ${sanitizeText(params.squeegee_passes) || 'N/A'}\n`;
  content += `Pressão: ${sanitizeText(params.pressure) || 'N/A'}\n`;
  content += `Velocidade: ${sanitizeText(params.speed) || 'N/A'}\n`;
  content += `Temperatura: ${sanitizeText(params.temperature) || 'N/A'}\n\n`;

  if (technical_sheet?.setup_instructions) {
    content += `GUIA DE SETUP E PREPARAÇÃO\n`;
    content += `--------------------------\n`;
    content += `${sanitizeText(technical_sheet.setup_instructions)}\n\n`;
  }

  if (supplies && supplies.length > 0) {
    content += `INSUMOS E CONSUMÍVEIS UTILIZADOS\n`;
    content += `--------------------------------\n`;
    supplies.forEach((s: any) => {
      content += `- ${sanitizeText(s.name)}: ${sanitizeText(s.quantity)}${s.alternative_used ? ' (Alternativo)' : ''}\n`;
    });
    content += `\n`;
  }

  if (execution?.quality_checklist_results && execution.quality_checklist_results.length > 0) {
    content += `CHECKLIST DE QUALIDADE\n`;
    content += `----------------------\n`;
    execution.quality_checklist_results.forEach((q: any) => {
      const sheet = technical_sheet?.quality_checklist?.find((i: any) => i.id === q.id);
      content += `[${q.approved ? 'OK' : 'X'}] ${sanitizeText(sheet?.description || q.id)}${q.justification ? ` - Justificativa: ${sanitizeText(q.justification)}` : ''}\n`;
    });
    content += `\n`;
  }

  if (alerts && alerts.length > 0) {
    content += `ALERTAS E CENÁRIOS DE FALHA (RISCO DE PERDA)\n`;
    content += `-------------------------------------------\n`;
    alerts.forEach((a: any) => {
      content += `! ${a.severity === 'critical' ? '[RISCO CRÍTICO] ' : '[AVISO] '}${sanitizeText(a.description)} (Valor: ${sanitizeText(a.actual_value)} / Esperado: ${sanitizeText(a.expected_range)})\n`;
      if (a.evidence_urls && a.evidence_urls.length > 0) {
        content += `  Evidências: ${a.evidence_urls.length} fotos anexadas.\n`;
        a.evidence_urls.forEach((url: string, idx: number) => {
           content += `  - Link Evidência ${idx + 1}: ${sanitizeText(url)}\n`;
        });
      }
    });
    content += `\n`;
  }

  content += `OBSERVAÇÕES GERAIS\n`;
  content += `------------------\n`;
  content += `${sanitizeText(execution?.notes) || 'Nenhuma observação.'}\n\n`;

  content += `------------------------------------\n`;
  content += `Assinatura: ${sanitizeText(execution?.signature_url) || '____________________'}\n`;

  return new TextEncoder().encode(content);
}
