import { createClient } from 'npm:@supabase/supabase-js@2.120.0'
import { getCorsHeaders, handleCorsPreflight } from '../_shared/cors.ts'
import { checkRateLimit } from '../_shared/rateLimit.ts'
import { createLogger, getOrCreateRequestId, withRequestId } from '../_shared/logger.ts'
import { authenticate, requireElevatedAal2 } from '../_shared/auth.ts'
import { createOperatorSchema } from '../_shared/validation.ts'
import {
  camposDeZod,
  respostaDeContratoInvalido,
  respostaDeJsonInvalido,
  resolverVersaoDeContrato,
  respostaDeVersaoNaoSuportada,
} from '../_shared/contractError.ts'

/**
 * A.17.46: traduz o erro do GoTrue no que o gestor precisa saber.
 * - 'email_exists'     -> e-mail já cadastrado (409)
 * - 'auth_unavailable' -> Auth fora do ar (502)
 * - 'invalid'          -> dado recusado pelo Auth (400)
 * Exportada para teste direto: a decisão é pura, sem rede.
 */
export function classificarErroDoAuth(
  createError: { message?: string | null; status?: number | null; code?: string | null },
): 'email_exists' | 'auth_unavailable' | 'invalid' {
  const code = String(createError.code ?? '')
  const status = Number(createError.status ?? 0)
  const message = createError.message ?? ''

  if (
    code === 'email_exists' ||
    code === 'user_already_exists' ||
    status === 422 ||
    /already (been )?registered|already exists|email address.*exists/i.test(message)
  ) {
    return 'email_exists'
  }
  if (status >= 500 || code.startsWith('unexpected') || /fetch failed|network|timeout/i.test(message)) {
    return 'auth_unavailable'
  }
  return 'invalid'
}

// `import.meta.main` evita abrir o listener quando o modulo e importado por
// teste (mesmo padrao de check-login-lockout): sem isso o Deno.serve roda
// no import e o teste morre tentando escutar a porta.
if (import.meta.main) {
  Deno.serve(async (req) => {
    const preflight = handleCorsPreflight(req);
    if (preflight) return preflight;

    const requestId = getOrCreateRequestId(req);
    const log = createLogger({ fn: 'create-operator', requestId });
    const cors = withRequestId(getCorsHeaders(req), requestId);

    try {
      const supabaseUrl = Deno.env.get('SUPABASE_URL')!

      const supabaseAdmin = createClient(supabaseUrl, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
        },
      })

      // Etapa 6 (plano-mestre): middleware comum — valida o JWT do chamador,
      // carrega papéis ativos e o AAL da sessão em um único lugar.
      const auth = await authenticate(req, {
        supabaseUrl,
        supabaseAnonKey: Deno.env.get('SUPABASE_ANON_KEY')!,
        requestId,
        corsHeaders: cors,
      })
      if (!auth.ok) {
        log.warn('auth.rejected')
        return auth.response
      }

      // Etapa 7 (plano-mestre): criação de operadores é operação administrativa —
      // exige papel elevado (coordinator/admin) E sessão AAL2 (MFA verificado).
      // Sessões AAL1 recebem 403 MFA_REQUIRED.
      const guard = requireElevatedAal2(
        auth.ctx,
        { requestId, corsHeaders: cors },
        ['coordinator', 'admin'],
      )
      if (guard) {
        log.warn('guard.rejected', { roles: auth.ctx.roles, aal: auth.ctx.aal })
        return guard
      }

      // Rate limit: 10 operator-creations per hour per requesting user.
      const rateLimited = await checkRateLimit(supabaseAdmin, {
        endpoint: 'create-operator',
        identity: { userId: auth.ctx.userId, email: auth.ctx.email },
        max: 10,
        windowSeconds: 3600,
        corsHeaders: cors,
        requestId,
      })
      if (rateLimited) {
        log.warn('rate_limited', { userId: auth.ctx.userId })
        return rateLimited
      }

      // Formato unico de falha de validacao: 422 com code/message/fields por
      // padrao, e o 400 com `{error}` de antes para quem mandar
      // `x-contract-version: 1`.
      const resolucao = resolverVersaoDeContrato(req)
      if (resolucao.versao === null) {
        return respostaDeVersaoNaoSuportada(resolucao.valorRecebido, { corsHeaders: cors, requestId })
      }
      const ctxContrato = { corsHeaders: cors, requestId, contractVersion: resolucao.versao }
      const rawBody = await req.json().catch(() => null)
      if (!rawBody || typeof rawBody !== 'object') {
        return respostaDeJsonInvalido(ctxContrato, 'Corpo da requisição inválido')
      }
      const parsed = createOperatorSchema.safeParse(rawBody)
      if (!parsed.success) {
        return respostaDeContratoInvalido({
          campos: camposDeZod(parsed.error, rawBody),
          ctx: ctxContrato,
          mensagemLegada: parsed.error.issues[0]?.message ?? 'Corpo inválido',
        })
      }
      const { email, password, full_name, phone } = parsed.data

      // Create user with admin API
      const { data: newUser, error: createError } = await supabaseAdmin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { full_name },
      })

      if (createError) {
        console.error('Error creating user:', createError.message, createError.status, createError.code)
        // A.17.46: o gestor precisa saber o que fazer. Antes todo erro do Auth
        // virava 400 "Erro ao criar usuário" - e-mail já cadastrado chegava sem
        // dizer que estava cadastrado, e indisponibilidade do Auth parecia erro
        // de formulário.
        const classe = classificarErroDoAuth(createError)

        if (classe === 'email_exists') {
          return new Response(
            JSON.stringify({ error: 'Este e-mail já está cadastrado. Use outro e-mail ou recupere o acesso do operador.', code: 'email_exists' }),
            { status: 409, headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' } },
          )
        }

        // 5xx do Auth = serviço indisponível, não culpa do formulário.
        if (classe === 'auth_unavailable') {
          return new Response(
            JSON.stringify({ error: 'O serviço de autenticação está indisponível no momento. Tente novamente em alguns minutos.', code: 'auth_unavailable' }),
            { status: 502, headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' } },
          )
        }

        return new Response(JSON.stringify({ error: 'Erro ao criar usuário: ' + (createError.message || 'motivo não informado') }), {
          status: 400,
          headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
        })
      }

      // Update profile with phone if provided
      if (phone && newUser.user) {
        await supabaseAdmin
          .from('profiles')
          .update({ phone })
          .eq('id', newUser.user.id)
      }

      return new Response(JSON.stringify({ 
        success: true, 
        user: { id: newUser.user?.id, email: newUser.user?.email } 
      }), {
        status: 200,
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
      })
    } catch (error) {
      console.error('Error:', error)
      return new Response(JSON.stringify({ error: 'Erro interno do servidor' }), {
        status: 500,
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
      })
    }
  })
}
