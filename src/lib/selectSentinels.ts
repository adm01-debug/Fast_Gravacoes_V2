/**
 * Radix Select recusa `value=""` (o item fica inalcancavel e o "Nenhum"/"Todos"
 * para de funcionar). Esta sentinela representa "sem selecao" na interface e e
 * convertida para vazio/null antes de gravar.
 */
export const SELECT_SEM_OPCAO = '__nenhum__';

export const ehSemOpcao = (valor: string) => valor === SELECT_SEM_OPCAO;
