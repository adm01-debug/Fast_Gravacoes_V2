import { useCallback, useState } from 'react';

import { supabase } from '@/integrations/supabase/client';

/**
 * Porta de entrada da edge function `tpm-notification-test` (F-011).
 *
 * Por que existe: `tpm-notifications` é cron-only (requireCronSecret com
 * failClosed) porque processa a fila de todos os usuários — o navegador não
 * pode chamá-la. A function `tpm-notification-test` é a ponte: valida a sessão
 * e o papel do operador e pede UM envio real pelo mesmo caminho de produção.
 *
 * A ponte foi escrita na #500 e ficou sem nenhum chamador: não havia hook nem
 * botão em tela, então o canal de e-mail do TPM não tinha como ser testado pelo
 * painel. Este hook é essa porta.
 *
 * Contrato do servidor: envelope `{ ok, data, meta }` de `_shared/auth.ts`.
 * Em `data` vem `{ success, channel, sent, recipients, reason, error }`.
 */

/** Canais que passam pela ponte. Push é testado no próprio navegador. */
export const CANAIS_TESTE_TPM = ['email', 'whatsapp'] as const;
export type CanalTesteTpm = (typeof CANAIS_TESTE_TPM)[number];

export interface ResultadoTesteTpm {
  success: boolean;
  channel: CanalTesteTpm;
  /** Quantos destinatários receberam de fato (0 quando nada foi enviado). */
  sent: number;
  recipients: string[];
  /**
   * Motivo quando `success` é falso, como o servidor classifica:
   * `provider_not_configured` (canal sem provedor — configuração ausente, não
   * falha de entrega), `delivery_failed`, `failure`, ou um código de erro da
   * ponte (`cron_secret_missing`, `invalid_channel`, `no_recipient`, ...).
   */
  reason?: string;
  /** Mensagem técnica do servidor, quando houver. */
  error?: string;
}

interface EnvelopeDados {
  success?: boolean;
  channel?: string;
  sent?: number;
  recipients?: string[];
  reason?: string;
  error?: string;
}

/**
 * Texto para a tela. Cada motivo tem uma frase própria porque "não enviou" e
 * "não há provedor configurado" pedem ações diferentes do gestor.
 */
export function mensagemDoResultado(resultado: ResultadoTesteTpm): string {
  if (resultado.success) {
    const destino = resultado.recipients[0];
    return destino
      ? `Teste enviado para ${destino}. Confira a caixa de entrada.`
      : 'Teste enviado.';
  }
  switch (resultado.reason) {
    case 'provider_not_configured':
      return 'Canal sem provedor de envio configurado neste projeto: nada foi enviado. Configure a chave do provedor de e-mail (RESEND_API_KEY) para o canal funcionar.';
    case 'cron_secret_missing':
      return 'O projeto não tem CRON_SECRET configurado: sem ele a ponte não pode acionar o envio.';
    case 'invalid_channel':
      return 'Canal sem teste pelo servidor. Push é testado no próprio navegador.';
    case 'no_recipient':
      return 'Sua conta não tem e-mail cadastrado para receber o teste.';
    case 'settings_unavailable':
    case 'recipients_unavailable':
      return 'Não foi possível resolver os destinatários do teste. Tente novamente.';
    default:
      return resultado.error
        ? `O envio de teste não foi concluído: ${resultado.error}`
        : 'O envio de teste não foi concluído.';
  }
}

/** Lê o envelope de erro que a function devolve em respostas 4xx/5xx. */
async function lerEnvelopeDeErro(erro: unknown): Promise<{ reason?: string; error?: string }> {
  const contexto = (erro as { context?: unknown })?.context;
  if (!contexto || typeof (contexto as Response).json !== 'function') {
    return { error: erro instanceof Error ? erro.message : String(erro) };
  }
  try {
    const corpo = (await (contexto as Response).json()) as {
      error?: { code?: string; message?: string };
    };
    return { reason: corpo?.error?.code, error: corpo?.error?.message };
  } catch {
    return { error: erro instanceof Error ? erro.message : String(erro) };
  }
}

export function useTpmNotificationTest() {
  const [enviando, setEnviando] = useState(false);
  const [resultado, setResultado] = useState<ResultadoTesteTpm | null>(null);

  const enviarTeste = useCallback(
    async (canal: CanalTesteTpm = 'email', machineId: string | null = null): Promise<ResultadoTesteTpm> => {
      setEnviando(true);
      try {
        const { data, error } = await supabase.functions.invoke('tpm-notification-test', {
          body: { channel: canal, machine_id: machineId },
        });

        if (error) {
          const { reason, error: mensagem } = await lerEnvelopeDeErro(error);
          const falha: ResultadoTesteTpm = {
            success: false,
            channel: canal,
            sent: 0,
            recipients: [],
            reason,
            error: mensagem,
          };
          setResultado(falha);
          return falha;
        }

        const envelope = data as { data?: EnvelopeDados } | null;
        const dados: EnvelopeDados = envelope?.data ?? {};
        const final: ResultadoTesteTpm = {
          success: Boolean(dados.success),
          channel: (dados.channel as CanalTesteTpm) ?? canal,
          sent: dados.sent ?? 0,
          recipients: dados.recipients ?? [],
          reason: dados.reason,
          error: dados.error,
        };
        setResultado(final);
        return final;
      } finally {
        setEnviando(false);
      }
    },
    [],
  );

  return { enviando, resultado, enviarTeste };
}
