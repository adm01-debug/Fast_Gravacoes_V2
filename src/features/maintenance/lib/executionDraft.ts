// A.4.8: a execucao de manutencao e preenchida em campo, em varias etapas, e
// antes disso tudo vivia so no estado do React — fechar o modal (ou o celular
// travar) perdia checklist marcado, foto enviada e custo lancado. O rascunho
// abaixo guarda o preenchimento no aparelho, por execucao, e e apagado quando a
// manutencao e concluida ou cancelada.
export interface ExecutionDraft {
  responses: Record<string, unknown>;
  notes: string;
  totalCost: number;
  downtime: number;
  parts: unknown[];
  signature: string;
  selectedSheetId: string | null;
  adjustmentParams: Record<string, string>;
  qualityResponses: Record<string, unknown>;
  suppliesUsed: Record<string, unknown>;
  savedAt: string;
}

const PREFIX = 'manutencao-rascunho';
export const DRAFT_MAX_AGE_DAYS = 14;

export function draftKey(scheduleId: string, recordId: string | null): string {
  return `${PREFIX}:${scheduleId}:${recordId ?? 'novo'}`;
}

export function saveExecutionDraft(key: string, draft: Omit<ExecutionDraft, 'savedAt'>): void {
  try {
    const payload: ExecutionDraft = { ...draft, savedAt: new Date().toISOString() };
    localStorage.setItem(key, JSON.stringify(payload));
  } catch {
    // Sem espaco no aparelho (ou storage bloqueado): o preenchimento continua
    // valido na tela, so nao sobrevive ao fechamento. Nao vale interromper.
  }
}

export function loadExecutionDraft(key: string, now = Date.now()): ExecutionDraft | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ExecutionDraft;
    if (!parsed?.savedAt) return null;
    const ageDays = (now - new Date(parsed.savedAt).getTime()) / 86_400_000;
    // Rascunho velho descreve um estado da maquina que mudou: descartar.
    if (!Number.isFinite(ageDays) || ageDays > DRAFT_MAX_AGE_DAYS) {
      localStorage.removeItem(key);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function clearExecutionDraft(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    // nada a fazer
  }
}
