/**
 * A.17.42 / LGPD.3 - eliminacao de dados pessoais de um usuario.
 *
 * A RPC `anonymize_user` (migration 20261208030000) troca nome/telefone/foto de
 * `profiles` e desativa `user_roles`, mas nao toca em `auth.users`: a API de
 * Auth exige service_role, que nunca pode chegar ao navegador. Sem neutralizar
 * a conta de Auth o e-mail de login do titular continua valendo e a
 * "anonimizacao" fica pela metade.
 *
 * Esta function faz as duas metades, na ordem:
 *  1. chama `anonymize_user` com o JWT de quem pediu - os portoes da RPC
 *     (admin, aal2, nao ser o proprio) continuam valendo dentro do banco;
 *  2. com service_role, troca o e-mail de login por um endereco `.invalid`
 *     (RFC 2606), substitui `user_metadata` por marcador neutro e bane a conta
 *     por 100 anos.
 *
 * Por que banir em vez de `deleteUser`: tabelas de negocio (jobs,
 * production_lots, audit_log...) apontam para o id do usuario com
 * `ON DELETE CASCADE`; apagar a linha de `auth.users` levaria o historico de
 * producao junto - rastreabilidade de produto e obrigacao legal (LGPD art. 16)
 * que sobreleva a eliminacao. Com e-mail neutro + banimento ninguem entra mais
 * e nada identifica o titular, sem perder o historico.
 */
import { createClient } from 'npm:@supabase/supabase-js@2.120.0'
import { getCorsHeaders, handleCorsPreflight } from '../_shared/cors.ts'
import { checkRateLimit } from '../_shared/rateLimit.ts'
import { createLogger, getOrCreateRequestId, withRequestId } from '../_shared/logger.ts'
import { authenticate, requireRole } from '../_shared/auth.ts'

const PAPEIS_QUE_ELIMINAM = ['admin'] as const

/** 100 anos: banimento efetivamente permanente para uma conta de pessoa fisica. */
export const BAN_DURATION = '876000h'
/** RFC 2606: `.invalid` nunca resolve nem recebe e-mail. */
export const DOMINIO_ANONIMIZADO = 'anonimizado.lgpd.invalid'

/**
 * Regra do dono (27/12/2026): nenhuma informacao se perde. Trocar nome e e-mail nao tem volta,
 * entao a function recusa ate a regra de LGPD ser decidida. So a variavel abaixo a religa.
 */
export function eliminacaoSuspensa(ligada: string | undefined): { error: string; codigo: string } | null {
  if (ligada === 'sim') return null
  return {
    error: 'Contas são desativadas, não excluídas. Use "Desativar" para tirar o acesso da pessoa.',
    codigo: 'ELIMINACAO_SUSPENSA',
  }
}

export type MotivoBloqueio =
  | { ok: true }
  | { ok: false; status: number; erro: string; codigo: string }

/**
 * Decide se o chamador pode eliminar os dados pessoais do alvo.
 * Funcao pura para que o teste cubra as recusas sem subir servidor.
 */
export function decidirEliminacao(params: {
  papeisDoChamador: string[]
  aalDoChamador: string | null | undefined
  idDoChamador: string
  idDoAlvo: string
}): MotivoBloqueio {
  const { papeisDoChamador, aalDoChamador, idDoChamador, idDoAlvo } = params

  if (!papeisDoChamador.includes('admin')) {
    return {
      ok: false,
      status: 403,
      erro: 'Apenas administradores podem anonimizar dados pessoais.',
      codigo: 'PAPEL_INSUFICIENTE',
    }
  }

  if (aalDoChamador !== 'aal2') {
    return {
      ok: false,
      status: 403,
      erro: 'A anonimizacao exige verificacao em duas etapas (MFA). Ative o MFA e tente de novo.',
      codigo: 'AAL2_NECESSARIO',
    }
  }

  if (idDoChamador === idDoAlvo) {
    return {
      ok: false,
      status: 400,
      erro: 'Nao e possivel anonimizar o proprio usuario.',
      codigo: 'ALVO_E_CHAMADOR',
    }
  }

  return { ok: true }
}

/** Endereco de login neutro e unico do titular (idempotente: mesma entrada, mesma saida). */
export function emailAnonimizado(userId: string): string {
  return `anonimizado+${userId}@${DOMINIO_ANONIMIZADO}`
}

/** Substitui TODO o `user_metadata` (nome, avatar, telefone que o OAuth grava la). */
export function metadadosAnonimizados(agora: Date): Record<string, unknown> {
  const marcador = 'Usuario anonimizado (LGPD)'
  return {
    full_name: marcador,
    name: marcador,
    lgpd_anonimizado: true,
    lgpd_anonimizado_em: agora.toISOString(),
  }
}

const json = (corpo: unknown, status: number, cors: Record<string, string>) =>
  new Response(JSON.stringify(corpo), {
    status,
    headers: { ...cors, 'Content-Type': 'application/json' },
  })

/** Traduz o erro da RPC (mensagens em portugues do PL/pgSQL) no envelope da function. */
export function mapearErroDaRpc(erro: { code?: string | null; message?: string | null }): {
  status: number
  error: string
  codigo: string
} {
  const msg = erro.message ?? ''
  if (/MFA_REQUIRED|duas etapas/i.test(msg)) {
    return {
      status: 403,
      error: 'A anonimizacao exige verificacao em duas etapas (MFA). Ative o MFA e tente de novo.',
      codigo: 'MFA_REQUIRED',
    }
  }
  if (/proprio usuario/i.test(msg)) {
    return {
      status: 400,
      error: 'Nao e possivel anonimizar o proprio usuario.',
      codigo: 'ALVO_E_CHAMADOR',
    }
  }
  if (erro.code === 'P0002' || /nao encontrad|inexistente/i.test(msg)) {
    return {
      status: 404,
      error: 'Perfil nao encontrado para o usuario informado.',
      codigo: 'ALVO_INEXISTENTE',
    }
  }
  if (erro.code === '42501' || /permiss|apenas admin|nao autenticad/i.test(msg)) {
    return {
      status: 403,
      error: 'Sem permissao para anonimizar dados pessoais.',
      codigo: 'PAPEL_INSUFICIENTE',
    }
  }
  return {
    status: 502,
    error: 'Nao foi possivel anonimizar o perfil. Tente novamente.',
    codigo: 'FALHA_PERFIL',
  }
}

