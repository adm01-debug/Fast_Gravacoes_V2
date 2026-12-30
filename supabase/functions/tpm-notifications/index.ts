import { serve } from "https://deno.land/std@0.224.0/http/server.ts"
import { createClient } from 'npm:@supabase/supabase-js'
import { requireCronSecret } from '../_shared/cronAuth.ts'

import { getCorsHeaders } from "../_shared/cors.ts";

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

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: getCorsHeaders(req) })
  }

  // Internal/cron-only — no frontend caller. Fail closed.
  const unauthorized = requireCronSecret(req, { failClosed: true, corsHeaders: getCorsHeaders(req) })
  if (unauthorized) return unauthorized

  try {
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    )

    console.log('Iniciando processamento de notificações TPM...')

    // 1. Alimentar a fila com as manutencoes que precisam de aviso (etapa 132).
    // Antes este passo so imprimia console.log e a fila nunca recebia item: a
    // central de manutencao ficava vazia para sempre. A regra de severidade,
    // janela, destinatarios, throttle e idempotencia vive no banco
    // (public.enqueue_tpm_maintenance_notifications), uma unica fonte para o
    // cron diario e para esta execucao.
    const { data: enfileirados, error: enqueueError } = await supabase
      .rpc('enqueue_tpm_maintenance_notifications')

    if (enqueueError) {
      console.error('Erro ao enfileirar notificacoes de manutencao:', enqueueError.message)
    } else {
      console.log(`Itens enfileirados nesta execucao: ${enfileirados ?? 0}`)
    }

    // 2. Buscamos manutenções pendentes/atrasadas
    const { data: schedules, error: scheduleError } = await supabase
      .from('maintenance_schedules')
      .select(`
        *,
        machine:machines(id, name, code)
      `)
      .eq('is_active', true)

    if (scheduleError) throw scheduleError

    // 2. Processar cada agendamento e verificar regras de severidade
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

      // Lógica de severidade e throttling aqui...
      console.log(`Verificando máquina: ${schedule.machine?.code ?? schedule.machine_id}`)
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

      // Estado registrado no log quando a tentativa nao entrega. Canal sem
      // provedor e configuracao, nao falha de entrega (etapa 016 do plano de QA).
      let logStatus = 'failure'

      try {
        if (item.channel === 'email' && resendApiKey) {
          // Envio real via Resend — mesmo padrão já usado e validado em send-tpm-email.
          const subject = item.payload?.subject ?? `Alerta TPM (${item.severity})`
          const html = item.payload?.html ?? item.payload?.message ?? 'Notificação de manutenção TPM.'
          const response = await fetch('https://api.resend.com/emails', {
            method: 'POST',
            signal: AbortSignal.timeout(10_000),
            headers: {
              'Authorization': `Bearer ${resendApiKey}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              from: '52 STÚDIOS DE GRAVAÇÃO TPM <notifications@resend.dev>',
              to: [item.recipient],
              subject,
              html,
            }),
          })
          if (!response.ok) throw new Error(`Falha ao enviar e-mail: ${await response.text()}`)
        } else {
          // Sem provedor real de envio para este canal (ex.: whatsapp/push sem
          // integração implementada, ou email sem RESEND_API_KEY configurada) —
          // nunca marcar como enviado sem ter tentado enviar de verdade.
          logStatus = 'provider_not_configured'
          throw new Error(`Canal '${item.channel}' sem provedor de envio configurado`)
        }

        await supabase
          .from('tpm_notification_queue')
          .update({
            status: 'sent',
            processed_at: new Date().toISOString()
          })
          .eq('id', item.id)

        // Registrar no log
        await supabase.from('tpm_notification_logs').insert({
          machine_id: item.machine_id,
          channel: item.channel,
          severity: item.severity,
          recipient: item.recipient,
          status: 'success',
          sent_at: new Date().toISOString()
        })
      } catch (e: unknown) {
        console.error('Error processing TPM notification item:', item.id, e)

        // Toda tentativa que nao entrega fica registrada com o motivo: antes so
        // o envio bem-sucedido gerava linha, entao falha de entrega do provedor
        // e canal sem provedor ficavam invisiveis no log (etapa 016).
        const { error: logError } = await supabase.from('tpm_notification_logs').insert({
          machine_id: item.machine_id,
          channel: item.channel,
          severity: item.severity,
          recipient: item.recipient,
          status: logStatus,
          error_message: e instanceof Error ? e.message : String(e)
        })
        // Sem esta checagem, um insert recusado pelo banco (ex.: CHECK de status)
        // deixava o log vazio sem nenhum rastro de que a gravacao falhou.
        if (logError) console.error('Falha ao gravar o log de notificacao TPM:', item.id, logError.message)

        await supabase
          .from('tpm_notification_queue')
          .update(estadoAposFalha(item, tetoConfigurado, new Date(), e instanceof Error ? e.message : String(e)))
          .eq('id', item.id)
      }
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
