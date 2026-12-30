import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2.120.0";
import { dataBrasilHoje } from "../_shared/dateBrt.ts";
import {
  ERPJobRequestSchema,
  ERPJobPatchSchema,
  ERPJobResponseSchema,
  ERPListResponseSchema,
  ERPLotRequestSchema,
  ERP_JOB_STATUS,
  dataIsoSchema,
  validateContract,
  respostaDeContratoErp,
} from "../_shared/contracts.ts";
import { respostaDeVersaoNaoSuportada } from "../_shared/contractError.ts";

import { capacidadePorTecnica } from "../_shared/capacidadeProducao.ts";
import { ALLOWED_ORIGINS, getCorsHeaders, handleCorsPreflight } from "../_shared/cors.ts";
import {
  chavePromo360Valida,
  janelaDoMes,
  lerDataDeEstreia,
  montarRespostaIndicadores360,
  SEGREDO_CHAVE_PROMO_360,
  VARIAVEL_DATA_DE_ESTREIA,
  type ConferenciaDoManuseio,
} from "../_shared/indicadores360.ts";
import { createLogger, getOrCreateRequestId, withRequestId } from "../_shared/logger.ts";
import { checkRateLimit } from "../_shared/rateLimit.ts";

function jsonResponse(req: Request, data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
  });
}

/**
 * A.13.70: `await req.json()` sem catch transformava corpo malformado em
 * SyntaxError → catch geral → 500. Integrador trata 500 como falha do
 * servidor e retenta para sempre o mesmo evento quebrado; 400 diz "seu
 * corpo esta errado", que e falha permanente.
 */
async function lerCorpoJson(
  req: Request,
): Promise<{ ok: true; corpo: unknown } | { ok: false; resposta: Response }> {
  try {
    return { ok: true, corpo: await req.json() };
  } catch {
    return {
      ok: false,
      resposta: jsonResponse(
        req,
        { error: 'INVALID_JSON', message: 'Request body is not valid JSON' },
        400,
      ),
    };
  }
}

// Só este endpoint aceita o segredo de cron; o resto da API continua
// aceitando apenas JWT de coordinator/manager/admin ou x-api-key.
const ENDPOINTS_CRON = ['cadastros/snapshot'];

async function validateApiKey(req: Request, supabase: any): Promise<boolean> {
  const authHeader = req.headers.get('authorization');
  const apiKey = req.headers.get('x-api-key');

  // Accept a Supabase user JWT, but only for an elevated role — this API
  // exposes full ERP CRUD (jobs) and operator PII (profiles); any logged-in
  // user's JWT previously passed this check regardless of role.
  if (authHeader?.startsWith('Bearer ')) {
    const token = authHeader.slice(7);
    const { data: { user }, error } = await supabase.auth.getUser(token);
    if (!error && user) {
      const { data: roleRows } = await supabase
        .from('user_roles')
        .select('role')
        .eq('user_id', user.id)
        .eq('is_active', true);
      const roles = (roleRows ?? []).map((r: { role: string }) => r.role);
      if (roles.some((role: string) => ['coordinator', 'manager', 'admin'].includes(role))) {
        return true;
      }
    }
  }

  // Accept configured API keys stored in DB
  if (apiKey) {
    const { data, error } = await supabase
      .from('erp_api_keys')
      .select('id, is_active')
      .eq('key_hash', await hashKey(apiKey))
      .eq('is_active', true)
      .maybeSingle();
    if (!error && data) {
      // Auditoria de uso: best-effort e fora do caminho critico. A rota nao
      // espera essa gravacao (era uma ida extra ao banco em toda chamada) e
      // uma falha ao registrar nao invalida uma chave ja conferida.
      const audit = Promise.resolve(
        supabase
          .from('erp_api_keys')
          .update({ last_used_at: new Date().toISOString() })
          .eq('id', data.id),
      ).catch(() => {});
      const runtime = (globalThis as { EdgeRuntime?: { waitUntil(p: Promise<unknown>): void } })
        .EdgeRuntime;
      if (runtime?.waitUntil) {
        runtime.waitUntil(audit);
      }
      return true;
    }
  }

  return false;
}

async function hashKey(key: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(key);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hashBuffer)).map(b => b.toString(16).padStart(2, '0')).join('');
}

