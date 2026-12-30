import { serve } from "https://deno.land/std@0.224.0/http/server.ts"
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2.120.0'
import { requireCronSecret } from '../_shared/cronAuth.ts'
import { parseOrError, tpmNotificationsSchema } from '../_shared/validation.ts'
import { processarItemDaFila } from './queueProcessor.ts'
import { planejarItemTpm, type TemplatePublicado } from './agendamento.ts'

import { getCorsHeaders, handleCorsPreflight } from "../_shared/cors.ts";

// Teto de tentativas da fila: parametro de negocio, nao numero fixo no meio da
// consulta (etapa 133). Precedencia: business_config.tpm_notification_max_retries
// (global, editavel pelo gestor) > coluna max_retries da propria linha > este padrao.
export const TETO_TENTATIVAS_PADRAO = 3

// A fila rele tambem o que falhou: antes a consulta filtrava so 'pending', e o
// item gravado como 'failed' nunca voltava a ser tentado. Mesmos status do
// indice idx_tpm_queue_pending.
export const STATUS_REPROCESSAVEIS = ['pending', 'failed']

export interface ItemDaFila {
  retry_count?: number | null
  max_retries?: number | null
}

/** Teto de tentativas que vale para este item. */
export function tetoDeTentativas(item: ItemDaFila, tetoConfigurado: number | null): number {
  if (tetoConfigurado !== null && tetoConfigurado >= 1) return tetoConfigurado
  const tetoDaLinha = item.max_retries
  if (typeof tetoDaLinha === 'number' && tetoDaLinha >= 1) return tetoDaLinha
  return TETO_TENTATIVAS_PADRAO
}

/** Item que ja gastou o teto: nao recebe nova tentativa. */
export function tentativasEsgotadas(item: ItemDaFila, tetoConfigurado: number | null): boolean {
  return (item.retry_count ?? 0) >= tetoDeTentativas(item, tetoConfigurado)
}

/**
 * Estado da linha depois de uma tentativa que nao entregou: volta para
 * 'pending' com backoff exponencial enquanto sobrar tentativa, e so vira
 * 'failed' com processed_at (encerrado, fora da fila) ao atingir o teto.
 */
export function estadoAposFalha(
  item: ItemDaFila,
  tetoConfigurado: number | null,
  agora: Date,
  erro: string
): {
  status: string
  retry_count: number
  next_retry_at: string
  processed_at: string | null
  error_log: string
} {
  const tentativas = (item.retry_count ?? 0) + 1
  const esgotou = tentativas >= tetoDeTentativas(item, tetoConfigurado)
  const proximaTentativa = new Date(agora.getTime() + Math.pow(2, tentativas) * 60_000)
  return {
    status: esgotou ? 'failed' : 'pending',
    retry_count: tentativas,
    next_retry_at: proximaTentativa.toISOString(),
    processed_at: esgotou ? agora.toISOString() : null,
    error_log: erro,
  }
}

/**
 * E-mails de quem aceita notificacao por e-mail (user_notification_settings),
 * respeitando o filtro de maquina — mesma regra de send-tpm-email: lista de
 * maquinas vazia significa "todas as maquinas".
 */
export async function destinatariosDaManutencao(
  supabase: SupabaseClient,
  machineId: string | null,
): Promise<string[]> {
  const { data: inscricoes, error } = await supabase
    .from('user_notification_settings')
    .select('user_id, machine_filters')
    .eq('email_enabled', true)
  if (error) throw error

  const ids = new Set(
    (inscricoes ?? [])
      .filter((s) => {
        const filtros = (s.machine_filters ?? []) as string[]
        return filtros.length === 0 || (machineId !== null && filtros.includes(machineId))
      })
      .map((s) => s.user_id as string),
  )
  if (ids.size === 0) return []

  const emails: string[] = []
  const perPage = 1000
  for (let page = 1; ; page++) {
    const { data: usuarios, error: usuariosError } = await supabase.auth.admin.listUsers({ page, perPage })
    if (usuariosError) throw usuariosError
    const lista = usuarios?.users ?? []
    for (const u of lista) {
      if (u.email && ids.has(u.id)) emails.push(u.email)
    }
    if (lista.length < perPage || emails.length >= ids.size) break
  }
  return emails
}

