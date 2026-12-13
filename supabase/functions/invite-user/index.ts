import { createClient } from 'npm:@supabase/supabase-js@2.120.0'
import { getCorsHeaders, handleCorsPreflight } from '../_shared/cors.ts'
import { checkRateLimit } from '../_shared/rateLimit.ts'
import { createLogger, getOrCreateRequestId, withRequestId } from '../_shared/logger.ts'
import { authenticate, requireElevatedAal2 } from '../_shared/auth.ts'

/**
 * G-11: "Convidar Usuario" nao existia de verdade.
 *
 * `UserManagement.tsx` chamava `supabase.auth.admin.inviteUserByEmail` direto do
 * navegador. A API administrativa do Auth exige a `service_role`, que nao pode
 * existir no bundle -- a chamada sempre falhava e o `onError` mostrava
 * "Funcionalidade de convite requer configuracao adicional", escondendo o erro
 * e deixando a tela sem funcao. O caminho que sobrou (create-operator) obriga o
 * gestor a inventar uma senha e entregar por fora; o convite entrega o link e a
 * pessoa define a propria senha em /reset-password (type=invite).
 *
 * Esta function faz o convite com a chave de servico e aplica o papel escolhido
 * na tela. O gatilho `on_auth_user_created` cria o perfil e vincula `operator`
 * por padrao, entao convites com papel diferente ajustam o vinculo aqui.
 */
const PAPEIS = ['operator', 'coordinator', 'manager'] as const
type Papel = (typeof PAPEIS)[number]

Deno.serve(async (req) => {
  const preflight = handleCorsPreflight(req)
  if (preflight) return preflight

  const requestId = getOrCreateRequestId(req)
  const log = createLogger({ fn: 'invite-user', requestId })
  const cors = withRequestId(getCorsHeaders(req), requestId)
  const json = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { ...cors, 'Content-Type': 'application/json' },
    })

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const supabaseAdmin = createClient(supabaseUrl, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
      auth: { autoRefreshToken: false, persistSession: false },
    })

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

    // Convite cria acesso com papel: operacao administrativa, AAL2 obrigatorio.
    const guard = requireElevatedAal2(auth.ctx, { requestId, corsHeaders: cors }, ['coordinator', 'admin'])
    if (guard) {
      log.warn('guard.rejected', { roles: auth.ctx.roles, aal: auth.ctx.aal })
      return guard
    }

    const rateLimited = await checkRateLimit(supabaseAdmin, {
      endpoint: 'invite-user',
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

    const rawBody = await req.json().catch(() => null)
    if (!rawBody || typeof rawBody !== 'object') {
      return json(400, { error: 'Corpo da requisição inválido' })
    }
    const { email, role, full_name } = rawBody as Record<string, unknown>

    if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return json(400, { error: 'Formato de email inválido' })
    }
    if (role !== undefined && !PAPEIS.includes(role as Papel)) {
      return json(400, { error: 'Papel inválido. Use operador, coordenador ou gerente.' })
    }
    const papel = (role ?? 'operator') as Papel
    const nome = typeof full_name === 'string' && full_name.trim() ? full_name.trim() : null

    // O link do convite cai na mesma tela de definicao de senha do reset
    // (ResetPasswordPage aceita type=invite).
    const origin = req.headers.get('origin')
    const redirectTo = origin ? `${origin}/reset-password` : undefined

    const { data: convidado, error: inviteError } = await supabaseAdmin.auth.admin.inviteUserByEmail(email, {
      data: nome ? { full_name: nome } : undefined,
      redirectTo,
    })

    if (inviteError || !convidado?.user) {
      log.error('invite.failed', { message: inviteError?.message })
      const jaExiste = /already|registered|exists/i.test(inviteError?.message ?? '')
      return json(jaExiste ? 409 : 400, {
        error: jaExiste
          ? 'Este email já possui acesso. Edite o papel no cadastro existente.'
          : 'Não foi possível enviar o convite. Confira o email e tente novamente.',
      })
    }

    const userId = convidado.user.id

    // Nome no perfil: o gatilho cria a linha com o metadata, mas convites sem
    // nome chegariam nulos e a busca da tela e por nome.
    if (nome) {
      await supabaseAdmin.from('profiles').update({ full_name: nome }).eq('id', userId)
    }

    // O gatilho `on_auth_user_created` sempre vincula `operator`; convites com
    // outro papel precisam substituir o vinculo, nao somar (UNIQUE(user_id, role)).
    const { error: upsertError } = await supabaseAdmin
      .from('user_roles')
      .upsert({ user_id: userId, role: papel }, { onConflict: 'user_id,role' })
    if (upsertError) {
      log.error('role.upsert_failed', { message: upsertError.message, userId })
    }
    if (papel !== 'operator') {
      const { error: deleteError } = await supabaseAdmin
        .from('user_roles')
        .delete()
        .eq('user_id', userId)
        .neq('role', papel)
      if (deleteError) {
        log.error('role.cleanup_failed', { message: deleteError.message, userId })
      }
    }

    log.info('invite.sent', { userId, papel })
    return json(200, { success: true, user: { id: userId, email: convidado.user.email }, role: papel })
  } catch (error) {
    console.error('Error:', error)
    return json(500, { error: 'Erro interno do servidor' })
  }
})