const API_DOCS = {
  version: "1.0.0",
  title: "API de Integração ERP - FAST GRAVAÇÕES",
  description: "API REST para integração com sistemas ERP externos",
  authentication: "Bearer token (Supabase JWT) ou x-api-key header",
  endpoints: [
    { method: "GET", path: "/jobs", description: "Lista jobs de produção" },
    { method: "GET", path: "/jobs/:id", description: "Busca job por ID" },
    { method: "POST", path: "/jobs", description: "Cria novo job" },
    { method: "PATCH", path: "/jobs/:id", description: "Atualiza job existente" },
    { method: "GET", path: "/machines", description: "Lista máquinas ativas" },
    { method: "GET", path: "/operators", description: "Lista operadores" },
    { method: "GET", path: "/production/summary", description: "Resumo de produção do dia" },
    { method: "GET", path: "/lots", description: "Lista lotes" },
    { method: "POST", path: "/lots", description: "Cria lote" },
    { method: "GET", path: "/kpis", description: "KPIs de produção" },
    {
      method: "GET",
      path: "/capacidade",
      description:
        "Capacidade da gravação por técnica (TAREFA 180 do ecossistema): unidades/dia pelo "
        + "histórico de OS finalizadas, dias de fila e marca de estimativa quando não há "
        + "histórico. Parâmetros opcionais: ?dias=90 (janela do histórico) e ?technique_id=.",
    },
    {
      method: "GET",
      path: "/porta/prazo-gravacao",
      description:
        "Porta de leitura da política de prazo: dias de fila da gravação por técnica para o "
        + "motor de prazo. Mesmo conteúdo de /capacidade, no formato da porta.",
    },
    {
      method: "GET",
      path: "/porta/indicadores-360",
      description:
        "Porta somente-leitura do Promo 360 (painel da diretoria): indicadores da Gravação já "
        + "calculados, no formato do contrato indicadores-360. Chave própria do consumidor em "
        + "x-api-key. Detalhe em docs/integracoes/porta-indicadores-360.md.",
    },
    {
      method: "POST",
      path: "/cadastros/snapshot",
      description:
        "Espelho local (somente leitura) do cadastro que vive em outro sistema: empresas e "
        + "contatos (Singu V2), produtos/personalizações (Promo Gifts V4) e colaboradores "
        + "(Departamento Pessoal V3). Requer x-cron-secret.",
    },
  ],
};

/**
 * Recusa de contrato do ERP, nas duas versoes. A v1 (padrao) e exatamente a de
 * antes — `400` com `{error, message, details}` — porque quem chama e o ERP do
 * cliente. Com `x-contract-version: 2` (ou `?contract_version=2`) a mesma
 * recusa sai no formato unico: `422` com `{ok:false, error:{code,message,fields}}`.
 */
function recusaDeContrato(
  req: Request,
  validation: { error: string; details: unknown; issues: Parameters<typeof respostaDeContratoErp>[0]["issues"] },
  message: string,
  corpo: unknown,
): Response {
  const cors = getCorsHeaders(req);
  const escolha = respostaDeContratoErp({
    req,
    details: validation.details,
    message,
    issues: validation.issues,
    corpo,
    corsHeaders: cors,
  });
  if ("versaoInvalida" in escolha) {
    return respostaDeVersaoNaoSuportada(escolha.versaoInvalida, { corsHeaders: cors });
  }
  if ("resposta" in escolha) return escolha.resposta;
  return jsonResponse(req, { error: validation.error, message, details: validation.details }, 400);
}

