// A.4.108: um item da fila de notificacoes que falhou por falta de provedor de
// envio nao pode contar como backlog normal — ele nunca vai sair. Fica em
// modulo proprio para ser testado sem subir o servidor do health-check.

/** Item pendente que já voltou de uma tentativa sem provedor de envio. */
export interface ItemSemProvedor {
  channel: string;
  retry_count: number | null;
  error_log: string | null;
}

export function itensSemProvedor(itens: ItemSemProvedor[]): ItemSemProvedor[] {
  return itens.filter((i) => (i.error_log ?? "").includes("sem provedor de envio"));
}
