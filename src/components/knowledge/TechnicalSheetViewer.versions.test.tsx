import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';

// jsdom nao implementa ResizeObserver, usado pelo ScrollArea do Radix.
class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}
globalThis.ResizeObserver = ResizeObserverStub as unknown as typeof ResizeObserver;

const from = vi.fn();

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (...args: unknown[]) => from(...args),
    auth: { getUser: () => Promise.resolve({ data: { user: { id: 'user-1' } } }) },
  },
}));

vi.mock('@/features/auth/hooks/useAuth', () => ({ useAuth: () => ({ role: 'coordinator' }) }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('@/features/inventory', () => ({ useInventory: () => ({ items: [] }) }));

vi.mock('@/hooks/useTechnicalSheets', () => ({
  useTechnicalSheetDetails: () => ({
    sheet: { id: 'sheet-1', title: 'Ficha A', machine_settings: { temperatura: 180 } },
    steps: [],
    sheetMaterials: [],
    tips: [],
    isLoading: false,
  }),
  useTechnicalSheetAudit: () => ({ data: [], isLoading: false }),
  useTechnicalSheetFavorites: () => ({ data: [] }),
  useTechnicalSheetMutations: () => ({ toggleFavorite: { mutate: vi.fn() }, updateSheet: { mutate: vi.fn(), isPending: false } }),
}));

// Irmaos pesados da aba: fora do escopo desta verificacao.
vi.mock('@/components/knowledge/TechnicalSheetHeader', () => ({
  TechnicalSheetHeader: () => React.createElement('div', null, 'cabecalho'),
}));
vi.mock('@/components/knowledge/TechnicalSheetTab', () => ({
  TechnicalSheetTab: () => React.createElement('div', null, 'conteudo da ficha'),
}));
vi.mock('@/components/knowledge/TechnicalSheetHistoryTab', () => ({
  TechnicalSheetHistoryTab: () => React.createElement('div', null, 'log de alteracoes'),
}));

import { TechnicalSheetViewer } from './TechnicalSheetViewer';

function wire() {
  from.mockImplementation((table: string) => {
    if (table === 'technical_sheet_versions') {
      return {
        select: () => ({
          eq: () => ({
            order: () =>
              Promise.resolve({
                data: [
                  {
                    id: 'v1',
                    version_number: 1,
                    created_at: '2026-12-01T10:00:00Z',
                    created_by: 'user-1',
                    data: { title: 'Ficha A', machine_settings: { temperatura: 150 } },
                  },
                ],
                error: null,
              }),
          }),
        }),
      };
    }
    if (table === 'profiles') {
      return {
        select: () => ({
          in: (_col: string, ids: string[]) =>
            Promise.resolve({
              data: ids.map((id) => ({ id, full_name: 'Ana Coord', avatar_url: null })),
              error: null,
            }),
        }),
      };
    }
    throw new Error(`tabela inesperada: ${table}`);
  });
}

function renderViewer() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    React.createElement(
      QueryClientProvider,
      { client },
      React.createElement(TechnicalSheetViewer, { sheetId: 'sheet-1' }),
    ),
  );
}

describe('TechnicalSheetViewer — aba de versoes', () => {
  beforeEach(() => {
    from.mockReset();
    wire();
  });

  it('registra a aba "Versões" ao lado do historico de auditoria', () => {
    renderViewer();
    expect(screen.getByRole('tab', { name: /Versões/ })).toBeInTheDocument();
  });

  it('abre a lista de versoes da ficha pela aba, sem passar pelo editor', async () => {
    const user = userEvent.setup();
    renderViewer();

    await user.click(screen.getByRole('tab', { name: /Versões/ }));

    expect(await screen.findByText('Versão 1')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Comparar/ })).toBeInTheDocument();
  });
});