serve(async (req: Request) => {
  const preflight = handleCorsPreflight(req);
  if (preflight) return preflight;

  const requestId = getOrCreateRequestId(req);
  const url = new URL(req.url);
  const pathParts = url.pathname.split('/').filter(Boolean);
  const erpIndex = pathParts.indexOf('erp-api');
  const apiPath = erpIndex !== -1 ? pathParts.slice(erpIndex + 1) : [];
  const endpoint = apiPath[0] || '';
  const resourceId = apiPath[1];
  const log = createLogger({ fn: "erp-api", requestId, method: req.method, path: apiPath.join('/') });
  const jsonHeaders = withRequestId({ ...getCorsHeaders(req), 'Content-Type': 'application/json' }, requestId);

  log.info("request.received");

  const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
  const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const supabase = createClient(supabaseUrl, supabaseKey);

  if (endpoint === '' || endpoint === 'docs') {
    return jsonResponse(req, API_DOCS);
  }

  let isAuthorized: boolean;
  let viaCron = false;
  try {
    const { requireCronSecret } = await import('../_shared/cronAuth.ts');
    viaCron =
      ENDPOINTS_CRON.includes(`${endpoint}/${apiPath[1] ?? ''}`) &&
      requireCronSecret(req, { failClosed: true, corsHeaders: jsonHeaders }) === null;
    // A chave do Promo 360 so abre a porta de indicadores (GET): nao da acesso
    // ao CRUD de jobs nem aos demais endpoints desta API.
    const viaChavePromo360 =
      endpoint === 'porta' &&
      apiPath[1] === 'indicadores-360' &&
      chavePromo360Valida(req.headers.get('x-api-key'), Deno.env.get(SEGREDO_CHAVE_PROMO_360));
    isAuthorized = viaCron || viaChavePromo360 || (await validateApiKey(req, supabase));
  } catch (authError: unknown) {
    log.error("auth.error", authError);
    return new Response(JSON.stringify({ error: 'Internal Server Error', requestId }), { status: 500, headers: jsonHeaders });
  }
  if (!isAuthorized) {
    log.warn("auth.unauthorized");
    return new Response(JSON.stringify({ error: 'Unauthorized', message: 'Missing or invalid authentication', requestId }), { status: 401, headers: jsonHeaders });
  }

  // A.16.50/A.16.59: a API do ERP aceitava volume ilimitado. O cron
  // (`ENDPOINTS_CRON`) fica fora do teto: quem chama e o proprio sistema, no
  // horario dele. Integrador externo entra identificado pelo IP.
  if (!viaCron) {
    const rateLimited = await checkRateLimit(supabase, {
      endpoint: 'erp-api',
      identity: { ip: req.headers.get('x-forwarded-for') },
      max: 600,
      windowSeconds: 60,
      corsHeaders: jsonHeaders,
      requestId,
    });
    if (rateLimited) {
      log.warn('rate_limited');
      return rateLimited;
    }
  }

  try {
    switch (endpoint) {
      case 'jobs':
        return await handleJobs(req, supabase, resourceId, url, log);
      case 'machines':
        return await handleMachines(req, supabase);
      case 'operators':
        return await handleOperators(req, supabase);
      case 'lots':
        return await handleLots(req, supabase, resourceId, url);
      case 'production':
        if (apiPath[1] === 'summary') return await handleProductionSummary(req, supabase, url);
        break;
      case 'kpis':
        return await handleKPIs(req, supabase, url);
      case 'capacidade':
        return await handleCapacidade(req, supabase, url);
      case 'porta':
        if (apiPath[1] === 'prazo-gravacao') {
          return await handleCapacidade(req, supabase, url, { formatoPorta: true });
        }
        if (apiPath[1] === 'indicadores-360') {
          return await handleIndicadores360(req, supabase, log);
        }
        break;
      case 'cadastros':
        if (apiPath[1] === 'snapshot') {
          return await handleCadastrosSnapshot(req, supabase, url);
        }
        break;
      default:
        return new Response(JSON.stringify({ error: 'Not Found', message: `Endpoint /${endpoint} not found`, requestId }), { status: 404, headers: jsonHeaders });
    }
  } catch (error: unknown) {
    log.error("handler.error", error);
    // Erro de dado (classe 22) ou de integridade (classe 23: FK, unique, check)
    // vem do corpo enviado, nao do servidor. Sem 4xx explicito um technique_id
    // inexistente vira 500 e o integrador retenta para sempre em vez de tratar
    // como falha permanente do evento.
    const pg = error as { code?: string; message?: string; details?: string } | null;
    if (pg && typeof pg.code === "string" && /^(22|23)/.test(pg.code)) {
      return new Response(JSON.stringify({
        error: pg.message ?? 'Invalid data',
        code: pg.code,
        details: pg.details,
        requestId,
      }), { status: 400, headers: jsonHeaders });
    }
    return new Response(JSON.stringify({ error: 'Internal Server Error', requestId }), { status: 500, headers: jsonHeaders });
  }

  return new Response(JSON.stringify({ error: 'Not Found', requestId }), { status: 404, headers: jsonHeaders });
});

// ---------------------------------------------------------------------------
// Espelho local dos cadastros que NÃO pertencem a este sistema.
//
// O Fast_Gravacoes_V2 não é dono destes dados, e ter um cadastro próprio
// editável aqui criava duas verdades sobre o mesmo fornecedor/cliente/produto.
// A fonte continua sendo: Singu V2 (empresas e contatos), Promo Gifts V4
// (produtos e como podem ser personalizados) e Departamento Pessoal V3
// (colaboradores da Promo Brindes e cargos). Este endpoint grava o espelho
// somente leitura em `cadastros_espelho`, de onde a tela lê.
//
// Por que aqui e não direto do navegador: o Fast_Gravacoes_V2 não tem o que
// precisa para ser dono desses dados. Quem sabe das tabelas externas é
// `app_private.cadastros_espelho_fonte()`, preenchido no banco de origem pelo
// coletor que já está do lado de lá. A chave de leitura não fica no bundle
// (`VITE_*` é público), e o SQL não pode rodar no navegador de qualquer jeito.
// ---------------------------------------------------------------------------

const ORIGENS_CADASTRO = ['singu_empresas', 'singu_contatos', 'promo_produtos', 'dp_colaboradores'] as const;
type OrigemCadastro = (typeof ORIGENS_CADASTRO)[number];

