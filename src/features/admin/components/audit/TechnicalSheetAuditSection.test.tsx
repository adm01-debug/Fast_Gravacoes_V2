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

// A.20.140: a trilha viva e `technical_sheet_audit` (gatilho ativo); a tabela
// antiga `technical_sheet_audit_logs` ficou congelada e entra como legado.
const LIVE_ROWS = [
  {
    id: 'a2',
    technical_sheet_id: '2b2b2b2b-0000-0000-0000-000000000000',
    action: 'UPDATE',
    change_summary: null,
    previous_data: { color: 'Azul' },
    new_data: { color: 'Verde' },
    created_at: '2026-12-10T09:00:00Z',
  },
];

const LEGACY_ROWS = [
  {
    id: 'l1',
    technical_sheet_id: '3c3c3c3c-0000-0000-0000-000000000000',
    action: 'INSERT',
    changes: { old: null, new: { color: 'Branco' } },
    created_at: '2026-11-01T08:00:00Z',
  },
];

function resposta(rows: unknown, error: unknown = null) {
  return {
    select: () => ({ order: () => ({ limit: () => Promise.resolve({ data: error ? null : rows, error }) }) }),
  };
}

function wire(atalho?: { legacyError?: boolean }) {
  from.mockImplementation((table: string) => {
    if (table === 'technical_sheet_audit') {
      return resposta(LIVE_ROWS);
    }
    if (table === 'technical_sheet_audit_logs') {
      return resposta(LEGACY_ROWS, atalho?.legacyError ? { message: 'permission denied' } : null);
    }
    if (table === 'technical_sheet_versions') {
      return resposta(VERSION_ROWS);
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

  it('A.20.140: mostra as alterações da trilha viva (technical_sheet_audit)', async () => {
    renderSection();

    // `change_summary` nulo no gatilho: o resumo sai do diff old/new.
    expect((await screen.findAllByText('color')).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Ficha 2b2b2b2b/).length).toBeGreaterThan(0);
  });

  it('A.20.140: as linhas antigas continuam visíveis, marcadas como registro antigo', async () => {
    renderSection();

    expect(await screen.findByText('registro antigo')).toBeInTheDocument();
    expect(screen.getByText(/Ficha 3c3c3c3c/)).toBeInTheDocument();
  });

  it('A.20.140: falha ao ler a tabela legada não derruba o histórico', async () => {
    from.mockReset();
    wire({ legacyError: true });

    renderSection();

    expect((await screen.findAllByText('color')).length).toBeGreaterThan(0);
    expect(screen.queryByText(/Não foi possível ler o histórico/)).not.toBeInTheDocument();
    expect(screen.queryByText('registro antigo')).not.toBeInTheDocument();
  });
});
