/**
 * A.15.27 / A.15.29 - recuperacao de admin que perdeu o fator MFA (break-glass).
 *
 * O problema: `user_roles` (e outras tabelas) exigem `aal2` no JWT para
 * escrita (migration 20260910120000). Se o unico admin perde o celular,
 * ele autentica com senha, fica em `aal1`, e nao consegue passar nenhuma
 * policy de escrita - inclusive a de `user_roles` que daria a alguem o papel
 * de admin. O sistema ficava sem saida.
 *
 * A saida e outro admin (ou coordinator/manager) ja em `aal2`, removendo os
 * fatores TOTP do usuario travado. Toda a autorizacao desta funcao vive no
 * servidor, com service role, entao nao depende das policies do travado.
 *
 * Regras (todas em `decidirReset`):
 *  - quem chama precisa de papel admin/coordinator/manager;
 *  - quem chama precisa estar em `aal2` (o proprio MFA dele e a prova);
 *  - ninguem reseta os proprios fatores (senao o MFA vira decorativo: um
 *    `aal1` nao chega aqui, mas um `aal2` poderia se auto-limpar);
 *  - alvo inexistente = 404, sem vazar se o e-mail existe.
 */
import { createClient } from 'npm:@supabase/supabase-js@2.120.0'
import { getCorsHeaders, handleCorsPreflight } from '../_shared/cors.ts'
import { checkRateLimit } from '../_shared/rateLimit.ts'
import { createLogger, getOrCreateRequestId, withRequestId } from '../_shared/logger.ts'
import { authenticate, requireRole } from '../_shared/auth.ts'

const PAPEIS_QUE_RESETAM = ['admin', 'coordinator', 'manager'] as const

export type MotivoBloqueio =
  | { ok: true }
  | { ok: false; status: number; erro: string; codigo: string }

/**
 * Decide se o chamador pode limpar o MFA do alvo.
 * Funcao pura para que o teste cubra as quatro recusas sem subir servidor.
 */
export function decidirReset(params: {
  papeisDoChamador: string[]
  aalDoChamador: string | null | undefined
  idDoChamador: string
  idDoAlvo: string
}): MotivoBloqueio {
  const { papeisDoChamador, aalDoChamador, idDoChamador, idDoAlvo } = params

  const autorizado = papeisDoChamador.some((p) =>
    (PAPEIS_QUE_RESETAM as readonly string[]).includes(p)
  )
  if (!autorizado) {
    return {
      ok: false,
      status: 403,
      erro: 'Apenas admin, coordinator ou manager podem redefinir o MFA de outro usuario.',
      codigo: 'PAPEL_INSUFICIENTE',
    }
  }

  if (aalDoChamador !== 'aal2') {
    return {
      ok: false,
      status: 403,
      erro: 'Verifique seu proprio segundo fator (AAL2) antes de redefinir o MFA de alguem.',
      codigo: 'AAL2_NECESSARIO',
    }
  }

  if (idDoChamador === idDoAlvo) {
    return {
      ok: false,
      status: 400,
      erro: 'Nao e possivel redefinir o proprio MFA por aqui. Use Settings > Seguranca.',
      codigo: 'ALVO_E_CHAMADOR',
    }
  }

  return { ok: true }
}

const json = (corpo: unknown, status: number, cors: Record<string, string>) =>
  new Response(JSON.stringify(corpo), {
    status,
    headers: { ...cors, 'Content-Type': 'application/json' },
  })

