/**
 * Devolve o `data` de uma leitura do Supabase, ou lança o `error` que veio junto.
 * Sem isto a falha vira `data: null` e a tela mostra "vazio". Para dado
 * secundário, que não deve derrubar a tela, registre o erro no logger.
 */
export function unwrap<T>({ data, error }: { data: T; error: unknown }): T {
  if (error) throw error;
  return data;
}
