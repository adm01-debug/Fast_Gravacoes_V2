import { describe, it, expect, beforeEach } from 'vitest';
import {
  clearExecutionDraft,
  draftKey,
  loadExecutionDraft,
  saveExecutionDraft,
  DRAFT_MAX_AGE_DAYS,
} from './executionDraft';

const vazio = {
  responses: {}, notes: '', totalCost: 0, downtime: 0, parts: [], signature: '',
  selectedSheetId: null, adjustmentParams: {}, qualityResponses: {}, suppliesUsed: {},
};

describe('executionDraft', () => {
  beforeEach(() => localStorage.clear());

  it('guarda e devolve o preenchimento da mesma execucao', () => {
    const key = draftKey('s1', 'r1');
    saveExecutionDraft(key, { ...vazio, notes: 'troca de filtro', totalCost: 120 });

    expect(loadExecutionDraft(key)?.notes).toBe('troca de filtro');
    expect(loadExecutionDraft(key)?.totalCost).toBe(120);
  });

  it('nao mistura execucoes diferentes', () => {
    saveExecutionDraft(draftKey('s1', null), { ...vazio, notes: 'a' });

    expect(loadExecutionDraft(draftKey('s1', 'r9'))).toBeNull();
  });

  it(`descarta rascunho com mais de ${DRAFT_MAX_AGE_DAYS} dias`, () => {
    const key = draftKey('s1', null);
    saveExecutionDraft(key, { ...vazio, notes: 'velho' });

    const futuro = Date.now() + (DRAFT_MAX_AGE_DAYS + 1) * 86_400_000;
    expect(loadExecutionDraft(key, futuro)).toBeNull();
    expect(localStorage.getItem(key)).toBeNull();
  });

  it('apaga o rascunho ao concluir', () => {
    const key = draftKey('s1', null);
    saveExecutionDraft(key, vazio);
    clearExecutionDraft(key);
    expect(localStorage.getItem(key)).toBeNull();
  });

  it('nao quebra com JSON invalido no aparelho', () => {
    localStorage.setItem(draftKey('s1', null), '{nao-e-json');
    expect(loadExecutionDraft(draftKey('s1', null))).toBeNull();
  });
});
