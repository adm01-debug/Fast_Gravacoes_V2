import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';

const from = vi.fn();

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: (...args: unknown[]) => from(...args) },
}));

import { TechnicalSheetAuditSection } from './TechnicalSheetAuditSection';

const VERSION_ROWS = [
  {
    id: 'v8',
    sheet_id: '1a2b3c4d-0000-0000-0000-000000000000',
    version_number: 8,
    created_at: '2026-12-08T10:00:00Z',
    created_by: 'user-1',
  },
];

function wire() {
  from.mockImplementation((table: string) => {
    if (table === 'technical_sheet_audit_logs') {
      return {
        select: () => ({ order: () => ({ limit: () => Promise.resolve({ data: [], error: null }) }) }),
      };
    }
    if (table === 'technical_sheet_versions') {
      return {
        select: () => ({ order: () => ({ limit: () => Promise.resolve({ data: VERSION_ROWS, error: null }) }) }),
      };
    }
    throw new Error(`tabela inesperada: ${table}`);
  });
}

function renderSection() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    React.createElement(QueryClientProvider, { client }, React.createElement(TechnicalSheetAuditSection)),
  );
}

describe('TechnicalSheetAuditSection', () => {
  beforeEach(() => {
    from.mockReset();
    wire();
  });

  // `version_number` conta os salvamentos (trigger `on_technical_sheet_save`) e
  // nao e `technical_sheets.version`, o selo `v{n}` do cabecalho da ficha, que
  // so sobe quando muda um campo vigiado. Exibir "v8" aqui mandava quem aprova
  // ficha procurar uma v8 que nao existe no cabecalho.
  it('não apresenta o número do salvamento com o prefixo "v" do selo da ficha', async () => {
    renderSection();

    expect(await screen.findByText(/salvamento 8/)).toBeInTheDocument();
    expect(screen.queryByText(/· v8/)).not.toBeInTheDocument();
  });

  it('explica que o número não é o selo da versão da ficha', async () => {
    renderSection();

    expect(await screen.findByText(/conta os salvamentos da ficha/)).toBeInTheDocument();
  });
});
