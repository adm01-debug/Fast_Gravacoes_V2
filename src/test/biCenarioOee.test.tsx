import { describe, it, expect, vi, beforeAll } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

vi.mock('@/features/production', () => ({ useOEEAlerts: () => undefined }));
vi.mock('@/hooks/useABCCosts', () => ({ useABCCosts: () => ({ averageUnitCost: 2.5 }) }));
vi.mock('@/features/admin', () => ({ useBusinessConfig: () => ({ getConfig: () => ({}) }) }));
vi.mock('framer-motion', async () => {
  const mod = await vi.importActual<typeof import('framer-motion')>('framer-motion');
  return { ...mod, AnimatePresence: ({ children }: { children: unknown }) => children };
});

import { BIAIInsights } from '@/features/analytics/components/bi/BIAIInsights';

// jsdom nao implementa ResizeObserver, que o Slider do Radix cria ao montar.
class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}

beforeAll(() => {
  vi.stubGlobal('ResizeObserver', ResizeObserverStub);
});

const CALCULAR = 'CALCULAR CEN\u00c1RIO';

const biMetrics = {
  periodLossRate: 8,
  periodCompletedJobs: 10,
  periodCompletedPieces: 1000,
  periodLostPieces: 80,
  toDoJobs: 0,
  periodJobsList: [],
  dailyTrend: [],
};

const oeeData = {
  overallOEE: 68.4,
  overallAvailability: 80,
  overallPerformance: 90,
  overallQuality: 95,
};

describe('Simulador de cenario de OEE', () => {
  it('parte do componente que mais limita e calcula o cenario pela definicao A x P x Q', () => {
    render(
      <MemoryRouter>
        <BIAIInsights biMetrics={biMetrics} oeeData={oeeData} />
      </MemoryRouter>,
    );
    // Disponibilidade (80%) e o componente mais baixo, entao a meta inicial e 85%.
    expect(screen.getByRole('button', { name: 'Disponibilidade 80.0%' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: CALCULAR }));

    // 85 x 90 x 95 / 10000 = 72,675
    expect(screen.getByText('72.7%')).toBeTruthy();
    const texto = document.body.textContent ?? '';
    expect(texto).toContain('OEE projetado');
    expect(texto).toContain('Disponibilidade em 85%');
  });

  it('nao calcula cenario quando falta componente medido', () => {
    render(
      <MemoryRouter>
        <BIAIInsights biMetrics={biMetrics} oeeData={{ ...oeeData, overallQuality: 0 }} />
      </MemoryRouter>,
    );
    expect((screen.getByRole('button', { name: CALCULAR }) as HTMLButtonElement).disabled).toBe(true);
  });
});

describe('Textos do painel de IA', () => {
  const renderizar = () => render(
    <MemoryRouter>
      <BIAIInsights biMetrics={biMetrics} oeeData={oeeData} />
    </MemoryRouter>,
  );

  it('projeta o fluxo pela cadencia medida em vez da meta fixa de 75 unidades', () => {
    renderizar();
    fireEvent.click(screen.getByText('Proje\u00e7\u00e3o de Fluxo Operacional'));
    const texto = document.body.textContent ?? '';
    expect(texto).not.toContain('processamento neural');
    expect(texto).not.toContain('75 unidades');
    expect(texto).toContain('pe\u00e7as/hora em 1 dia(s) \u00fateis');
  });

  it('mostra a taxa de perda medida sem prometer percentual de ganho', () => {
    renderizar();
    fireEvent.click(screen.getByText('Vulnerabilidade de Qualidade'));
    const texto = document.body.textContent ?? '';
    expect(texto).toContain('Taxa de perda de 8.0% no per\u00edodo (80 pe\u00e7as');
    expect(texto).not.toContain('alta densidade');
    expect(texto).not.toContain('em 15%');
  });
});
