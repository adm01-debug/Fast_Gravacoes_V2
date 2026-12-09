import { createClient } from 'npm:@supabase/supabase-js'
import { getCorsHeaders, handleCorsPreflight } from '../_shared/cors.ts'
import { checkRateLimit } from '../_shared/rateLimit.ts'
import { createLogger, getOrCreateRequestId, withRequestId } from '../_shared/logger.ts'
import { authenticate, requireElevatedAal2 } from '../_shared/auth.ts'

/**
 * G-11 / dossie de pendencias: "Remover usuario" dizia que removeu e nao removia.
 *
 * `deleteUserMutation` apagava direto em `public.profiles`. Essa tabela nao tem
 * policy de DELETE -- o RLS filtra as linhas, o `delete` afeta ZERO registros e
 * volta sem erro, entao o toast de sucesso aparecia para uma operacao que nao
 * aconteceu. O acesso do usuario continuava valido.
 *
 * Esta function remove de verdade, com a chave de servico: apaga o usuario do
 * Auth (as FKs com ON DELETE CASCADE levam `profiles` e `user_roles`, e as
 * referencias historicas ficam em NULL) e recusa casos perigosos.
 */
Deno.serve(async (req) => {
  const preflight = handleCorsPreflight(req)
  if (preflight) return preflight

  const requestId = getOrCreateRequestId(req)
  const log = createLogger({ fn: 'remove-user', requestId })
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

    const guard = requireElevatedAal2(auth.ctx, { requestId, corsHeaders: cors }, ['coordinator', 'admin'])
    if (guard) {
      log.warn('guard.rejected', { roles: auth.ctx.roles, aal: auth.ctx.aal })
      return guard
    }

    const rateLimited = await checkRateLimit(supabaseAdmin, {
      endpoint: 'remove-user',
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
    const { user_id } = rawBody as Record<string, unknown>
    if (typeof user_id !== 'string' || !/^[0-9a-f-]{36}$/i.test(user_id)) {
      return json(400, { error: 'Identificador de usuário inválido' })
    }

    if (user_id === auth.ctx.userId) {
      return json(400, { error: 'Não é possível remover o seu próprio acesso.' })
    }

    // Coordinator/manager nao gerenciam admin (mesma regra de `user_roles`).
    const { data: papeis, error: papeisError } = await supabaseAdmin
      .from('user_roles')
      .select('role')
      .eq('user_id', user_id)
    if (papeisError) {
      log.error('roles.read_failed', { message: papeisError.message })
      return json(400, { error: 'Não foi possível conferir o papel do usuário.' })
    }
    if ((papeis ?? []).some((p) => p.role === 'admin') && auth.ctx.roles.includes('admin') === false) {
      return json(403, { error: 'Somente um administrador pode remover outro administrador.' })
    }

    const { error: deleteError } = await supabaseAdmin.auth.admin.deleteUser(user_id)
    if (deleteError) {
      log.error('delete.failed', { message: deleteError.message, userId: user_id })
      const vinculo = /foreign key|violates/i.test(deleteError.message)
      return json(vinculo ? 409 : 400, {
        error: vinculo
          ? 'Este usuário possui registros vinculados e não pode ser excluído. Retire o papel dele para tirar o acesso.'
          : 'Não foi possível remover o usuário.',
      })
    }

    log.info('user.removed', { userId: user_id })
    return json(200, { success: true })
  } catch (error) {
    console.error('Error:', error)
    return json(500, { error: 'Erro interno do servidor' })
  }
})