/** Traduz o retorno do banco de origem (colunas em pt/en) para o espelho. */
function normalizarRegistro(origem: OrigemCadastro, r: Record<string, unknown>) {
  const txt = (v: unknown) => (typeof v === 'string' && v.trim() !== '' ? v.trim() : null);
  const idOrigem = txt(r.id) ?? txt(r.id_origem);

  if (origem === 'singu_empresas') {
    const razao = txt(r.razao_social);
    const fantasia = txt(r.nome_fantasia);
    const nomeCrm = txt(r.nome_crm);
    return {
      id_origem: idOrigem,
      nome: razao ?? fantasia ?? nomeCrm,
      documento: txt(r.cnpj)?.replace(/\D/g, '') ?? null,
      // Uma empresa do Singu é cliente, fornecedor e/ou transportadora ao mesmo
      // tempo — são papéis sobre o MESMO registro, não cadastros separados.
      papeis: [
        r.is_customer === true ? 'cliente' : null,
        r.is_supplier === true ? 'fornecedor' : null,
        r.is_carrier === true ? 'transportadora' : null,
      ].filter((p): p is string => p !== null),
      detalhe: {
        nome_fantasia: fantasia,
        nome_crm: nomeCrm,
        cnpj: txt(r.cnpj),
        inscricao_estadual: txt(r.inscricao_estadual),
        email: txt(r.email),
        phone: txt(r.phone),
        website: txt(r.website),
        industry: txt(r.industry),
        city: txt(r.city),
        state: txt(r.state),
        logo_url: txt(r.logo_url),
      },
      atualizado_em: txt(r.updated_at),
    };
  }

  if (origem === 'singu_contatos') {
    return {
      id_origem: idOrigem,
      nome: txt(r.full_name) ?? txt(r.first_name) ?? txt(r.email),
      documento: txt(r.cpf)?.replace(/\D/g, '') ?? null,
      papeis: [],
      detalhe: {
        empresa_id_origem: txt(r.company_id),
        email: txt(r.email),
        phone: txt(r.phone),
        whatsapp: txt(r.whatsapp),
        cargo: txt(r.cargo) ?? txt(r.role_title) ?? txt(r.role),
        departamento: txt(r.departamento),
        linkedin: txt(r.linkedin),
      },
      atualizado_em: txt(r.updated_at),
    };
  }

  if (origem === 'promo_produtos') {
    return {
      id_origem: idOrigem,
      nome: txt(r.nome) ?? txt(r.name),
      documento: txt(r.sku) ?? txt(r.codigo),
      papeis: [],
      // `detalhe` carrega a ficha inteira, inclusive as técnicas de
      // personalização possíveis — é o que a tela usa para não prometer
      // personalização que o produto não tem.
      detalhe: (r.detalhe ?? r) as Record<string, unknown>,
      atualizado_em: txt(r.atualizado_em) ?? txt(r.updated_at),
    };
  }

  // dp_colaboradores
  return {
    id_origem: idOrigem,
    nome: txt(r.nome) ?? txt(r.nome_completo) ?? txt(r.full_name),
    documento: txt(r.cpf)?.replace(/\D/g, '') ?? null,
    papeis: [],
    detalhe: {
      cargo: txt(r.cargo) ?? txt(r.cargo_nome),
      cargo_id: txt(r.cargo_id),
      departamento: txt(r.departamento) ?? txt(r.setor),
      email: txt(r.email),
      phone: txt(r.telefone) ?? txt(r.phone),
      admissao: txt(r.data_admissao) ?? txt(r.admissao),
      ativo: r.ativo ?? r.status,
    },
    atualizado_em: txt(r.atualizado_em) ?? txt(r.updated_at),
  };
}

async function handleCadastrosSnapshot(req: Request, supabase: any, url: URL): Promise<Response> {
  if (req.method !== 'POST') return jsonResponse(req, { error: 'Method not allowed' }, 405);

  // Autenticação (CRON_SECRET) já resolvida em ENDPOINTS_CRON antes do switch.
  const alvo = url.searchParams.get('origem');
  if (alvo && !ORIGENS_CADASTRO.includes(alvo as OrigemCadastro)) {
    return jsonResponse(req, { error: 'Origem desconhecida', origens: ORIGENS_CADASTRO }, 400);
  }
  const origens: OrigemCadastro[] = alvo ? [alvo as OrigemCadastro] : [...ORIGENS_CADASTRO];

  const { data: fontes, error: erroFonte } = await supabase.rpc('executar_fonte_cadastros', { p_origem: alvo });
  if (erroFonte) {
    // Fonte ausente/indisponível não é "espelho vazio": reporta e mantém o
    // espelho anterior intacto, senão a tela perde os dados por um erro de rede.
    return jsonResponse(req, { error: 'Fonte indisponível', detalhe: erroFonte.message }, 503);
  }

  const resultados: Record<string, { gravados: number; erro?: string }> = {};
  for (const origem of origens) {
    const bruto = (fontes ?? []).filter((f: { origem: string }) => f.origem === origem);
    if (bruto.length === 0) {
      resultados[origem] = { gravados: 0, erro: 'sem fonte configurada' };
      continue;
    }
    const registros: Record<string, unknown>[] = [];
    for (const f of bruto) {
      const linhas = Array.isArray(f.registros) ? f.registros : [];
      for (const linha of linhas) {
        const reg = normalizarRegistro(origem, linha as Record<string, unknown>);
        if (!reg.id_origem) continue;
        registros.push({
          ...reg,
          id: `${origem}:${reg.id_origem}`,
          origem,
          sincronizado_em: new Date().toISOString(),
        });
      }
    }
    if (registros.length === 0) {
      resultados[origem] = { gravados: 0, erro: 'fonte respondeu sem registros' };
      continue;
    }
    const { error } = await supabase.from('cadastros_espelho').upsert(registros, { onConflict: 'id' });
    if (error) {
      resultados[origem] = { gravados: 0, erro: error.message };
      continue;
    }
    resultados[origem] = { gravados: registros.length };
  }

  const falhas = Object.values(resultados).filter((r) => r.erro).length;
  // O argumento e `p_ok` (migration 20261205153000_int02). Com `p_sucesso` o
  // PostgREST nao achava a funcao (PGRST202) e o erro era descartado: a tela de
  // agendamento mostrava "Nunca rodou" mesmo depois de um sync bem-sucedido.
  const { error: erroMarcacao } = await supabase.rpc('marcar_execucao_sync', {
    p_integracao: 'cadastros',
    p_ok: falhas === 0,
    p_resultado: JSON.stringify(resultados),
  });
  return jsonResponse(
    req,
    erroMarcacao ? { resultados, aviso_registro: erroMarcacao.message } : { resultados },
    falhas > 0 ? 207 : 200,
  );
}

