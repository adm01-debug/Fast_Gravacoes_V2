// A.5.6: o DELETE da movimentacao so devolve o saldo para IN/OUT. Em TRANSFER
// (e ADJUST) o registro sumia e o toast dizia "desfeita" sem o item voltar ao
// local de origem — o botao so pode aparecer para movimentacoes reversiveis.
export function podeMostrarDesfazer(
  movimentacao: { type: string; user_id?: string | null },
  temPermissao: boolean,
  usuarioId?: string | null,
): boolean {
  if (!temPermissao || !usuarioId || movimentacao.user_id !== usuarioId) return false;
  return movimentacao.type === 'IN' || movimentacao.type === 'OUT';
}
