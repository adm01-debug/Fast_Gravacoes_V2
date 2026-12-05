import { describe, it, expect, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useSavedFilters } from './useSavedFilters';

// Recuperado de uma branch sem PR (claude/chore-lazy-pdf-imagem-261202-1402).
// Guarda os filtros por tela no localStorage; o teste fixa o contrato que o
// usuario percebe: salvar, aplicar, renomear, definir padrao e excluir.

describe('useSavedFilters', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('salva um filtro e ele aparece na lista', () => {
    const { result } = renderHook(() => useSavedFilters('jobs'));
    act(() => {
      result.current.saveFilter('Atrasados', { status: 'atrasado' });
    });
    expect(result.current.savedFilters).toHaveLength(1);
    expect(result.current.savedFilters[0].name).toBe('Atrasados');
  });

  it('grava no localStorage com a chave do contexto', () => {
    const { result } = renderHook(() => useSavedFilters('jobs'));
    act(() => {
      result.current.saveFilter('Meus', { maquina: 'M-01' });
    });
    const bruto = localStorage.getItem('saved-filters-jobs');
    expect(bruto).toBeTruthy();
    expect(JSON.parse(bruto!)[0].name).toBe('Meus');
  });

  it('aplica, renomeia, define como padrao e exclui', () => {
    const { result } = renderHook(() => useSavedFilters('jobs'));
    let id = '';
    act(() => {
      id = result.current.saveFilter('Antigo', { status: 'novo' }).id;
    });

    act(() => {
      result.current.applyFilter(id);
    });
    expect(result.current.activeFilter?.name).toBe('Antigo');

    act(() => {
      result.current.renameFilter(id, 'Novo nome');
      result.current.setAsDefault(id);
    });
    expect(result.current.getDefaultFilter()?.name).toBe('Novo nome');

    act(() => {
      result.current.deleteFilter(id);
    });
    expect(result.current.savedFilters).toHaveLength(0);
  });

  it('contextos diferentes nao enxergam o filtro um do outro', () => {
    const { result } = renderHook(() => useSavedFilters('jobs'));
    act(() => {
      result.current.saveFilter('Só de jobs', { status: 'novo' });
    });

    const { result: outro } = renderHook(() => useSavedFilters('maquinas'));
    expect(outro.current.savedFilters).toHaveLength(0);
  });
});