async function handleJobs(
  req: Request,
  supabase: any,
  jobId: string | undefined,
  url: URL,
  log: ReturnType<typeof createLogger>,
): Promise<Response> {
  const method = req.method;

  // Etapa 44: confere a saída contra o contrato publicado. Divergência só vira
  // log (caminho do campo, nunca o valor): o integrador recebe a resposta igual.
  const responder = (
    contrato: typeof ERPJobResponseSchema | typeof ERPListResponseSchema,
    corpo: unknown,
    status = 200,
  ) => {
    const conferido = contrato.safeParse(corpo);
    if (!conferido.success) {
      log.warn('resposta.fora_do_contrato', {
        campos: conferido.error.issues.map((i) => `${i.path.join('.')}:${i.code}`),
      });
    }
    return jsonResponse(req, corpo, status);
  };

  if (method === 'GET') {
    // A.13.72: id e filtros iam crus para o PostgREST — `?status=Pronto` virava
    // lista vazia (200) e `?date=ontem` idem, entao o integrador nao sabia que
    // o filtro estava errado; id fora do formato UUID estourava no cast do banco.
    if (jobId && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(jobId)) {
      return jsonResponse(req, { error: 'Invalid job id', message: 'job id must be a UUID' }, 400);
    }
    if (jobId) {
      // A.13.73: `.single()` em id inexistente gera PGRST116, que virava 500.
      // Id que nao existe e resposta 404, nao falha do servidor.
      const { data, error } = await supabase
        .from('jobs')
        .select('*, machine:machines(name, code), technique:techniques(name)')
        .eq('id', jobId)
        .maybeSingle();
      if (error) throw error;
      if (!data) {
        return jsonResponse(req, { error: 'Not Found', message: `Job ${jobId} not found` }, 404);
      }
      return responder(ERPJobResponseSchema, data);
    }

    const status = url.searchParams.get('status');
    const date = url.searchParams.get('date');
    if (status && !(ERP_JOB_STATUS as readonly string[]).includes(status)) {
      return jsonResponse(req, {
        error: 'Invalid status filter',
        message: `status must be one of: ${ERP_JOB_STATUS.join(', ')}`,
      }, 400);
    }
    if (date) {
      const data = dataIsoSchema.safeParse(date);
      if (!data.success) {
        return jsonResponse(req, {
          error: 'Invalid date filter',
          message: 'date must be an existing YYYY-MM-DD day',
        }, 400);
      }
    }
    const parsedLimit = parseInt(url.searchParams.get('limit') || '100', 10);
    const parsedOffset = parseInt(url.searchParams.get('offset') || '0', 10);
    // Clamp limit to [1, 200] so zero/negative values can't break .range().
    const limit = Math.min(Math.max(Number.isFinite(parsedLimit) ? parsedLimit : 100, 1), 200);
    const offset = Math.max(Number.isFinite(parsedOffset) ? parsedOffset : 0, 0);

    let query = supabase
      .from('jobs')
      .select('*, machine:machines(name, code), technique:techniques(name)', { count: 'exact' })
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1);

    if (status) query = query.eq('status', status);
    if (date) query = query.eq('scheduled_date', date);

    const { data, error, count } = await query;
    if (error) throw error;
    return responder(ERPListResponseSchema, { data, total: count, limit, offset });
  }

  // Resposta ao ERP com colunas explicitas. `select()` devolvia a linha
  // inteira e, na OS arquivada, isso significava o service_role lendo
  // archived_jobs.children (o pacote de filhos do arquivamento) e entregando-o
  // ao integrador por cima da policy de leitura da tabela.
  const ERP_JOB_ECHO_COLUMNS =
    'id, order_number, client, product, quantity, produced_quantity, status, priority, ' +
    'technique_id, machine_id, operator_id, scheduled_date, start_time, end_time, ' +
    'actual_start_time, actual_end_time, estimated_duration, gravure_color, lost_pieces, ' +
    'loss_category, delay_reason, rework_reason, cancel_reason, external_ref, notes, ' +
    'production_photos, product_category_id, parent_job_id, shipment_id, shipping_status, ' +
    'sort_order, created_at, updated_at';

  if (method === 'POST') {
    const leitura = await lerCorpoJson(req);
    if (!leitura.ok) return leitura.resposta;
    const validation = await validateContract(ERPJobRequestSchema, leitura.corpo);
    if (!validation.success) {
      return recusaDeContrato(req, validation, "Invalid job data", leitura.corpo);
    }

    // Idempotencia: reenvio da mesma origem devolve o job ja criado (200) em
    // vez de estourar o indice unico parcial em external_ref.
    const externalRef = (validation.data as { external_ref?: string }).external_ref;
    if (externalRef) {
      const { data: existing, error: findError } = await supabase
        .from('jobs')
              .select(ERP_JOB_ECHO_COLUMNS)
        .eq('external_ref', externalRef)
        .maybeSingle();
      if (findError) throw findError;
      if (existing) return responder(ERPJobResponseSchema, existing);

      // OS arquivada saiu de jobs e voltaria a nascer como pedido novo: o ERP
      // reenvia enquanto o pedido nao estiver concluido do lado dele. A
      // referencia fica guardada em archived_jobs, entao o reenvio e' atendido
      // pelo historico em vez de recriar a OS.
      const { data: archived, error: archivedError } = await supabase
        .from('archived_jobs')
              .select(ERP_JOB_ECHO_COLUMNS)
        .eq('external_ref', externalRef)
        .maybeSingle();
      if (archivedError) throw archivedError;
      if (archived) return responder(ERPJobResponseSchema, archived);
    }

    const { data, error } = await supabase
      .from('jobs')
      .insert({ ...validation.data, status: 'queue' } as any)
          .select(ERP_JOB_ECHO_COLUMNS)
      .single();

    if (error) {
      // Corrida entre duas entregas simultaneas: a outra transacao gravou
      // primeiro; devolve o job dela como sucesso.
      if (error.code === '23505' && externalRef) {
        const { data: raced } = await supabase
          .from('jobs')
                  .select(ERP_JOB_ECHO_COLUMNS)
          .eq('external_ref', externalRef)
          .maybeSingle();
        if (raced) return responder(ERPJobResponseSchema, raced);
      }
      throw error;
    }
    return responder(ERPJobResponseSchema, data, 201);
  }

  if (method === 'PATCH' && jobId) {
    const leitura = await lerCorpoJson(req);
    if (!leitura.ok) return leitura.resposta;
    const validation = await validateContract(ERPJobPatchSchema, leitura.corpo);
    if (!validation.success) {
      return recusaDeContrato(req, validation, "Invalid patch data", leitura.corpo);
    }

    // R1.2: cancelar exige motivo. Responde 400 claro em vez de deixar o
    // trigger do banco devolver um 500 generico.
    if (validation.data.status === 'cancelled' && !validation.data.cancel_reason) {
      return jsonResponse(req, {
        error: 'Contract validation failed',
        message: "cancel_reason e obrigatorio ao cancelar uma OS (status 'cancelled')",
      }, 400);
    }

    const { data, error } = await supabase
      .from('jobs')
      .update(validation.data)
      .eq('id', jobId)
      .select()
      .single();

    if (error) throw error;
    return responder(ERPJobResponseSchema, data);
  }

  return jsonResponse(req, { error: 'Method not allowed' }, 405);
}