if (import.meta.main) {
  Deno.serve(async (req) => {
    const preflight = handleCorsPreflight(req)
    if (preflight) return preflight

    const requestId = getOrCreateRequestId(req)
    const log = createLogger({ fn: 'admin-reset-mfa', requestId })
    const cors = withRequestId(getCorsHeaders(req), requestId)

    try {
      const supabaseUrl = Deno.env.get('SUPABASE_URL')!
      const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
      const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!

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

      const forbidden = requireRole(auth.ctx, [...PAPEIS_QUE_RESETAM], {
        requestId,
        corsHeaders: cors,
      })
      if (forbidden) {
        log.warn('role.rejected')
        return forbidden
      }

      const corpo = await req.json().catch(() => null)
      // A tela de Usuarios lista `profiles`, que nao tem e-mail - o front so
      // conhece o id. Aceita os dois: id (caminho da UI) e e-mail (suporte
      // manual), para o runbook continuar valendo.
      const userIdRecebido =
        typeof corpo?.userId === 'string' ? corpo.userId.trim() : ''
      const email =
        typeof corpo?.email === 'string' ? corpo.email.trim().toLowerCase() : ''
      if (!userIdRecebido && !email) {
        return json(
          { error: 'Informe o userId ou o e-mail do usuario.', codigo: 'ALVO_OBRIGATORIO' },
          400,
          cors,
        )
      }

      const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
        auth: { autoRefreshToken: false, persistSession: false },
      })

      const limitado = await checkRateLimit(supabaseAdmin, {
        endpoint: 'admin-reset-mfa',
        identity: { userId: auth.ctx.userId, email: auth.ctx.email },
        max: 10,
        windowSeconds: 3600,
        corsHeaders: cors,
        requestId,
      })
      if (limitado) return limitado

      const alvo = userIdRecebido
        ? { id: userIdRecebido }
        : await localizarUsuario(supabaseAdmin as unknown as ClienteAdmin, email)
      if (!alvo) {
        return json(
          { error: 'Usuario nao encontrado.', codigo: 'ALVO_INEXISTENTE' },
          404,
          cors,
        )
      }

      const decisao = decidirReset({
        papeisDoChamador: auth.ctx.roles ?? [],
        aalDoChamador: auth.ctx.aal,
        idDoChamador: auth.ctx.userId,
        idDoAlvo: alvo.id,
      })
      if (!decisao.ok) {
        log.warn('decisao.recusada', { codigo: decisao.codigo })
        return json({ error: decisao.erro, codigo: decisao.codigo }, decisao.status, cors)
      }

      const removidos = await removerFatores(supabaseAdmin as unknown as ClienteAdmin, alvo.id, supabaseUrl, serviceRoleKey)
      if (removidos.falhas.length > 0) {
        return json(
          {
            error: 'Alguns fatores nao puderam ser removidos.',
            codigo: 'FALHA_PARCIAL',
            removidos: removidos.ok,
            falhas: removidos.falhas,
          },
          502,
          cors,
        )
      }

      log.info('mfa.redefinido', { alvoId: alvo.id, fatores: removidos.ok })
      return json(
        {
          success: true,
          userId: alvo.id,
          fatoresRemovidos: removidos.ok,
          mensagem:
            removidos.ok === 0
              ? 'O usuario nao tinha segundo fator cadastrado.'
              : `Segundo fator removido (${removidos.ok}). O usuario entra so com a senha e cadastra um novo em Settings > Seguranca.`,
        },
        200,
        cors,
      )
    } catch (erro) {
      console.error('admin-reset-mfa:', erro)
      return json({ error: 'Erro interno do servidor' }, 500, cors)
    }
  })
}

type ClienteAdmin = { auth: { admin: { listUsers: (o: { page: number; perPage: number }) => Promise<{ data: { users: unknown[] }; error: unknown }>; getUserById: (id: string) => Promise<{ data: { user: { factors?: Array<{ id: string; factor_type: string }> } | null }; error: unknown }> } } }

/**
 * A API admin do GoTrue lista usuarios paginada. Percorrer em vez de confiar
 * na primeira pagina cobre o caso do admin estar muito atras na lista.
 */
async function localizarUsuario(
  supabaseAdmin: ClienteAdmin,
  email: string,
): Promise<{ id: string } | null> {
  const POR_PAGINA = 200
  for (let pagina = 1; pagina <= 10; pagina++) {
    const { data, error } = await supabaseAdmin.auth.admin.listUsers({
      page: pagina,
      perPage: POR_PAGINA,
    })
    if (error) throw error
    const usuarios = data.users as Array<{ id: string; email?: string }>
    const achado = usuarios.find((u) => (u.email ?? '').toLowerCase() === email)
    if (achado) return { id: achado.id }
    if (usuarios.length < POR_PAGINA) return null
  }
  return null
}

async function removerFatores(
  supabaseAdmin: ClienteAdmin,
  userId: string,
  supabaseUrl: string,
  serviceRoleKey: string,
): Promise<{ ok: number; falhas: string[] }> {
  const { data, error } = await supabaseAdmin.auth.admin.getUserById(userId)
  if (error) throw error

  const fatores = data.user?.factors ?? []
  let ok = 0
  const falhas: string[] = []
  for (const fator of fatores) {
    // O SDK 2.120 nao expoe deleteFactor; o endpoint REST do GoTrue e o mesmo
    // que o painel usa: DELETE /admin/users/{id}/factors/{factor_id}.
    const resposta = await fetch(
      `${supabaseUrl}/auth/v1/admin/users/${userId}/factors/${fator.id}`,
      {
        method: 'DELETE',
        headers: {
          apikey: serviceRoleKey,
          Authorization: `Bearer ${serviceRoleKey}`,
        },
      },
    )
    if (!resposta.ok) {
      const corpo = await resposta.text().catch(() => '')
      falhas.push(`${fator.factor_type}:${fator.id} (${resposta.status}) ${corpo.slice(0, 120)}`)
    } else {
      ok++
    }
  }
  return { ok, falhas }
}
