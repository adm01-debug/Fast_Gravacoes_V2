import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { OptimizationAssistant } from './OptimizationAssistant';

const { applyAllSuggestions, hookState } = vi.hoisted(() => ({
  applyAllSuggestions: vi.fn(() => Promise.resolve([])),
  hookState: {
    current: {
      suggestions: [] as unknown[],
      isLoading: false,
      isApplying: false,
    },
  },
}));

// O componente so depende desta acao do modulo de analytics.
vi.mock('@/features/analytics', () => ({
  useLoadBalancingWithActions: () => ({
    suggestions: hookState.current.suggestions,
    isLoading: hookState.current.isLoading,
    isApplying: hookState.current.isApplying,
    applyAllSuggestions,
  }),
}));

// Uma maquina em gargalo (>85%) e uma ociosa (<30%).
const utilizationByMachine = { 'maquina-aaaa': 0.92, 'maquina-bbbb': 0.2 };

function abrirPainel() {
  render(<OptimizationAssistant utilizationByMachine={utilizationByMachine} machineCount={2} />);
  fireEvent.click(screen.getByRole('button', { name: /Assistente de Otimização/i }));
}

describe('OptimizationAssistant', () => {
  beforeEach(() => {
    applyAllSuggestions.mockClear();
    hookState.current = { suggestions: [], isLoading: false, isApplying: false };
  });

  it('aplica o rebalanceamento de verdade ao clicar na sugestao', async () => {
    hookState.current.suggestions = [{ id: 'sugestao-1' }, { id: 'sugestao-2' }];
    abrirPainel();

    const botao = await screen.findByRole('button', { name: /Aplicar rebalanceamento de hoje \(2\)/ });
    fireEvent.click(botao);

    await waitFor(() => expect(applyAllSuggestions).toHaveBeenCalledTimes(1));
  });

  it('mostra o estado de carregando e bloqueia o clique durante a aplicacao', async () => {
    hookState.current.suggestions = [{ id: 'sugestao-1' }];
    hookState.current.isApplying = true;
    abrirPainel();

    const botao = await screen.findByRole('button', { name: /Aplicando rebalanceamento/ });
    expect(botao).toHaveProperty('disabled', true);

    fireEvent.click(botao);
    expect(applyAllSuggestions).not.toHaveBeenCalled();
  });

  it('nao oferece botao quando nao existe redistribuicao aplicavel', async () => {
    abrirPainel();

    expect(await screen.findByText('Nenhuma redistribuição aplicável hoje.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /rebalanceamento/i })).toBeNull();
  });
});

// A.3.23: o card dizia "SUGESTAO DE IA" e prometia 15%/25 min fixos sem calcular.
describe('OptimizationAssistant — numeros calculados', () => {
  beforeEach(() => {
    hookState.current = { suggestions: [], isLoading: false, isApplying: false };
  });

  it('calcula o percentual de carga a redistribuir a partir da ocupacao real', () => {
    abrirPainel();

    // Maquina a 92%: tirar o excedente acima de 85% equivale a 8% da carga dela.
    expect(screen.getByText(/Distribua 8% da carga dos gargalos/)).toBeTruthy();
  });

  it('nao anuncia percentual nem minutos inventados', () => {
    abrirPainel();

    expect(screen.queryByText(/15% da carga/)).toBeNull();
    expect(screen.queryByText(/25 minutos/)).toBeNull();
    expect(screen.queryByText('SUGESTÃO DE IA')).toBeNull();
  });
});