async function handleMachines(req: Request, supabase: any): Promise<Response> {
  if (req.method !== 'GET') return jsonResponse(req, { error: 'Method not allowed' }, 405);
  const { data, error } = await supabase.from('machines').select('*, technique:techniques(name)').eq('is_active', true).order('name');
  if (error) throw error;
  return jsonResponse(req, data);
}

async function handleOperators(req: Request, supabase: any): Promise<Response> {
  if (req.method !== 'GET') return jsonResponse(req, { error: 'Method not allowed' }, 405);
  const { data, error } = await supabase.from('profiles').select('id, full_name, created_at').order('full_name');
  if (error) throw error;
  return jsonResponse(req, data);
}

async function handleLots(req: Request, supabase: any, lotId: string | undefined, url: URL): Promise<Response> {
  if (req.method === 'GET') {
    if (lotId) {
      // A.13.73 (mesmo defeito no lote): id inexistente responde 404.
      const { data, error } = await supabase.from('production_lots').select('*').eq('id', lotId).maybeSingle();
      if (error) throw error;
      if (!data) {
        return jsonResponse(req, { error: 'Not Found', message: `Lot ${lotId} not found` }, 404);
      }
      return jsonResponse(req, data);
    }
    const parsedLimit = parseInt(url.searchParams.get('limit') || '100', 10);
    const limit = Math.min(Math.max(Number.isFinite(parsedLimit) ? parsedLimit : 100, 1), 200);
    const { data, error } = await supabase.from('production_lots').select('*').order('created_at', { ascending: false }).limit(limit);
    if (error) throw error;
    return jsonResponse(req, data);
  }

  if (req.method === 'POST') {
    const leitura = await lerCorpoJson(req);
    if (!leitura.ok) return leitura.resposta;
    const validation = await validateContract(ERPLotRequestSchema, leitura.corpo);
    if (!validation.success) {
      return recusaDeContrato(req, validation, "Invalid lot data", leitura.corpo);
    }
    // `product_name` e obrigatorio na tabela. Quando o ERP nao manda, puxa do
    // job vinculado (jobs.product) em vez de deixar o insert estourar.
    const lote = { ...validation.data } as Record<string, unknown>;
    if (!lote.product_name) {
      const { data: job, error: jobError } = await supabase
        .from('jobs')
        .select('product')
        .eq('id', lote.job_id)
        .maybeSingle();
      if (jobError) throw jobError;
      if (!job?.product) {
        return jsonResponse(
          req,
          {
            error: 'VALIDATION_ERROR',
            message: 'product_name is required when the linked job has no product',
          },
          400,
        );
      }
      lote.product_name = job.product;
    }

    const { data, error } = await supabase.from('production_lots').insert(lote).select().single();
    if (error) throw error;
    return jsonResponse(req, data, 201);
  }

  return jsonResponse(req, { error: 'Method not allowed' }, 405);
}

