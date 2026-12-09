import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import React from 'react';

const goBack = vi.fn();
let canGoBack = false;
vi.mock('@/hooks/use-back-navigation', () => ({
  useBackNavigation: () => ({ canGoBack, voltar: goBack, destino: '/' }),
}));

vi.mock('@/components/layout/MainLayout', () => ({
  MainLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock('@/components/navigation/Breadcrumbs', () => ({ Breadcrumbs: () => null }));
vi.mock('@/components/qrcode/QRScanner', () => ({ QRScanner: () => <div>scanner</div> }));
vi.mock('@/components/qrcode/ScanHistory', () => ({ ScanHistory: () => null }));
vi.mock('@/components/qrcode/ScanStatsChart', () => ({ ScanStatsChart: () => null }));

import QRScannerPage from './QRScannerPage';

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={['/scanner']}>
      <QRScannerPage />
    </MemoryRouter>
  );

describe('QRScannerPage - voltar pos-QR (A.6.7)', () => {
  beforeEach(() => {
    goBack.mockReset();
    canGoBack = false;
  });

  it('com historico interno volta para a tela anterior, nao para o scanner', () => {
    canGoBack = true;
    renderPage();
    fireEvent.click(screen.getByLabelText('Voltar'));
    expect(goBack).toHaveBeenCalledTimes(1);
  });

  it('em link direto (sem historico) oferece o painel em vez de repetir o scanner', () => {
    canGoBack = false;
    renderPage();
    const link = screen.getByLabelText('Ir para o painel');
    // A rota "/dashboard" não existe; o painel do sistema é "/".
    expect(link).toHaveAttribute('href', '/');
    expect(screen.queryByLabelText('Voltar')).toBeNull();
  });
});
