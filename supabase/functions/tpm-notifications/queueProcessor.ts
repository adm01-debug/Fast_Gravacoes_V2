// Processamento de um item da fila de notificacao TPM.
//
// Extraido do handler para ser testavel sem banco e para ser reaproveitado pelo
// modo de teste manual (`action=test`) do painel: o botao "Testar" precisava
// invocar o provedor de verdade; antes so o envio em massa o fazia e o teste
// no painel nunca entregava (F-011).
//
// Contrato: a funcao NUNCA marca 'sent' sem chamada bem-sucedida ao provedor.
// Canal sem provedor registra 'provider_not_configured', nao 'success'.

import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.120.0';
import { estadoAposFalha, type ItemDaFila } from './index.ts';

export interface ItemProcessavel extends ItemDaFila {
  id?: string | null;
  machine_id?: string | null;
  channel: string;
  severity: string;
  recipient: string;
  payload?: {
    subject?: string | null;
    html?: string | null;
    message?: string | null;
  } | null;
}

export type ResultadoItem =
  | { ok: true }
  | { ok: false; motivo: 'provider_not_configured' | 'falha_envio' | 'email_invalido'; erro: string };

const REMETENTE = '52 STUDIOS DE GRAVACAO TPM <notifications@resend.dev>';

function emailValido(valor: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(valor) && valor.length <= 254;
}

/** Entrega um item pelo provedor real. Nao toca no banco. */
export async function entregarItem(
  item: ItemProcessavel,
  deps: { resendApiKey?: string | null; fetchImpl?: typeof fetch },
): Promise<ResultadoItem> {
  const executar = deps.fetchImpl ?? fetch;

  if (item.channel !== 'email') {
    return {
      ok: false,
      motivo: 'provider_not_configured',
      erro: `Canal '${item.channel}' sem provedor de envio configurado`,
    };
  }

  if (!deps.resendApiKey) {
    return {
      ok: false,
      motivo: 'provider_not_configured',
      erro: "Canal 'email' sem provedor de envio configurado (RESEND_API_KEY ausente)",
    };
  }

  if (!emailValido(item.recipient)) {
    return { ok: false, motivo: 'email_invalido', erro: `Destinatario invalido: ${item.recipient}` };
  }

  const subject = item.payload?.subject ?? `Alerta TPM (${item.severity})`;
  const html = item.payload?.html ?? item.payload?.message ?? 'Notificacao de manutencao TPM.';

  try {
    const resposta = await executar('https://api.resend.com/emails', {
      method: 'POST',
      signal: AbortSignal.timeout(10_000),
      headers: {
        Authorization: `Bearer ${deps.resendApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ from: REMETENTE, to: [item.recipient], subject, html }),
    });

    if (!resposta.ok) {
      const corpo = await resposta.text().catch(() => '');
      return { ok: false, motivo: 'falha_envio', erro: `Falha ao enviar e-mail: ${corpo}` };
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      motivo: 'falha_envio',
      erro: err instanceof Error ? err.message : String(err),
    };
  }
}

/** Entrega, grava o log e atualiza a fila conforme o resultado real. */
export async function processarItemDaFila(
  supabase: SupabaseClient,
  item: ItemProcessavel,
  deps: { resendApiKey?: string | null; tetoConfigurado: number | null; agora?: Date; fetchImpl?: typeof fetch },
): Promise<ResultadoItem> {
  const agora = deps.agora ?? new Date();
  const resultado = await entregarItem(item, deps);

  if (resultado.ok) {
    if (item.id) {
      await supabase
        .from('tpm_notification_queue')
        .update({ status: 'sent', processed_at: agora.toISOString() })
        .eq('id', item.id);
    }
    await supabase.from('tpm_notification_logs').insert({
      machine_id: item.machine_id ?? null,
      channel: item.channel,
      severity: item.severity,
      recipient: item.recipient,
      status: 'success',
      sent_at: agora.toISOString(),
    });
    return resultado;
  }

  const logStatus = resultado.motivo === 'provider_not_configured' ? 'provider_not_configured' : 'failure';

  const { error: logError } = await supabase.from('tpm_notification_logs').insert({
    machine_id: item.machine_id ?? null,
    channel: item.channel,
    severity: item.severity,
    recipient: item.recipient,
    status: logStatus,
    error_message: resultado.erro,
  });
  if (logError) console.error('Falha ao gravar o log de notificacao TPM:', item.id, logError.message);

  if (item.id) {
    await supabase
      .from('tpm_notification_queue')
      .update(estadoAposFalha(item, deps.tetoConfigurado, agora, resultado.erro))
      .eq('id', item.id);
  }

  return resultado;
}
