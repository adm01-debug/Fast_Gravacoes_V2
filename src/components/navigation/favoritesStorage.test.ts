import { beforeEach, describe, expect, it } from 'vitest';
import {
  clearFavorites,
  favoritePath,
  favoritesStorageKey,
  readFavorites,
  writeFavorites,
} from './favoritesStorage';

const favorito = (path: string, name = 'Kanban') => ({ id: `fav-${path}`, path, name });

describe('favoritesStorage', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('separa a lista por usuario', () => {
    expect(favoritesStorageKey('u1')).toBe('user_favorites:u1');
    expect(favoritesStorageKey(null)).toBe('user_favorites');
  });

  it('grava e le apenas a lista do usuario informado', () => {
    writeFavorites('u1', [favorito('/kanban')]);
    writeFavorites('u2', [favorito('/operators')]);

    expect(readFavorites('u1').map((f) => f.path)).toEqual(['/kanban']);
    expect(readFavorites('u2').map((f) => f.path)).toEqual(['/operators']);
  });

  it('migra a chave antiga sem dono na primeira leitura', () => {
    localStorage.setItem('user_favorites', JSON.stringify([favorito('/painel')]));

    expect(readFavorites('u1').map((f) => f.path)).toEqual(['/painel']);
    expect(JSON.parse(localStorage.getItem('user_favorites:u1') ?? '[]')).toHaveLength(1);
  });

  it('mantem a visao filtrada distinta da visao limpa', () => {
    writeFavorites('u1', [favorito('/kanban?status=pending')]);

    expect(readFavorites('u1').map((f) => f.path)).toEqual(['/kanban?status=pending']);
  });

  it('descarta itens corrompidos e nao quebra a leitura', () => {
    localStorage.setItem('user_favorites:u1', JSON.stringify([{ path: 1 }, { oi: true }]));

    expect(readFavorites('u1')).toEqual([]);
  });

  it('limpa a lista do usuario', () => {
    writeFavorites('u1', [favorito('/kanban')]);
    clearFavorites('u1');

    expect(readFavorites('u1')).toEqual([]);
  });

  it('monta o caminho favoritado com o filtro', () => {
    expect(favoritePath('/kanban', '?status=pending')).toBe('/kanban?status=pending');
    expect(favoritePath('/kanban', '')).toBe('/kanban');
  });
});
