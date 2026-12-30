import { describe, it, expect, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useFormDraft } from './useFormDraft';

describe('useFormDraft (A.18.122)', () => {
  beforeEach(() => localStorage.clear());

  it('restaura o rascunho salvo para o mesmo usuario', () => {
    const primeiro = renderHook(() => useFormDraft<{ observacao: string }>({ formId: 'teste', userId: 'u1' }));
    act(() => primeiro.result.current.saveDraft({ observacao: 'texto longo' }));

    const segundo = renderHook(() => useFormDraft<{ observacao: string }>({ formId: 'teste', userId: 'u1' }));
    expect(segundo.result.current.draftValues).toEqual({ observacao: 'texto longo' });
    expect(segundo.result.current.hasRestored).toBe(true);
  });

  it('nao vaza rascunho entre usuarios diferentes', () => {
    const a = renderHook(() => useFormDraft<{ x: string }>({ formId: 'teste', userId: 'u1' }));
    act(() => a.result.current.saveDraft({ x: 'a' }));

    const b = renderHook(() => useFormDraft<{ x: string }>({ formId: 'teste', userId: 'u2' }));
    expect(b.result.current.draftValues).toBeNull();
  });

  it('apaga o rascunho quando nao ha conteudo ou apos limpar', () => {
    const h = renderHook(() => useFormDraft<{ x: string }>({ formId: 'teste' }));
    act(() => h.result.current.saveDraft({ x: 'a' }));
    expect(localStorage.length).toBe(1);

    act(() => h.result.current.saveDraft({ x: '' }, (v) => v.x === ''));
    expect(h.result.current.draftValues).toBeNull();

    act(() => h.result.current.saveDraft({ x: 'b' }));
    act(() => h.result.current.clearDraft());
    expect(localStorage.getItem(h.result.current.storageKey)).toBeNull();
  });

  // A.18b.124: rascunho e o primeiro ponto onde texto colado do usuario sai da
  // tela; bytes de controle nao podem ir para o storage nem voltar ao campo.
  it('grava o rascunho sem caracteres de controle colados no campo', () => {
    const h = renderHook(() => useFormDraft<{ observacao: string }>({ formId: 'teste', userId: 'u1' }));
    act(() => h.result.current.saveDraft({ observacao: 'linha\u0000com\u0007lixo' }));

    const salvo = JSON.parse(localStorage.getItem(h.result.current.storageKey) ?? '{}');
    expect(salvo.values.observacao).toBe('linhacomlixo');
    expect(h.result.current.draftValues).toEqual({ observacao: 'linhacomlixo' });
  });
});
