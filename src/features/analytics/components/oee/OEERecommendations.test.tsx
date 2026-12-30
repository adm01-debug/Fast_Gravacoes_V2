import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { OEERecommendations } from './OEERecommendations';

const navigate = vi.fn();

vi.mock('react-router-dom', () => ({
  useNavigate: () => navigate,
}));

const dadosComPerdas = {
  overallOEE: 62,
  overallAvailability: 80,
  overallPerformance: 90,
  overallQuality: 97,
  availabilityLosses: 20,
  performanceLosses: 10,
  qualityLosses: 3,
};

const dadosClasseMundial = {
  overallOEE: 92,
  overallAvailability: 96,
  overallPerformance: 97,
  overallQuality: 99.5,
  availabilityLosses: 4,
  performanceLosses: 3,
  qualityLosses: 0.5,
};

describe('OEERecommendations — botão "Agendar Intervenção" (etapa 175)', () => {
  beforeEach(() => {
    navigate.mockClear();
  });

  it('leva para o TPM ao clicar na recomendação', () => {
    render(<OEERecommendations data={dadosClasseMundial} />);

    fireEvent.click(screen.getByRole('button', { name: /Agendar Intervenção/i }));

    expect(navigate).toHaveBeenCalledWith('/tpm');
  });

  it('cada recomendação exibida tem seu próprio botão ligado ao TPM', () => {
    render(<OEERecommendations data={dadosComPerdas} />);

    const botoes = screen.getAllByRole('button', { name: /Agendar Intervenção/i });
    expect(botoes).toHaveLength(3);

    botoes.forEach((botao) => fireEvent.click(botao));
    expect(navigate).toHaveBeenCalledTimes(3);
    expect(navigate).toHaveBeenNthCalledWith(1, '/tpm');
  });
});
