import { serve } from "https://deno.land/std@0.224.0/http/server.ts"
import { createClient } from "npm:@supabase/supabase-js@2.120.0"
import { requireCronSecret } from "../_shared/cronAuth.ts"


import { getCorsHeaders } from "../_shared/cors.ts";

export const PRIORITY_RANK: Record<string, number> = { urgent: 0, high: 1, medium: 2, low: 3 }

// Ordena por prioridade (urgent -> high -> medium -> low, depois FIFO) e
// corta no tamanho do buffer que falta. Extraida para ser testada sem subir
// a function: etapa 048 tentou priorizar urgente ordenando por `priority`
// no banco, mas essa coluna e texto — ORDER BY alfabetico da high < low <
// medium < urgent, o oposto do que o negocio quer, e com mais de 20 OS na
// fila o LIMIT cortava antes desse sort em JS ver a OS urgente.
export function pickJobsToPromote<T extends { priority: string; created_at: string }>(
  queueJobs: T[],
  neededCount: number,
): T[] {
  const sorted = [...queueJobs].sort((a, b) => {
    const pA = PRIORITY_RANK[a.priority] ?? 2
    const pB = PRIORITY_RANK[b.priority] ?? 2
    if (pA !== pB) return pA - pB
    return new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
  })
  return sorted.slice(0, neededCount)
}

// Deno Deploy chama `serve` no topo do módulo; sob `deno test` o import
// do módulo não pode abrir socket (etapa 208), por isso o guarda.
export interface StuckJobRef {
  order_number: string
}

interface StuckJobQuery extends PromiseLike<{ data: unknown[] | null; error: unknown }> {
  eq(column: string, value: unknown): StuckJobQuery
  in(column: string, values: unknown[]): StuckJobQuery
  gte(column: string, value: string): StuckJobQuery
}

// Forma minima do client que a notificacao usa — permite testar sem subir
// uma conexao real com o Supabase.
export interface StuckJobNotifier {
  from(table: string): {
    select(columns?: string): StuckJobQuery
    insert(rows: unknown[]): PromiseLike<{ error: unknown }>
  }
}

const STUCK_DEDUPE_HOURS = 6
const STUCK_NOTIFY_ROLES = ['coordinator', 'manager']

/**
 * Avisa a gestao, na central de notificacoes, que existem OS paradas em
 * `ready` ha mais de 4h. Antes disto o `auto-promote-jobs` so escrevia um
 * `console.warn`: o problema existia, ninguem via.
 *
 * Deduplicacao: uma gravacao a cada STUCK_DEDUPE_HOURS, mesmo criterio de
 * `snapshot_cron_health()` para `cron_failure`. Falha aqui nao derruba a
 * promocao — devolve 0 e o chamador segue.
 */
export async function notifyStuckJobs(
  client: StuckJobNotifier,
  stuckJobs: StuckJobRef[],
  now: Date = new Date(),
): Promise<number> {
  if (stuckJobs.length === 0) return 0

  try {
    const since = new Date(now.getTime() - STUCK_DEDUPE_HOURS * 60 * 60 * 1000).toISOString()
    const { data: jaAvisado, error: dedupeError } = await client
      .from('push_notifications')
      .select('id')
      .eq('data->>type', 'stuck_jobs')
      .gte('created_at', since)
    if (dedupeError) return 0
    if (jaAvisado && jaAvisado.length > 0) return 0

    const { data: destinatarios, error: roleError } = await client
      .from('user_roles')
      .select('user_id')
      .in('role', STUCK_NOTIFY_ROLES)
      .eq('is_active', true)
    if (roleError || !destinatarios || destinatarios.length === 0) return 0

    const ordens = stuckJobs.map((j) => j.order_number).filter(Boolean)
    const linhas = destinatarios.map((d) => ({
      user_id: (d as { user_id: string }).user_id,
      title: 'OS paradas na fila de producao',
      body: `${ordens.length} OS estao em 'ready' ha mais de 4h sem avancar: ${ordens.slice(0, 10).join(', ')}${ordens.length > 10 ? '...' : ''}`,
      status: 'pending',
      data: {
        type: 'stuck_jobs',
        count: ordens.length,
        order_numbers: ordens,
        route: '/producao',
        severity: 'warning',
      },
    }))

    const { error: insertError } = await client.from('push_notifications').insert(linhas)
    if (insertError) return 0
    return linhas.length
  } catch {
    return 0
  }
}