/**
 * Capacidade da gravacao por tecnica (TAREFA 180: o Fast e o dono do tempo da
 * etapa de gravacao na politica de prazo). Leitura pura: jobs em aberto para a
 * fila e jobs finalizados dentro da janela para o ritmo real. `?technique_id=`
 * recorta uma tecnica; `?dias=` muda a janela do historico (padrao 90).
 */
async function handleCapacidade(
  req: Request,
  supabase: SupabaseClient,
  url: URL,
  opcoes: { formatoPorta?: boolean } = {},
): Promise<Response> {
  if (req.method !== 'GET') return jsonResponse(req, { error: 'Method not allowed' }, 405);

  const diasParam = Number(url.searchParams.get('dias'));
  const janelaDias = Number.isFinite(diasParam) && diasParam > 0 ? Math.min(Math.trunc(diasParam), 730) : 90;
  const techniqueId = url.searchParams.get('technique_id');
  const corte = new Date(Date.now() - janelaDias * 24 * 60 * 60 * 1000).toISOString();
  const colunas = 'technique_id, quantity, produced_quantity, status, actual_end_time';

  const [tecnicasResult, filaResult, concluidosResult] = await Promise.all([
    supabase.from('techniques').select('id, name, short_name, setup_time').order('name'),
    supabase.from('jobs').select(colunas).not('status', 'in', '("finished","cancelled")').limit(5000),
    supabase
      .from('jobs')
      .select(colunas)
      .eq('status', 'finished')
      .gte('actual_end_time', corte)
      .limit(5000),
  ]);
  if (tecnicasResult.error) throw tecnicasResult.error;
  if (filaResult.error) throw filaResult.error;
  if (concluidosResult.error) throw concluidosResult.error;

  let tecnicas = tecnicasResult.data ?? [];
  if (techniqueId) {
    tecnicas = tecnicas.filter((t: { id: string }) => t.id === techniqueId);
  }

  const resultado = capacidadePorTecnica(
    tecnicas,
    [...(filaResult.data ?? []), ...(concluidosResult.data ?? [])],
    { janelaDias },
  );

  if (!opcoes.formatoPorta) {
    return jsonResponse(req, { gerado_em: new Date().toISOString(), ...resultado });
  }

  // Formato da porta: o motor de prazo pergunta "quantos dias de fila hoje
  // nesta tecnica" e recebe `dias` + `estimativa`. Nenhum numero fixo em
  // codigo: sem historico, `dias` e null e a etapa vira estimativa.
  return jsonResponse(req, {
    porta: 'prazo-gravacao',
    dono: 'fast',
    gerado_em: new Date().toISOString(),
    janela_dias: resultado.janela_dias,
    tecnicas: resultado.tecnicas.map((t) => ({
      technique_id: t.technique_id,
      nome: t.nome,
      dias: t.dias_de_fila,
      unidades_em_fila: t.unidades_em_fila,
      capacidade_unidades_dia: t.capacidade_unidades_dia,
      estimativa: t.estimativa,
    })),
    total: resultado.total,
  });
}

/**
 * Conferencias do manuseio concluidas a partir de `desde`, so com as
 * quantidades. A API devolve no maximo 1000 linhas por chamada; sem paginar,
 * um mes cheio seria cortado em silencio e o indicador sairia errado.
 */
async function lerConferenciasDoManuseio(
  supabase: SupabaseClient,
  desde: Date,
  ate: Date,
): Promise<ConferenciaDoManuseio[]> {
  const PAGINA = 1000;
  const conferencias: ConferenciaDoManuseio[] = [];
  for (let inicio = 0; ; inicio += PAGINA) {
    const { data, error } = await supabase
      .from('packaging_tasks')
      .select('id, received_quantity, approved_quantity, jobs!inner(parent_job_id, lost_pieces)')
      .gte('completed_at', desde.toISOString())
      .lte('completed_at', ate.toISOString())
      .order('id')
      .range(inicio, inicio + PAGINA - 1);
    if (error) throw error;
    const linhas = (data ?? []) as unknown as Array<{
      received_quantity: number | null;
      approved_quantity: number | null;
      jobs: { parent_job_id: string | null; lost_pieces: number | null } | null;
    }>;
    for (const linha of linhas) {
      conferencias.push({
        received_quantity: linha.received_quantity,
        approved_quantity: linha.approved_quantity,
        lost_pieces: linha.jobs?.lost_pieces ?? null,
        parent_job_id: linha.jobs?.parent_job_id ?? null,
      });
    }
    if (linhas.length < PAGINA) return conferencias;
  }
}

/**
 * Porta `indicadores-360` (contrato do Promo 360). Erros seguem o contrato:
 * 503 quando a porta nao esta configurada ou a base nao respondeu — nunca 200
 * com lista vazia para esconder falha.
 */