if (import.meta.main) {
  Deno.serve(async (req) => {
    const preflight = handleCorsPreflight(req)
    if (preflight) return preflight

    const requestId = getOrCreateRequestId(req)
    const log = createLogger({ fn: 'delete-user-account', requestId })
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

      const forbidden = requireRole(auth.ctx, [...PAPEIS_QUE_ELIMINAM], {
        requestId,
        corsHeaders: cors,
      })
      if (forbidden) {
        log.warn('role.rejected')
        return forbidden
      }

      const suspensa = eliminacaoSuspensa(Deno.env.get('LGPD_ELIMINACAO_LIGADA'))
      if (suspensa) {
        log.warn('eliminacao.suspensa')
        return json(suspensa, 403, cors)
      }

      const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
        auth: { autoRefreshToken: false, persistSession: false },
      })

      const limitado = await checkRateLimit(supabaseAdmin, {
        endpoint: 'delete-user-account',
        identity: { userId: auth.ctx.userId, email: auth.ctx.email },
        max: 10,
        windowSeconds: 3600,
        corsHeaders: cors,
        requestId,
      })
      if (limitado) return limitado

      const corpo = await req.json().catch(() => null)
      const userId = typeof corpo?.userId === 'string' ? corpo.userId.trim() : ''
      if (!userId) {
        return json({ error: 'Informe o userId do usuario.', codigo: 'ALVO_OBRIGATORIO' }, 400, cors)
      }
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(userId)) {
        return json({ error: 'userId invalido.', codigo: 'ALVO_INVALIDO' }, 400, cors)
      }

      const decisao = decidirEliminacao({
        papeisDoChamador: auth.ctx.roles ?? [],
        aalDoChamador: auth.ctx.aal,
        idDoChamador: auth.ctx.userId,
        idDoAlvo: userId,
      })
      if (!decisao.ok) {
        log.warn('decisao.recusada', { codigo: decisao.codigo })
        return json({ error: decisao.erro, codigo: decisao.codigo }, decisao.status, cors)
      }

      // 1) Perfil e vinculos: a RPC exige auth.uid() presente, entao roda com o
      // JWT do gestor (anon key + Authorization), nunca com service_role.
      const authorization = req.headers.get('Authorization') ?? ''
      const supabaseChamador = createClient(supabaseUrl, anonKey, {
        auth: { autoRefreshToken: false, persistSession: false },
        global: { headers: { Authorization: authorization } },
      })
      const { data: vinculos, error: erroRpc } = await supabaseChamador.rpc('anonymize_user', {
        p_user_id: userId,
      })
      if (erroRpc) {
        const mapeado = mapearErroDaRpc(erroRpc)
        log.error('rpc.anonymize_user.falhou', { alvoId: userId, codigo: mapeado.codigo, erro: erroRpc.message })
        return json({ error: mapeado.error, codigo: mapeado.codigo }, mapeado.status, cors)
      }
      const vinculosDesativados = typeof vinculos === 'number' ? vinculos : 0

      // 2) Conta de Auth: e-mail neutro + metadados neutros + banimento.
      const { data: alvo, error: erroBusca } = await supabaseAdmin.auth.admin.getUserById(userId)
      if (erroBusca || !alvo?.user) {
        log.error('auth.alvo_ausente', { alvoId: userId, erro: erroBusca?.message })
        return json(
          {
            error:
              'Perfil anonimizado, mas a conta de acesso nao foi encontrada no Auth. Verifique manualmente no painel do Supabase.',
            codigo: 'AUTH_ALVO_INEXISTENTE',
            perfisAnonimizados: true,
            vinculosDesativados,
          },
          502,
          cors,
        )
      }

      const { error: erroAuth } = await supabaseAdmin.auth.admin.updateUserById(userId, {
        email: emailAnonimizado(userId),
        email_confirm: true,
        user_metadata: metadadosAnonimizados(new Date()),
        ban_duration: BAN_DURATION,
      })
      if (erroAuth) {
        log.error('auth.falha_anonimizar', { alvoId: userId, erro: erroAuth.message })
        return json(
          {
            error:
              'Perfil anonimizado, mas nao foi possivel neutralizar a conta de acesso (Auth). Tente novamente.',
            codigo: 'FALHA_AUTH',
            perfisAnonimizados: true,
            vinculosDesativados,
          },
          502,
          cors,
        )
      }

      log.info('lgpd.conta_anonimizada', { alvoId: userId, vinculosDesativados })
      return json(
        {
          success: true,
          userId,
          vinculosDesativados,
          emailNoAuthAnonimizado: true,
          contaBanida: true,
          mensagem:
            'Dados pessoais anonimizados: perfil, vínculos e e-mail de acesso. A conta foi banida e não entra mais no sistema; o histórico de produção continua íntegro.',
        },
        200,
        cors,
      )
    } catch (erro) {
      console.error('delete-user-account:', erro)
      return json({ error: 'Erro interno do servidor' }, 500, cors)
    }
  })
}
