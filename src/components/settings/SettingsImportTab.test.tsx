import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render as rtlRender, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

// #160/#186/#217: o hook useDataImport estava pronto, testado e sem nenhuma
// tela — a importacao de CSV nao existia para o usuario.

class RO { observe() {} unobserve() {} disconnect() {} }
(globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = RO;
Element.prototype.hasPointerCapture = () => false;
Element.prototype.releasePointerCapture = () => undefined;
Element.prototype.scrollIntoView = () => undefined;

const insert = vi.fn();
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => ({ insert: (rows: unknown) => insert(rows) }),
  },
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), warning: vi.fn(), error: vi.fn() } }));

import { SettingsImportTab } from './SettingsImportTab';

const render = (ui: React.ReactElement) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return rtlRender(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
};

function csvFile(conteudo: string) {
  return new File([conteudo], 'jobs.csv', { type: 'text/csv' });
}

describe('SettingsImportTab', () => {
  beforeEach(() => insert.mockReset());

  it('mostra a tela de importacao com o seletor de destino', () => {
    render(<SettingsImportTab />);
    expect(screen.getByText('Importar Dados (CSV)')).toBeInTheDocument();
    expect(screen.getByText('1. Escolha o arquivo')).toBeInTheDocument();
  });

  it('le o CSV e exibe o mapeamento e a previa', async () => {
    render(<SettingsImportTab />);
    const input = document.getElementById('import-file') as HTMLInputElement;
    fireEvent.change(input, { target: { files: [csvFile('order_number;client;product;quantity;technique_id\nOS-1;ACME;Caixa;10;550e8400-e29b-41d4-a716-446655440000\n')] } });

    await waitFor(() => expect(screen.getByText('2. Confira o mapeamento')).toBeInTheDocument());
    expect(screen.getByText('OS-1')).toBeInTheDocument();
    expect(screen.getByText(/1 linha\(s\) de dados/)).toBeInTheDocument();
  });

  it('sem mapeamento o botao de importar fica desabilitado', async () => {
    render(<SettingsImportTab />);
    const input = document.getElementById('import-file') as HTMLInputElement;
    fireEvent.change(input, { target: { files: [csvFile('a\n1\n')] } });
    await waitFor(() => expect(screen.getByText('2. Confira o mapeamento')).toBeInTheDocument());
    expect(screen.getByRole('button', { name: /Importar 1 linha/ })).toBeDisabled();
    expect(insert).not.toHaveBeenCalled();
  });
});
