// A.4.83: a aba preditiva do TPMDashboard mostrava sempre `machines[0]`. O
// seletor guarda o id escolhido; se a máquina sumir da lista (foi desativada
// ou a lista recarregou), a seleção cai para a primeira disponível.
export function resolverMaquinaPreditiva<T extends { id: string }>(
  machines: readonly T[],
  escolhida: string,
): string | undefined {
  return machines.some((m) => m.id === escolhida) ? escolhida : machines[0]?.id;
}
