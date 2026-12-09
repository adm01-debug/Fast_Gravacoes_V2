export interface StoredFavorite {
  id: string;
  path: string;
  name: string;
  icon?: string;
}

const BASE_KEY = 'user_favorites';

/**
 * A.18.148: a lista de favoritos pertence a uma pessoa, nao ao navegador.
 * Antes todos os usuarios do mesmo tablet dividiam a chave `user_favorites`.
 */
export function favoritesStorageKey(userId?: string | null): string {
  return userId ? `${BASE_KEY}:${userId}` : BASE_KEY;
}

/** Favoritar a visao atual preserva o filtro aplicado (pathname + search). */
export function favoritePath(pathname: string, search = ''): string {
  return search ? `${pathname}${search}` : pathname;
}

function isStoredFavorite(value: unknown): value is StoredFavorite {
  const item = value as StoredFavorite | null;
  return (
    !!item &&
    typeof item.id === 'string' &&
    typeof item.path === 'string' &&
    typeof item.name === 'string'
  );
}

function readList(key: string): StoredFavorite[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(isStoredFavorite) : [];
  } catch {
    return [];
  }
}

export function readFavorites(userId?: string | null): StoredFavorite[] {
  const key = favoritesStorageKey(userId);
  const atual = readList(key);
  if (atual.length > 0 || key === BASE_KEY) return atual;
  // Migracao silenciosa da chave antiga (sem dono): a primeira conta que abrir
  // o app herda os favoritos salvos antes do A.18.148.
  const legado = readList(BASE_KEY);
  if (legado.length > 0) writeFavorites(userId, legado);
  return legado;
}

export function writeFavorites(userId: string | null | undefined, items: StoredFavorite[]): void {
  try {
    localStorage.setItem(favoritesStorageKey(userId), JSON.stringify(items));
  } catch {
    /* quota exceeded - favoritos sao descartaveis */
  }
}

export function clearFavorites(userId?: string | null): void {
  try {
    localStorage.removeItem(favoritesStorageKey(userId));
  } catch {
    /* storage indisponivel */
  }
}
