import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import React from 'react';

// O painel do Bitrix24 puxa supabase/realtime; aqui so interessa a lista de
// integracoes disponiveis.
vi.mock('./Bitrix24SyncPanel', () => ({
  Bitrix24SyncPanel: () => <div data-testid="painel-bitrix" />,
}));

import IntegrationHub from './IntegrationHub';

const renderHub = () =>
  render(
    <MemoryRouter>
      <IntegrationHub />
    </MemoryRouter>
  );

describe('IntegrationHub — a tela nao promete o que nao entrega', () => {
  it('nao tem mais nenhum rotulo "Em breve"', () => {
    renderHub();
    expect(screen.queryByText(/em breve/i)).not.toBeInTheDocument();
  });

  it('webhooks aparecem como disponiveis e levam para as chaves e registros', () => {
    renderHub();
    expect(screen.getByText('Webhooks')).toBeInTheDocument();
    expect(screen.getByText('Disponível')).toBeInTheDocument();
    const link = screen.getByRole('link', { name: 'Chaves e registros' });
    expect(link).toHaveAttribute('href', '/master-api');
  });

  it('sincronizacao automatica aparece como nao configurada, sem prometer data', () => {
    renderHub();
    expect(screen.getByText('Sincronização Automática')).toBeInTheDocument();
    expect(screen.getByText('Não configurado')).toBeInTheDocument();
    expect(screen.getByText(/o sync com o Bitrix24 é manual/i)).toBeInTheDocument();
    // Nenhum link/botao prometendo agendamento que o banco nao tem.
    expect(screen.queryByRole('button', { name: /agendar/i })).not.toBeInTheDocument();
  });
});
