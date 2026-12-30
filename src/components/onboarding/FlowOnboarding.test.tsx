import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import {
  FlowOnboarding,
  FLOW_ONBOARDING_STEPS,
  completeFlowOnboarding,
  isFlowOnboardingDone,
  resetFlowOnboarding,
  dicaDoFluxo,
  type FlowOnboardingKey,
} from './FlowOnboarding';

import { AuthContext } from '@/features/auth/types/auth.types';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (chave: string, opcoes?: { defaultValue?: string }) => opcoes?.defaultValue ?? chave,
  }),
}));

const FLUXOS: FlowOnboardingKey[] = ['kanban', 'new-job', 'kiosk'];

describe('A.18.139: dicas contextuais por fluxo', () => {
  beforeEach(() => {
    localStorage.clear();
  });
  afterEach(() => {
    cleanup();
  });

  it('cada fluxo tem 3 passos com texto de queda em pt-BR', () => {
    const tFalso = ((_k: string, o?: { defaultValue?: string }) => o?.defaultValue ?? '') as never;
    for (const fluxo of FLUXOS) {
      expect(FLOW_ONBOARDING_STEPS[fluxo]).toBe(3);
      for (let passo = 1; passo <= 3; passo++) {
        const dica = dicaDoFluxo(tFalso, fluxo, passo);
        expect(dica.title.length).toBeGreaterThan(3);
        expect(dica.content.length).toBeGreaterThan(20);
      }
    }
  });

  it('concluir um fluxo não marca os outros nem outro usuário', () => {
    completeFlowOnboarding('kanban', 'u1');
    expect(isFlowOnboardingDone('kanban', 'u1')).toBe(true);
    expect(isFlowOnboardingDone('new-job', 'u1')).toBe(false);
    expect(isFlowOnboardingDone('kiosk', 'u1')).toBe(false);
    expect(isFlowOnboardingDone('kanban', 'u2')).toBe(false);
    expect(isFlowOnboardingDone('kanban', null)).toBe(false);
  });

  it('sem usuário usa a marca compartilhada (anon)', () => {
    completeFlowOnboarding('kiosk', null);
    expect(isFlowOnboardingDone('kiosk', null)).toBe(true);
    expect(isFlowOnboardingDone('kiosk', undefined)).toBe(true);
    expect(isFlowOnboardingDone('kiosk', 'u1')).toBe(false);
  });

  it('reset apaga um fluxo, todos de um usuário ou todos da máquina', () => {
    for (const fluxo of FLUXOS) {
      completeFlowOnboarding(fluxo, 'u1');
      completeFlowOnboarding(fluxo, 'u2');
    }
    resetFlowOnboarding('kanban', 'u1');
    expect(isFlowOnboardingDone('kanban', 'u1')).toBe(false);
    expect(isFlowOnboardingDone('kiosk', 'u1')).toBe(true);
    expect(isFlowOnboardingDone('kanban', 'u2')).toBe(true);

    resetFlowOnboarding(undefined, 'u1');
    expect(isFlowOnboardingDone('kiosk', 'u1')).toBe(false);
    expect(isFlowOnboardingDone('new-job', 'u1')).toBe(false);
    expect(isFlowOnboardingDone('kiosk', 'u2')).toBe(true);

    resetFlowOnboarding();
    for (const fluxo of FLUXOS) {
      expect(isFlowOnboardingDone(fluxo, 'u2')).toBe(false);
    }
  });

  it('mostra a dica na primeira visita, avança e conclui gravando a marca', () => {
    render(<FlowOnboarding flow="kanban" userId="u1" />);
    expect(screen.getByTestId('flow-onboarding-kanban')).toBeInTheDocument();
    expect(screen.getByText('Arraste para mover a OS')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Próxima dica/ }));
    expect(screen.getByText('Ache a OS em segundos')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Próxima dica/ }));
    expect(screen.getByText('Detalhes sem sair do quadro')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Dica anterior/ }));
    expect(screen.getByText('Ache a OS em segundos')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Próxima dica/ }));
    fireEvent.click(screen.getByRole('button', { name: /Entendi/ }));
    expect(screen.queryByTestId('flow-onboarding-kanban')).not.toBeInTheDocument();
    expect(isFlowOnboardingDone('kanban', 'u1')).toBe(true);
  });

  it('sem prop userId, usa o usuário logado do AuthContext', () => {
    completeFlowOnboarding('kanban', 'do-contexto');
    render(
      <AuthContext.Provider value={{ user: { id: 'do-contexto' } } as never}>
        <FlowOnboarding flow="kanban" />
      </AuthContext.Provider>,
    );
    expect(screen.queryByTestId('flow-onboarding-kanban')).not.toBeInTheDocument();
  });

  it('quem já viu não vê de novo; outro usuário no mesmo navegador vê', () => {
    completeFlowOnboarding('kiosk', 'u1');
    const { rerender } = render(<FlowOnboarding flow="kiosk" userId="u1" />);
    expect(screen.queryByTestId('flow-onboarding-kiosk')).not.toBeInTheDocument();

    rerender(<FlowOnboarding flow="kiosk" userId="u2" />);
    expect(screen.getByTestId('flow-onboarding-kiosk')).toBeInTheDocument();
  });

  it('o X dispensa o fluxo inteiro sem exigir os três passos', () => {
    render(<FlowOnboarding flow="new-job" userId="u1" />);
    fireEvent.click(screen.getByRole('button', { name: 'Dispensar dica' }));
    expect(screen.queryByTestId('flow-onboarding-new-job')).not.toBeInTheDocument();
    expect(isFlowOnboardingDone('new-job', 'u1')).toBe(true);
  });

  it('"Refazer tour" (evento onboarding:restart) traz a dica de volta do passo 1', () => {
    completeFlowOnboarding('kanban', 'u1');
    render(<FlowOnboarding flow="kanban" userId="u1" />);
    expect(screen.queryByTestId('flow-onboarding-kanban')).not.toBeInTheDocument();

    resetFlowOnboarding(undefined, 'u1');
    act(() => {
      window.dispatchEvent(new CustomEvent('onboarding:restart'));
    });
    expect(screen.getByTestId('flow-onboarding-kanban')).toBeInTheDocument();
    expect(screen.getByText('Arraste para mover a OS')).toBeInTheDocument();
  });
});
