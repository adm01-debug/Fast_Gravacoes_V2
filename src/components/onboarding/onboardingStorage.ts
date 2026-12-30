/**
 * Estado persistido do tour de onboarding.
 *
 * A.19.39: fica fora de `SystemOnboarding.tsx` para quem só quer marcar ou
 * reiniciar o tour (ex.: Configurações) não arrastar `react-joyride` para o
 * próprio chunk.
 */
import { resetFlowOnboarding } from './FlowOnboarding';

export const STORAGE_KEY_PREFIX = 'onboarding_completed_v1';

/**
 * Chave por usuário: cada pessoa tem seu próprio estado de tour concluído.
 * Usuário nulo cai na chave compartilhada (`onboarding_completed_v1`).
 */
export const storageKey = (userId?: string | null) =>
  userId ? `${STORAGE_KEY_PREFIX}:${userId}` : STORAGE_KEY_PREFIX;

/**
 * Marca o onboarding como concluído (usado para "Pular" e "Finalizar").
 */
export const markOnboardingCompleted = (userId?: string | null) => {
  try {
    localStorage.setItem(storageKey(userId), 'true');
  } catch {
    /* ignore */
  }
};

/**
 * Reinicia o tour de onboarding, removendo a flag e disparando um evento global.
 * Pode ser chamado em qualquer lugar (ex: botão "Refazer tour" nas configurações).
 */
export const restartOnboarding = (userId?: string | null) => {
  try {
    localStorage.removeItem(storageKey(userId));
  } catch {
    /* ignore */
  }
  // A.18.139: "Refazer tour" tambem traz de volta as dicas de fluxo.
  resetFlowOnboarding(undefined, userId === undefined ? undefined : userId ?? 'anon');
  window.dispatchEvent(new CustomEvent('onboarding:restart'));
};
