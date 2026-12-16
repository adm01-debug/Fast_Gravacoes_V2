/**
 * A.16.11 - paginacao por cursor (keyset) para listas append-only.
 *
 * Offset (`range`) duplica ou pula registros quando a tabela continua
 * recebendo INSERTs entre uma pagina e outra (audit_log e security_events sao
 * append-only). O cursor composto (created_at, id) fixa a posicao: a proxima
 * pagina comeca estritamente depois do ultimo item ja lido.
 */
export interface CursorDePagina {
  createdAt: string;
  id: string;
}

interface ItemComCursor {
  id: string;
  created_at: string;
}

/** Cursor do ultimo item, so quando a pagina veio cheia (pode haver mais). */
export function cursorDaUltimaPagina<T extends ItemComCursor>(
  itens: T[],
  limite: number,
): CursorDePagina | undefined {
  if (!itens || itens.length < limite || limite <= 0) return undefined;
  const ultimo = itens[itens.length - 1];
  if (!ultimo?.created_at || !ultimo?.id) return undefined;
  return { createdAt: ultimo.created_at, id: ultimo.id };
}

/**
 * Filtro PostgREST para "estritamente depois do cursor" na ordenacao
 * created_at DESC, id DESC. Retorna undefined na primeira pagina.
 */
export function filtroKeyset(cursor?: CursorDePagina): string | undefined {
  if (!cursor?.createdAt || !cursor?.id) return undefined;
  return `created_at.lt.${cursor.createdAt},and(created_at.eq.${cursor.createdAt},id.lt.${cursor.id})`;
}

/** Deduplica paginas mantendo a ordem original (defesa contra sobreposicao). */
export function juntarPaginasSemDuplicata<T extends { id: string }>(paginas: T[][]): T[] {
  const vistos = new Set<string>();
  const saida: T[] = [];
  for (const pagina of paginas) {
    for (const item of pagina) {
      if (vistos.has(item.id)) continue;
      vistos.add(item.id);
      saida.push(item);
    }
  }
  return saida;
}
