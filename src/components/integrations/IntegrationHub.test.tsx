import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';

// O RealTime puxa supabase/realtime; aqui so interessa a lista de
// integracoes disponiveis.
// Os paineis de webhooks, agenda e espelho leem tabelas via supabase: o banco
// responde vazio (sem erro), que e o estado de uma instalacao sem cadastro.
vi.mock('@/integrations/supabase/client', () => {
  const resposta = { data: [], error: null };
  const consulta: Record<string, unknown> = {};
  for (const metodo of ['select', 'order', 'limit', 'eq', 'insert', 'update', 'delete']) {
    consulta[metodo] = () => consulta;
  }
  consulta.then = (resolve: (valor: typeof resposta) => unknown) => resolve(resposta);
  return {
    supabase: {
      from: () => consulta,
      rpc: () => Promise.resolve(resposta),
      functions: { invoke: () => Promise.resolve(resposta) },
      auth: { getUser: () => Promise.resolve({ data: { user: null }, error: null }) },
    },
  };
});

// useErpApiKeys so consulta para manager/admin; sem papel a lista fica vazia.
vi.mock('@/features/auth', () => ({
  useRBAC: () => ({ isManager: false, isAdmin: false, isLoading: false }),
}));

import IntegrationHub from './IntegrationHub';

const renderHub = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter>
        <IntegrationHub />
      </MemoryRouter>
    </QueryClientProvider>
  );

describe('IntegrationHub — a tela nao promete o que nao entrega', () => {
  it('nao tem mais nenhum rotulo "Em breve"', () => {
    renderHub();
    expect(screen.queryByText(/em breve/i)).not.toBeInTheDocument();
  });

  it('webhooks tem painel real e levam para as chaves e registros', () => {
    renderHub();
    expect(screen.getByText('Webhooks')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cadastrar' })).toBeInTheDocument();
    const link = screen.getByRole('link', { name: 'Chaves e registros' });
    expect(link).toHaveAttribute('href', '/master-api');
  });

  it('sincronizacao automatica tem agenda real e, sem agendamento, diz que e manual', () => {
    renderHub();
    expect(screen.getByText('Sincronização Automática')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Agendar' })).toBeInTheDocument();
    expect(
      screen.getByText(/Nada agendado: a sincronização só acontece quando você aperta o botão/)
    ).toBeInTheDocument();
  });

  it('o card ERP API reflete as chaves: sem chave ativa, aparece como desconectado', () => {
    renderHub();
    expect(screen.getByText('Nenhuma chave ativa emitida')).toBeInTheDocument();
  });

  it('Abrir CRM leva ao funil de negocios (/crm), nao a fila de producao (/kanban)', () => {
    renderHub();
    // /kanban e a fila de OS; o funil que substituiu o Bitrix24 e /crm.
    expect(screen.getByRole('link', { name: 'Abrir CRM' })).toHaveAttribute('href', '/crm');
  });
});
