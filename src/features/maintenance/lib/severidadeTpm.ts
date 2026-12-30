/**
 * Único mapa de rótulos em PT-BR das severidades da manutenção TPM.
 * As quatro primeiras são as aceitas pelos CHECKs de `tpm_severity_configs` e
 * `tpm_notification_templates`; as demais só aparecem no histórico de envios
 * (`tpm_notification_logs.severity` é `text` sem CHECK) porque entram na fila
 * sem passar por template:
 * - `warning`: gatilho `handle_parameter_alert_notification` repassa
 *   `tpm_parameter_alerts.severity` (default `'warning'`);
 * - `info`: gatilho `notify_tpm_email` enfileira o aviso de aprovação pendente;
 * - `low`: botão "Testar" do painel (`tpm-notifications/index.ts`).
 */
export const ROTULOS_SEVERIDADE_TPM = {
  upcoming: 'Próximas',
  due: 'Vence Hoje',
  overdue: 'Atrasadas',
  critical: 'Críticas',
  correction: 'Correção',
  critical_approved: 'Crítico Aprovado',
  warning: 'Aviso',
  info: 'Informativo',
  low: 'Baixa',
} as const;

/** Severidades configuráveis (CHECK do banco), na ordem de gravidade. */
export const SEVERIDADES_TPM = ['upcoming', 'due', 'overdue', 'critical'] as const;

export type SeveridadeTpm = (typeof SEVERIDADES_TPM)[number];

/** Rótulo exibido quando a severidade não está no mapa. */
export const ROTULO_SEVERIDADE_DESCONHECIDA = 'Desconhecida';

/** Rótulo em PT-BR da severidade; valor novo ou vazio nunca vira texto cru. */
export function rotuloSeveridade(severity: string | null | undefined): string {
  const rotulos: Record<string, string> = ROTULOS_SEVERIDADE_TPM;
  if (!severity) return ROTULO_SEVERIDADE_DESCONHECIDA;
  return rotulos[severity] ?? ROTULO_SEVERIDADE_DESCONHECIDA;
}
