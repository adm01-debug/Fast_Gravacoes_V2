// Planejamento do enfileiramento de notificacoes TPM (N41).
//
// O laco de agendamentos do handler percorria maintenance_schedules e so
// chamava console.log: a fila tpm_notification_queue nunca recebia item de
// manutencao preventiva, portanto nada era entregue por e-mail por prazo.
// Aqui fica a decisao pura (sem banco, sem rede) de quais itens enfileirar.
//
// Regra de negocio:
// - so enfileira agendamento ativo (is_active) com next_due_at definido;
// - severidade pelo atraso: overdue (passou do prazo), warning (vence dentro de
//   NOTIFICACAO_ANTECEDENCIA_HORAS) e, sem prazo, nada a notificar;
// - canal e corpo vem do template publicado daquela severidade (o texto
//   aprovado pelo gestor, nao uma frase fixa no codigo);
// - sem template publicado nao ha o que enviar, e o motivo volta registrado
//   em vez de sumir num log.

export type SeveridadeTpm = 'overdue' | 'warning' | 'info';

/** Com quanto tempo de antecedencia o vencimento vira aviso. */
export const NOTIFICACAO_ANTECEDENCIA_HORAS = 48;

export interface AgendamentoParaNotificar {
  id: string;
  machine_id: string | null;
  next_due_at: string | null;
  is_active?: boolean | null;
}

export interface TemplatePublicado {
  id: string;
  channel: string;
  severity: string;
  subject: string | null;
  template_body: string;
}

export interface ItemEnfileiravel {
  machine_id: string | null;
  channel: string;
  severity: string;
  recipient: string;
  template_id: string;
  payload: { subject: string; html: string };
}

export type Planejamento =
  | { tipo: 'enfileirar'; item: ItemEnfileiravel }
  | { tipo: 'ignorar'; motivo: 'sem_prazo' | 'adiado' | 'sem_template' | 'sem_destinatario'; severity?: SeveridadeTpm };

/** Severidade do agendamento no instante `agora`, ou null quando ainda nao e hora de avisar. */
export function severidadeDoPrazo(nextDueAt: string | null, agora: Date): SeveridadeTpm | null {
  if (!nextDueAt) return null;
  const prazo = new Date(nextDueAt).getTime();
  if (Number.isNaN(prazo)) return null;
  if (prazo <= agora.getTime()) return 'overdue';
  const antecedencia = prazo - agora.getTime();
  if (antecedencia <= NOTIFICACAO_ANTECEDENCIA_HORAS * 3_600_000) return 'warning';
  return null;
}

function preencher(texto: string, valores: Record<string, string>): string {
  return texto.replace(/\{\{\s*(\w+)\s*\}\}/g, (original, chave: string) =>
    valores[chave] !== undefined ? valores[chave] : original,
  );
}

/** Decide o item de fila para um agendamento, dado o conjunto de templates publicados. */
export function planejarItemTpm(
  agendamento: AgendamentoParaNotificar,
  templates: TemplatePublicado[],
  destinatarios: string[],
  agora: Date,
  contexto: { codigoMaquina?: string | null; nomeMaquina?: string | null } = {},
): Planejamento {
  if (agendamento.is_active === false) return { tipo: 'ignorar', motivo: 'adiado' };
  if (!agendamento.next_due_at) return { tipo: 'ignorar', motivo: 'sem_prazo' };

  const severity = severidadeDoPrazo(agendamento.next_due_at, agora);
  if (!severity) return { tipo: 'ignorar', motivo: 'adiado' };

  const template = templates.find((t) => t.severity === severity);
  if (!template) return { tipo: 'ignorar', motivo: 'sem_template', severity };

  if (destinatarios.length === 0) return { tipo: 'ignorar', motivo: 'sem_destinatario', severity };

  const valores = {
    machine_code: contexto.codigoMaquina ?? agendamento.machine_id ?? '',
    machine_name: contexto.nomeMaquina ?? '',
    due_date: new Date(agendamento.next_due_at).toLocaleDateString('pt-BR'),
    severity,
  };

  return {
    tipo: 'enfileirar',
    item: {
      machine_id: agendamento.machine_id,
      channel: template.channel,
      severity,
      recipient: destinatarios[0],
      template_id: template.id,
      payload: {
        subject: preencher(template.subject ?? `Manutencao TPM (${severity})`, valores),
        html: preencher(template.template_body, valores),
      },
    },
  };
}