if (import.meta.main) {
  serve(async (req) => {
    if (req.method === 'OPTIONS') {
      return new Response('ok', { headers: getCorsHeaders(req) })
    }

    try {
      const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? ''
      const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
      const supabaseClient = createClient(supabaseUrl, serviceRoleKey)

      // Allow either a verified cron invocation (x-cron-secret, or Bearer equal
      // to CRON_SECRET) OR an authenticated coordinator/manager/admin call. A
      // missing Authorization header no longer implies "trusted cron" — that
      // was bypassable by simply omitting the header.
      // The cron check runs BEFORE the user-JWT branch: a cron bearer would
      // fail auth.getUser() and 401 before requireCronSecret was reached.
      const authHeader = req.headers.get('Authorization')
      const bearer = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : ''
      const cronSecret = Deno.env.get('CRON_SECRET') ?? ''
      const isCronAttempt = req.headers.get('x-cron-secret') !== null || (cronSecret !== '' && bearer === cronSecret)
      if (isCronAttempt) {
        const unauthorized = requireCronSecret(req, { failClosed: true, corsHeaders: getCorsHeaders(req) })
        if (unauthorized) return unauthorized
      } else if (authHeader) {
        const userClient = createClient(supabaseUrl, Deno.env.get('SUPABASE_ANON_KEY') ?? '', {
          global: { headers: { Authorization: authHeader } },
        })
        const { data: { user } } = await userClient.auth.getUser()
        if (!user) {
          return new Response(JSON.stringify({ error: 'Não autorizado' }), {
            status: 401,
            headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
          })
        }
        const { data: roleRows } = await supabaseClient
          .from('user_roles')
          .select('role')
          .eq('user_id', user.id)
          .eq('is_active', true)
        const roles = (roleRows ?? []).map((r: { role: string }) => r.role)
        if (!roles.some((role) => ['coordinator', 'manager', 'admin'].includes(role))) {
          return new Response(JSON.stringify({ error: 'Sem permissão' }), {
            status: 403,
            headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
          })
        }
      } else {
        // failClosed: this function mutates job statuses across the board;
        // must not run unauthenticated on an unconfigured deployment.
        const unauthorized = requireCronSecret(req, { failClosed: true, corsHeaders: getCorsHeaders(req) })
        if (unauthorized) return unauthorized
      }

      console.log('Starting auto-promotion check...')

          // F-009: honor an optional techniqueId from the body. A per-technique
          // call (BufferStatusWidget -> promoteForTechnique) must only touch that
          // technique; an absent/empty body means "rebalance all techniques"
          // (cron / global button). A present-but-invalid techniqueId or malformed
          // JSON is a contract violation -> 400, never a silent global rebalance.
          let requestedTechniqueId: string | undefined
          const rawBody = await req.json().catch(() => null)
          if (rawBody) {
            if (typeof rawBody !== 'object' || Array.isArray(rawBody)) {
              return new Response(JSON.stringify({ error: 'Body deve ser um objeto JSON' }), {
                headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
                status: 400,
              })
            }
            if ('techniqueId' in rawBody && (typeof rawBody.techniqueId !== 'string' || rawBody.techniqueId.trim() === '')) {
              return new Response(JSON.stringify({ error: 'techniqueId invalido' }), {
                headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
                status: 400,
              })
            }
            requestedTechniqueId = typeof rawBody.techniqueId === 'string' ? rawBody.techniqueId.trim() : undefined
          }

      // Etapa 049: o alvo do buffer e um parametro de negocio (business_config.buffer_size),
      // nao uma constante. Uma unica leitura por execucao; ausencia da linha mantem o
      // comportamento anterior (3), senao a promocao pararia com a config incompleta.
      const DEFAULT_BUFFER_TARGET = 3
      let bufferTarget = DEFAULT_BUFFER_TARGET
      const { data: bufferConfig, error: bufferConfigError } = await supabaseClient
        .from('business_config')
        .select('value')
        .eq('key', 'buffer_size')
        .maybeSingle()

      if (bufferConfigError) {
        console.error('Error reading business_config.buffer_size:', bufferConfigError)
      } else {
        const parsed = parseInt(String(bufferConfig?.value ?? ''), 10)
        if (Number.isFinite(parsed) && parsed >= 1) {
          bufferTarget = parsed
        }
      }

      // 1. Fetch all techniques
      const { data: techniques, error: techError } = await supabaseClient
        .from('techniques')
        .select('id, name')

      if (techError) throw techError

          if (requestedTechniqueId && !(techniques || []).some((t: { id: string }) => t.id === requestedTechniqueId)) {
            return new Response(JSON.stringify({ error: 'Technique nao encontrada' }), {
              headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
              status: 404,
            })
          }

      const results = []
      let stuckNotified = 0

          const targetTechniques = (techniques || []).filter((t: { id: string }) =>
            requestedTechniqueId ? t.id === requestedTechniqueId : true
          )

          for (const technique of targetTechniques) {
        // 2. Count current 'ready' jobs for this technique
        const { count: readyCount, error: countError } = await supabaseClient
          .from('jobs')
          .select('*', { count: 'exact', head: true })
          .eq('technique_id', technique.id)
          .eq('status', 'ready')

        if (countError) {
          console.error(`Error counting ready jobs for ${technique.name}:`, countError)
          continue
        }

        const neededCount = Math.max(0, bufferTarget - (readyCount || 0))

        if (neededCount > 0) {
          // 3. Fetch 'queue' jobs to promote
          // Ordenar por created_at (FIFO) e nao por `priority`: essa coluna e
          // texto, e ORDER BY alfabetico poria "high" antes de "urgent". O
          // limite fica bem acima do tamanho real de fila por tecnica para que
          // toda OS pendente entre no lote que pickJobsToPromote prioriza.
          const { data: queueJobs, error: queueError } = await supabaseClient
            .from('jobs')
            .select('id, priority, created_at, order_number')
            .eq('technique_id', technique.id)
            .eq('status', 'queue')
            .order('created_at', { ascending: true })
            .limit(500)

          if (queueError) {
            console.error(`Error fetching queue jobs for ${technique.name}:`, queueError)
            continue
          }

          if (queueJobs && queueJobs.length > 0) {
            const jobsToPromote = pickJobsToPromote(queueJobs, neededCount)
            const jobIds = jobsToPromote.map(j => j.id)

            if (jobIds.length > 0) {
              const { error: updateError } = await supabaseClient
                .from('jobs')
                .update({
                  status: 'ready',
                  updated_at: new Date().toISOString()
                })
                .in('id', jobIds)
                // Guard: only promote jobs still in 'queue' — without this, a job
                // that moved to 'production' between the fetch and this update would
                // be silently regressed back to 'ready'.
                .eq('status', 'queue')

              if (updateError) {
                // O gatilho de transicao do banco pode recusar o lote inteiro por
                // causa de uma OS; nesse caso cada OS e tentada separadamente.
                const promoted: string[] = []
                for (const job of jobsToPromote) {
                  const { error: oneError } = await supabaseClient
                    .from('jobs')
                    .update({ status: 'ready', updated_at: new Date().toISOString() })
                    .eq('id', job.id)
                    .eq('status', 'queue')
                  if (oneError) {
                    console.error(`Error promoting job ${job.order_number}:`, oneError)
                  } else {
                    promoted.push(job.order_number)
                  }
                }
                if (promoted.length > 0) {
                  console.log(`Promoted ${promoted.length} jobs for ${technique.name} (one by one)`)
                  results.push({
                    technique: technique.name,
                    count: promoted.length,
                    jobs: promoted,
                  })
                }
              } else {
                console.log(`Promoted ${jobIds.length} jobs for ${technique.name}`)
                results.push({
                  technique: technique.name,
                  count: jobIds.length,
                  jobs: jobsToPromote.map(j => j.order_number)
                })
              }
            }
          }
        }
      }

      // 4. Stuck Jobs Detection (Bonus Excellence)
      // Find jobs in 'ready' status for more than 4 hours that haven't moved
      const fourHoursAgo = new Date(Date.now() - 4 * 60 * 60 * 1000).toISOString()
      const { data: stuckJobs, error: stuckError } = await supabaseClient
        .from('jobs')
        .select('id, order_number, status, updated_at')
        .eq('status', 'ready')
        .lt('updated_at', fourHoursAgo)

      if (stuckError) {
        console.error('Error checking for stuck jobs:', stuckError)
      } else if (stuckJobs && stuckJobs.length > 0) {
        console.warn(`Detected ${stuckJobs.length} stuck jobs in buffer:`, stuckJobs.map(j => j.order_number))
        // Antes isto terminava num console.warn e ninguem ficava sabendo. O
        // aviso vai para a central (`push_notifications`), que e onde a
        // gestao le cron_failure/cron_stale, com a mesma deduplicacao de 6h
        // por conjunto de OS para nao encher a central a cada rodada.
        stuckNotified = await notifyStuckJobs(supabaseClient as unknown as StuckJobNotifier, stuckJobs)
      }

      return new Response(JSON.stringify({ 
        success: true, 
        promoted: results,
        stuckDetected: stuckJobs?.length || 0,
        stuckNotified
      }), {
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
        status: 200,
      })

    } catch (error: unknown) {
      console.error('Unexpected error:', error instanceof Error ? error.message : String(error))
      return new Response(JSON.stringify({ error: 'Internal server error' }), {
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
        status: 500,
      })
    }
  })
}
