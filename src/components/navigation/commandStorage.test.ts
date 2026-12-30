import { describe, it, expect, beforeEach } from 'vitest';
import {
  commandStorageKey, recentKey, favoritesKey, readCommandList, writeCommandList, clearCommandStorage,
} from './commandStorage';

describe('historico da paleta por usuario (A.18.145)', () => {
  beforeEach(() => localStorage.clear());

  it('monta chave com o id do usuario', () => {
    expect(commandStorageKey('command_recent', 'u1')).toBe('command_recent:u1');
    expect(recentKey('u1')).toBe('command_recent:u1');
    expect(favoritesKey(null)).toBe('command_favorites');
  });

  it('um usuario nao le o historico do outro', () => {
    writeCommandList(recentKey('u1'), ['nav-kanban']);
    expect(readCommandList(recentKey('u2'))).toEqual([]);
    expect(readCommandList(recentKey('u1'))).toEqual(['nav-kanban']);
  });

  it('migra a chave antiga na primeira leitura', () => {
    writeCommandList('command_recent', ['nav-oee']);
    expect(readCommandList(recentKey('u1'), 'command_recent')).toEqual(['nav-oee']);
    expect(readCommandList(recentKey('u1'))).toEqual(['nav-oee']);
  });

  it('ignora conteudo corrompido', () => {
    localStorage.setItem(recentKey('u1'), '{nao json');
    expect(readCommandList(recentKey('u1'))).toEqual([]);
  });

  it('sair apaga so as chaves do usuario', () => {
    writeCommandList(recentKey('u1'), ['a']);
    writeCommandList(favoritesKey('u1'), ['b']);
    writeCommandList(recentKey('u2'), ['c']);
    clearCommandStorage('u1');
    expect(localStorage.getItem(recentKey('u1'))).toBeNull();
    expect(localStorage.getItem(favoritesKey('u1'))).toBeNull();
    expect(localStorage.getItem(recentKey('u2'))).toBe('["c"]');
  });
});
