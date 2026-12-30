import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';

const { passthrough } = vi.hoisted(() => ({
  passthrough: ({ children }: { children?: React.ReactNode }) => <div>{children}</div>,
}));

vi.mock('@/components/layout/MainLayout', () => ({ MainLayout: passthrough }));
vi.mock('@/components/navigation/Breadcrumbs', () => ({ Breadcrumbs: () => null }));
vi.mock('@/components/reports/ReadyReportsPanel', () => ({ ReadyReportsPanel: () => null }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));
vi.mock('@/features/auth', () => ({ useAuth: () => ({ user: { id: 'user-1', email: 'gerente@fast.com' } }) }));

const TEMPLATE_PROPRIO = {
  id: 'tpl-1',
  name: 'Produtividade Mensal',
  table_name: 'jobs',
  columns: ['order_number'],
  format_type: 'csv',
  filters: null,
  is_public: false,
  user_id: 'user-1',
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
};

const atualizacoes: Array<Record<string, unknown>> = [];
const filtrosEq: Array<[string, string]> = [];

interface ConsultaFake {
  select: (...args: unknown[]) => ConsultaFake;
  order: (...args: unknown[]) => ConsultaFake;
  limit: (...args: unknown[]) => ConsultaFake;
  gte: (...args: unknown[]) => ConsultaFake;
  lte: (...args: unknown[]) => ConsultaFake;
  in: (...args: unknown[]) => ConsultaFake;
  eq: (coluna: string, valor: string) => ConsultaFake;
  update: (valores: Record<string, unknown>) => ConsultaFake;
  then: <T>(resolve: (valor: { data: unknown; error: null }) => T) => Promise<T>;
}

function criarConsulta(data: unknown): ConsultaFake {
  const consulta: ConsultaFake = {
    select: () => consulta,
    order: () => consulta,
    limit: () => consulta,
    gte: () => consulta,
    lte: () => consulta,
    in: () => consulta,
    eq: (coluna, valor) => {
      filtrosEq.push([coluna, valor]);
      return consulta;
    },
    update: (valores) => {
      atualizacoes.push(valores);
      return consulta;
    },
    then: (resolve) => Promise.resolve({ data, error: null }).then(resolve),
  };
  return consulta;
}

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: vi.fn((tabela: string) => criarConsulta(tabela === 'report_templates' ? [TEMPLATE_PROPRIO] : [])),
    auth: { getUser: vi.fn() },
    functions: { invoke: vi.fn() },
  },
}));

import ReportBuilderPage from './ReportBuilderPage';

const renderizar = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter>
        <ReportBuilderPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );

// O construtor salvava e listava template sem nunca tocar em `is_public`,
// entao o relatorio do gerente nao chegava na equipe.
describe('ReportBuilderPage — compartilhar template com a equipe', () => {
  beforeEach(() => {
    atualizacoes.length = 0;
    filtrosEq.length = 0;
  });

  it('botao de compartilhar grava is_public no template do autor', async () => {
    renderizar();

    const botao = await screen.findByRole('button', {
      name: /Compartilhar o template Produtividade Mensal com a equipe/i,
    });
    await userEvent.click(botao);

    await waitFor(() => expect(atualizacoes).toContainEqual({ is_public: true }));
    expect(filtrosEq).toContainEqual(['id', 'tpl-1']);
  });
});
