import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import React from 'react';
import { OEEHeatmap } from './OEEHeatmap';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('@/features/production', () => ({ getOEEColor: () => '#000' }));

describe('OEEHeatmap — estado vazio (etapas 110/272)', () => {
  it('sem leitura mostra o cartao com a explicacao, em vez de desaparecer', () => {
    render(<OEEHeatmap data={[]} />);

    expect(screen.getByText('Nenhuma leitura de OEE no período selecionado.')).toBeInTheDocument();
    expect(screen.getByText(/Mapa de Calor de Produtividade/)).toBeInTheDocument();
  });

  it('com leitura desenha o mapa e nao mostra a mensagem de vazio', () => {
    render(
      <OEEHeatmap
        data={[
          {
            machineId: 'm1',
            machineName: 'Laser 01',
            data: [{ date: '2026-12-01', oee: 70, availability: 90, performance: 85, quality: 95 }],
          },
        ]}
      />,
    );

    expect(screen.getByText('Laser 01')).toBeInTheDocument();
    expect(screen.queryByText('Nenhuma leitura de OEE no período selecionado.')).toBeNull();
  });
});