async function handleIndicadores360(
  req: Request,
  supabase: SupabaseClient,
  log: { error: (mensagem: string, erro?: unknown) => void },
): Promise<Response> {
  if (req.method !== 'GET') return jsonResponse(req, { error: 'Method not allowed' }, 405);

  const dataDeEstreia = lerDataDeEstreia(Deno.env.get(VARIAVEL_DATA_DE_ESTREIA));
  if (!dataDeEstreia) {
    log.error('indicadores360.sem_data_de_estreia');
    return jsonResponse(req, {
      error: 'PORTA_NAO_CONFIGURADA',
      message: `Defina ${VARIAVEL_DATA_DE_ESTREIA} (AAAA-MM-DD) para abrir a porta.`,
    }, 503);
  }

  const agora = new Date();
  const janela = janelaDoMes(agora, dataDeEstreia);
  let conferencias: ConferenciaDoManuseio[];
  try {
    // Antes da estreia a consulta roda com janela vazia: nenhum dado sai, mas
    // o sinal de vida continua sendo uma leitura real da base.
    conferencias = await lerConferenciasDoManuseio(supabase, janela?.inicioInstante ?? agora, agora);
  } catch (erro: unknown) {
    log.error('indicadores360.leitura_falhou', erro);
    return jsonResponse(req, { error: 'FONTE_INDISPONIVEL' }, 503);
  }

  return jsonResponse(req, montarRespostaIndicadores360({
    agora,
    sinalDeVida: new Date(),
    dataDeEstreia,
    janela,
    conferencias,
    origemDoApp: ALLOWED_ORIGINS[0].replace(/\/+$/, ''),
  }));
}

async function handleProductionSummary(req: Request, supabase: any, url: URL): Promise<Response> {
  if (req.method !== 'GET') return jsonResponse(req, { error: 'Method not allowed' }, 405);
  const date = url.searchParams.get('date') || dataBrasilHoje();
  const { data: jobs, error } = await supabase.from('jobs').select('status, quantity, produced_quantity, lost_pieces').eq('scheduled_date', date).limit(1000);
  if (error) throw error;
  const summary = {
    date,
    total_jobs: jobs.length,
    completed: jobs.filter((j: { status: string }) => j.status === 'finished').length,
    in_progress: jobs.filter((j: { status: string }) => j.status === 'production').length,
    pending: jobs.filter((j: { status: string }) => ['queue', 'ready', 'scheduled'].includes(j.status)).length,
    total_planned: jobs.reduce((s: number, j: { quantity: number }) => s + (j.quantity || 0), 0),
    total_produced: jobs.reduce((s: number, j: { produced_quantity: number }) => s + (j.produced_quantity || 0), 0),
    total_losses: jobs.reduce((s: number, j: { lost_pieces: number }) => s + (j.lost_pieces || 0), 0),
    efficiency: 0,
  };
  const total_planned = summary.total_planned;
  if (total_planned > 0) summary.efficiency = Math.round((summary.total_produced / total_planned) * 100);
  return jsonResponse(req, summary);
}

async function handleKPIs(req: Request, supabase: any, _url: URL): Promise<Response> {
  if (req.method !== 'GET') return jsonResponse(req, { error: 'Method not allowed' }, 405);
  const today = dataBrasilHoje();
  const [jobsResult, machinesResult, alertsResult] = await Promise.all([
    supabase.from('jobs').select('status, quantity, produced_quantity, lost_pieces').eq('scheduled_date', today).limit(1000),
    supabase.from('machines').select('*', { count: 'exact', head: true }).eq('is_active', true),
    supabase.from('spc_alerts').select('*', { count: 'exact', head: true }).is('resolved_at', null),
  ]);
  if (jobsResult.error) throw jobsResult.error;
  if (machinesResult.error) throw machinesResult.error;
  if (alertsResult.error) throw alertsResult.error;
  const { data: todayJobs } = jobsResult;
  const { count: machinesCount } = machinesResult;
  const { count: alertsCount } = alertsResult;
  const jobs = todayJobs || [];
  const totalPlanned = jobs.reduce((s: number, j: { quantity: number }) => s + (j.quantity || 0), 0);
  const totalProduced = jobs.reduce((s: number, j: { produced_quantity: number }) => s + (j.produced_quantity || 0), 0);
  const totalLosses = jobs.reduce((s: number, j: { lost_pieces: number }) => s + (j.lost_pieces || 0), 0);
  return jsonResponse(req, {
    date: today,
    production: {
      jobs_total: jobs.length,
      jobs_completed: jobs.filter((j: { status: string }) => j.status === 'finished').length,
      jobs_in_progress: jobs.filter((j: { status: string }) => j.status === 'production').length,
      planned_quantity: totalPlanned,
      produced_quantity: totalProduced,
      losses: totalLosses,
      efficiency_percent: totalPlanned > 0 ? Math.round((totalProduced / totalPlanned) * 100) : 0,
      yield_percent: totalProduced > 0 ? Math.round(((totalProduced - totalLosses) / totalProduced) * 100) : 100,
    },
    resources: { machines_active: machinesCount || 0, active_alerts: alertsCount || 0 },
  });
}
