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

// Remetente unico dos e-mails desta function — tambem usado pelo envio de teste
// da ponte tpm-notification-test, para o teste sair pelo mesmo endereco do
// envio de producao.
export const REMETENTE_TPM = '52 STÚDIOS DE GRAVAÇÃO TPM <notifications@resend.dev>'

/**
 * Canal com provedor real neste ambiente. Hoje so e-mail tem provedor
 * (Resend); whatsapp e push ficam em 'provider_not_configured' — configuracao
 * ausente, nao falha de entrega (etapa 016).
 */
export function canalTemProvedor(canal: string, env: { resendApiKey?: string | null }): boolean {
  return canal === 'email' && Boolean(env.resendApiKey)
}

/**
 * Unico ponto de saida de e-mail desta function: a fila e o envio de teste da
 * ponte usam esta mesma funcao, para o teste do painel exercitar o caminho de
 * producao em vez de uma copia da regra. Lanca com o corpo da resposta quando
 * o provedor recusa — quem chama grava o motivo no log.
 */
export async function enviarEmailResend(opts: {
  apiKey: string
  para: string
  assunto: string
  html: string
  fetchImpl?: typeof fetch
}): Promise<void> {
  const requisicao = opts.fetchImpl ?? fetch
  const resposta = await requisicao('https://api.resend.com/emails', {
    method: 'POST',
    signal: AbortSignal.timeout(10_000),
    headers: {
      'Authorization': `Bearer ${opts.apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: REMETENTE_TPM,
      to: [opts.para],
      subject: opts.assunto,
      html: opts.html,
    }),
  })
  if (!resposta.ok) throw new Error(`Falha ao enviar e-mail: ${await resposta.text()}`)
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: getCorsHeaders(req) })
  }

  // Internal/cron-only — no frontend caller. Fail closed.
  const unauthorized = requireCronSecret(req, { failClosed: true, corsHeaders: getCorsHeaders(req) })
  if (unauthorized) return unauthorized

  // Ponte de teste do painel (F-011): tpm-notification-test valida a sessao e o
  // papel do operador e chama esta function com o segredo de cron. O teste envia
  // UMA notificacao real pelo mesmo caminho do envio de producao
  // (enviarEmailResend) e grava no mesmo tpm_notification_logs, sem enfileirar.
  //
  // Defeito que isto fecha: a ponte foi escrita chamando `{action:'test'}` aqui,
  // mas esta function nunca leu `action` — o pedido caia no processamento da
  // fila e o painel recebia `{success:true, processed:N}` como se o teste tivesse
  // sido enviado, mesmo sem nenhum envio ao destinatario do teste.
  const corpoBruto = req.method === 'POST' ? await req.text() : ''
  let pedido: { action?: string; recipient?: string; machine_id?: string | null; channel?: string } = {}
  if (corpoBruto) {
    // O cron chama sem corpo (ou com corpo que nao e JSON): seguir para a fila.
    try { pedido = JSON.parse(corpoBruto) } catch { pedido = {} }
  }

  if (pedido.action === 'test') {
    const cabecalhos = { ...getCorsHeaders(req), 'Content-Type': 'application/json' }
    const destinatario = (pedido.recipient ?? '').trim()
    if (!destinatario) {
      return new Response(
        JSON.stringify({ error: 'recipient é obrigatório quando action=test' }),
        { status: 400, headers: cabecalhos }
      )
    }

    const canal = pedido.channel ?? 'email'
    const resendApiKey = Deno.env.get('RESEND_API_KEY')
    // Mesma classificacao da fila: canal sem provedor e configuracao ausente,
    // nao falha de entrega.
    let status = 'success'
    let erro: string | null = null

    try {
      if (!canalTemProvedor(canal, { resendApiKey })) {
        status = 'provider_not_configured'
        throw new Error(`Canal '${canal}' sem provedor de envio configurado`)
      }
      await enviarEmailResend({
        apiKey: resendApiKey!,
        para: destinatario,
        assunto: 'Teste de notificação TPM',
        html: 'Envio de teste disparado no painel de TPM. Se você recebeu esta mensagem, o canal de e-mail está entregando.',
      })
    } catch (e: unknown) {
      erro = e instanceof Error ? e.message : String(e)
      if (status === 'success') status = 'failure'
    }

    const supabaseTeste = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    )
    const linha: Record<string, unknown> = {
      machine_id: pedido.machine_id ?? null,
      channel: canal,
      severity: 'test',
      recipient: destinatario,
      status,
    }
    if (erro) linha.error_message = erro
    if (status === 'success') linha.sent_at = new Date().toISOString()

    const { error: logError } = await supabaseTeste.from('tpm_notification_logs').insert(linha)
    if (logError) console.error('Falha ao gravar o log do teste de notificacao TPM:', logError.message)

    return new Response(
      JSON.stringify({
        success: status === 'success',
        channel: canal,
        reason: status === 'success' ? undefined : status,
        error: erro ?? undefined,
      }),
      { status: 200, headers: cabecalhos }
    )
  }

  try {
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    )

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
        if (canalTemProvedor(item.channel, { resendApiKey })) {
          // Envio real via Resend — mesmo padrão já usado e validado em send-tpm-email.
          await enviarEmailResend({
            apiKey: resendApiKey!,
            para: item.recipient,
            assunto: item.payload?.subject ?? `Alerta TPM (${item.severity})`,
            html: item.payload?.html ?? item.payload?.message ?? 'Notificação de manutenção TPM.',
          })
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
