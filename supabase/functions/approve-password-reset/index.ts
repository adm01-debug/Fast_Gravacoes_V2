import { createClient } from 'npm:@supabase/supabase-js@2.120.0'
import { approvePasswordResetSchema } from '../_shared/validation.ts'
import { ALLOWED_ORIGINS, getCorsHeaders, handleCorsPreflight } from '../_shared/cors.ts'
import { checkRateLimit } from '../_shared/rateLimit.ts'
import { createLogger, getOrCreateRequestId, withRequestId } from '../_shared/logger.ts'
import { parseOrError } from '../_shared/validation.ts'
import { authenticate, requireElevatedAal2 } from '../_shared/auth.ts'
import { assertMethod } from '../_shared/http.ts'

// Etapa 007: o default antigo (`https://fastgravacoes.com.br`) nao responde e
// o secret APP_URL nunca foi criado — todo `redirect_to` vindo da Vercel caia
// nesse dominio morto. A lista vem de `_shared/cors.ts` (fonte unica de
// origens), com APP_URL na frente quando existir.
const APP_URL = ALLOWED_ORIGINS[0];

Deno.serve(async (req) => {
  const preflight = handleCorsPreflight(req);
  if (preflight) return preflight;

  const requestId = getOrCreateRequestId(req);
  const log = createLogger({ fn: 'approve-password-reset', requestId });
  const cors = withRequestId(getCorsHeaders(req), requestId);
  const naoPermitido = assertMethod(req, ['POST'], cors);
  if (naoPermitido) return naoPermitido;

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!

    // Etapas 26-27 do plano-50: middleware comum substitui a verificação manual
    // duplicada (header -> getUser -> role lookup -> gate).
    const auth = await authenticate(req, {
      supabaseUrl,
      supabaseAnonKey: anonKey,
      requestId,
      corsHeaders: cors,
    })
    if (!auth.ok) {
      log.warn('auth.rejected')
      return auth.response
    }

    // admin é o chamador real (PasswordResetRequests no settings?tab=users) —
    // sem ele aqui o botão de aprovar reset devolvia 403 para admin.
    // AT.26: reset da senha de outro usuario exige papel elevado E sessao AAL2.
    const forbidden = requireElevatedAal2(auth.ctx, { requestId, corsHeaders: cors }, ['admin', 'coordinator', 'manager'])
    if (forbidden) {
      log.warn('guard.rejected', { roles: auth.ctx.roles })
      return forbidden
    }

    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    })

    // Rate limit: 30 approvals per hour per reviewer.
    const rateLimited = await checkRateLimit(supabaseAdmin, {
      endpoint: 'approve-password-reset',
      identity: { userId: auth.ctx.userId, email: auth.ctx.email },
      max: 30,
      windowSeconds: 3600,
      corsHeaders: cors,
      requestId,
    })
    if (rateLimited) {
      log.warn('rate_limited', { userId: auth.ctx.userId })
      return rateLimited
    }

    // Get reviewer name
    const { data: reviewerProfile } = await supabaseAdmin
      .from('profiles')
      .select('full_name')
      .eq('id', auth.ctx.userId)
      .single()

    const parsed = await parseOrError(approvePasswordResetSchema, req, { corsHeaders: cors, requestId });
    if (parsed.response) return parsed.response;

    const { requestId: resetRequestId, action, rejectionReason, redirectUrl } = parsed.data;


    // Get the request
    const { data: resetRequest, error: fetchError } = await supabaseAdmin
      .from('password_reset_requests')
      .select('*')
      .eq('id', resetRequestId)
      .single()

    if (fetchError || !resetRequest) {
      console.error('Error fetching request:', fetchError)
      return new Response(JSON.stringify({ error: 'Solicitação não encontrada' }), {
        status: 404,
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
      })
    }

    if (resetRequest.status !== 'pending') {
      return new Response(JSON.stringify({ error: 'Solicitação já foi processada' }), {
        status: 400,
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
      })
    }

    // Check if expired
    if (new Date(resetRequest.expires_at) < new Date()) {
      return new Response(JSON.stringify({ error: 'Solicitação expirada' }), {
        status: 400,
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
      })
    }

    // Update the request status
    const { error: updateError } = await supabaseAdmin
      .from('password_reset_requests')
      .update({
        status: action === 'approve' ? 'approved' : 'rejected',
        reviewed_by: auth.ctx.userId,
        reviewed_by_name: reviewerProfile?.full_name || auth.ctx.email,
        reviewed_at: new Date().toISOString(),
        rejection_reason: action === 'reject' ? rejectionReason : null,
      })
      .eq('id', resetRequestId)

    if (updateError) {
      console.error('Error updating request:', updateError)
      return new Response(JSON.stringify({ error: 'Erro ao atualizar solicitação' }), {
        status: 500,
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
      })
    }

    // If approved, send the password reset email
    if (action === 'approve') {
      // Validate redirectUrl against APP_URL origin to prevent open redirects
      const safeRedirectUrl = (() => {
        const defaultUrl = `${APP_URL}/reset-password`;
        if (!redirectUrl) return defaultUrl;
        try {
          const parsed = new URL(redirectUrl);
          const allowed = new URL(APP_URL);
          if (parsed.origin !== allowed.origin) return defaultUrl;
          return redirectUrl;
        } catch {
          return defaultUrl;
        }
      })();

      const { error: resetError } = await supabaseAdmin.auth.resetPasswordForEmail(
        resetRequest.user_email,
        { redirectTo: safeRedirectUrl }
      )

      if (resetError) {
        console.error('Error sending reset email:', resetError)
        return new Response(JSON.stringify({ error: 'Erro ao enviar email de redefinição' }), {
          status: 500,
          headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
        })
      }

      console.log('Password reset email sent after approval')
    }

    return new Response(JSON.stringify({ 
      success: true, 
      message: action === 'approve' 
        ? 'Solicitação aprovada. Email de redefinição enviado.' 
        : 'Solicitação rejeitada.'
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
