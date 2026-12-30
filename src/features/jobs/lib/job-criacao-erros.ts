/**
 * A.2.14: violação de unicidade (23505) na criação da OS não é falha genérica —
 * é o número da OS já em uso, e a pessoa precisa saber qual campo corrigir.
 */
export function mensagemErroAoCriarJob(error: unknown): string {
  const code = (error as { code?: string } | null)?.code;
  return code === '23505' ? 'Número da OS já está em uso' : 'Erro ao criar job';
}
