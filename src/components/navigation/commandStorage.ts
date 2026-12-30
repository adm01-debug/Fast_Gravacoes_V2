const RECENT_KEY = 'command_recent';
const FAVORITES_KEY = 'command_favorites';

/**
 * A.18.145: histórico e favoritos da paleta são por usuário. Antes ficavam
 * numa chave única, então quem entrava em outra conta via os comandos da
 * pessoa anterior (tablet compartilhado da produção).
 */
export function commandStorageKey(base: string, userId?: string | null): string {
  return userId ? `${base}:${userId}` : base;
}

export const recentKey = (userId?: string | null) => commandStorageKey(RECENT_KEY, userId);
export const favoritesKey = (userId?: string | null) => commandStorageKey(FAVORITES_KEY, userId);

function readList(key: string): string[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : [];
  } catch {
    return [];
  }
}

export function readCommandList(key: string, legacyKey?: string): string[] {
  const atual = readList(key);
  if (atual.length > 0 || !legacyKey) return atual;
  // Migração silenciosa das chaves antigas (sem dono) na primeira leitura.
  const legado = readList(legacyKey);
  if (legado.length > 0) writeCommandList(key, legado);
  return legado;
}

export function writeCommandList(key: string, values: string[]): void {
  try {
    localStorage.setItem(key, JSON.stringify(values));
  } catch {
    /* quota exceeded — histórico é descartável */
  }
}

/** Apaga histórico e favoritos só do usuário que está saindo. */
export function clearCommandStorage(userId?: string | null): void {
  try {
    localStorage.removeItem(recentKey(userId));
    localStorage.removeItem(favoritesKey(userId));
  } catch {
    /* ignore */
  }
}
