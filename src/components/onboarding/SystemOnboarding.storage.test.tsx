import { describe, it, expect, beforeEach } from 'vitest';
import { markOnboardingCompleted, restartOnboarding } from './SystemOnboarding';
import { completeFlowOnboarding, isFlowOnboardingDone } from './FlowOnboarding';

describe('onboarding por usuário (A.18.139)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('guarda a conclusão na chave do próprio usuário', () => {
    markOnboardingCompleted('user-a');
    expect(localStorage.getItem('onboarding_completed_v1:user-a')).toBe('true');
    expect(localStorage.getItem('onboarding_completed_v1')).toBeNull();
  });

  it('não vaza a conclusão de um usuário para outro', () => {
    markOnboardingCompleted('user-a');
    expect(localStorage.getItem('onboarding_completed_v1:user-b')).toBeNull();
  });

  it('reiniciar apaga só a chave do usuário informado', () => {
    markOnboardingCompleted('user-a');
    markOnboardingCompleted('user-b');
    restartOnboarding('user-a');
    expect(localStorage.getItem('onboarding_completed_v1:user-a')).toBeNull();
    expect(localStorage.getItem('onboarding_completed_v1:user-b')).toBe('true');
  });

  it('sem usuário cai na chave compartilhada', () => {
    markOnboardingCompleted(null);
    expect(localStorage.getItem('onboarding_completed_v1')).toBe('true');
  });

  it('reiniciar o tour também apaga as dicas de fluxo do usuário (A.18.139)', () => {
    completeFlowOnboarding('kanban', 'user-a');
    completeFlowOnboarding('kiosk', 'user-a');
    completeFlowOnboarding('kiosk', 'user-b');
    restartOnboarding('user-a');
    expect(isFlowOnboardingDone('kanban', 'user-a')).toBe(false);
    expect(isFlowOnboardingDone('kiosk', 'user-a')).toBe(false);
    expect(isFlowOnboardingDone('kiosk', 'user-b')).toBe(true);
  });

  it('reiniciar sem usuário apaga as dicas de fluxo de todos (botão das configurações)', () => {
    completeFlowOnboarding('kanban', 'user-a');
    completeFlowOnboarding('kiosk', 'user-b');
    restartOnboarding();
    expect(isFlowOnboardingDone('kanban', 'user-a')).toBe(false);
    expect(isFlowOnboardingDone('kiosk', 'user-b')).toBe(false);
  });
});
