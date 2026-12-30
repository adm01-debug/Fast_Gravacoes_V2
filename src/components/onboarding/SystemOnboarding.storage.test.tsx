import { describe, it, expect, beforeEach } from 'vitest';
import { markOnboardingCompleted, restartOnboarding } from './SystemOnboarding';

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
});
