import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import React from 'react';

vi.mock('react-router-dom', () => ({ Link: ({ children }: { children: React.ReactNode }) => <a href="#link-mock">{children}</a> }));

import { KioskMode } from './KioskMode';

const props = {
  jobs: [],
  machineName: 'Todas as Máquinas',
  onStartProduction: vi.fn(),
  onPauseProduction: vi.fn(),
  onCompleteProduction: vi.fn(),
  onRefresh: vi.fn(),
};

// A.18.118: o icone de rede era decorativo — nenhum nome acessivel e nenhum
// anuncio na troca de estado. O quiosque fica sozinho na tela; se a rede cai,
// quem usa leitor de tela precisa ouvir.
describe('KioskMode — indicador de rede', () => {
  it('offline tem nome acessivel e regiao viva', () => {
    render(<KioskMode {...props} isOnline={false} />);
    const regiao = screen.getByRole('status');
    expect(regiao.getAttribute('aria-live')).toBe('polite');
    expect(screen.getByText('Sem conexão com a internet')).toBeTruthy();
  });

  it('online anuncia conectado', () => {
    render(<KioskMode {...props} isOnline />);
    expect(screen.getByText('Conectado à internet')).toBeTruthy();
  });
});