/** Janela do dedupe: o cron roda de hora em hora, o aviso nao. */
export const JANELA_DEDUPE_MS = 24 * 60 * 60 * 1000

// Deno Deploy chama `serve` no topo do módulo; sob `deno test` o import
// do módulo não pode abrir socket (etapa 208), por isso o guarda.
if (import.meta.main) {
  serve(async (req) => {
    const preflight = handleCorsPreflight(req)
    if (preflight) return preflight

    // Internal/cron-only — no frontend caller. Fail closed.
    const unauthorized = requireCronSecret(req, { failClosed: true, corsHeaders: getCorsHeaders(req) })
    if (unauthorized) return unauthorized

    try {
      const supabase = createClient(
        Deno.env.get('SUPABASE_URL') ?? '',
        Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
      )

      // Antes: `req.json().catch(() => ({}))`. Corpo ilegivel virava `{}` em
      // silencio e a chamada rodava a fila inteira como se fosse o cron — um
      // teste com JSON torto disparava processamento de producao. Agora o
      // corpo torto e recusado com 400; sem corpo (GET/cron) segue o default.
      const validado = req.method === 'POST'
        ? await parseOrError(tpmNotificationsSchema, req, {
          corsHeaders: getCorsHeaders(req),
          mensagemLegada: 'Corpo JSON invalido.',
          mensagemJsonInvalida: 'Corpo JSON invalido.',
        })
        : { data: tpmNotificationsSchema.parse({}), response: null }
      if (validado.response) return validado.response
      const { action, recipient: testRecipient, machine_id: testMachineId } = validado.data

      console.log('Iniciando processamento de notificações TPM...')

      // 1. Verificar manutenções que precisam ser notificadas (Regras atuais)
      // Buscamos manutenções pendentes/atrasadas
      const { data: schedules, error: scheduleError } = await supabase
        .from('maintenance_schedules')
        .select(`
          *,
          machine:machines(id, name, code)
        `)
        .eq('is_active', true)

      if (scheduleError) throw scheduleError

      // 2. Enfileirar as notificacoes de prazo (N41).
      // Antes este laco so fazia console.log: nenhum alerta de manutencao
      // preventiva chegava a fila, portanto nunca era entregue por e-mail.
      const { data: templatesPublicados, error: templatesError } = await supabase
        .from('tpm_notification_templates_published')
        .select('id, channel, severity, subject, template_body')
      if (templatesError) throw templatesError

      const inicioDaJanela = new Date(Date.now() - JANELA_DEDUPE_MS)
      let enfileirados = 0

      for (const schedule of schedules || []) {
        // Verificar se existe execução em andamento ou aguardando aprovação
        const { data: ongoingRecords } = await supabase
          .from('maintenance_records')
          .select('id, status')
          .eq('schedule_id', schedule.id)
          .in('status', ['in_progress', 'completed'])
          .limit(1)

        if (ongoingRecords && ongoingRecords.length > 0) {
          console.log(`Pulando notificações para ${schedule.machine?.code ?? schedule.machine_id}: Manutenção em execução ou aguardando revisão.`)
          continue
        }

        const destinatarios = await destinatariosDaManutencao(supabase, schedule.machine_id ?? null)
        const plano = planejarItemTpm(
          schedule,
          (templatesPublicados ?? []) as TemplatePublicado[],
          destinatarios,
          new Date(),
          { codigoMaquina: schedule.machine?.code ?? null, nomeMaquina: schedule.machine?.name ?? null },
        )

        if (plano.tipo === 'ignorar') {
          if (plano.motivo === 'sem_template' || plano.motivo === 'sem_destinatario') {
            console.warn(`Agendamento ${schedule.id} sem notificacao (${plano.motivo}, severidade ${plano.severity}).`)
          }
          continue
        }

        // O cron roda de hora em hora: sem dedupe, o mesmo aviso seria
        // enfileirado a cada execucao ate o prazo ser cumprido.
        const { data: jaNaFila } = await supabase
          .from('tpm_notification_queue')
          .select('id')
          .eq('machine_id', plano.item.machine_id)
          .eq('severity', plano.item.severity)
          .in('status', ['pending', 'sent'])
          .gte('created_at', inicioDaJanela.toISOString())
          .limit(1)
        if (jaNaFila && jaNaFila.length > 0) continue

        const { error: enqueueError } = await supabase.from('tpm_notification_queue').insert(plano.item)
        if (enqueueError) {
          console.error(`Falha ao enfileirar notificacao do agendamento ${schedule.id}:`, enqueueError.message)
          continue
        }
        enfileirados += 1
      }

      console.log(`Notificacoes TPM enfileiradas: ${enfileirados}`)

      // 3. Teste manual do painel (F-011): entrega de verdade pelo provedor.
      // O botao "Testar" do painel TPM chamava so uma notificacao local e nunca
      // entregava email/WhatsApp — o teste precisa exercitar o mesmo caminho do
      // envio real, senao aprova um canal que nao entrega nada.
      if (action === 'test') {
        if (!testRecipient) {
          return new Response(
            JSON.stringify({ success: false, reason: 'missing_recipient', error: 'Informe o e-mail de destino do teste.' }),
            { status: 400, headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' } },
          )
        }
        const resultado = await processarItemDaFila(
          supabase,
          {
            channel: 'email',
            severity: 'low',
            recipient: testRecipient,
            machine_id: testMachineId,
            payload: {
              subject: 'Teste de notificacao TPM',
              html: `Teste manual do painel TPM${testMachineId ? ` para a maquina ${testMachineId}` : ''}.`,
            },
          },
          { resendApiKey: Deno.env.get('RESEND_API_KEY'), tetoConfigurado: null },
        )
        return new Response(
          JSON.stringify(
            resultado.ok
              ? { success: true, channel: 'email', recipient: testRecipient }
              : { success: false, channel: 'email', recipient: testRecipient, reason: resultado.motivo, error: resultado.erro },
          ),
          { headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' } },
        )
      }

      // 3. Processar Fila (Retentativas)
      // Teto de tentativas lido do banco (uma leitura por execucao); linha ausente
      // mantem o teto da propria fila (coluna max_retries) ou TETO_TENTATIVAS_PADRAO.
      let tetoConfigurado: number | null = null
      const { data: tetoConfig, error: tetoConfigError } = await supabase
        .from('business_config')
        .select('value')
        .eq('key', 'tpm_notification_max_retries')
        .maybeSingle()

      if (tetoConfigError) {
        console.error('Erro ao ler business_config.tpm_notification_max_retries:', tetoConfigError.message)
      } else {
        const lido = parseInt(String(tetoConfig?.value ?? ''), 10)
        if (Number.isFinite(lido) && lido >= 1) tetoConfigurado = lido
      }

      const { data: queueItems, error: queueError } = await supabase
        .from('tpm_notification_queue')
        .select('*')
        // Inclui 'failed': o item que falhou volta a ser tentado ate o teto. O
        // processed_at separa o que ja foi encerrado (enviado ou sem tentativa
        // restante) do que ainda esta na fila.
        .in('status', STATUS_REPROCESSAVEIS)
        .is('processed_at', null)
        .lte('next_retry_at', new Date().toISOString())
        .order('next_retry_at', { ascending: true })
        .limit(10)

      if (queueError) throw queueError

      const resendApiKey = Deno.env.get('RESEND_API_KEY')

      for (const item of queueItems || []) {
        if (tentativasEsgotadas(item, tetoConfigurado)) {
          // Encerra em vez de deixar o item ocupando o lote a cada execucao.
          await supabase
            .from('tpm_notification_queue')
            .update({ status: 'failed', processed_at: new Date().toISOString() })
            .eq('id', item.id)
          console.log(`Item da fila encerrado sem tentativa restante: ${item.id} (${item.retry_count ?? 0} tentativas)`)
          continue
        }

        console.log(`Processando item da fila: ${item.id} (${item.channel})`)

        const resultado = await processarItemDaFila(supabase, {
          ...item,
          channel: item.channel,
          severity: item.severity,
          recipient: item.recipient,
          payload: item.payload,
        }, { resendApiKey, tetoConfigurado })
        if (!resultado.ok) console.error('Item da fila nao entregue:', item.id, resultado.erro)
      }

      return new Response(
        JSON.stringify({ success: true, processed: queueItems?.length || 0 }),
        { headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' } }
      )
    } catch (error: unknown) {
      console.error('Erro no processamento TPM:', error instanceof Error ? error.message : String(error))
      return new Response(
        JSON.stringify({ error: 'Internal server error' }),
        { status: 500, headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' } }
      )
    }
  })
}
